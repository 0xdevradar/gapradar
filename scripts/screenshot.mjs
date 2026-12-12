// Loads the built site in a headless browser, prints what it shows and keeps
// screenshots. It runs on the build machine, which can reach the data sources,
// so the page can be checked even where they are unreachable.
//
// Usage: node scripts/screenshot.mjs <url> [commit]
// With a commit, it first waits until the live bundle is built from it.

import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const expectedBuild = process.argv[3] || ''
const oneLine = (text) => text.replace(/\s+/g, ' ').trim()

// Vercel deploys a pushed commit on its own schedule. Until the live bundle
// carries that commit, a check would read the previous build.
async function liveBundleHasBuild(build) {
  const html = await (await fetch(url, { cache: 'no-store' })).text()
  const bundle = html.match(/assets\/index-[\w-]+\.js/)
  if (!bundle) return false
  const script = await (await fetch(new URL(bundle[0], url), { cache: 'no-store' })).text()
  return script.includes(build)
}

if (expectedBuild) {
  const deadline = Date.now() + 10 * 60 * 1000
  let live = await liveBundleHasBuild(expectedBuild).catch(() => false)
  while (!live && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 15000))
    live = await liveBundleHasBuild(expectedBuild).catch(() => false)
  }
  console.log('commit is live:', live, expectedBuild)
  if (!live) process.exit(1)
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
const problems = []
const dataRequests = new Map()
page.on('console', (message) => {
  if (message.type() === 'error') problems.push(message.text().slice(0, 300))
})
page.on('pageerror', (error) => problems.push(`page error: ${String(error).slice(0, 300)}`))
// Every call to a data source, by route and by source.
page.on('request', (request) => {
  const target = new URL(request.url())
  const viaProxy = target.pathname === '/api/proxy'
  const upstream = viaProxy ? new URL(target.searchParams.get('url') ?? 'https://invalid/').host : target.host
  if (!/(^|\.)(dexscreener\.com|geckoterminal\.com|coinbase\.com)$/.test(upstream)) return
  const key = `${viaProxy ? 'proxy' : 'direct'} ${upstream}`
  dataRequests.set(key, (dataRequests.get(key) ?? 0) + 1)
})
const reportRequests = () => JSON.stringify(Object.fromEntries(dataRequests))

const startedAt = Date.now()
await page.goto(url, { waitUntil: 'domcontentloaded' })
const showedRows = await page
  .waitForFunction(() => document.querySelectorAll('tbody tr').length > 0, null, { timeout: 60000 })
  .then(() => true)
  .catch(() => false)
console.log('table rows appeared:', showedRows, 'after ms:', Date.now() - startedAt)
console.log('page build:', await page.evaluate(() => document.documentElement.dataset.build || 'none'))
await page.waitForTimeout(2000)
await page.screenshot({ path: 'shot.png', fullPage: true })
console.log('requests for the first load:', reportRequests())

const text = async (selector) => page.locator(selector).first().innerText({ timeout: 3000 }).then(oneLine).catch(() => 'n/a')
console.log('header:', await text('.header__status'))
console.log('banner:', await text('.banner'))
console.log('highlights:', await text('.gaps'))
console.log('caption:', await text('.table-block__caption'))
console.log('alerts:', JSON.stringify(await page.locator('.alert').allInnerTexts()))
console.log('notices:', JSON.stringify(await page.locator('.notice').allInnerTexts()))
const firstRows = await page
  .locator('tbody tr')
  .evaluateAll((rows) => rows.slice(0, 8).map((row) => row.innerText.replace(/\s+/g, ' ')))
  .catch(() => [])
console.log('first rows:', JSON.stringify(firstRows))

// One refresh through the button: it shows what a later load costs, which is
// not the first scan of every listed token.
await page.getByRole('button', { name: 'Refresh', exact: true }).click()
await page.getByRole('button', { name: 'Refreshing…', exact: true }).waitFor({ timeout: 5000 }).catch(() => {})
const refreshStarted = Date.now()
const refreshed = await page
  .waitForFunction(
    () =>
      Array.from(document.querySelectorAll('button')).some(
        (button) => button.textContent !== null && button.textContent.trim() === 'Refresh' && !button.disabled,
      ),
    null,
    { timeout: 30000 },
  )
  .then(() => true)
  .catch(() => false)
console.log(
  'refresh:',
  refreshed,
  'after ms:',
  Date.now() - refreshStarted,
  '| header:',
  await text('.header__status'),
  '| requests so far:',
  reportRequests(),
)

const target = page.locator('tbody tr', { hasText: 'NVDAc' }).first()
if (await target.count()) {
  await target.click()
  await page.waitForTimeout(6000)
  await page.screenshot({ path: 'shot-drawer.png', fullPage: false })
  console.log('drawer:', (await page.locator('.drawer').innerText({ timeout: 3000 }).catch(() => 'n/a')).slice(0, 1800))
}
console.log('requests with the open token:', reportRequests())

await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(800)
await page.screenshot({ path: 'shot-mobile.png', fullPage: true })
console.log('browser problems:', JSON.stringify(problems.slice(0, 12)))
await browser.close()
