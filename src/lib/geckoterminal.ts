import { fetchJson } from './fetcher'
import type { Candle } from './types'

const BASE_URL = 'https://api.geckoterminal.com/api/v2'
const NETWORK = 'base'
const CACHE_TTL_MS = 2 * 60 * 1000

const candleCache = new Map<string, { expiresAt: number; candles: Candle[] }>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toNumber(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN
  return Number.isFinite(parsed) ? parsed : Number.NaN
}

export async function loadCandles(poolAddress: string): Promise<Candle[]> {
  const key = poolAddress.toLowerCase()
  const cached = candleCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.candles

  const url = `${BASE_URL}/networks/${NETWORK}/pools/${key}/ohlcv/hour?aggregate=1&limit=168&currency=usd`
  const payload = await fetchJson(url)
  const root = isRecord(payload) ? payload : null
  const data = root && isRecord(root.data) ? root.data : null
  const attributes = data && isRecord(data.attributes) ? data.attributes : null
  const list = attributes ? attributes.ohlcv_list : null

  const candles: Candle[] = []
  if (Array.isArray(list)) {
    for (const row of list) {
      if (!Array.isArray(row) || row.length < 5) continue
      const time = toNumber(row[0])
      const open = toNumber(row[1])
      const high = toNumber(row[2])
      const low = toNumber(row[3])
      const close = toNumber(row[4])
      const volume = row.length > 5 ? toNumber(row[5]) : 0
      if ([time, open, high, low, close].some((value) => !Number.isFinite(value))) continue
      candles.push({ time: time * 1000, open, high, low, close, volume: Number.isFinite(volume) ? volume : 0 })
    }
  }
  candles.sort((a, b) => a.time - b.time)
  candleCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, candles })
  return candles
}

// The deepest pool where the stock itself is the base token, so the USD chart
// is the price of the stock and not of the token it is paired against.
export async function findPoolAddress(tokenAddress: string): Promise<string | null> {
  const token = tokenAddress.toLowerCase()
  const url = `${BASE_URL}/networks/${NETWORK}/tokens/${token}/pools?include=base_token,quote_token&page=1`
  const payload = await fetchJson(url)
  let bestAddress: string | null = null
  let bestReserve = -1
  if (isRecord(payload) && Array.isArray(payload.data)) {
    for (const pool of payload.data) {
      if (!isRecord(pool)) continue
      const attributes = isRecord(pool.attributes) ? pool.attributes : {}
      // A pool "id" carries a network prefix ("base_0x..."); the address does not.
      const rawAddress = attributes.address
      if (typeof rawAddress !== 'string') continue
      const address = rawAddress.toLowerCase()
      if (!/^0x[0-9a-f]{40}$/.test(address)) continue
      const relationships = isRecord(pool.relationships) ? pool.relationships : {}
      const baseToken = isRecord(relationships.base_token) ? relationships.base_token : {}
      const baseData = isRecord(baseToken.data) ? baseToken.data : {}
      const baseId = typeof baseData.id === 'string' ? baseData.id.toLowerCase() : ''
      if (baseId !== token && !baseId.endsWith(token)) continue
      const reserve = toNumber(attributes.reserve_in_usd)
      if (bestAddress === null || reserve > bestReserve) {
        bestAddress = address
        bestReserve = reserve
      }
    }
  }
  return bestAddress
}
