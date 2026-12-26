import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PRODUCT_HUBS } from '../src/data/productHubs.js'
import { buildHubModels } from '../src/utils/productHub.js'
import { computeReference } from '../src/data/freshness.js'
import { hubCopy, hubHeading, hubLinkLabel, titleCase } from '../src/utils/seoCopy.js'
import { buildHubView, hubFactsOf, hubName } from '../src/utils/hubView.js'
import { hubShortLabel } from '../src/utils/homeHubLinks.js'
import { indexRawRows, verifyHubView } from '../scripts/lib/hubs.mjs'

const locale = (lang) => JSON.parse(readFileSync(new URL(`../public/locales/${lang}/translation.json`, import.meta.url), 'utf8'))
const LOCALES = { sr: locale('sr'), en: locale('en') }
const lookup = (lang, key) => key.split('.').reduce((node, part) => node?.[part], LOCALES[lang])
const trFor = (lang) => (key, vars = {}) => String(lookup(lang, key) ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => String(vars[name]))
const dv = (_field, raw) => raw

const W = { 51: '51. (14.12.2026-20.12.2026)' }
const row = (proizvod, mesto, price, { min = price, max = price, dom = price, category = 'Meso', velicina = '', poreklo = '', pakovanje = '', source = '', unit = 'kg' } = {}) => ({
  Proizvod: proizvod, Mesto: mesto, Kategorija: category, JedMere: unit, Source: source, NedeljaOpis: W[51], Date: '',
  CenaDom: dom, CenaMin: min, CenaMax: max, Trend: '-', Velicina: velicina, Pakovanje: pakovanje, Poreklo: poreklo,
})
const place = (n, type) => `Grad${n}-${type}`
function build(hubs, rows) {
  const reference = computeReference(rows)
  return { reference, ...buildHubModels({ hubs, latest: rows, all: rows, reference }) }
}
const pig = (hubs = PRODUCT_HUBS) => hubs.find((entry) => entry.slug === 'tovljenici')
const strings = (node) => (typeof node === 'string' ? [node] : node && typeof node === 'object' ? Object.values(node).flatMap(strings) : [])
const everyText = (lang, hub, model) => {
  const view = buildHubView({ lang, hub, model, tr: trFor(lang), dv })
  const facts = hubFactsOf({ lang, hub, model })
  const copy = hubCopy(lang, { name: hubName(lang, hub), gen: lang === 'sr' ? hub.gen : undefined, ...facts, unit: 'kg' })
  return { view, copy, text: JSON.stringify([view, copy, hubHeading(lang, { name: hubName(lang, hub), gen: lang === 'sr' ? hub.gen : undefined }), hubLinkLabel(lang, { name: hubName(lang, hub), gen: lang === 'sr' ? hub.gen : undefined }), hubShortLabel(lang, hub)]) }
}

test('1: every group has a genitive, and a group without one reads "Naziv – cena u Srbiji"', () => {
  const zelen = PRODUCT_HUBS.find((entry) => entry.slug === 'zelen-korenje-za-supu')
  assert.equal(zelen.gen, 'zeleni za supu')
  assert.equal(hubHeading('sr', { name: 'Zelen', gen: undefined }), 'Zelen – cena u Srbiji')
  assert.equal(hubLinkLabel('sr', { name: 'Zelen', gen: undefined }), 'Zelen – cena u svim gradovima')
  assert.equal(hubShortLabel('sr', { sr: 'Zelen' }), 'Zelen – cena')
  assert.match(hubCopy('sr', { name: 'Zelen', gen: undefined, mode: 'main', median: 50, min: 40, max: 60, markets: 5, unit: 'kg', sources: ['STIPS'], dateFrom: 'a', dateTo: 'b' }).title, /^Zelen – cena/)
})

test('1: no "undefined", "null" or "NaN" on any /cena or /price page; every English title has a translated name', () => {
  for (const hub of PRODUCT_HUBS) {
    const rows = Array.from({ length: 4 }, (_, i) => hub.names.map((name) => row(name, place(i + 1, 'zelena pijaca'), 100 + i, { category: 'Povrće' }))).flat()
    const { models, hubs } = build([hub], rows)
    if (hubs.length === 0) continue
    for (const lang of ['sr', 'en']) {
      const { text, copy } = everyText(lang, hub, models.get(hub.slug))
      const bad = strings(JSON.parse(text)).filter((value) => /(undefined|null|NaN)/.test(value))
      assert.deepEqual(bad.slice(0, 2), [], `${lang}/${hub.slug}`)
      assert.ok(copy.title.length <= 60, `${lang}/${hub.slug} title length`)
    }
    assert.ok(hub.en && hub.en.trim(), `${hub.slug}: English name`)
    assert.ok(hub.en.toLowerCase() !== hub.sr.toLowerCase() || hub.slug === 'banana', `${hub.slug}: English name is not translated`)
  }
})

test('5: English titles are in title case', () => {
  assert.equal(titleCase('Fattening pigs'), 'Fattening Pigs')
  assert.equal(titleCase('Beans (dry)'), 'Beans (Dry)')
  const title = hubCopy('en', { name: 'Fattening pigs', mode: 'main', median: 1, min: 1, max: 1, markets: 1, sources: [], unit: 'kg' }).title
  assert.equal(title, 'Fattening Pigs Prices at Markets in Serbia')
})

const pigRows = () => {
  const out = []
  for (let i = 1; i <= 4; i += 1) {
    for (const [velicina, stock, buying] of [['80-120kg', 240 + i, 210 + i], ['>120kg', 200 + i, 180 + i]]) {
      out.push(row('Tovljenici', place(i, 'stočna pijaca'), stock, { velicina }))
      out.push(row('Tovljenici', place(i, 'otkupna mesta - klanice'), buying, { velicina }))
    }
  }
  return out
}

test('4: Tovljenici - per class the livestock markets and the purchasing points apart, with their number of markets', () => {
  const { models } = build(PRODUCT_HUBS, pigRows())
  const model = models.get('tovljenici')
  assert.equal(model.mode, 'classes')
  for (const section of model.sections) {
    assert.deepEqual(section.kinds.map((entry) => entry.kind), ['livestock', 'procurement'])
    assert.ok(section.kinds.every((entry) => entry.markets === 4))
  }
  const { view, copy } = everyText('sr', pig(), model)
  // 3: a small table of medians - rows the types of market, columns the weight classes
  assert.equal(view.intro, '')
  assert.equal(view.introTitle, 'Tovljenici: medijana po težinskim klasama')
  assert.deepEqual(view.introTable.headers, ['Tip mesta', '80–120 kg', 'preko 120 kg'])
  assert.deepEqual(view.introTable.rows, [
    { label: 'Stočne pijace', cells: ['243\u00A0RSD/kg', '203\u00A0RSD/kg'] },
    { label: 'Otkupna mesta', cells: ['213\u00A0RSD/kg', '183\u00A0RSD/kg'] },
  ])
  assert.match(view.introFooter, /^Broj mesta: stočne pijace 4, otkupna mesta 4. Podaci od .* Izvor: STIPS.$/)
  assert.match(copy.description, /^Tovljenici, stočne pijace: 80–120 kg 243, preko 120 kg 203/)
  for (const section of view.sections) assert.match(section.paragraph, /Stočne pijace: medijana 24\d\u00A0RSD\/kg|Stočne pijace: medijana 20\d\u00A0RSD\/kg/)
})

test('6c/6d: "najčešća cena" is only the published CenaDom; our figure is a median; the method sentence names only the sources used', () => {
  const { models } = build(PRODUCT_HUBS, pigRows())
  for (const lang of ['sr', 'en']) {
    const { text, view } = everyText(lang, pig(), models.get('tovljenici'))
    // besides the column of the published price, only the method sentence about STIPS says "most common"
    assert.doesNotMatch(text.replace(new RegExp(trFor(lang)('productHub.table.price'), 'g'), '').replace(view.method, ''), lang === 'sr' ? /najčešć/i : /typical price|typical prices|most common/i)
    assert.equal(view.method, lang === 'sr' ? 'Medijanu računa Cene sa pijace na osnovu najčešćih cena koje objavljuje STIPS.' : 'The median is calculated by Cene sa pijace from the most common prices published by STIPS.')
  }
  const both = [...pigRows(), ...Array.from({ length: 4 }, (_, i) => row('Kupus', place(i + 1, 'zelena pijaca'), 50 + i, { category: 'Povrće', source: 'JKP Beogradske pijace' })), ...Array.from({ length: 4 }, (_, i) => row('Kupus', place(i + 5, 'zelena pijaca'), 60 + i, { category: 'Povrće' }))]
  const cabbage = PRODUCT_HUBS.find((entry) => entry.slug === 'kupus')
  const { models: other } = build(PRODUCT_HUBS, both)
  assert.equal(buildHubView({ lang: 'sr', hub: cabbage, model: other.get('kupus'), tr: trFor('sr'), dv }).method, 'Medijanu računa Cene sa pijace na osnovu najčešćih cena koje objavljuje STIPS i sredine raspona koji objavljuje JKP Beogradske pijace.')
})

test('6b/6e/6f: table rows are the published rows - unrounded, suspicious ones kept and marked, original names shown', () => {
  const rows = [
    ...Array.from({ length: 5 }, (_, i) => row('Kupus', place(i + 1, 'zelena pijaca'), 50, { category: 'Povrće', min: 45.5, max: 55.25, dom: 50.125 })),
    row('Kupus (sve sorte)', place(6, 'zelena pijaca'), 52, { category: 'Povrće', min: 50, max: 54, dom: null }),
    row('Kupus', place(7, 'zelena pijaca'), 5000, { category: 'Povrće' }), // a typing error
  ]
  const { models, reference } = build(PRODUCT_HUBS, rows)
  const model = models.get('kupus')
  const view = buildHubView({ lang: 'sr', hub: PRODUCT_HUBS.find((entry) => entry.slug === 'kupus'), model, tr: trFor('sr'), dv })
  const table = view.sections[0].table
  const col = (name) => table.keys.indexOf(name)
  assert.ok(col('name') >= 0, 'a section made of several names shows each row\'s own name')
  const first = table.rows[0].cells
  assert.deepEqual([first[col('price')], first[col('min')], first[col('max')]], ['50.125', '45.50', '55.25'], 'exactly as published')
  const noMode = table.rows.find((entry) => entry.cells[col('name')] === 'Kupus (sve sorte)')
  assert.equal(noMode.cells[col('price')], '-', 'a missing CenaDom stays missing, it is not computed')
  assert.equal(noMode.cells[col('min')], '50')
  const flagged = table.rows.filter((entry) => entry.cells[col('price')] === '5000')
  assert.equal(flagged.length, 1)
  assert.equal(flagged[0].cells[col('note')], 'nije uračunato u medijanu')
  assert.ok(model.excluded >= 1 && model.sections[0].overall.median < 100)
  const verdict = verifyHubView({ view, slug: 'kupus', lang: 'sr', index: indexRawRows(rows), reference, tr: trFor('sr'), dv })
  assert.equal(verdict.checked, table.rows.length)
  assert.deepEqual(verdict.problems, [])
})

test('6g: every table row is compared with the source row; a changed price, name or class is found', () => {
  const rows = pigRows()
  const { models, reference } = build(PRODUCT_HUBS, rows)
  for (const lang of ['sr', 'en']) {
    const view = buildHubView({ lang, hub: pig(), model: JSON.parse(JSON.stringify(models.get('tovljenici'))), tr: trFor(lang), dv })
    const index = indexRawRows(rows)
    const ok = verifyHubView({ view, slug: 'tovljenici', lang, index, reference, tr: trFor(lang), dv })
    assert.equal(ok.checked, rows.length)
    assert.deepEqual(ok.problems, [])
    // the shown price changed
    const tampered = structuredClone(view)
    const at = tampered.sections[0].table.keys.indexOf('price')
    tampered.sections[0].table.rows[0].cells[at] = '241.5'
    assert.equal(verifyHubView({ view: tampered, slug: 'tovljenici', lang, index, reference, tr: trFor(lang), dv }).problems.length, 1)
    // the sheet's row has another price than the page carries
    const other = rows.map((entry, i) => (i === 0 ? { ...entry, CenaMax: 999 } : entry))
    assert.ok(verifyHubView({ view, slug: 'tovljenici', lang, index: indexRawRows(other), reference, tr: trFor(lang), dv }).problems.length >= 1)
    // a row of the wrong class
    const wrongClass = structuredClone(view)
    wrongClass.sections[0].classKey = '>120'
    assert.ok(verifyHubView({ view: wrongClass, slug: 'tovljenici', lang, index, reference, tr: trFor(lang), dv }).problems.length > 0)
  }
})

test('2: the table markup is one table with a labelled cell per column (the phone layout is CSS only)', () => {
  const css = readFileSync(new URL('../src/pages/ProductHub/ProductHub.styled.js', import.meta.url), 'utf8')
  assert.match(css, /@media \(max-width: 600px\)/)
  const page = readFileSync(new URL('../src/pages/ProductHub/ProductHub.jsx', import.meta.url), 'utf8')
  assert.match(page, /data-label=/)
  assert.equal((page.match(/<Table[ >]/g) ?? []).length, 1, 'no second, mobile-only table')
})

test('units: every price carries the row\'s own unit, min and max only "RSD", an empty price nothing', () => {
  const rows = [
    ...Array.from({ length: 4 }, (_, i) => row('Jaja (L)', place(i + 1, 'zelena pijaca'), 24, { category: 'Jaja', unit: 'komad' })),
    row('Jaja (L)', place(5, 'zelena pijaca'), 0, { category: 'Jaja', unit: 'komad', min: 20, max: 26, dom: null }),
  ]
  const { models, reference } = build(PRODUCT_HUBS, rows)
  const hub = PRODUCT_HUBS.find((entry) => entry.slug === 'jaja')
  for (const lang of ['sr', 'en']) {
    const view = buildHubView({ lang, hub, model: models.get('jaja'), tr: trFor(lang), dv: (field, raw) => (field === 'jedMere' && lang === 'en' ? { komad: 'piece' }[raw] ?? raw : raw) })
    const [table] = view.sections.map((section) => section.table)
    const unit = lang === 'en' ? 'piece' : 'komad'
    const full = table.rows.find((entry) => entry.cells[table.keys.indexOf('price')] === '24')
    assert.deepEqual(full.units, { price: `RSD/${unit}`, min: 'RSD', max: 'RSD' })
    const noPrice = table.rows.find((entry) => entry.cells[table.keys.indexOf('price')] === '-')
    assert.deepEqual(noPrice.units, { price: '', min: 'RSD', max: 'RSD' })
    void reference
  }
})

test('2: a cell that only repeats the market name is marked, so a phone leaves it out', () => {
  const rows = Array.from({ length: 4 }, (_, i) => row('Kupus', place(i + 1, 'zelena pijaca'), 50, { category: 'Povrće' }))
  const { models } = build(PRODUCT_HUBS, rows)
  const view = buildHubView({ lang: 'sr', hub: PRODUCT_HUBS.find((entry) => entry.slug === 'kupus'), model: models.get('kupus'), tr: trFor('sr'), dv })
  assert.deepEqual(view.sections[0].table.rows[0].dups, ['kind'])
  const css = readFileSync(new URL('../src/pages/ProductHub/ProductHub.styled.js', import.meta.url), 'utf8')
  assert.match(css, /td\[data-dup\]/)
})

test('2: "Otkup" next to "Otkupna mesta / Klanice" is a repeat too, "Kvantaš (veleprodaja)" next to "Kvantaška pijaca"', () => {
  const rows = [
    ...Array.from({ length: 4 }, (_, i) => row('Tovljenici', place(i + 1, 'klanica'), 200 + i, { velicina: '80-120kg' })),
    ...Array.from({ length: 4 }, (_, i) => row('Tovljenici', place(i + 5, 'kvantaška pijaca'), 220 + i, { velicina: '80-120kg' })),
  ]
  const { models } = build(PRODUCT_HUBS, rows)
  const view = buildHubView({ lang: 'sr', hub: pig(), model: models.get('tovljenici'), tr: trFor('sr'), dv: (field, raw) => (field === 'pijaca' && /klanic/i.test(raw) ? 'Otkupna mesta / Klanice' : raw) })
  const { table } = view.sections[0]
  const at = table.keys.indexOf('place')
  for (const entry of table.rows) assert.deepEqual(entry.dups, ['kind'], entry.cells[at])
})
