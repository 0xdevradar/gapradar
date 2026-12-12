import { fetchJson } from './fetcher'
import type { DexPair, TokenizedStock } from './types'

const BASE_URL = 'https://api.dexscreener.com'
const CHAIN_ID = 'base'
const BATCH_SIZE = 30
// A few requests at a time. One after another makes the table wait; all at
// once is how a single visitor trips the feed's per-minute limit.
const CONCURRENCY = 6
// Most listed tokens have no pool yet. Once a complete scan has found the ones
// that do, later refreshes ask only about them. The full list is scanned again
// after this long, so a new pool shows up within minutes.
const FULL_SCAN_MS = 10 * 60 * 1000

let knownPoolAddresses: string[] = []
let lastFullScanAt = 0

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function readPercent(record: Record<string, unknown>, key: string): number | null {
  const changes = record.priceChange
  if (!isRecord(changes)) return null
  return toNumber(changes[key])
}

export function normalizePair(raw: Record<string, unknown>): DexPair | null {
  if (raw.chainId !== CHAIN_ID) return null
  const base = raw.baseToken
  if (!isRecord(base) || typeof base.address !== 'string') return null
  const baseAddress = base.address.toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(baseAddress)) return null
  const liquidity = isRecord(raw.liquidity) ? raw.liquidity : {}
  const volume = isRecord(raw.volume) ? raw.volume : {}
  const pairAddress = typeof raw.pairAddress === 'string' ? raw.pairAddress.toLowerCase() : ''
  let url = ''
  if (typeof raw.url === 'string') url = raw.url
  else if (pairAddress !== '') url = `https://dexscreener.com/${CHAIN_ID}/${pairAddress}`
  return {
    chainId: CHAIN_ID,
    dexId: typeof raw.dexId === 'string' ? raw.dexId : 'dex',
    pairAddress,
    baseAddress,
    url,
    priceUsd: toNumber(raw.priceUsd),
    liquidityUsd: toNumber(liquidity.usd),
    volume24hUsd: toNumber(volume.h24),
    change5mPct: readPercent(raw, 'm5'),
    change1hPct: readPercent(raw, 'h1'),
    change6hPct: readPercent(raw, 'h6'),
    change24hPct: readPercent(raw, 'h24'),
  }
}

// Liquidity dominates so a deep, quiet pool outranks a thin, busy one.
function pairScore(pair: DexPair): number {
  return (pair.liquidityUsd ?? 0) * 1000 + (pair.volume24hUsd ?? 0)
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function batchesOf(addresses: string[]): string[][] {
  const batches: string[][] = []
  for (let start = 0; start < addresses.length; start += BATCH_SIZE) {
    batches.push(addresses.slice(start, start + BATCH_SIZE))
  }
  return batches
}

export interface PairResult {
  pairs: Map<string, DexPair>
  warnings: string[]
}

export async function loadPairs(tokens: TokenizedStock[]): Promise<PairResult> {
  const addresses = tokens.map((token) => token.address)
  const listed = new Set(addresses)
  const trading = knownPoolAddresses.filter((address) => listed.has(address))
  const fullScanDue = trading.length === 0 || Date.now() - lastFullScanAt >= FULL_SCAN_MS
  const batches = fullScanDue ? batchesOf(addresses) : batchesOf(trading)

  const pairs = new Map<string, DexPair>()
  const warnings: string[] = []
  let nextBatch = 0
  let failedBatches = 0

  async function loadBatch(batch: string[]): Promise<void> {
    try {
      const payload = await fetchJson(`${BASE_URL}/tokens/v1/${CHAIN_ID}/${batch.join(',')}`)
      if (!Array.isArray(payload)) {
        failedBatches += 1
        warnings.push(`The price feed sent an unexpected response for ${batch.length} tokens.`)
        return
      }
      for (const raw of payload) {
        if (!isRecord(raw)) continue
        const pair = normalizePair(raw)
        if (!pair) continue
        const current = pairs.get(pair.baseAddress)
        if (!current || pairScore(pair) > pairScore(current)) pairs.set(pair.baseAddress, pair)
      }
    } catch (error) {
      failedBatches += 1
      warnings.push(
        `The price feed failed for ${batch.length} tokens: ${error instanceof Error ? error.message : String(error)}`,
      )
    } finally {
      // Pacing between requests, held by every worker.
      await wait(150)
    }
  }

  // Each worker takes the next batch nobody has claimed yet.
  async function worker(): Promise<void> {
    while (nextBatch < batches.length) {
      const batch = batches[nextBatch]
      nextBatch += 1
      await loadBatch(batch)
    }
  }
  const workers = Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker())
  await Promise.all(workers)

  // Only a complete scan says which tokens trade. One with a failed batch
  // would leave the next refresh blind to the tokens in that batch.
  if (fullScanDue && failedBatches === 0) {
    knownPoolAddresses = [...pairs.keys()]
    lastFullScanAt = Date.now()
  }
  return { pairs, warnings }
}
