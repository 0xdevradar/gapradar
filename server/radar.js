// Builds the agent snapshot on the server: the same numbers the page shows,
// for the tokens that trade, from the same three public sources.

import { ASSET, BUILDER_CODE, NETWORK } from './config.js'

const COINBASE_LIST = 'https://api.coinbase.com/v1/tokenized-stocks?page_size=500'
const DEXSCREENER_TOKENS = 'https://api.dexscreener.com/tokens/v1/base/'
const BATCH_SIZE = 30
const CONCURRENCY = 6
const MAX_PAGES = 5
const UPSTREAM_TIMEOUT_MS = 10000
// The same rules as the page.
const GAP_THRESHOLD_PCT = 0.5
const THIN_LIQUIDITY_USD = 10000
// A snapshot is built at most this often. Paid calls share it.
const CACHE_MS = 20000

const cache = { at: 0, body: null, pending: null }

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function round(value) {
  return value === null || !Number.isFinite(value) ? null : Math.round(value * 100) / 100
}

function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function readTime(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    if (value > 1e14) return Math.round(value / 1000)
    if (value > 1e11) return value
    return value * 1000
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

async function fetchJson(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } })
    const text = await response.text()
    if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`)
    return JSON.parse(text)
  } finally {
    clearTimeout(timer)
  }
}

function normalizeToken(record) {
  const address = String(record.contract_address ?? '')
    .trim()
    .toLowerCase()
  const symbol = typeof record.symbol === 'string' ? record.symbol.trim() : ''
  if (!/^0x[0-9a-f]{40}$/.test(address) || symbol === '') return null
  const nav = toNumber(record.nav_price)
  const hasNav = nav !== null && nav > 0
  return {
    symbol,
    name: typeof record.name === 'string' && record.name.trim() !== '' ? record.name.trim() : symbol,
    address,
    navPrice: hasNav ? nav : null,
    navUpdatedAt: hasNav ? readTime(record.nav_price_updated_at) : null,
    pausedFeatures: Array.isArray(record.paused_features) ? record.paused_features.map(String) : [],
  }
}

// The issuer lists about 500 tokens. One page holds them today; the page-token
// loop covers the day the set outgrows it.
async function loadTokens() {
  const tokens = new Map()
  let pageToken = ''
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = COINBASE_LIST + (pageToken === '' ? '' : `&page_token=${encodeURIComponent(pageToken)}`)
    const payload = await fetchJson(url)
    const records = isRecord(payload) && Array.isArray(payload.tokens) ? payload.tokens : []
    for (const record of records) {
      if (!isRecord(record)) continue
      const token = normalizeToken(record)
      if (token !== null) tokens.set(token.address, token)
    }
    const next = isRecord(payload) && typeof payload.next_page_token === 'string' ? payload.next_page_token : ''
    if (next === '') break
    pageToken = next
  }
  if (tokens.size === 0) throw new Error('The issuer returned no tokens.')
  return [...tokens.values()].sort((a, b) => a.symbol.localeCompare(b.symbol))
}

function normalizePair(raw) {
  if (!isRecord(raw) || raw.chainId !== 'base') return null
  const base = raw.baseToken
  if (!isRecord(base) || typeof base.address !== 'string') return null
  const baseAddress = base.address.toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(baseAddress)) return null
  const liquidity = isRecord(raw.liquidity) ? raw.liquidity : {}
  const volume = isRecord(raw.volume) ? raw.volume : {}
  const changes = isRecord(raw.priceChange) ? raw.priceChange : {}
  return {
    baseAddress,
    pairAddress: typeof raw.pairAddress === 'string' ? raw.pairAddress.toLowerCase() : '',
    dex: typeof raw.dexId === 'string' ? raw.dexId : 'dex',
    priceUsd: toNumber(raw.priceUsd),
    liquidityUsd: toNumber(liquidity.usd),
    volume24hUsd: toNumber(volume.h24),
    change1hPct: toNumber(changes.h1),
    change24hPct: toNumber(changes.h24),
  }
}

// Liquidity dominates, so a deep, quiet pool outranks a thin, busy one.
function pairScore(pair) {
  return (pair.liquidityUsd ?? 0) * 1000 + (pair.volume24hUsd ?? 0)
}

// The deepest pool for each token that has one. The feed takes 30 addresses a
// call, so the list goes out in small batches, a few at a time.
async function loadPairs(addresses) {
  const batches = []
  for (let start = 0; start < addresses.length; start += BATCH_SIZE) {
    batches.push(addresses.slice(start, start + BATCH_SIZE))
  }
  const pairs = new Map()
  let nextBatch = 0
  let failed = 0

  async function loadBatch(batch) {
    try {
      const payload = await fetchJson(`${DEXSCREENER_TOKENS}${batch.join(',')}`)
      if (!Array.isArray(payload)) {
        failed += 1
        return
      }
      for (const raw of payload) {
        const pair = normalizePair(raw)
        if (pair === null) continue
        const current = pairs.get(pair.baseAddress)
        if (current === undefined || pairScore(pair) > pairScore(current)) pairs.set(pair.baseAddress, pair)
      }
    } catch {
      failed += 1
    }
  }

  async function worker() {
    while (nextBatch < batches.length) {
      const batch = batches[nextBatch]
      nextBatch += 1
      await loadBatch(batch)
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker()))
  if (failed > 0 && pairs.size === 0) throw new Error('The price feed could not be read.')
  return { pairs, failedBatches: failed, batches: batches.length }
}

// Only a transfer pause stops trading. The issuer publishes pauses as feature
// numbers, so a named pause is also accepted, as on the page.
function transfersPaused(token) {
  return token.pausedFeatures.some((feature) => feature.toLowerCase().includes('transfer'))
}

function gapPct(price, official) {
  if (price === null || official === null || price <= 0 || official <= 0) return null
  return ((price - official) / official) * 100
}

function classify(token, pair, gap) {
  if (transfersPaused(token)) return 'paused'
  if (pair === undefined || pair.priceUsd === null || pair.priceUsd <= 0) return 'no-pool'
  if ((pair.liquidityUsd ?? 0) < THIN_LIQUIDITY_USD) return 'thin'
  if (gap === null) return 'no-nav'
  if (gap >= GAP_THRESHOLD_PCT) return 'premium'
  if (gap <= -GAP_THRESHOLD_PCT) return 'discount'
  return 'flat'
}

async function buildSnapshot() {
  const tokens = await loadTokens()
  const { pairs, failedBatches, batches } = await loadPairs(tokens.map((token) => token.address))

  const rows = []
  for (const token of tokens) {
    const pair = pairs.get(token.address)
    const priceUsd = pair !== undefined && pair.priceUsd !== null && pair.priceUsd > 0 ? pair.priceUsd : null
    const gap = gapPct(priceUsd, token.navPrice)
    const status = classify(token, pair, gap)
    if (status === 'no-pool' || status === 'paused') continue
    rows.push({ token, pair, priceUsd, gap, status })
  }

  // Widest gap first. Tokens with no official price follow the priced ones.
  rows.sort((a, b) => {
    const priced = Number(b.gap !== null) - Number(a.gap !== null)
    if (priced !== 0) return priced
    const byGap = Math.abs(b.gap ?? 0) - Math.abs(a.gap ?? 0)
    if (byGap !== 0) return byGap
    return (b.pair.volume24hUsd ?? 0) - (a.pair.volume24hUsd ?? 0)
  })

  return {
    generatedAt: new Date().toISOString(),
    resource: 'GapRadar: tokenized stocks on Base against the last official price',
    network: NETWORK,
    asset: ASSET,
    builderCode: BUILDER_CODE,
    note: 'On-chain prices of Coinbase-issued tokenized stocks on Base against the last official price. Informational only, not investment advice.',
    counts: {
      listed: tokens.length,
      trading: rows.length,
      withOfficialPrice: rows.filter((row) => row.token.navPrice !== null).length,
      // Not zero when some price batches failed, so some pools may be missing.
      priceBatchesFailed: failedBatches,
      priceBatches: batches,
    },
    // The same fields as the Copy JSON button, plus the pool.
    tokens: rows.map((row) => ({
      symbol: row.token.symbol,
      name: row.token.name,
      contract: row.token.address,
      onchainPriceUsd: round(row.priceUsd),
      officialPriceUsd: row.token.navPrice,
      officialPriceUpdatedAt: row.token.navUpdatedAt === null ? null : new Date(row.token.navUpdatedAt).toISOString(),
      gapPct: round(row.gap),
      change1hPct: row.pair.change1hPct,
      change24hPct: row.pair.change24hPct,
      volume24hUsd: row.pair.volume24hUsd,
      liquidityUsd: row.pair.liquidityUsd,
      pool: row.pair.pairAddress,
      dex: row.pair.dex,
      status: row.status,
    })),
  }
}

// A fresh snapshot is built at most once per cache period, and one build runs
// at a time: callers that arrive meanwhile share it, so a burst of paid calls
// stays inside the rate limits of the sources. If the sources fail and an older
// snapshot exists, that one is served with its own time, so a paid call still
// gets data and can see that it is old.
export async function getRadar() {
  if (cache.body !== null && Date.now() - cache.at < CACHE_MS) return cache.body
  if (cache.pending === null) {
    cache.pending = buildSnapshot()
      .then((body) => {
        cache.at = Date.now()
        cache.body = body
        return body
      })
      .finally(() => {
        cache.pending = null
      })
  }
  try {
    return await cache.pending
  } catch (error) {
    if (cache.body !== null) return { ...cache.body, stale: true }
    throw error
  }
}
