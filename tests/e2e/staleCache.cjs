// Run against `wrangler pages dev dist --port 8799` (see README of the task): the browser is
// handed an OLD latest.json (no "hubs") for the first request of it, as a cache that survived a
// deploy would; the page must then fetch the data again and show full content - never a 404.
// usage: node tests/e2e/staleCache.cjs <playwright-core dir> [base]
const { chromium } = require(process.argv[2])
const BASE = process.argv[3] || 'http://localhost:8799'
const CASES = [
  ['/cena/kupus', (text) => /kupus/i.test(text) && !/Stranica nije pronađena|404/i.test(text), 'table'],
  ['/cena', (text) => /kupus/i.test(text) && !/Trenutno nema proizvoda/i.test(text), 'a[href^="/cena/"]'],
  ['/', (text) => /Cena/.test(text), 'a[href^="/cena"]'],
]
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  let failed = 0
  for (const [path, textOk, selector] of CASES) {
    const context = await browser.newContext()
    const page = await context.newPage()
    let served = 0
    await page.route('**/data/latest.json*', async (route) => {
      served += 1
      try {
        if (served === 1) {
          const res = await route.fetch()
          const json = await res.json()
          delete json.hubs
          json.version = 'old'
          return await route.fulfill({ response: res, json })
        }
        return await route.continue()
      } catch {
        // the page was closed while the request was in flight
      }
    })
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1500)
    const text = await page.locator('body').innerText()
    const links = await page.locator(selector).count()
    const ok = served >= 2 && textOk(text) && links > 0
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${path}  latest.json requests: ${served}, ${selector}: ${links}`)
    if (!ok) failed += 1
    await context.close()
  }
  await browser.close()
  process.exit(failed ? 1 : 0)
})()
