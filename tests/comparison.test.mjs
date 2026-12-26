import test from 'node:test'
import assert from 'node:assert/strict'
import { makeSectionOf, pageTargetOf, computeCityComparisons, computeMarketComparisons, computeCurrentSections } from '../src/utils/comparison.js'
import { collapseRows, FRESH_PLACES_SHOWN, buildHubIndexView } from '../src/utils/hubView.js'
import { foldText, matchesSearch, searchTextOf } from '../src/utils/hubSearch.js'
import { hubSummary } from '../src/utils/productHub.js'
import { buildHistorySeries } from '../src/utils/historySeries.js'
import { priceText } from '../src/utils/priceText.js'
import { displayProductName } from '../src/utils/productNames.js'

const WEEK = '51. (14.12.2026-20.12.2026)'
const stips = (proizvod, mesto, price, extra = {}) => ({
  Proizvod: proizvod,
  Mesto: mesto,
  Kategorija: extra.category ?? 'Povrće',
  JedMere: extra.unit ?? 'kg',
  Source: '',
  NedeljaOpis: WEEK,
  Date: '',
  CenaDom: price,
  CenaMin: price,
  CenaMax: price,
  Velicina: extra.velicina ?? '',
  Pakovanje: '',
  Poreklo: extra.poreklo ?? '',
})
const jkp = (proizvod, mesto, min, max) => ({
  Proizvod: proizvod,
  Mesto: mesto,
  Kategorija: 'Povrće',
  JedMere: 'kg',
  Source: 'JKP Beogradske pijace',
  NedeljaOpis: '',
  Date: '2026-12-17',
  CenaDom: null,
  CenaMin: min,
  CenaMax: max,
  Velicina: '',
  Pakovanje: '',
  Poreklo: '',
})
const HUBS = [
  { slug: 'kupus', names: ['Kupus', 'Kupus (sve sorte)'] },
  { slug: 'tovljenici', names: ['Tovljenici'] },
  { slug: 'krompir', names: ['Krompir', 'Krompir (beli)', 'Krompir (crveni)'], variantByName: { 'Krompir (beli)': 'beli', 'Krompir (crveni)': 'crveni' } },
]
const sectionOf = makeSectionOf(HUBS)

test('1a: weight classes are never averaged - Kraljevo: 80-120 kg = 260, over 120 kg = 190, never 225', () => {
  const rows = [
    stips('Tovljenici', 'Kraljevo-stočna pijaca', 260, { velicina: '80-120kg', category: 'Stočarstvo' }),
    stips('Tovljenici', 'Kraljevo-stočna pijaca', 190, { velicina: '>120kg', category: 'Stočarstvo' }),
  ]
  const target = pageTargetOf(sectionOf, rows[0])
  const current = computeCurrentSections(rows, { grad: 'Kraljevo', pijaca: 'Stočna pijaca', sectionOf, target })
  assert.deepEqual(current.map((entry) => [entry.cls.key, entry.price]), [['80-120', 260], ['>120', 190]])
  const cities = computeCityComparisons(rows, { sectionOf, kind: 'livestock', target })
  assert.equal(cities.length, 2)
  assert.deepEqual(cities.map((section) => section.entries.map((entry) => entry.price)), [[260], [190]])
  assert.ok(!cities.some((section) => section.entries.some((entry) => entry.price === 225)))
})

test('1a: a domestic and an imported offer are not averaged: the market is its domestic price', () => {
  const rows = [stips('Kupus', 'A-zelena pijaca', 100), stips('Kupus', 'A-zelena pijaca', 300, { poreklo: 'Uvoz(Grčka)' })]
  const target = pageTargetOf(sectionOf, rows[0])
  const [section] = computeCityComparisons(rows, { sectionOf, kind: 'green', target })
  assert.equal(section.entries[0].price, 100)
})

test('1b: only markets of the same kind are compared (cabbage at Kalenić: Beograd is not the Kvantaš)', () => {
  const rows = [
    jkp('Kupus', 'Kalenić-Beograd-zelena pijaca', 70, 150),
    stips('Kupus', 'Beograd-kvantaška pijaca', 70),
    stips('Kupus', 'Novi Sad-zelena pijaca', 100),
  ]
  const target = pageTargetOf(sectionOf, rows[0])
  const [section] = computeCityComparisons(rows, { sectionOf, kind: 'green', target })
  const byCity = Object.fromEntries(section.entries.map((entry) => [entry.grad, entry.price]))
  assert.deepEqual(byCity, { 'Novi Sad': 100, Beograd: 110 })
})

test('1c: a city with several markets of the type is the median of them, with their count; JKP joins the STIPS rows', () => {
  const rows = [
    jkp('Kupus', 'Kalenić-Beograd-zelena pijaca', 70, 150),
    jkp('Kupus (sve sorte)', 'Zemun-Beograd-zelena pijaca', 110, 120),
    stips('Kupus (sve sorte)', 'Skadarlija-Beograd-zelena pijaca', 90),
    stips('Kupus (sve sorte)', 'Novi Sad-zelena pijaca', 100),
  ]
  const target = pageTargetOf(sectionOf, rows[0])
  const [section] = computeCityComparisons(rows, { sectionOf, kind: 'green', target })
  const beograd = section.entries.find((entry) => entry.grad === 'Beograd')
  assert.equal(beograd.markets, 3)
  assert.equal(beograd.median, true)
  assert.equal(beograd.price, 110)
  assert.equal(section.entries.find((entry) => entry.grad === 'Novi Sad').median, false)
})

test('1c: only the same variety is compared (white potatoes are not red potatoes)', () => {
  const rows = [stips('Krompir (beli)', 'A-zelena pijaca', 50), stips('Krompir (crveni)', 'B-zelena pijaca', 90)]
  const target = pageTargetOf(sectionOf, rows[0])
  const sections = computeCityComparisons(rows, { sectionOf, kind: 'green', target })
  assert.deepEqual(sections.flatMap((section) => section.entries.map((entry) => entry.grad)), ['A'])
})

test('1d: the markets of a city list the Kvantaš as wholesale and only markets of the page kind lead', () => {
  const rows = [
    stips('Kupus', 'Kalenić-Beograd-zelena pijaca', 110),
    stips('Kupus', 'Zemun-Beograd-zelena pijaca', 115),
    stips('Kupus', 'Beograd-kvantaška pijaca', 70),
  ]
  const target = pageTargetOf(sectionOf, rows[0])
  const [section] = computeMarketComparisons(rows, { grad: 'Beograd', sectionOf, target, kind: 'green' })
  const wholesale = section.entries.find((entry) => entry.pijaca === 'Kvantaška pijaca')
  assert.equal(wholesale.kind, 'wholesale')
  assert.equal(wholesale.lead, false)
  assert.deepEqual(section.entries.filter((entry) => entry.lead).map((entry) => entry.pijaca), ['Kalenić', 'Zemun'])
})

test('1e: one JKP price (min = max) is not a midpoint; a real range is', () => {
  const single = [jkp('Kupus', 'Palilula-Beograd-zelena pijaca', 150, 150)]
  const range = [jkp('Kupus', 'Kalenić-Beograd-zelena pijaca', 70, 150)]
  const target = pageTargetOf(sectionOf, single[0])
  const city = (rows) => computeCityComparisons(rows, { sectionOf, kind: 'green', target })[0].entries[0]
  assert.equal(city(single).midpoint, false)
  assert.equal(city(range).midpoint, true)
  const market = computeMarketComparisons(single, { grad: 'Beograd', sectionOf, target, kind: 'green' })[0].entries[0]
  assert.equal(market.midpoint, false)
})

test('2d: prices are written "60\u00A0RSD/kg", never ".00", decimals only when the source has them', () => {
  const t = (key, vars) => (key === 'productCard.priceUnit' ? `RSD/${vars.unit}` : key === 'productCard.priceNoUnit' ? 'RSD' : key)
  t.lng = 'sr'
  assert.equal(priceText(t, 60, 'kg'), '60\u00A0RSD/kg')
  assert.equal(priceText(t, 60.0, 'kg'), '60\u00A0RSD/kg')
  assert.equal(priceText(t, 203.5, 'kg'), '203.50\u00A0RSD/kg')
  assert.equal(priceText(t, 60, ''), '60\u00A0RSD')
})

test('the history chart draws one line per weight class and never averages classes', () => {
  const rows = [
    stips('Tovljenici', 'Kraljevo-stočna pijaca', 260, { velicina: '80-120kg', category: 'Stočarstvo' }),
    stips('Tovljenici', 'Kraljevo-stočna pijaca', 190, { velicina: '>120kg', category: 'Stočarstvo' }),
  ]
  const { series, history } = buildHistorySeries(rows, 'Kraljevo', 'Stočna pijaca')
  assert.equal(series.length, 2)
  assert.deepEqual(series.map((entry) => entry.cls.key).sort(), ['80-120', '>120'])
  const values = history.flatMap((point) => series.map((entry) => point[entry.key]))
  assert.deepEqual(values.sort(), [190, 260])
})

test('2g: "sve sotre" is shown as "sve sorte" (the raw name stays)', () => {
  assert.equal(displayProductName('sr', 'Grašak (sve sotre bez mahune)'), 'Grašak (sve sorte bez mahune)')
  assert.equal(displayProductName('sr', 'Kupus'), 'Kupus')
})

test('3c: the search works without diacritics and by synonyms', () => {
  const lesnik = { sr: 'Lešnik', en: 'Hazelnut' }
  const tov = { sr: 'Tovljenici', en: 'Fattening pigs', synonyms: { sr: ['svinje'], en: ['pigs', 'hogs'] } }
  assert.equal(foldText('Đurđevak ŠŽČĆ'), 'djurdjevak szcc')
  assert.ok(matchesSearch(searchTextOf(lesnik, 'sr'), 'lesnik'))
  assert.ok(matchesSearch(searchTextOf(lesnik, 'sr'), 'LEŠNIK'))
  assert.ok(matchesSearch(searchTextOf(tov, 'sr'), 'svinje'))
  assert.ok(matchesSearch(searchTextOf(tov, 'en'), 'hogs'))
  assert.ok(!matchesSearch(searchTextOf(lesnik, 'sr'), 'svinje'))
  assert.ok(matchesSearch(searchTextOf(lesnik, 'sr'), ''))
})

test('3c: the index shows the median of a product, the range of several, nothing for a stale one', () => {
  const tr = (key, vars) => `${key}|${JSON.stringify(vars ?? {})}`
  const hubs = [
    { slug: 'a', slugEn: 'a', sr: 'A', en: 'A', category: 'vegetables', names: ['A'], summary: { unit: 'kg', min: 80, max: 80 } },
    { slug: 'b', slugEn: 'b', sr: 'B', en: 'B', category: 'vegetables', names: ['B'], summary: { unit: 'kg', min: 60, max: 90 } },
    { slug: 'c', slugEn: 'c', sr: 'C', en: 'C', category: 'vegetables', names: ['C'], summary: null },
  ]
  const links = buildHubIndexView({ lang: 'sr', hubs, tr }).groups[0].links
  assert.match(links[0].median, /indexMedian\|/)
  assert.match(links[0].median, /80\u00A0RSD\/kg/)
  assert.match(links[1].median, /indexMedianRange/)
  assert.match(links[1].median, /60\u2060–\u206090\u00A0RSD\/kg/)
  assert.equal(links[2].median, '')
  assert.equal(hubSummary({ state: 'stale', sections: [], introKeys: [] }), null)
})

test('3a: collapsing keeps every row: the first 10 fresh places open, the rest behind buttons', () => {
  const rows = []
  for (let i = 0; i < 15; i += 1) {
    rows.push({ stale: false, ref: { mesto: `M${i}`, source: 'STIPS' } })
    if (i === 2) rows.push({ stale: false, ref: { mesto: `M${i}`, source: 'STIPS' } }) // an extra row of the same place
  }
  for (let i = 0; i < 4; i += 1) rows.push({ stale: true, ref: { mesto: `O${i}`, source: 'STIPS' } })
  const result = collapseRows(rows)
  assert.equal(result.items.length, rows.length)
  assert.deepEqual(result.items.map((item) => item.row), rows)
  assert.equal(result.freshPlaces, 15)
  assert.equal(result.olderPlaces, 4)
  const levels = result.items.map((item) => item.level)
  assert.equal(levels.filter((level) => level === 0).length, FRESH_PLACES_SHOWN + 1)
  assert.equal(levels.filter((level) => level === 'more').length, 5)
  assert.equal(levels.filter((level) => level === 'older').length, 4)
  // a short table shows everything and has no buttons
  assert.equal(collapseRows(rows.slice(0, 5)).collapsible, false)
})
