import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePriceTable } from '../scripts/stips-scraper/src/stipsClient.js'
import { planUpsert, planRasaBackfill, HEADER, columnLetter } from '../scripts/stips-scraper/src/upsertPlan.js'

const table = (headers, rows) =>
  `<table><thead><tr>${headers.map((h) => `<td${/^Cena/.test(h) ? ' colspan="3"' : ''}>${h}</td>`).join('')}</tr></thead><tbody>${rows
    .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`

const MEAT = ['R.Br.', 'Naziv živ.', 'Težina/uzrast', 'Rasa', 'Cena(din)', 'Trend', 'Ponuda, broj grla', 'Komentar']

test('B2/B4: livestock - the breed is read by its header, HF and SM are two rows', () => {
  const rows = parsePriceTable(
    table(MEAT, [
      ['1', 'Bikovi', '>500kg', 'HF', '400.00', '400.00', '400.00', 'bez promene', '12', ''],
      ['2', 'Bikovi', '>500kg', 'SM', '430.00', '430.00', '430.00', 'bez promene', '8', 'x'],
    ]),
  )
  assert.deepEqual(rows.map((r) => [r.proizvod, r.velicina, r.rasa, r.cenaDom, r.komentar]), [
    ['Bikovi', '>500kg', 'HF', 400, ''],
    ['Bikovi', '>500kg', 'SM', 430, 'x'],
  ])
})

test('B2: a table without a Rasa column still reads, with an empty breed', () => {
  const rows = parsePriceTable(
    table(['R.Br.', 'Proizvod', 'Poreklo', 'Jed.mere', 'Cena(din)', 'Trend', 'Ponuda', 'Komentar'], [['1', 'Beli sir (masni)', 'Domaće', 'kg', '600', '800', '700', 'bez promene', 'dobra', 'kravlji sir']]),
  )
  assert.equal(rows[0].rasa, '')
  assert.equal(rows[0].komentar, 'kravlji sir')
  assert.equal(rows[0].cenaMax, 800)
})

test('B2: a changed header stops the scraper with a clear error', () => {
  const bad = table(['R.Br.', 'Proizvod', 'Poreklo', 'Nova kolona', 'Cena(din)', 'Trend', 'Ponuda', 'Komentar'], [['1', 'x', 'y', 'z', '1', '2', '3', 'a', 'b', 'c']])
  assert.throws(() => parsePriceTable(bad), /STIPS table header changed: unknown column "Nova kolona"/)
  const noPrice = table(['R.Br.', 'Proizvod', 'Trend'], [['1', 'x', 'y']])
  assert.throws(() => parsePriceTable(noPrice), /no "Cena" column/)
  const noTail = table(['R.Br.', 'Proizvod', 'Cena(din)', 'Trend', 'Ponuda'], [['1', 'x', '1', '2', '3', 'a', 'b']])
  assert.throws(() => parsePriceTable(noTail), /column "komentar" is missing/)
})

test('B2: "Rasa" is the LAST column; the existing ones keep their places', () => {
  assert.equal(HEADER.at(-1), 'Rasa')
  assert.equal(HEADER.indexOf('ScrapedAt'), 17)
  assert.equal(columnLetter(19), 'S')
})

test('4c: old rows are matched to the breed by their prices - HF 400 and SM 430', () => {
  const old = (rowNumber, price) => ({ rowNumber, record: { Godina: 2026, Nedelja: 3290, Kategorija: 'Meso', Mesto: 'Sombor-stočna pijaca', Proizvod: 'Bikovi', Velicina: '>500kg', Pakovanje: '', Poreklo: '', CenaMin: price, CenaMax: price, CenaDom: price } })
  const scraped = (Rasa, price) => ({ Godina: 2026, Nedelja: 3290, Kategorija: 'Meso', Mesto: 'Sombor-stočna pijaca', Proizvod: 'Bikovi', Velicina: '>500kg', Pakovanje: '', Poreklo: '', CenaMin: price, CenaMax: price, CenaDom: price, Rasa })
  const both = planRasaBackfill([old(10, '430'), old(11, '400')], [scraped('HF', 400), scraped('SM', 430)])
  assert.deepEqual(both.fill, [{ rowNumber: 10, rasa: 'SM' }, { rowNumber: 11, rasa: 'HF' }])
  assert.equal(both.skipped.length, 0)
  // one old row, two breeds: only the one with the same prices
  assert.deepEqual(planRasaBackfill([old(10, '430')], [scraped('HF', 400), scraped('SM', 430)]).fill, [{ rowNumber: 10, rasa: 'SM' }])
})

test('4c: never a guess - different prices, same prices for two breeds, or two old rows for one scraped row are skipped', () => {
  const base = { Godina: 2026, Nedelja: 3290, Kategorija: 'Meso', Mesto: 'M', Proizvod: 'Bikovi', Velicina: '>500kg', Pakovanje: '', Poreklo: '' }
  const old = (rowNumber, price) => ({ rowNumber, record: { ...base, CenaMin: price, CenaMax: price, CenaDom: price } })
  const scraped = (Rasa, price) => ({ ...base, CenaMin: price, CenaMax: price, CenaDom: price, Rasa })
  const changed = planRasaBackfill([old(10, '999')], [scraped('HF', 400)])
  assert.equal(changed.fill.length, 0)
  assert.match(changed.skipped[0].reason, /no scraped row has the prices/)
  const tie = planRasaBackfill([old(10, '400')], [scraped('HF', 400), scraped('SM', 400)])
  assert.equal(tie.fill.length, 0)
  assert.match(tie.skipped[0].reason, /several breeds/)
  const two = planRasaBackfill([old(10, '400'), old(11, '400')], [scraped('HF', 400)])
  assert.equal(two.fill.length, 0)
  assert.equal(two.skipped.length, 2)
  const none = planRasaBackfill([old(10, '400')], [])
  assert.match(none.skipped[0].reason, /no row/)
  // the same breed twice with the same prices is no doubt
  assert.deepEqual(planRasaBackfill([old(10, '400')], [scraped('HF', 400), scraped('HF', 400)]).fill, [{ rowNumber: 10, rasa: 'HF' }])
})

test('4c: the weekly upsert never appends a duplicate of an old row without a breed - it blocks and reports', () => {
  const columns = HEADER
  const oldRow = columns.map((column) => ({ Godina: 2026, Nedelja: 3290, Kategorija: 'Meso', Mesto: 'M', Proizvod: 'Bikovi', Velicina: '>500kg', Pakovanje: '', Poreklo: '', CenaDom: 430 })[column] ?? '')
  const scraped = { Godina: 2026, Nedelja: 3290, Kategorija: 'Meso', Mesto: 'M', Proizvod: 'Bikovi', Velicina: '>500kg', Pakovanje: '', Poreklo: '', CenaDom: 430, Rasa: 'SM' }
  const plan = planUpsert(columns, [oldRow], [scraped])
  assert.equal(plan.appends.length, 0)
  assert.equal(plan.updates.length, 0)
  assert.equal(plan.blocked.length, 1)
  // a new week (nothing old) is appended as usual; a row that already has its breed is updated in place
  assert.equal(planUpsert(columns, [], [scraped]).appends.length, 1)
  const withBreed = columns.map((column) => ({ ...scraped })[column] ?? '')
  assert.equal(planUpsert(columns, [withBreed], [scraped]).updates.length, 1)
})
