import test from 'node:test'
import assert from 'node:assert/strict'
import { marketGroupCopy, manifestEntryCopy, TITLE_MAX, DESCRIPTION_MAX } from '../src/utils/seoCopy.js'
import { marketGroupFacts, marketGroupOf } from '../src/utils/seoFacts.js'
import { computeReference } from '../src/data/freshness.js'

// STIPS-style records of one market, all in the week 14.12.-20.12.2026.
const WEEK = '51. (14.12.2026-20.12.2026)'
const OLD_WEEK = '40. (28.09.2026-04.10.2026)'
const row = (mesto, proizvod, kategorija, min, max, { week = WEEK, unit = 'kg' } = {}) => ({
  Proizvod: proizvod,
  Mesto: mesto,
  Kategorija: kategorija,
  JedMere: unit,
  NedeljaOpis: week,
  Date: '',
  Source: '',
  CenaMin: min,
  CenaMax: max,
  CenaDom: Math.round((min + max) / 2),
})
const display = (raw) => raw
const unitLabel = (raw) => raw

function facts(kind, rows, lang = 'sr') {
  return marketGroupFacts({ kind, rows, reference: computeReference(rows), lang, displayName: display, unitLabel })
}

const leskovac = [
  row('Leskovac-stočna pijaca', 'Tovljenici', 'Meso', 230, 250),
  row('Leskovac-stočna pijaca', 'Prasad', 'Meso', 350, 450),
  row('Leskovac-stočna pijaca', 'Jagnjad', 'Meso', 500, 550),
  row('Leskovac-stočna pijaca', 'Ovca', 'Meso', 180, 200),
]

test('market groups: only the generic livestock and green markets', () => {
  assert.equal(marketGroupOf('Stočna pijaca'), 'livestock')
  assert.equal(marketGroupOf('Zelena pijaca'), 'green')
  for (const other of ['Kvantaška pijaca', 'Kalenić', 'Zemun', 'Skadarlija', 'Maloprodaja']) assert.equal(marketGroupOf(other), '')
})

test('livestock market: the title of the example, only animals it really has', () => {
  const f = facts('livestock', leskovac)
  assert.deepEqual(f.animals, ['pig', 'piglet', 'lamb', 'sheep'])
  const copy = marketGroupCopy({ lang: 'sr', kind: 'livestock', market: 'Stočna pijaca', city: 'Leskovac', ...f, hasVegetables: false })
  assert.equal(copy.title, 'Stočna pijaca Leskovac – cene svinja, prasadi, jagnjadi')
  assert.equal(copy.description, 'Stočna pijaca Leskovac: tovljenici 230–250, prasad 350–450, jagnjad 500–550 RSD/kg. Izvor: STIPS, 14.12. – 20.12.2026.')
})

test('"svinja" only when there are Tovljenici or Krmače; an animal without a fresh price is left out', () => {
  const noPigs = [row('X-stočna pijaca', 'Jagnjad', 'Meso', 500, 550), row('X-stočna pijaca', 'Telad', 'Meso', 700, 800)]
  assert.deepEqual(facts('livestock', noPigs).animals, ['lamb', 'calf'])
  const sows = [row('X-stočna pijaca', 'Krmače za klanje', 'Meso', 150, 180), row('X-stočna pijaca', 'Prasad', 'Meso', 300, 350)]
  assert.deepEqual(facts('livestock', sows).animals, ['pig', 'piglet'])
  // Prasad (piglets) alone is not "svinja"
  assert.deepEqual(facts('livestock', [row('X-stočna pijaca', 'Prasad', 'Meso', 300, 350)]).animals, ['piglet'])
  // an old record next to fresh ones does not count
  const withOld = [...leskovac, row('Leskovac-stočna pijaca', 'Telad', 'Meso', 700, 800, { week: OLD_WEEK })]
  assert.equal(facts('livestock', withOld).animals.includes('calf'), false)
})

test('a title never holds more than three animals and fits the limit', () => {
  const many = ['Tovljenici', 'Prasad', 'Jagnjad', 'Ovca', 'Telad', 'Koze'].map((name) => row('Niš-stočna pijaca', name, 'Meso', 100, 200))
  const copy = marketGroupCopy({ lang: 'sr', kind: 'livestock', market: 'Stočna pijaca', city: 'Niš', ...facts('livestock', many) })
  assert.equal(copy.title, 'Stočna pijaca Niš – cene svinja, prasadi, jagnjadi')
  assert.ok(copy.description.length <= DESCRIPTION_MAX)
  // a long city name: the last animal is dropped, never the city, never over the limit
  const long = marketGroupCopy({ lang: 'sr', kind: 'livestock', market: 'Stočna pijaca', city: 'Sremska Mitrovica', ...facts('livestock', many) })
  assert.equal(long.title, 'Stočna pijaca Sremska Mitrovica – cene svinja, prasadi')
  assert.ok(long.title.length <= TITLE_MAX, long.title)
})

test('Tovljenici are pigs in English too, never "cattle"', () => {
  const copy = marketGroupCopy({ lang: 'en', kind: 'livestock', market: 'Livestock Market', city: 'Leskovac', ...facts('livestock', leskovac, 'en') })
  assert.equal(copy.title, 'Livestock Market Leskovac – Prices of Pigs, Piglets, Lambs')
  assert.match(copy.description, /^Livestock Market Leskovac: fattening pigs 230–250, piglets 350–450/)
  assert.doesNotMatch(copy.description, /cattle/)
  assert.match(copy.description, /Source: STIPS, 14\.12\. – 20\.12\.2026\.$/)
})

test('green market: both categories -> "cene voća i povrća"; one -> that one; none -> the old title', () => {
  const green = (rows) => marketGroupCopy({ lang: 'sr', kind: 'green', market: 'Zelena pijaca', city: 'Pančevo', ...facts('green', rows) })
  const veg = row('Pančevo-zelena pijaca', 'Krompir (beli)', 'Povrće', 130, 150)
  const veg2 = row('Pančevo-zelena pijaca', 'Kupus (sve sorte)', 'Povrće', 60, 70)
  const fruit = row('Pančevo-zelena pijaca', 'Jabuka (ostale)', 'Voće', 120, 150)
  const eggs = row('Pančevo-zelena pijaca', 'Jaja (M)', 'Jaja i živinsko meso', 20, 25, { unit: 'komad' })
  assert.equal(green([veg, veg2, fruit]).title, 'Zelena pijaca Pančevo – cene voća i povrća')
  assert.equal(green([veg, veg2]).title, 'Zelena pijaca Pančevo – cene povrća')
  assert.equal(green([fruit, eggs]).title, 'Zelena pijaca Pančevo – cene voća')
  assert.equal(green([eggs]).title, 'Zelena pijaca (Pančevo) - Pregled aktuelnih cena')
  assert.equal(
    green([veg, veg2, fruit]).description,
    'Zelena pijaca Pančevo: krompir 130–150, kupus 60–70, jabuka 120–150 RSD/kg. Izvor: STIPS, 14.12. – 20.12.2026.',
  )
})

test('prices in different units each keep their own unit', () => {
  const rows = [row('S-zelena pijaca', 'Jaja (M)', 'Jaja i živinsko meso', 23, 25, { unit: 'komad' }), row('S-zelena pijaca', 'Kajmak', 'Mlečni proizvodi', 1200, 1300)]
  const copy = marketGroupCopy({ lang: 'sr', kind: 'green', market: 'Zelena pijaca', city: 'Subotica', ...facts('green', rows) })
  assert.match(copy.description, /jaja 23–25 RSD\/komad, kajmak 1200–1300 RSD\/kg/)
})

test('a stale market: no "aktuelnih" in the title, no ranges, the stale description', () => {
  const sr = marketGroupCopy({ lang: 'sr', kind: 'livestock', market: 'Stočna pijaca', city: 'Loznica', stale: true, lastReport: '03.05.2026' })
  assert.equal(sr.title, 'Stočna pijaca (Loznica) - Pregled cena')
  assert.doesNotMatch(sr.title, /aktuel/i)
  assert.equal(sr.description, 'Stočna pijaca, Loznica: Nema aktuelnih podataka. Poslednja prijava: 03.05.2026.')
  const en = marketGroupCopy({ lang: 'en', kind: 'green', market: 'Green Market', city: 'Čačak', stale: true, lastReport: '25.10.2026' })
  assert.equal(en.title, 'Green Market (Čačak) - Price Overview')
  assert.doesNotMatch(en.title, /current/i)
})

test('facts of a market with nothing fresh are null', () => {
  const stale = [row('Čačak-zelena pijaca', 'Kupus', 'Povrće', 60, 70, { week: OLD_WEEK })]
  assert.equal(marketGroupFacts({ kind: 'green', rows: stale, reference: { jkp: null, stipsWeek: '2026-12-14' }, lang: 'sr', displayName: display, unitLabel }), null)
})

test('the manifest entry gives the same copy as the builder (edge = build = browser)', () => {
  const f = facts('livestock', leskovac)
  const direct = marketGroupCopy({ lang: 'sr', kind: 'livestock', market: 'Stočna pijaca', city: 'Leskovac', ...f })
  const viaEntry = manifestEntryCopy({
    type: 'market',
    lang: 'sr',
    market: 'Stočna pijaca',
    city: 'Leskovac',
    kd: 'livestock',
    an: f.animals,
    rg: f.ranges.map(({ name, min, max, unit }) => [name, min, max, unit]),
    sr: f.source,
    dt: f.date,
  })
  assert.deepEqual(viaEntry, direct)
})

test('titles and descriptions are unique across markets', () => {
  const cities = ['Leskovac', 'Kragujevac', 'Vranje', 'Sombor']
  const copies = cities.map((city) =>
    marketGroupCopy({ lang: 'sr', kind: 'livestock', market: 'Stočna pijaca', city, ...facts('livestock', leskovac) }),
  )
  assert.equal(new Set(copies.map((c) => c.title)).size, cities.length)
  assert.equal(new Set(copies.map((c) => c.description)).size, cities.length)
})
