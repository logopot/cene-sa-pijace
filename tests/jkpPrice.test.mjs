import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PRODUCT_HUBS } from '../src/data/productHubs.js'
import { buildHubModels } from '../src/utils/productHub.js'
import { computeReference } from '../src/data/freshness.js'
import { buildHubView, hubFactsOf } from '../src/utils/hubView.js'
import { hubCopy } from '../src/utils/seoCopy.js'
import { publishedRangeText, publishedRangeOf, isJkpRow } from '../src/utils/publishedPrice.js'
import { formatDisplayPrice, getDisplayPrice } from '../src/utils/price.js'
import { renderCard } from '../scripts/lib/snapshot.mjs'
import { indexRawRows, verifyHubView } from '../scripts/lib/hubs.mjs'

const locale = (lang) => JSON.parse(readFileSync(new URL(`../public/locales/${lang}/translation.json`, import.meta.url), 'utf8'))
const LOCALES = { sr: locale('sr'), en: locale('en') }
const trFor = (lang) => (key, vars = {}) => String(key.split('.').reduce((node, part) => node?.[part], LOCALES[lang]) ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => String(vars[name]))
const dv = (_field, raw) => raw

const W = '51. (14.12.2026-20.12.2026)'
const row = (mesto, { min, max, dom, source = '' }) => ({
  Proizvod: 'Pasulj', Mesto: mesto, Kategorija: 'Povrće', JedMere: 'kg', Source: source, NedeljaOpis: W, Date: source ? '2026-12-17' : '',
  CenaMin: min, CenaMax: max, CenaDom: dom, Trend: '-', Velicina: '', Pakovanje: '', Poreklo: '',
})

test('JKP: the published range, or the one price - never the midpoint as "the price"', () => {
  assert.equal(publishedRangeText({ CenaMin: 400, CenaMax: 1000, CenaDom: 700 }), '400–1000')
  assert.equal(publishedRangeText({ CenaMin: 700, CenaMax: 700, CenaDom: 700 }), '700', 'min = max: one price')
  assert.equal(publishedRangeText({ CenaMin: null, CenaMax: null, CenaDom: 650 }), '650')
  assert.equal(publishedRangeText({ CenaMin: null, CenaMax: null, CenaDom: null }), '')
  assert.equal(publishedRangeOf([{ CenaMin: 400, CenaMax: 600 }, { CenaMin: 500, CenaMax: 1000 }]), '400–1000')
  assert.equal(isJkpRow({ Source: 'JKP Beogradske pijace' }), true)
  assert.equal(isJkpRow({ Source: '' }), false)
})

test('cards in the HTML snapshot: JKP shows the range, STIPS keeps its own format, a JKP drop says "by the midpoint"', () => {
  const jkp = row('Kalenić-Beograd-zelena pijaca', { min: 400, max: 1000, dom: 700, source: 'JKP Beogradske pijace' })
  const one = row('Kalenić-Beograd-zelena pijaca', { min: 700, max: 700, dom: 700, source: 'JKP Beogradske pijace' })
  const stips = row('Niš-zelena pijaca', { min: 60, max: 70, dom: 65 })
  assert.match(renderCard(jkp, 'sr', '/x'), /400–1000 RSD[/]kg/)
  assert.match(renderCard(one, 'sr', '/x'), />700 RSD[/]kg</)
  assert.doesNotMatch(renderCard(jkp, 'sr', '/x'), /700 RSD[/]kg|Najčešća/)
  assert.match(renderCard(stips, 'sr', '/x'), /60–70 RSD[/]kg/)
  assert.equal(formatDisplayPrice(getDisplayPrice(stips)), '60–70', 'STIPS format unchanged')
  const drop = renderCard(jkp, 'sr', '/x', { change: -0.12 })
  assert.match(drop, /pad cene −12%[<][/]span>/, "the tag is short, as at STIPS")
  assert.match(drop, /računato po sredini raspona/)
  assert.match(renderCard(jkp, 'en', '/x', { change: -0.12 }), /calculated from the range midpoint/)
  assert.match(drop, /Datum merenja: 17.12.2026./)
  assert.match(drop, /Izvor: JKP Beogradske pijace/)
  assert.doesNotMatch(renderCard(stips, 'sr', '/x', { change: -0.12 }), /sredini raspona/)
})

function build(rows) {
  const reference = computeReference(rows)
  return { reference, ...buildHubModels({ hubs: PRODUCT_HUBS, latest: rows, all: rows, reference }) }
}

test('/cena table: JKP row says its range (or its one price) in the price column, STIPS its most common price', () => {
  const rows = [
    ...['Kalenić', 'Skadarlija', 'Zemun'].map((place, i) => row(`${place}-Beograd-zelena pijaca`, { min: 400 + i * 10, max: 1000, dom: 700 + i * 5, source: 'JKP Beogradske pijace' })),
    row('Zvezdara-Beograd-zelena pijaca', { min: 700, max: 700, dom: 700, source: 'JKP Beogradske pijace' }),
    ...['Niš', 'Pirot', 'Leskovac'].map((city, i) => row(`${city}-zelena pijaca`, { min: 500, max: 600 + i, dom: 550 + i * 0.125 })),
  ]
  const { models, reference } = build(rows)
  const hub = PRODUCT_HUBS.find((entry) => entry.slug === 'pasulj')
  for (const lang of ['sr', 'en']) {
    const view = buildHubView({ lang, hub, model: JSON.parse(JSON.stringify(models.get('pasulj'))), tr: trFor(lang), dv })
    const prices = []
    const jkpRows = []
    for (const section of view.sections) {
      const at = section.table.keys.indexOf('price')
      const src = section.table.keys.indexOf('source')
      for (const entry of section.table.rows) (entry.cells[src] === 'JKP' ? jkpRows : prices).push(entry)
    }
    const cells = (entries, view2) => entries.map((entry) => entry.cells[view2.sections[0].table.keys.indexOf('price')])
    const table = view.sections[0].table
    assert.deepEqual(cells(jkpRows, view).sort(), ['400–1000', '410–1000', '420–1000', '700'])
    assert.ok(cells(prices, view).includes('550.125'), 'STIPS: the published CenaDom, unrounded')
    assert.ok(jkpRows.every((entry) => entry.units.price === 'RSD/kg'))
    assert.equal(verifyHubView({ view, slug: 'pasulj', lang, index: indexRawRows(rows), reference, tr: trFor(lang), dv }).problems.length, 0)
    assert.ok(table.keys.includes('min'))
  }
})

test('the method sentence names what each source publishes', () => {
  const stips = ['Niš', 'Pirot', 'Leskovac'].map((city) => row(`${city}-zelena pijaca`, { min: 500, max: 600, dom: 550 }))
  const jkp = ['Kalenić', 'Skadarlija', 'Zemun'].map((place) => row(`${place}-Beograd-zelena pijaca`, { min: 400, max: 1000, dom: 700, source: 'JKP Beogradske pijace' }))
  const hub = PRODUCT_HUBS.find((entry) => entry.slug === 'pasulj')
  const method = (rows, lang = 'sr') => buildHubView({ lang, hub, model: build(rows).models.get('pasulj'), tr: trFor(lang), dv }).method
  assert.equal(method(stips), 'Medijanu računa Cene sa pijace na osnovu najčešćih cena koje objavljuje STIPS.')
  assert.equal(method(jkp), 'Medijanu računa Cene sa pijace na osnovu sredine raspona koji objavljuje JKP Beogradske pijace.')
  assert.equal(method([...stips, ...jkp]), 'Medijanu računa Cene sa pijace na osnovu najčešćih cena koje objavljuje STIPS i sredine raspona koji objavljuje JKP Beogradske pijace.')
  assert.equal(method(jkp, 'en'), 'The median is calculated by Cene sa pijace from the midpoint of the range published by JKP Beogradske pijace.')
})

test('meta description of a page that uses JKP calls its figure a midpoint', () => {
  const rows = ['Kalenić', 'Skadarlija', 'Zemun'].map((place) => row(`${place}-Beograd-zelena pijaca`, { min: 400, max: 1000, dom: 700, source: 'JKP Beogradske pijace' }))
  const hub = PRODUCT_HUBS.find((entry) => entry.slug === 'pasulj')
  const model = build(rows).models.get('pasulj')
  const facts = hubFactsOf({ lang: 'sr', hub, model })
  assert.deepEqual(facts.sources, ['JKP'])
  assert.match(hubCopy('sr', { name: 'Pasulj', gen: 'pasulja', ...facts, unit: 'kg' }).description, /Izvor: JKP \(sredina raspona\)/)
  assert.match(hubCopy('en', { name: 'Beans', ...facts, unit: 'kg' }).description, /Source: JKP \(range midpoint\)/)
})
