import buildSnapshot from '../data/tokenized-stocks.json'
import { fetchJson } from './fetcher'
import type { OfficialPriceSource, TokenizedStock } from './types'

// One page holds up to 500 tokens; the page-token loop below covers the day
// the set outgrows it.
const LIST_URL = 'https://api.coinbase.com/v1/tokenized-stocks?page_size=500'
const MAX_PAGES = 5

export interface TokenList {
  tokens: TokenizedStock[]
  source: OfficialPriceSource
  /** When the build snapshot was taken, in epoch milliseconds. */
  snapshotAt: number | null
}

type Raw = Record<string, unknown>

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function pickList(payload: unknown): Raw[] {
  if (Array.isArray(payload)) return payload.filter(isRecord)
  const root = isRecord(payload) ? payload : null
  if (!root) return []
  for (const key of ['tokens', 'data', 'items', 'results', 'stocks']) {
    const value = root[key]
    if (Array.isArray(value)) return value.filter(isRecord)
    const nested = isRecord(value) ? value : null
    if (nested && Array.isArray(nested.tokens)) return nested.tokens.filter(isRecord)
  }
  return []
}

function readString(record: Raw, keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return ''
}

function readNumber(record: Raw, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return null
}

function readTime(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    if (value > 1e14) return Math.round(value / 1000) // microseconds
    if (value > 1e11) return value // milliseconds
    return value * 1000 // seconds
  }
  if (typeof value === 'string' && value.trim() !== '') {
    let text = value.trim()
    if (/^\d+$/.test(text)) return readTime(Number(text))
    // A stamp with no zone is treated as UTC.
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)) text = `${text.replace(' ', 'T')}Z`
    const parsed = Date.parse(text)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function readPausedFeatures(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string')
  if (isRecord(value)) return Object.keys(value).filter((key) => Boolean(value[key]))
  return []
}

function normalize(record: Raw): TokenizedStock | null {
  const address = readString(record, ['contract_address', 'contractAddress', 'token_address', 'tokenAddress', 'address'])
  const normalizedAddress = address.toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(normalizedAddress)) return null
  const symbol = readString(record, ['symbol', 'ticker'])
  if (symbol === '') return null
  const navPrice = readNumber(record, ['nav_price', 'navPrice', 'reference_value', 'referenceValue'])
  const hasNav = navPrice !== null && navPrice > 0
  const rawNavTime = record.nav_price_updated_at ?? record.navPriceUpdatedAt ?? record.reference_value_updated_at
  return {
    symbol,
    name: readString(record, ['name']) || symbol,
    address: normalizedAddress,
    decimals: readNumber(record, ['decimals']),
    multiplier: readNumber(record, ['multiplier', 'ui_multiplier', 'uiMultiplier']),
    navPrice: hasNav ? navPrice : null,
    navUpdatedAt: hasNav ? readTime(rawNavTime) : null,
    // Published as a list of feature numbers, not names.
    pausedFeatures: readPausedFeatures(record.paused_features ?? record.pausedFeatures).map(String),
  }
}

function sortTokens(tokens: TokenizedStock[]): TokenizedStock[] {
  return tokens.sort((a, b) => a.symbol.localeCompare(b.symbol))
}

// The issuer lists about 500 tokens, most of them not trading yet; the
// page-token loop below covers the day the set outgrows one page.
async function fetchLiveTokens(): Promise<TokenizedStock[]> {
  const tokens: TokenizedStock[] = []
  const seen = new Set<string>()
  let pageToken = ''
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = pageToken === '' ? LIST_URL : `${LIST_URL}&page_token=${encodeURIComponent(pageToken)}`
    const payload = await fetchJson(url)
    const root = isRecord(payload) ? payload : null
    for (const record of pickList(payload)) {
      const token = normalize(record)
      if (!token || seen.has(token.address)) continue
      seen.add(token.address)
      tokens.push(token)
    }
    const next = root && typeof root.next_page_token === 'string' ? root.next_page_token : ''
    if (next === '') break
    pageToken = next
  }
  return sortTokens(tokens)
}

function readSnapshot(): TokenList | null {
  const snapshot = buildSnapshot as unknown as { fetchedAt: string | null; tokens: unknown }
  const records = Array.isArray(snapshot.tokens) ? snapshot.tokens : []
  const tokens: TokenizedStock[] = []
  const seen = new Set<string>()
  for (const record of records) {
    if (!isRecord(record)) continue
    const token = normalize(record)
    if (!token || seen.has(token.address)) continue
    seen.add(token.address)
    tokens.push(token)
  }
  if (tokens.length === 0) return null
  const fetchedAt = typeof snapshot.fetchedAt === 'string' ? Date.parse(snapshot.fetchedAt) : Number.NaN
  return {
    tokens: sortTokens(tokens),
    source: 'snapshot',
    snapshotAt: Number.isFinite(fetchedAt) ? fetchedAt : null,
  }
}

export async function loadTokenizedStocks(): Promise<TokenList> {
  try {
    const live = await fetchLiveTokens()
    if (live.length > 0) return { tokens: live, source: 'live', snapshotAt: null }
  } catch {
    // The browser may not be allowed to read the endpoint; the snapshot is next.
  }
  const snapshot = readSnapshot()
  if (snapshot) return snapshot
  throw new Error('The official price source could not be reached, and no build snapshot is available.')
}
