// Runs before every build. The issuer's endpoint does not allow browser
// requests, so on a static host the official prices come from this snapshot,
// taken by the build machine and bundled into the app. Where a proxy route
// exists (Vercel) the app still prefers live data and uses this as a fallback.

import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const LIST_URL = 'https://api.coinbase.com/v1/tokenized-stocks?page_size=500'
const MAX_PAGES = 5
const here = path.dirname(fileURLToPath(import.meta.url))
const target = path.join(here, '..', 'src', 'data', 'tokenized-stocks.json')

async function fetchPage(pageToken) {
  const url = pageToken === '' ? LIST_URL : `${LIST_URL}&page_token=${encodeURIComponent(pageToken)}`
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} from the tokenized stocks endpoint`)
  const body = await response.json()
  const records = Array.isArray(body) ? body : Array.isArray(body && body.tokens) ? body.tokens : []
  const next = body && typeof body.next_page_token === 'string' ? body.next_page_token : ''
  return { records: records.filter((item) => item && typeof item === 'object'), next }
}

// Keep the small fields and drop the long marketing description.
function compact(token) {
  const { description, icon_url, isin, adgm_isin, ...rest } = token
  return rest
}

let snapshot
try {
  const records = []
  let pageToken = ''
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchPage(pageToken)
    records.push(...result.records)
    if (result.next === '') break
    pageToken = result.next
  }
  snapshot = { fetchedAt: new Date().toISOString(), tokens: records.map(compact) }
  console.log(`Saved ${snapshot.tokens.length} tokenized stocks to the build snapshot.`)
} catch (error) {
  snapshot = { fetchedAt: null, tokens: [] }
  console.warn(`No build snapshot: ${error instanceof Error ? error.message : String(error)}`)
}

await mkdir(path.dirname(target), { recursive: true })
await writeFile(target, `${JSON.stringify(snapshot)}\n`, 'utf8')
