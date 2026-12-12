// Serverless proxy for the public data sources.
//
// The page calls the sources straight from the browser. This route is the
// fallback for a source that does not allow browser requests, so the app also
// works when it is hosted somewhere that blocks direct calls. Vercel deploys
// every file in /api as a function; static hosts such as GitHub Pages simply
// answer 404 here and the page stays on direct requests.

const ALLOWED_HOSTS = new Set(['api.coinbase.com', 'api.dexscreener.com', 'api.geckoterminal.com'])
const UPSTREAM_TIMEOUT_MS = 12000

export default async function handler(req, res) {
  const query = req.query ? req.query.url : undefined
  const target = Array.isArray(query) ? query[0] : query

  let upstream
  try {
    upstream = new URL(String(target || ''))
  } catch {
    res.status(400).json({ error: 'Missing or invalid url' })
    return
  }

  if (upstream.protocol !== 'https:' || !ALLOWED_HOSTS.has(upstream.hostname)) {
    res.status(403).json({ error: 'Host is not allowed' })
    return
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)

  try {
    const response = await fetch(upstream, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    })
    const body = await response.text()
    res.setHeader('Cache-Control', 'public, max-age=20, s-maxage=40')
    res.setHeader('Content-Type', response.headers.get('content-type') || 'application/json')
    res.status(response.status).send(body)
  } catch (error) {
    const detail = error && error.message ? error.message : String(error)
    res.status(502).json({ error: 'Upstream request failed', detail })
  } finally {
    clearTimeout(timer)
  }
}
