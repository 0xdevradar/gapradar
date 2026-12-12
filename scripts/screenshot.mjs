// Loads the built site in a headless browser, prints what it shows and keeps
// screenshots. It runs on the build machine, which can reach the data sources,
// so the page can be checked even where they are unreachable.

import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const oneLine = (text) => text.replace(/\s+/g, ' ').trim()

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
const problems = []
page.on('console', (message) => {
  if (message.type() === 'error') problems.push(message.text().slice(0, 300))
})
page.on('pageerror', (error) => problems.push(`page error: ${String(error).slice(0, 300)}`))

await page.goto(url, { waitUntil: 'domcontentloaded' })
const showedRows = await page
  .waitForFunction(() => document.querySelectorAll('tbody tr').length > 0, null, { timeout: 60000 })
  .then(() => true)
  .catch(() => false)
await page.waitForTimeout(2000)
await page.screenshot({ path: 'shot.png', fullPage: true })

const text = async (selector) => page.locator(selector).first().innerText({ timeout: 3000 }).then(oneLine).catch(() => 'n/a')
console.log('table rows appeared:', showedRows)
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

const target = page.locator('tbody tr', { hasText: 'NVDAc' }).first()
if (await target.count()) {
  await target.click()
  await page.waitForTimeout(6000)
  await page.screenshot({ path: 'shot-drawer.png', fullPage: false })
  console.log('drawer:', (await page.locator('.drawer').innerText({ timeout: 3000 }).catch(() => 'n/a')).slice(0, 1800))
}

await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(800)
await page.screenshot({ path: 'shot-mobile.png', fullPage: true })
console.log('browser problems:', JSON.stringify(problems.slice(0, 12)))
await browser.close()
