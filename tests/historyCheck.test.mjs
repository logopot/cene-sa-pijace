import test from 'node:test'
import assert from 'node:assert/strict'
import { verifyHistory } from '../scripts/lib/historyCheck.mjs'
import { buildHistorySeries } from '../src/utils/historySeries.js'
import { makeSectionOf } from '../src/utils/comparison.js'

const week = (n) => `${n}. (13.04.2026-19.04.2026)`
const stips = (proizvod, price, n = 16, mesto = 'Beograd-kvantaška pijaca', extra = {}) => ({
  Proizvod: proizvod, Mesto: mesto, Kategorija: 'Povrće', JedMere: 'kg', Source: '', NedeljaOpis: week(n), Date: '',
  CenaDom: price, CenaMin: price, CenaMax: price, Velicina: '', Pakovanje: '', Poreklo: '', ...extra,
})
const jkp = (proizvod, min, max, date = '2026-04-15') => ({
  Proizvod: proizvod, Mesto: 'Kalenić-Beograd-zelena pijaca', Kategorija: 'Povrće', JedMere: 'kg', Source: 'JKP Beogradske pijace',
  NedeljaOpis: '', Date: date, CenaDom: (min + max) / 2, CenaMin: min, CenaMax: max, Velicina: '', Pakovanje: '', Poreklo: '',
})
const HUBS = [
  { slug: 'kupus', names: ['Kupus', 'Kupus (sve sorte)'] },
  { slug: 'kupus-mladi', names: ['Kupus (mladi)'] },
]

test('1a: a point is one published price - sve sorte 40 and mladi 110 are never drawn as 75', () => {
  const rows = [stips('Kupus (sve sorte)', 40), stips('Kupus (mladi)', 110)]
  const sectionOf = makeSectionOf(HUBS)
  const of = (group) => rows.filter((row) => sectionOf(row).group === group)
  const main = buildHistorySeries(of('kupus'), 'Beograd', 'Kvantaška pijaca')
  assert.deepEqual(main.history.map((point) => point[main.series[0].key]), [40])
  const young = buildHistorySeries(of('kupus-mladi'), 'Beograd', 'Kvantaška pijaca')
  assert.deepEqual(young.history.map((point) => point[young.series[0].key]), [110])
})

test('1c: a variety without a value for a week leaves a gap; it is not filled from another', () => {
  const rows = [stips('Kupus (sve sorte)', 45, 17), stips('Kupus (mladi)', 50, 17), stips('Kupus (mladi)', 70, 18)]
  const sectionOf = makeSectionOf(HUBS)
  const main = buildHistorySeries(rows.filter((row) => sectionOf(row).group === 'kupus'), 'Beograd', 'Kvantaška pijaca')
  assert.equal(main.history.length, 1)
  assert.equal(main.history[0][main.series[0].key], 45)
})

test('1d: the JKP name without a variety joins the main STIPS name; its point is the middle of its one range', () => {
  const rows = [jkp('Kupus', 70, 150), stips('Kupus (sve sorte)', 40, 16, 'Kalenić-Beograd-zelena pijaca')]
  const sectionOf = makeSectionOf(HUBS)
  assert.equal(sectionOf(rows[0]).group, sectionOf(rows[1]).group)
  const { series } = buildHistorySeries(rows, 'Beograd', 'Kalenić')
  assert.deepEqual(series.filter((line) => line.role === 'selected').map((line) => line.kind).sort(), ['jkp', 'stips'])
})

test('1f: the check passes for honest charts and names a point that is not a published price', () => {
  const rows = [stips('Kupus (sve sorte)', 40), stips('Kupus (mladi)', 110), jkp('Kupus', 70, 150)]
  const ok = verifyHistory({ rows, hubs: HUBS })
  assert.equal(ok.problems.length, 0)
  assert.ok(ok.checked >= 3)
  // a chart that averaged the two varieties would draw 75: no such published price
  const averaged = [stips('Kupus (sve sorte)', 40), stips('Kupus (sve sorte)', 110, 16, 'Beograd-kvantaška pijaca', { Poreklo: 'Domaće' })]
  const merged = { rows: averaged, hubs: [{ slug: 'kupus', names: ['Kupus (sve sorte)'] }] }
  assert.equal(verifyHistory(merged).problems.length, 0) // takes one real row, not 75
})

test('1f: a chart that averages two varieties fails the check', () => {
  const rows = [stips('Kupus (sve sorte)', 40), stips('Kupus (sve sorte)', 110, 16, 'Beograd-kvantaška pijaca', { Poreklo: 'Uvoz(Grčka)' })]
  const averaging = (cityRows, grad, pijaca) => {
    const result = buildHistorySeries(cityRows, grad, pijaca)
    const mean = cityRows.reduce((sum, row) => sum + row.CenaDom, 0) / cityRows.length
    for (const point of result.history) for (const line of result.series) point[line.key] = mean
    return result
  }
  const verdict = verifyHistory({ rows, hubs: [{ slug: 'kupus', names: ['Kupus (sve sorte)'] }], build: averaging })
  assert.ok(verdict.problems.length > 0)
  assert.match(verdict.problems[0], /75 is not a published price/)
})
