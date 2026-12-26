import test from 'node:test'
import assert from 'node:assert/strict'
import { pieceUnitOf, withPieceUnit } from '../src/utils/unitComment.js'
import { splitCurrentSections } from '../src/utils/comparison.js'

const row = (Komentar, extra = {}) => ({ JedMere: 'kg', Komentar, CenaMin: 40, CenaMax: 60, CenaDom: 50, ...extra })

test('2b: a comment that clearly says the price is per piece or bunch gives the row that unit', () => {
  assert.equal(pieceUnitOf(row('cena za 1 kom.')), 'komad')
  assert.equal(pieceUnitOf(row('cena za 1 glavicu')), 'komad')
  assert.equal(pieceUnitOf(row('cena po komadu')), 'komad')
  assert.equal(pieceUnitOf(row('cena za 1 vezu')), 'veza')
  assert.equal(pieceUnitOf(row('cena za vezu')), 'veza')
  assert.equal(withPieceUnit(row('cena za 1 kom.')).JedMere, 'komad')
  assert.equal(withPieceUnit(row('cena za 1 kom.')).CenaDom, 50)
})

test('2c: "200 din/kom." only counts when its number is the price of the row', () => {
  assert.equal(pieceUnitOf(row('200 din/kom.')), null) // the row says 40-60: a price per kg
  assert.equal(pieceUnitOf(row('60 din/kom.')), 'komad') // 60 is the row's own price
  assert.equal(pieceUnitOf(row('100 din/veza', { CenaMin: 100, CenaMax: 100, CenaDom: 100 })), 'veza')
})

test('2: unclear comments, other units and no comment are left alone', () => {
  for (const comment of ['veza', 'drske cena za vezu', 'cena za kg', '', 'PINK', 'albanija']) assert.equal(pieceUnitOf(row(comment)), null, comment)
  assert.equal(pieceUnitOf(row('cena za 1 kom.', { JedMere: 'komad' })), null)
})

const section = (key, stale) => ({ key, stale, price: 1 })

test('1a/1b: fresh sections big, old ones apart; none fresh - the "no current data" rule', () => {
  const some = splitCurrentSections([section('a', false), section('b', true), section('c', false)])
  assert.deepEqual(some.shown.map((s) => s.key), ['a', 'c'])
  assert.deepEqual(some.older.map((s) => s.key), ['b'])
  assert.equal(some.noCurrent, false)
  const none = splitCurrentSections([section('a', true), section('b', true)])
  assert.equal(none.noCurrent, true)
  assert.equal(none.older.length, 0)
  assert.equal(none.shown.length, 2)
})

import { buildHistorySeries } from '../src/utils/historySeries.js'
import { computeCurrentSections, makeSectionOf } from '../src/utils/comparison.js'

const bull = (Rasa, price, extra = {}) => ({
  Proizvod: 'Bikovi', Mesto: 'Sombor-stočna pijaca', Kategorija: 'Meso', JedMere: '', Source: '', NedeljaOpis: '50. (07.12.2026-13.12.2026)', Date: '',
  Velicina: '>500kg', Pakovanje: '', Poreklo: '', Komentar: '', CenaMin: price, CenaMax: price, CenaDom: price, ...(Rasa === undefined ? {} : { Rasa }), ...extra,
})

test('B3/4b: with the Rasa column HF and SM are separate stavke; without it the site works as before', () => {
  const sectionOf = makeSectionOf([])
  const target = { group: 'Bikovi', variant: '_' }
  const withRasa = [bull('HF', 400), bull('SM', 430)]
  const sections = computeCurrentSections(withRasa, { grad: 'Sombor', pijaca: 'Stočna pijaca', sectionOf, target, reference: null })
  assert.deepEqual(sections.map((s) => [s.cls.sr, s.price]), [['preko 500 kg, HF (holštajn-frizijska)', 400], ['preko 500 kg, SM (simentalska)', 430]])
  const history = buildHistorySeries(withRasa, 'Sombor', 'Stočna pijaca')
  assert.equal(history.series.length, 2)
  assert.equal(history.series.some((line) => /sve rase/.test(line.cls.sr)), false)
  // "sve rase" is no class at all
  assert.equal(computeCurrentSections([bull('sve rase', 400)], { grad: 'Sombor', pijaca: 'Stočna pijaca', sectionOf, target, reference: null })[0].cls.key, '>500')
  // no Rasa column: one section, one line, the two prices are the source's "several prices"
  const without = [bull(undefined, 400), bull(undefined, 430)]
  const one = computeCurrentSections(without, { grad: 'Sombor', pijaca: 'Stočna pijaca', sectionOf, target, reference: null })
  assert.equal(one.length, 1)
  assert.equal(one[0].price, 400)
  assert.deepEqual(one[0].multiple, [400, 430])
})
