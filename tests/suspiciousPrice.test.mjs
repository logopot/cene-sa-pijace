import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SUSPICIOUS_RATIO,
  MIN_MARKETS,
  median,
  isSuspiciousPrice,
  medianByProduct,
  buildCurrentPriceCheck,
} from '../src/utils/suspiciousPrice.js'
import { analyzeWeeklyDrops, MAX_DROPS_PER_MARKET, MAX_WEEKLY_DROPS } from '../src/utils/weeklyDrops.js'
import { computeReference } from '../src/data/freshness.js'

const W = {
  49: '49. (30.11.2026-06.12.2026)',
  50: '50. (07.12.2026-13.12.2026)',
  51: '51. (14.12.2026-20.12.2026)',
}
const stips = (proizvod, mesto, week, price, { unit = 'kg', category = 'Povrće' } = {}) => ({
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
  Velicina: '',
  Pakovanje: '',
  Poreklo: '',
})

// Six ordinary markets of "Krompir (beli)" around 100 RSD, in weeks 50 and 51.
const MARKETS = ['A', 'B', 'C', 'D', 'E', 'F'].map((name) => `${name}-zelena pijaca`)
function potatoes(mesto, week50, week51) {
  return [stips('Krompir (beli)', mesto, 50, week50), stips('Krompir (beli)', mesto, 51, week51)]
}
const ordinary = MARKETS.flatMap((mesto, index) => potatoes(mesto, 100 + index, 100 + index))

test('constants: 4x and at least 6 markets', () => {
  assert.equal(SUSPICIOUS_RATIO, 4)
  assert.equal(MIN_MARKETS, 6)
})

test('median: odd, even and empty', () => {
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([1, 2, 3, 4]), 2.5)
  assert.equal(median([]), null)
})

test('isSuspiciousPrice: strictly more than 4x or less than 1/4 of the median', () => {
  assert.equal(isSuspiciousPrice(400, 100), false, 'exactly 4x is still fine')
  assert.equal(isSuspiciousPrice(401, 100), true)
  assert.equal(isSuspiciousPrice(25, 100), false, 'exactly 1/4 is still fine')
  assert.equal(isSuspiciousPrice(24, 100), true)
  assert.equal(isSuspiciousPrice(120, 100), false)
  assert.equal(isSuspiciousPrice(100, null), false, 'no median, no judgement')
  assert.equal(isSuspiciousPrice(null, 100), false)
})

test('the Sremska Mitrovica example: 1200 in week 50, 120 in week 51 is NOT a "-90%" drop card', () => {
  const rows = [...ordinary, ...potatoes('Sremska Mitrovica-zelena pijaca', 1200, 120)]
  const result = analyzeWeeklyDrops(rows)
  assert.deepEqual(result.drops, [])
  assert.equal(result.rejected.suspiciousPrice, 1)
})

test('a suspicious CURRENT price (1200 now, 120 before) is not a card either', () => {
  const rows = [...ordinary, ...potatoes('Sremska Mitrovica-zelena pijaca', 2500, 1200)]
  const result = analyzeWeeklyDrops(rows)
  assert.deepEqual(result.drops, [])
  assert.equal(result.rejected.suspiciousPrice, 1)
})

test('the same drop with ordinary prices IS listed (the rule only removes errors)', () => {
  const rows = [...ordinary, ...potatoes('Sremska Mitrovica-zelena pijaca', 160, 120)]
  const [drop] = analyzeWeeklyDrops(rows).drops
  assert.equal(drop.row.Mesto, 'Sremska Mitrovica-zelena pijaca')
  assert.equal(drop.change, -0.25)
})

test('fewer than 6 markets: nothing can be judged, the card stays', () => {
  const five = MARKETS.slice(0, 4).flatMap((mesto) => potatoes(mesto, 100, 100))
  const rows = [...five, ...potatoes('Sremska Mitrovica-zelena pijaca', 1200, 120)]
  const result = analyzeWeeklyDrops(rows)
  assert.equal(result.drops.length, 1)
  assert.equal(result.rejected.suspiciousPrice, 0)
})

test('the median is per unit of measure: a price per piece is never judged against prices per kg', () => {
  const perKg = MARKETS.flatMap((mesto) => [stips('Jaja', mesto, 51, 100)])
  const eggs = [stips('Jaja', 'Z-zelena pijaca', 50, 1200, { unit: 'komad' }), stips('Jaja', 'Z-zelena pijaca', 51, 120, { unit: 'komad' })]
  const check = buildCurrentPriceCheck([...perKg, ...eggs], computeReference([...perKg, ...eggs]))
  assert.equal(check.isSuspicious(eggs[1]), false, 'only one market sells it per piece: no judgement')
  assert.equal(check.medians.get('Jaja|kg||domestic'), 100)
  assert.equal(check.medians.has('Jaja|komad'), false)
})

test('medianByProduct: one price per market, and only for 6+ markets', () => {
  const rows = ordinary.filter((row) => row.NedeljaOpis === W[51])
  const medians = medianByProduct(rows.map((row) => ({ row, market: row.Mesto })))
  assert.equal(medians.get('Krompir (beli)|kg||domestic'), 102.5)
  assert.equal(medianByProduct(rows.slice(0, 5).map((row) => ({ row, market: row.Mesto }))).size, 0)
})

test('at most 2 cards per market, the strongest drops first', () => {
  const products = ['Kupus', 'Luk', 'Cvekla', 'Celer']
  const rows = products.flatMap((name, index) => [
    stips(name, 'Beograd-kvantaška pijaca', 50, 200),
    stips(name, 'Beograd-kvantaška pijaca', 51, 200 - 20 * (index + 1)),
  ])
  const result = analyzeWeeklyDrops(rows)
  assert.equal(MAX_DROPS_PER_MARKET, 2)
  assert.deepEqual(result.drops.map((d) => d.row.Proizvod), ['Celer', 'Cvekla'])
  assert.ok(result.drops.length <= MAX_WEEKLY_DROPS)
})

test('another market still gets its own cards when one market is capped', () => {
  const rows = ['Kupus', 'Luk', 'Cvekla'].flatMap((name, index) => [
    stips(name, 'A-kvantaška pijaca', 50, 200),
    stips(name, 'A-kvantaška pijaca', 51, 150 - index),
  ])
  rows.push(stips('Celer', 'B-zelena pijaca', 50, 200), stips('Celer', 'B-zelena pijaca', 51, 190))
  const names = analyzeWeeklyDrops(rows).drops.map((d) => d.row.Proizvod)
  assert.equal(names.length, 3)
  assert.ok(names.includes('Celer'))
})
