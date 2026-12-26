// Run against `wrangler pages dev dist --port 8799`:  node tests/e2e/noindexNavigation.cjs <playwright-core dir> [base]
// 1. Straight in on every kind of noindex page and on the 404 page: exactly ONE robots tag (the server's, or the page's own).
// 2. Straight in on the indexed pages (/, /cena, /cena/bikovi, /kako-citati-cene): never a noindex.
// 3. From a noindex page by the logo, by a link of the page, by a footer link and back with the browser's Back button: the
//    page really changes (no old page stuck on the screen, no error); the homepage and the disclaimer have no robots tag; a
//    noindex page has exactly one (the 404 page, whose status is already 404, may have none after Back);
//    the indexed pages reached from a noindex page never carry a noindex.
const { chromium } = require(process.argv[2])
const BASE = process.argv[3] || 'http://localhost:8799'
const is404 = (path) => /no-such|nema-takve/.test(path)
const noindexPage = (path) => /^\/(price|how-to-read-prices|feedback|predlozi)(\/|$)/.test(path)
const ENTRIES = [['en', '/price'], ['en', '/price/bulls'], ['en', '/how-to-read-prices'], ['en', '/feedback'], ['sr', '/predlozi'], ['en', '/no-such-page'], ['sr', '/nema-takve-stranice']]
const INDEXED = ['/', '/cena', '/cena/bikovi', '/kako-citati-cene']
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  const failures = []
  const open = async (lang) => {
    const context = await browser.newContext()
    await context.addInitScript((l) => { localStorage.setItem('i18nextLng', l); localStorage.setItem('i18n_forced_sr_v1', 'true') }, lang)
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 80)))
    return { context, page, errors }
  }
  const state = (page) => page.evaluate(() => ({ path: location.pathname, h1: document.querySelector('h1')?.textContent || '', robots: [...document.head.querySelectorAll('meta[name="robots"]')].map((m) => m.content) }))
  const logo = (page) => page.locator('nav a[href="/"]:visible').first().click()

  for (const [lang, path] of ENTRIES) {
    const { context, page, errors } = await open(lang)
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1500)
    const entry = await state(page)
    if (entry.robots.length !== 1) failures.push(`direct entry ${path}: ${entry.robots.length} robots tags ${JSON.stringify(entry.robots)}, wanted exactly 1`)
    await context.close()
    for (const action of ['logo', 'link', 'footer', 'back']) {
      const run = await open(lang)
      await run.page.goto(BASE + path, { waitUntil: 'networkidle' })
      await run.page.waitForTimeout(1000)
      const before = await state(run.page)
      let backExpected = false
      if (action === 'logo') await logo(run.page)
      else if (action === 'link') { if ((await run.page.locator('main a[href]:visible').count()) === 0) { await run.context.close(); continue } await run.page.locator('main a[href]:visible').first().click() }
      else if (action === 'footer') await run.page.locator('footer a').first().click()
      else { await logo(run.page); await run.page.waitForTimeout(1500); await run.page.goBack(); backExpected = true }
      await run.page.waitForTimeout(2500)
      const after = await state(run.page)
      const stuck = backExpected ? after.h1 !== before.h1 : after.path !== before.path && after.h1 === before.h1
      const wantMin = noindexPage(after.path) ? 1 : 0
      const wantMax = noindexPage(after.path) || (backExpected && is404(after.path)) ? 1 : 0
      const problems = []
      if (run.errors.length) problems.push(`error: ${run.errors[0]}`)
      if (stuck) problems.push('the old page is still on the screen')
      if (after.robots.length < wantMin || after.robots.length > wantMax) problems.push(`robots ${JSON.stringify(after.robots)}, wanted ${wantMin === wantMax ? wantMin : `${wantMin}-${wantMax}`}`)
      if (problems.length) failures.push(`${path} -> ${action} -> ${after.path}: ${problems.join('; ')}`)
      await run.context.close()
    }
  }

  for (const path of INDEXED) {
    const { context, page } = await open('sr')
    await page.goto(BASE + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1200)
    const s = await state(page)
    if (s.robots.some((r) => /noindex/.test(r))) failures.push(`direct entry ${path}: noindex ${JSON.stringify(s.robots)}`)
    await context.close()
  }
  // the indexed pages reached from a noindex page (and from the 404 page) by links of the site
  for (const source of ['/predlozi', '/nema-takve-stranice']) {
    const { context, page, errors } = await open('sr')
    await page.goto(BASE + source, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1000)
    const steps = [
      ['/', () => logo(page)],
      ['/cena', () => page.locator('a[href="/cena"]:visible').first().click()],
      ['/cena/bikovi', () => page.locator('a[href="/cena/bikovi"]:visible').first().click()],
      ['/kako-citati-cene', () => page.locator('footer a[href="/kako-citati-cene"]').first().click()],
    ]
    for (const [expected, go] of steps) {
      await go()
      await page.waitForTimeout(2000)
      const s = await state(page)
      if (s.path !== expected) failures.push(`from ${source}: wanted ${expected}, got ${s.path}`)
      if (s.robots.some((r) => /noindex/.test(r))) failures.push(`from ${source} to ${expected}: noindex ${JSON.stringify(s.robots)}`)
    }
    if (errors.length) failures.push(`from ${source}: error ${errors[0]}`)
    await context.close()
  }
  await browser.close()
  console.log(failures.length ? `FAILS: ${failures.length}\n${failures.join('\n')}` : 'FAILS: 0')
  process.exit(failures.length ? 1 : 0)
})()
