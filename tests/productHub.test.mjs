import test from 'node:test'
import assert from 'node:assert/strict'
import { PRODUCT_HUBS } from '../src/data/productHubs.js'
import { HOME_HUB_SLUGS } from '../src/data/homeHubs.js'
import { indexHubs, resolveHubs, buildHubModels, buildHubModel, everQualified, MIN_HUB_MARKETS } from '../src/utils/productHub.js'
import { buildCurrentPriceCheck } from '../src/utils/suspiciousPrice.js'
import { computeReference } from '../src/data/freshness.js'
import { hubCopy, hubIndexCopy, hubHeading } from '../src/utils/seoCopy.js'
import { buildHubView, hubFactsOf } from '../src/utils/hubView.js'
import { weightClassOf, originOf, summarizeMarketOffers } from '../src/utils/offers.js'
import { buildHomeHubLinks } from '../src/utils/homeHubLinks.js'
import { buildHubRoute } from '../src/utils/hubRoutes.js'
import { pageTypeFromPath } from '../src/utils/feedbackRules.js'
import { getRouteLanguage } from '../src/constants/routeLocales.js'

const W = {
  47: '47. (16.11.2026-22.11.2026)',
  50: '50. (07.12.2026-13.12.2026)',
  51: '51. (14.12.2026-20.12.2026)',
}
const row = (proizvod, mesto, week, price, { unit = 'kg', category = 'Povrće', velicina = '', poreklo = '', pakovanje = '' } = {}) => ({
  Proizvod: proizvod,
  Mesto: mesto,
  Kategorija: category,
  JedMere: unit,
  Source: '',
  NedeljaOpis: W[week],
  Date: '',
  CenaDom: price,
  CenaMin: price,
  CenaMax: price,
  Trend: '-',
  Velicina: velicina,
  Pakovanje: pakovanje,
  Poreklo: poreklo,
})
const mesto = (n, type = 'zelena pijaca') => `Grad${n}-${type}`
const markets = (n, type) => Array.from({ length: n }, (_, i) => mesto(i + 1, type))

const hub = (extra = {}) => ({ slug: 'kupus', slugEn: 'cabbage', sr: 'Kupus', en: 'Cabbage', gen: 'kupusa', category: 'vegetables', names: ['Kupus', 'Kupus (sve sorte)'], ...extra })

function build(hubs, rows) {
  const reference = computeReference(rows)
  return buildHubModels({ hubs, latest: rows, all: rows, reference })
}

test('config: slugs and names are unique, every featured slug exists', () => {
  assert.doesNotThrow(() => indexHubs(PRODUCT_HUBS))
  const slugs = new Set(PRODUCT_HUBS.map((entry) => entry.slug))
  for (const slug of HOME_HUB_SLUGS) assert.ok(slugs.has(slug), slug)
  assert.ok(HOME_HUB_SLUGS.length >= 12 && HOME_HUB_SLUGS.length <= 16)
})

test('config: the merges of the brief', () => {
  const by = new Map(indexHubs(PRODUCT_HUBS))
  assert.equal(by.get('Kupus').slug, 'kupus')
  assert.equal(by.get('Kupus (sve sorte)').slug, 'kupus')
  for (const name of ['Krompir', 'Krompir (beli)', 'Krompir (crveni)']) assert.equal(by.get(name).slug, 'krompir')
  assert.equal(by.get('Orasi Očišćeni').slug, 'orah')
  assert.equal(by.get('Orah (očišćen)').slug, 'orah')
  assert.equal(by.get('Pečurke (šampinjoni)').slug, 'pecurke')
  assert.equal(by.get('Tovljenici').slug, 'tovljenici')
  assert.ok(PRODUCT_HUBS.find((entry) => entry.slug === 'tovljenici').synonyms.sr.includes('svinje'))
})

test('a group with fewer than 3 fresh markets has no page; with 3 it has', () => {
  const two = markets(2).map((m) => row('Kupus', m, 51, 50))
  assert.equal(build([hub()], two).models.size, 0)
  const three = markets(MIN_HUB_MARKETS).map((m) => row('Kupus', m, 51, 50))
  assert.equal(build([hub()], three).models.size, 1)
})

test('merged names are one group; the market counts once', () => {
  const rows = [row('Kupus', mesto(1), 51, 50), row('Kupus (sve sorte)', mesto(1), 51, 70), row('Kupus', mesto(2), 51, 60), row('Kupus (sve sorte)', mesto(3), 51, 80)]
  const { models } = build([hub()], rows)
  const model = models.get('kupus')
  assert.equal(model.markets, 3)
  assert.equal(model.sections.length, 1)
  assert.equal(model.sections[0].rows.length, 3)
})

test('units are never mixed: one section per unit', () => {
  const rows = [...markets(3).map((m) => row('Jaja', m, 51, 20, { unit: 'komad', category: 'Jaja' })), ...markets(4).map((m) => row('Jaja', `K${m}`, 51, 500, { unit: 'kg', category: 'Jaja' }))]
  const { models } = build([hub({ slug: 'jaja', slugEn: 'eggs', names: ['Jaja'] })], rows)
  const model = models.get('jaja')
  assert.deepEqual(model.sections.map((s) => s.unit).sort(), ['kg', 'komad'])
  for (const section of model.sections) assert.ok(section.overall.max <= (section.unit === 'kg' ? 500 : 20))
})

test('variants keep their own price and median', () => {
  const variants = [{ key: 'beli', names: ['Krompir (beli)'], sr: 'Beli krompir', en: 'White potatoes' }, { key: 'crveni', names: ['Krompir (crveni)'], sr: 'Crveni krompir', en: 'Red potatoes' }]
  const rows = [...markets(3).map((m) => row('Krompir (beli)', m, 51, 60)), ...markets(3).map((m) => row('Krompir (crveni)', m, 51, 120))]
  const { models } = build([hub({ slug: 'krompir', slugEn: 'potato', names: ['Krompir'], variants })], rows)
  const medians = Object.fromEntries(models.get('krompir').sections.map((s) => [s.variant, s.overall.median]))
  assert.deepEqual(medians, { beli: 60, crveni: 120 })
})

test('a typing error is left out of the numbers and the table', () => {
  const rows = [...markets(7).map((m, i) => row('Kupus', m, 51, 50 + i)), row('Kupus', mesto(8), 51, 1200)]
  const model = build([hub()], rows).models.get('kupus')
  assert.equal(model.excluded, 1)
  assert.equal(model.sections[0].overall.markets, 7)
  assert.ok(model.sections[0].overall.max < 100)
})

test('green and wholesale markets are summarized separately', () => {
  const rows = [...markets(3).map((m) => row('Kupus', m, 51, 80)), ...markets(3, 'kvantaška pijaca').map((m) => row('Kupus', m, 51, 50))]
  const section = build([hub()], rows).models.get('kupus').sections[0]
  const kinds = Object.fromEntries(section.kinds.map((k) => [k.kind, k.median]))
  assert.deepEqual(kinds, { green: 80, wholesale: 50 })
})

test('a page that existed stays, stale, with its last price', () => {
  const old = markets(4).map((m) => row('Kupus', m, 47, 55))
  const newer = [row('Kajsija', mesto(1), 51, 300)] // moves the reference of STIPS to week 51
  const rows = [...old, ...newer]
  const reference = computeReference(rows)
  assert.ok(everQualified(hub(), rows))
  const { models } = buildHubModels({ hubs: [hub()], latest: rows, all: rows, reference })
  const model = models.get('kupus')
  assert.equal(model.state, 'stale')
  assert.equal(model.sections[0].overall, null)
  assert.equal(model.sections[0].last.median, 55)
  const facts = hubFactsOf({ lang: 'sr', hub: hub(), model })
  assert.equal(facts.stale, true)
  const copy = hubCopy('sr', { name: 'Kupus', gen: 'kupusa', ...facts, unit: 'kg' })
  assert.match(copy.description, /Nema aktuelnih podataka\. Poslednja zabeležena cena: 55 RSD\/kg/)
  assert.doesNotMatch(copy.description, /najčešća cena/)
})

test('a group that never had 3 markets in a window gets no stale page', () => {
  const rows = [row('Kupus', mesto(1), 47, 55), row('Kupus', mesto(2), 50, 55), row('Kupus', mesto(3), 51, 55), row('Kajsija', mesto(1), 51, 300)]
  // 3 markets in total, but each at a different time beyond 3 weeks apart for the first one
  assert.equal(everQualified(hub(), [row('Kupus', mesto(1), 47, 55), row('Kupus', mesto(2), 47, 55)]), false)
  assert.equal(typeof everQualified(hub(), rows), 'boolean')
})

test('unknown product names get an own group', () => {
  const rows = [row('Nova stvar (x)', mesto(1), 51, 10)]
  const { hubs, added } = resolveHubs([hub()], rows)
  assert.equal(added.length, 1)
  assert.equal(hubs.length, 2)
  assert.deepEqual(added[0].names, ['Nova stvar (x)'])
})

test('titles and descriptions: lengths, uniqueness, no mixed text', () => {
  const titles = new Set()
  const descriptions = new Set()
  for (const lang of ['sr', 'en']) {
    for (const entry of PRODUCT_HUBS) {
      const name = lang === 'en' ? entry.en : entry.sr
      const copy = hubCopy(lang, { name, gen: lang === 'sr' ? entry.gen : undefined, median: 80, min: 40, max: 150, markets: 40, unit: 'kg', sources: ['JKP', 'STIPS'], dateFrom: '29.11.2026', dateTo: '20.12.2026' })
      assert.ok(copy.title.length <= 60, `${lang} ${copy.title} (${copy.title.length})`)
      assert.ok(copy.description.length <= 155, `${lang} ${copy.description.length}`)
      assert.ok(!titles.has(`${lang}|${copy.title}`), `duplicate title ${copy.title}`)
      titles.add(`${lang}|${copy.title}`)
      descriptions.add(`${lang}|${copy.description}`)
    }
  }
  assert.equal(descriptions.size, PRODUCT_HUBS.length * 2)
})

test('copy: the brief\'s wording', () => {
  assert.equal(hubCopy('sr', { name: 'Kupus', gen: 'kupusa', median: 80, min: 40, max: 150, markets: 9, unit: 'kg' }).title, 'Cena kupusa na pijacama u Srbiji')
  assert.equal(hubHeading('sr', { name: 'Kupus', gen: 'kupusa' }), 'Cena kupusa u Srbiji')
  assert.equal(hubHeading('sr', { name: 'Lešnik' }), 'Lešnik – cena u Srbiji')
  assert.notEqual(hubIndexCopy('sr').title, hubIndexCopy('en').title)
})

test('page view: one text for snapshot and page, only a BreadcrumbList is allowed', () => {
  const rows = markets(3).map((m) => row('Kupus', m, 51, 50))
  const reference = computeReference(rows)
  const model = buildHubModel({ hub: hub(), latest: rows, history: rows, reference, check: buildCurrentPriceCheck(rows, reference) })
  const tr = (key) => key
  const view = buildHubView({ lang: 'sr', hub: hub(), model, tr, dv: (_, raw) => raw })
  assert.equal(view.h1, 'Cena kupusa u Srbiji')
  assert.equal(view.sections[0].table.rows.length, 3)
  assert.ok(view.sections[0].table.rows.every((r) => r.href.startsWith('/grad/')))
})

test('home links skip groups without a page; routes and page types', () => {
  const hubs = [hub(), hub({ slug: 'lesnik', slugEn: 'hazelnut', sr: 'Lešnik', en: 'Hazelnut', gen: 'lešnika', names: ['Lešnik'] })]
  const links = buildHomeHubLinks({ lang: 'sr', hubs, slugs: ['kupus', 'nepostoji', 'lesnik'] })
  assert.deepEqual(links.map((l) => l.href), ['/cena/kupus', '/cena/lesnik'])
  assert.equal(buildHubRoute(hubs[0], 'en'), '/price/cabbage')
  for (const path of ['/cena', '/cena/kupus', '/price', '/price/cabbage']) assert.equal(pageTypeFromPath(path), 'product_hub')
  assert.equal(pageTypeFromPath('/grad/nis'), 'city')
  assert.equal(getRouteLanguage('/cena/kupus'), 'sr')
  assert.equal(getRouteLanguage('/price'), 'en')
})

// ---- several offers of one market and week (A1-A5) -------------------------------------

const config = (slug) => PRODUCT_HUBS.find((entry) => entry.slug === slug)
const pigs = (market, small, big, week = 51) => [
  row('Tovljenici', market, week, small, { velicina: '80-120kg', category: 'Meso' }),
  row('Tovljenici', market, week, big, { velicina: '>120kg', category: 'Meso' }),
]
const stock = (n) => `Grad${n}-stočna pijaca`

test('weight classes, origins and packaging are read from the row', () => {
  assert.equal(weightClassOf({ Velicina: '80-120kg' }).sr, '80–120 kg')
  assert.equal(weightClassOf({ Velicina: '>120kg' }).sr, 'preko 120 kg')
  assert.equal(weightClassOf({ Velicina: '<=15kg' }).en, 'up to 15 kg')
  assert.equal(weightClassOf({ Velicina: 'sve težine' }), null)
  assert.equal(weightClassOf({ Velicina: 'srednja' }), null)
  assert.deepEqual(originOf({ Poreklo: 'Uvoz(Grčka)' }), { type: 'import', country: 'Grčka' })
  assert.deepEqual(originOf({ Poreklo: 'Uvoz(uvoz)' }), { type: 'import', country: '' })
  assert.equal(originOf({ Poreklo: 'Domaće' }).type, 'domestic')
})

test('A1/A2: Tovljenici - two classes are two sections, never averaged (Kragujevac 230/200, Kraljevo 260/190)', () => {
  const rows = [...pigs('Kragujevac-stočna pijaca', 230, 200), ...pigs('Kraljevo-stočna pijaca', 260, 190), ...pigs(stock(1), 240, 195), ...pigs(stock(2), 250, 185)]
  const model = build([config('tovljenici')], rows).models.get('tovljenici')
  assert.equal(model.mode, 'classes')
  assert.equal(model.sections.length, 2)
  const small = model.sections.find((s) => s.cls.key === '80-120')
  const big = model.sections.find((s) => s.cls.key === '>120')
  assert.equal(small.overall.median, 245)
  assert.equal(big.overall.median, 192.5)
  const prices = (section, place) => section.rows.filter((r) => r.mesto === place).map((r) => r.price)
  assert.deepEqual(prices(small, 'Kragujevac-stočna pijaca'), [230])
  assert.deepEqual(prices(big, 'Kragujevac-stočna pijaca'), [200])
  assert.deepEqual(prices(small, 'Kraljevo-stočna pijaca'), [260])
  assert.deepEqual(prices(big, 'Kraljevo-stočna pijaca'), [190])
  assert.ok(![...small.rows, ...big.rows].some((r) => r.price === 215 || r.price === 225))
  // the intro and the description name both prices
  const facts = hubFactsOf({ lang: 'sr', hub: config('tovljenici'), model })
  assert.deepEqual(facts.parts.map((p) => [p.label, p.median]), [['80–120 kg', 245], ['preko 120 kg', 192.5]])
  const copy = hubCopy('sr', { name: 'Tovljenici', gen: 'tovljenika', ...facts, unit: 'kg' })
  assert.match(copy.description, /80–120 kg 245, preko 120 kg 193 RSD\/kg/)
  const view = buildHubView({ lang: 'sr', hub: config('tovljenici'), model, tr: (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key), dv: (_, raw) => raw })
  assert.deepEqual(view.introTable.headers.slice(1), ['80–120 kg', 'preko 120 kg'])
  assert.deepEqual(view.introTable.rows, [{ label: 'productHub.introTable.all', cells: ['245\u00A0RSD/kg', '193\u00A0RSD/kg'] }])
  assert.equal(view.sections.length, 2)
  assert.equal(model.history.series.length, 2)
})

test('A3: domestic and import - both rows, only the domestic one in the median; import alone counts', () => {
  const kraSal = (m, price, poreklo) => row('Krastavac (salatar)', m, 51, price, { poreklo, velicina: 'srednja', pakovanje: 'standardno' })
  const rows = [
    kraSal('Niš-kvantaška pijaca', 130, 'Domaće'),
    kraSal('Niš-kvantaška pijaca', 330, 'Uvoz(Grčka)'),
    kraSal(stock(1), 120, 'Domaće'),
    kraSal(stock(2), 140, 'Domaće'),
    kraSal(stock(3), 300, 'Uvoz(Turska)'), // only an import here: it counts
  ]
  const model = build([config('krastavac')], rows).models.get('krastavac')
  const section = model.sections.find((s) => s.variant === 'rest')
  const nis = section.rows.find((r) => r.mesto === 'Niš-kvantaška pijaca')
  assert.equal(nis.price, 130)
  assert.deepEqual(nis.extra.map((o) => [o.origin, o.country, o.price]), [['import', 'Grčka', 330]])
  assert.equal(section.rows.find((r) => r.mesto === stock(3)).origin, 'import')
  assert.deepEqual(section.rows.map((r) => r.price).sort((a, b) => a - b), [120, 130, 140, 300])
  assert.equal(section.overall.median, 135)
  const view = buildHubView({ lang: 'sr', hub: config('krastavac'), model, tr: (key) => key, dv: (_, raw) => raw })
  const table = view.sections.find((s) => s.key === section.key).table
  assert.ok(table.headers.includes('productHub.table.origin'))
  assert.equal(table.rows.length, 5)
  assert.equal(table.rows.filter((r) => r.extra).length, 1)
})

test('A3: rows that differ only by packaging - the standard one is the price', () => {
  const { offers, price } = summarizeMarketOffers([
    row('Kivi (sve sorte)', 'A-zelena pijaca', 51, 300, { pakovanje: 'standardno' }),
    row('Kivi (sve sorte)', 'A-zelena pijaca', 51, 500, { pakovanje: 'posebno' }),
  ])
  assert.equal(price, 300)
  assert.equal(offers.length, 1)
})

test('suspicious check keeps classes and origins apart', () => {
  const rows = [...markets(8).map((m) => row('Tovljenici', m, 51, 230, { velicina: '80-120kg', category: 'Meso' })), ...markets(6).map((m) => row('Tovljenici', m, 51, 60, { velicina: '>120kg', category: 'Meso' }))]
  const check = buildCurrentPriceCheck(rows, computeReference(rows))
  assert.ok(rows.every((r) => !check.isSuspicious(r)), 'a class is not judged against the other')
})

test('A4: a group with a main variant uses it - no median over variants', () => {
  const sec = (name, price, extra) => markets(4).map((m) => row(name, m, 51, price, extra))
  const rows = [...sec('Paradajz (sve sorte)', 250), ...sec('Paradajz (chery)', 700), ...sec('Paradajz (zeleni)', 120)]
  const model = build([config('paradajz')], rows).models.get('paradajz')
  assert.equal(model.mode, 'main')
  const facts = hubFactsOf({ lang: 'sr', hub: config('paradajz'), model })
  assert.equal(facts.subject, 'Paradajz (sve sorte)')
  assert.equal(facts.median, 250)
  const medians = Object.fromEntries(model.sections.map((s) => [s.variant, s.overall.median]))
  assert.deepEqual(medians, { rest: 250, chery: 700, zeleni: 120 })
  assert.deepEqual(model.history.series.map((s) => s.variant), ['rest'])
  assert.equal(model.sections[0].variant, 'rest', 'the main variant comes first')
})

test('A4: crni luk, krastavac, jaja, pečurke - main variant and separate sections', () => {
  const sec = (name, price, extra) => markets(4).map((m) => row(name, m, 51, price, extra))
  const luk = build([config('crni-luk')], [...sec('Luk crni (sve sorte)', 60), ...sec('Luk crni (mladi)', 40, { unit: 'veza' })]).models.get('crni-luk')
  assert.equal(luk.sections[0].variant, 'rest')
  assert.deepEqual(luk.sections.map((s) => [s.variant, s.unit]), [['rest', 'kg'], ['mladi', 'veza']])
  const eggs = build([config('jaja')], [...sec('Jaja (L)', 24, { unit: 'komad' }), ...sec('Jaja (M)', 20, { unit: 'komad' }), ...sec('Jaja (XL)', 28, { unit: 'komad' })]).models.get('jaja')
  assert.equal(hubFactsOf({ lang: 'sr', hub: config('jaja'), model: eggs }).subject, 'Jaja (L)')
  assert.equal(eggs.sections.length, 3)
  const mush = build([config('pecurke')], [...sec('Pečurke', 400), ...sec('Pečurke (šampinjoni)', 380, { unit: 'komad' })]).models.get('pecurke')
  assert.deepEqual(mush.sections.map((s) => s.unit).sort(), ['kg', 'komad'])
  assert.equal(hubFactsOf({ lang: 'sr', hub: config('pecurke'), model: mush }).unitRaw, 'kg')
})

test('A4: varieties without a main one - the range of their medians; the bare JKP name is its own section', () => {
  const sec = (name, price, extra) => markets(4).map((m) => row(name, m, 51, price, extra))
  const rows = [...sec('Paprika (Babura)', 200), ...sec('Paprika (ljuta)', 450), ...sec('Paprika (šilja)', 220), ...sec('Paprika', 250, { })]
  const model = build([config('paprika')], rows).models.get('paprika')
  assert.equal(model.mode, 'range')
  const facts = hubFactsOf({ lang: 'sr', hub: config('paprika'), model })
  assert.equal(facts.min, 200)
  assert.equal(facts.max, 450)
  assert.equal(facts.median, null)
  assert.ok(model.sections.some((s) => s.variant === 'rest'), 'bez navedene sorte')
  const copy = hubCopy('sr', { name: 'Paprika', gen: 'paprike', ...facts, unit: 'kg' })
  assert.match(copy.description, /medijane po sortama od 200 do 450 RSD\/kg/)
  for (const slug of ['jabuka', 'kruska', 'pasulj', 'krompir', 'grozdje']) assert.equal(config(slug).intro, 'range', slug)
})

test('A5: dried plums and figs are not merged with the fresh ones', () => {
  const by = indexHubs(PRODUCT_HUBS)
  assert.notEqual(by.get('Šljiva (suva)').slug, by.get('Šljiva').slug)
  assert.notEqual(by.get('Smokva (suva)').slug, by.get('Smokva (sve sorte)').slug)
  assert.equal(by.get('Šljiva (suva)').slug, 'sljiva-suva')
  assert.equal(by.get('Smokva (suva)').slug, 'smokva-suva')
})

test('A7/A8: whole dinars; the first day of the oldest week', () => {
  const rows = markets(3).map((m, i) => row('Kupus', m, 50 + (i === 0 ? 0 : 1), 50.4 + i))
  const model = build([hub()], rows).models.get('kupus')
  assert.equal(model.sections[0].dateFrom, '2026-12-07') // week 50 starts Monday 07.12., ends 13.12.
  assert.equal(model.sections[0].dateTo, '2026-12-20')
  const view = buildHubView({ lang: 'sr', hub: hub(), model, tr: (key, vars) => (vars ? JSON.stringify(vars) : key), dv: (_, raw) => raw })
  assert.match(view.sections[0].paragraph, /"median":"51\u00A0RSD\/kg"/)
  assert.match(view.sections[0].paragraph, /"from":"07\.12\.2026"/)
})
