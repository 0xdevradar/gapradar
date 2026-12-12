import type { DataPath, LoadError } from './types'

const DEFAULT_TIMEOUT_MS = 15000

export class FetchError extends Error {
  readonly url: string
  readonly status: number | null

  constructor(message: string, url: string, status: number | null) {
    super(message)
    this.name = 'FetchError'
    this.url = url
    this.status = status
  }
}

// The page calls the public data sources straight from the browser. If a source
// does not allow browser calls, the request is retried through the serverless
// proxy bundled in /api (works on Vercel; absent on static-only hosts).
//
// The working route is remembered per source, not for the whole page. Once one
// source needs the proxy, the others keep their direct path, which is faster
// and keeps each visitor inside the public rate limits on their own address.
// The issuer's endpoint sends no CORS header, so a browser call to it can
// never succeed: it starts with the proxy.
const PROXY_FIRST_HOSTS = new Set(['api.coinbase.com'])

const routes = new Map<string, DataPath>()
let proxyUsable = true
// Route of the latest successful request. Once the table has loaded, that is
// the route of the price feed.
let dataPath: DataPath = 'direct'

export function getDataPath(): DataPath {
  return dataPath
}

function hostOf(url: string): string {
  return new URL(url).host
}

function rememberRoute(url: string, route: DataPath): void {
  routes.set(hostOf(url), route)
  dataPath = route
}

function startRoute(url: string): DataPath {
  const known = routes.get(hostOf(url))
  if (known !== undefined) return known
  return proxyUsable && PROXY_FIRST_HOSTS.has(hostOf(url)) ? 'proxy' : 'direct'
}

interface TimedRequest {
  signal: AbortSignal
  done: () => void
}

function timedRequest(timeoutMs: number): TimedRequest {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  return {
    signal: controller.signal,
    done: () => window.clearTimeout(timer),
  }
}

async function readJson(response: Response, url: string, route: string): Promise<unknown> {
  const text = await response.text()
  const host = new URL(url).host
  if (!response.ok) {
    let detail = ''
    try {
      const body: { error?: unknown; detail?: unknown } = JSON.parse(text)
      if (typeof body.error === 'string') {
        detail = typeof body.detail === 'string' ? ` — ${body.error}: ${body.detail}` : ` — ${body.error}`
      }
    } catch {
      detail = ''
    }
    throw new FetchError(`HTTP ${response.status} from ${host} ${route}${detail}`, url, response.status)
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new FetchError(`${host} returned a response that is not valid JSON ${route}`, url, response.status)
  }
}

async function fetchDirect(url: string, timeoutMs: number): Promise<unknown> {
  const request = timedRequest(timeoutMs)
  try {
    const response = await fetch(url, { signal: request.signal, headers: { Accept: 'application/json' } })
    const payload = await readJson(response, url, '(direct)')
    rememberRoute(url, 'direct')
    return payload
  } finally {
    request.done()
  }
}

async function fetchViaProxy(url: string, timeoutMs: number): Promise<unknown> {
  const request = timedRequest(timeoutMs)
  try {
    const target = `api/proxy?url=${encodeURIComponent(url)}`
    const response = await fetch(target, { signal: request.signal, headers: { Accept: 'application/json' } })
    const contentType = response.headers.get('content-type') ?? ''
    // A real proxy answers with JSON. Anything else, a 404 or a host that
    // serves the page shell for every path, means no proxy is available.
    if (response.status === 404 || response.status === 405 || !contentType.includes('json')) {
      proxyUsable = false
      throw new FetchError('Proxy route is not available on this host', url, response.status)
    }
    const payload = await readJson(response, url, '(via proxy)')
    rememberRoute(url, 'proxy')
    return payload
  } finally {
    request.done()
  }
}

export async function fetchJson(url: string, timeoutMs: number = DEFAULT_TIMEOUT_MS): Promise<unknown> {
  if (startRoute(url) === 'proxy') {
    try {
      return await fetchViaProxy(url, timeoutMs)
    } catch (proxyError) {
      // An answer from upstream is a real result. Only a missing proxy route
      // is worth a second attempt, straight from the browser.
      if (proxyUsable) throw proxyError
      return await fetchDirect(url, timeoutMs)
    }
  }
  try {
    return await fetchDirect(url, timeoutMs)
  } catch (directError) {
    // An HTTP answer from the source is a real result; sending it through the
    // proxy again cannot help. Only a blocked or failed request falls back.
    if (directError instanceof FetchError) throw directError
    if (!proxyUsable) throw directError
    try {
      return await fetchViaProxy(url, timeoutMs)
    } catch (proxyError) {
      // When the proxy turns out to be missing, the browser error is the cause.
      throw proxyUsable ? proxyError : directError
    }
  }
}

export function describeError(error: unknown, context: { title: string; hint: string }): LoadError {
  if (error instanceof FetchError) {
    return {
      ...context,
      message: error.message,
      detail: `${error.url} · ${error.status === null ? 'no status' : `status ${error.status}`}`,
    }
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return { ...context, message: 'A data source did not answer in time.', detail: 'The request timed out.' }
  }
  if (error instanceof TypeError) {
    return {
      ...context,
      message: 'The browser could not reach a data source directly, and no proxy route answered on this host.',
      detail: `Browser error: ${error.message}`,
    }
  }
  if (error instanceof Error) {
    return { ...context, message: error.message, detail: error.name }
  }
  return { ...context, message: String(error), detail: '' }
}
