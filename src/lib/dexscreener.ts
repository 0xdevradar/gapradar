import { fetchJson } from './fetcher'
import type { DexPair, TokenizedStock } from './types'

const BASE_URL = 'https://api.dexscreener.com'
const CHAIN_ID = 'base'
const BATCH_SIZE = 30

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

export interface PairResult {
  pairs: Map<string, DexPair>
  warnings: string[]
}

export async function loadPairs(tokens: TokenizedStock[]): Promise<PairResult> {
  const pairs = new Map<string, DexPair>()
  const warnings: string[] = []
  const addresses = tokens.map((token) => token.address)
  for (let start = 0; start < addresses.length; start += BATCH_SIZE) {
    const batch = addresses.slice(start, start + BATCH_SIZE)
    try {
      const payload = await fetchJson(`${BASE_URL}/tokens/v1/${CHAIN_ID}/${batch.join(',')}`)
      if (!Array.isArray(payload)) {
        warnings.push(`The price feed sent an unexpected response for ${batch.length} tokens.`)
      } else {
        for (const raw of payload) {
          if (!isRecord(raw)) continue
          const pair = normalizePair(raw)
          if (!pair) continue
          const current = pairs.get(pair.baseAddress)
          if (!current || pairScore(pair) > pairScore(current)) pairs.set(pair.baseAddress, pair)
        }
      }
    } catch (error) {
      warnings.push(
        `The price feed failed for ${batch.length} tokens: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    if (start + BATCH_SIZE < addresses.length) await wait(150)
  }
  return { pairs, warnings }
}
