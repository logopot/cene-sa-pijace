import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeMarketOffers, weightClassOf, pickRow } from '../src/utils/offers.js'
import { buildHistorySeries } from '../src/utils/historySeries.js'
import { computeCurrentSections, computeCityComparisons, computeMarketComparisons, makeSectionOf } from '../src/utils/comparison.js'

const row = (extra) => ({
  Proizvod: 'Beli sir (masni)', Mesto: 'Pirot-zelena pijaca', Kategorija: 'Mlečni proizvodi', JedMere: 'kg', Source: '', NedeljaOpis: '1. (04.05.2026-10.05.2026)',
  Date: '', Velicina: '', Pakovanje: '', Poreklo: 'Domaće', Komentar: '', Rasa: '', CenaMin: null, CenaMax: null, CenaDom: null, ...extra,
})
const price = (dom, min = dom, max = dom) => ({ CenaDom: dom, CenaMin: min, CenaMax: max })

// a deterministic shuffle (mulberry32)
function shuffled(items, seed) {
  const out = [...items]
  let a = seed
  const next = () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const ROWS = [
  row(price(1200, 1200, 1300)),
  row(price(800)),
  row(price(800, 700, 900)), // same most common price: the lowest minimum decides
  row({ ...price(500), Poreklo: 'Uvoz(Grčka)' }),
  row({ ...price(900), NedeljaOpis: '2. (11.05.2026-17.05.2026)' }),
  row({ ...price(950), NedeljaOpis: '2. (11.05.2026-17.05.2026)', Pakovanje: 'posebno' }),
  row({ ...price(400), Proizvod: 'Telad', Kategorija: 'Meso', Mesto: 'Sombor-stočna pijaca', Velicina: '80-160kg', Komentar: 'muška telad' }),
  row({ ...price(350), Proizvod: 'Telad', Kategorija: 'Meso', Mesto: 'Sombor-stočna pijaca', Velicina: '80-160kg', Komentar: 'ženska telad' }),
  row({ ...price(400), Proizvod: 'Bikovi', Kategorija: 'Meso', Mesto: 'Sombor-stočna pijaca', Velicina: '>500kg', Rasa: 'HF' }),
  row({ ...price(430), Proizvod: 'Bikovi', Kategorija: 'Meso', Mesto: 'Sombor-stočna pijaca', Velicina: '>500kg', Rasa: 'SM' }),
]

test('A4: of several prices STIPS does not tell apart, the lowest most common price, then min, then max', () => {
  const picked = pickRow(ROWS.slice(0, 3))
  assert.equal(picked.CenaDom, 800)
  assert.equal(picked.CenaMin, 700)
  const summary = summarizeMarketOffers(ROWS.slice(0, 3))
  assert.equal(summary.price, 800)
  assert.deepEqual(summary.multiple, [800, 1200])
})

test('A2: goods comments and the breed make separate classes; free text does not', () => {
  assert.notEqual(weightClassOf(ROWS[6]).key, weightClassOf(ROWS[7]).key)
  assert.equal(weightClassOf(ROWS[8]).sr, 'preko 500 kg, HF (holštajn-frizijska)')
  assert.equal(weightClassOf(ROWS[9]).sr, 'preko 500 kg, SM (simentalska)')
  assert.equal(weightClassOf(row({ Komentar: 'PINK' })), null)
  assert.equal(weightClassOf(row({ Komentar: 'albanija' })), null)
  assert.equal(weightClassOf(row({ Rasa: 'sve rase' })), null)
  assert.equal(weightClassOf(row({ Velicina: '>500kg' })).key, '>500')
  // without the Rasa column the old key is unchanged
  const { Rasa, ...without } = ROWS[8]
  void Rasa
  assert.equal(weightClassOf(without).key, '>500')
})

test('A5: a shuffled order of the source rows gives exactly the same result', () => {
  const sectionOf = makeSectionOf([])
  const results = (rows) => {
    const sheep = rows.filter((entry) => entry.Mesto === 'Pirot-zelena pijaca')
    return JSON.stringify({
      offers: summarizeMarketOffers(sheep.filter((entry) => entry.NedeljaOpis.startsWith('1.'))).price,
      history: buildHistorySeries(rows, 'Pirot', 'zelena pijaca'),
      livestock: buildHistorySeries(rows.filter((entry) => entry.Mesto.startsWith('Sombor')), 'Sombor', 'stočna pijaca'),
      sections: computeCurrentSections(rows, { grad: 'Pirot', pijaca: 'zelena pijaca', sectionOf, target: { group: 'Beli sir (masni)', variant: '_' }, reference: null }),
      cities: computeCityComparisons(rows, { sectionOf, kind: 'green', target: { group: 'Beli sir (masni)', variant: '_' } }),
      markets: computeMarketComparisons(rows, { grad: 'Pirot', sectionOf, target: { group: 'Beli sir (masni)', variant: '_' }, kind: 'green', reference: null }),
    })
  }
  const base = results(ROWS)
  for (let seed = 1; seed <= 40; seed++) assert.equal(results(shuffled(ROWS, seed)), base, `seed ${seed}`)
})
