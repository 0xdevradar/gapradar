import { loadPairs } from './dexscreener'
import { getDataPath } from './fetcher'
import { loadTokenizedStocks } from './tokenizedStocks'
import type { DexPair, RadarRow, RadarSnapshot, Regime, RowStatus, TokenizedStock } from './types'

// A gap wider than this is called "above" or "below" the official price.
export const GAP_THRESHOLD_PCT = 0.5
// Below this much liquidity a pool price says more about slippage than sentiment.
export const THIN_LIQUIDITY_USD = 10000

// Only a transfer pause stops trading. Mint and redeem pauses are routine
// outside market hours and are shown as information, not as a warning.
export function transfersPaused(token: TokenizedStock): boolean {
  return token.pausedFeatures.some((feature) => feature.toLowerCase().includes('transfer'))
}

export function gapPct(price: number | null, official: number | null): number | null {
  if (price === null || official === null || price <= 0 || official <= 0) return null
  return ((price - official) / official) * 100
}

export function classify(token: TokenizedStock, pair: DexPair | null, gap: number | null): RowStatus {
  if (transfersPaused(token)) return 'paused'
  if (!pair || pair.priceUsd === null || pair.priceUsd <= 0) return 'no-pool'
  if ((pair.liquidityUsd ?? 0) < THIN_LIQUIDITY_USD) return 'thin'
  if (gap === null) return 'no-nav'
  if (gap >= GAP_THRESHOLD_PCT) return 'premium'
  if (gap <= -GAP_THRESHOLD_PCT) return 'discount'
  return 'flat'
}

export function buildRows(tokens: TokenizedStock[], pairs: Map<string, DexPair>): RadarRow[] {
  const now = Date.now()
  return tokens.map((token) => {
    const pair = pairs.get(token.address) ?? null
    const priceUsd = pair !== null && pair.priceUsd !== null && pair.priceUsd > 0 ? pair.priceUsd : null
    const gap = gapPct(priceUsd, token.navPrice)
    return {
      token,
      pair,
      priceUsd,
      gapPct: gap,
      navAgeMs: token.navUpdatedAt === null ? null : Math.max(0, now - token.navUpdatedAt),
      status: classify(token, pair, gap),
    }
  })
}

export async function loadRadar(): Promise<RadarSnapshot> {
  const list = await loadTokenizedStocks()
  const tokens = list.tokens
  if (tokens.length === 0) throw new Error('The tokenized stocks endpoint returned no tokens.')
  const result = await loadPairs(tokens)
  return {
    rows: buildRows(tokens, result.pairs),
    fetchedAt: Date.now(),
    dataPath: getDataPath(),
    officialSource: list.source,
    snapshotAt: list.snapshotAt,
    warnings: result.warnings,
  }
}

// Most listed tokens have no pool yet; these are the ones that really trade.
export function isTrading(row: RadarRow): boolean {
  return row.pair !== null
}

export function medianNavAgeMs(rows: RadarRow[]): number | null {
  const ages = rows
    .map((row) => row.navAgeMs)
    .filter((age): age is number => age !== null)
    .sort((a, b) => a - b)
  if (ages.length === 0) return null
  return ages[Math.floor(ages.length / 2)]
}

function round(value: number | null): number | null {
  return value === null || !Number.isFinite(value) ? null : Math.round(value * 100) / 100
}

// A machine-readable snapshot, so an agent gets the same radar as a person.
export function toAgentJson(rows: RadarRow[], regime: Regime, fetchedAt: number): string {
  return JSON.stringify(
    {
      generatedAt: new Date(fetchedAt).toISOString(),
      usEquitySession: regime,
      note: 'On-chain prices of Coinbase-issued tokenized stocks on Base against the last official price. Informational only, not investment advice.',
      tokens: rows.map((row) => ({
        symbol: row.token.symbol,
        contract: row.token.address,
        onchainPriceUsd: round(row.priceUsd),
        officialPriceUsd: row.token.navPrice,
        officialPriceUpdatedAt: row.token.navUpdatedAt === null ? null : new Date(row.token.navUpdatedAt).toISOString(),
        gapPct: round(row.gapPct),
        change1hPct: round(row.pair?.change1hPct ?? null),
        change24hPct: round(row.pair?.change24hPct ?? null),
        volume24hUsd: row.pair?.volume24hUsd ?? null,
        liquidityUsd: row.pair?.liquidityUsd ?? null,
        dex: row.pair?.dexId ?? null,
        status: row.status,
      })),
    },
    null,
    2,
  )
}
