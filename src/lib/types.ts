export interface TokenizedStock {
  /** Exchange symbol, for example "NVDAc". */
  symbol: string
  name: string
  /** Lowercase token contract address on Base. */
  address: string
  decimals: number | null
  /** Token units per underlying share, as published by the issuer. */
  multiplier: number | null
  /** Last published official reference price (NAV), in USD. */
  navPrice: number | null
  /** When the official price was last updated, in epoch milliseconds. */
  navUpdatedAt: number | null
  /** Features the issuer currently has paused, for example "mint". */
  pausedFeatures: string[]
}

export interface DexPair {
  chainId: string
  dexId: string
  pairAddress: string
  baseAddress: string
  url: string
  priceUsd: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  change5mPct: number | null
  change1hPct: number | null
  change6hPct: number | null
  change24hPct: number | null
}

export type RowStatus = 'premium' | 'discount' | 'flat' | 'no-pool' | 'thin' | 'no-nav' | 'paused'

export interface RadarRow {
  token: TokenizedStock
  pair: DexPair | null
  priceUsd: number | null
  /** On-chain price against the last official price, in percent. */
  gapPct: number | null
  navAgeMs: number | null
  status: RowStatus
}

export interface Candle {
  /** Candle open time, in epoch milliseconds. */
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type Regime = 'regular' | 'pre' | 'post' | 'weekend' | 'closed'

export type DataPath = 'direct' | 'proxy'

export type OfficialPriceSource = 'live' | 'snapshot'

export interface RadarSnapshot {
  rows: RadarRow[]
  fetchedAt: number
  dataPath: DataPath
  /** Whether official prices were read live or came from the build snapshot. */
  officialSource: OfficialPriceSource
  /** When the build snapshot was taken, in epoch milliseconds. */
  snapshotAt: number | null
  warnings: string[]
}

export interface LoadError {
  title: string
  hint: string
  message: string
  detail: string
}
