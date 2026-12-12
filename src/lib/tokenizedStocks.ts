import { fetchJson } from './fetcher'
import type { TokenizedStock } from './types'

export const TOKENIZED_STOCKS_URL = 'https://api.coinbase.com/v1/tokenized-stocks'

type Raw = Record<string, unknown>

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// The issuer may wrap the list differently over time; accept the common shapes.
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
  const rawNavTime = record.nav_price_updated_at ?? record.navPriceUpdatedAt ?? record.reference_value_updated_at
  return {
    symbol,
    name: readString(record, ['name']) || symbol,
    address: normalizedAddress,
    decimals: readNumber(record, ['decimals']),
    multiplier: readNumber(record, ['multiplier', 'ui_multiplier', 'uiMultiplier']),
    navPrice: navPrice !== null && navPrice > 0 ? navPrice : null,
    navUpdatedAt: navPrice !== null && navPrice > 0 ? readTime(rawNavTime) : null,
    pausedFeatures: readPausedFeatures(record.paused_features ?? record.pausedFeatures),
  }
}

export async function loadTokenizedStocks(): Promise<TokenizedStock[]> {
  const payload = await fetchJson(TOKENIZED_STOCKS_URL)
  const tokens: TokenizedStock[] = []
  const seen = new Set<string>()
  for (const record of pickList(payload)) {
    const token = normalize(record)
    if (!token || seen.has(token.address)) continue
    seen.add(token.address)
    tokens.push(token)
  }
  tokens.sort((a, b) => a.symbol.localeCompare(b.symbol))
  return tokens
}
