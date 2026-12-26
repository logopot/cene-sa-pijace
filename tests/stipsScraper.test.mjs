import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePriceTable } from '../scripts/stips-scraper/src/stipsClient.js'
import { planUpsert, HEADER, columnLetter } from '../scripts/stips-scraper/src/upsertPlan.js'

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

test('B5: an old row without a breed is filled in place, never duplicated; the second breed is appended', () => {
  const columns = HEADER.slice(0, 18) // the sheet before "Rasa"
  const old = (extra) => columns.map((c) => ({ Godina: 2026, Nedelja: 3290, Kategorija: 'Meso', Mesto: 'Sombor-stočna pijaca', Proizvod: 'Bikovi', Velicina: '>500kg', Pakovanje: '', Poreklo: '', CenaDom: 430, ...extra })[c] ?? '')
  const scraped = (Rasa, CenaDom) => ({ Godina: 2026, Nedelja: 3290, Kategorija: 'Meso', Mesto: 'Sombor-stočna pijaca', Proizvod: 'Bikovi', Velicina: '>500kg', Pakovanje: '', Poreklo: '', CenaDom, Rasa })
  const { updates, appends } = planUpsert([...columns, 'Rasa'], [old({})], [scraped('HF', 400), scraped('SM', 430)])
  assert.equal(updates.length, 1)
  assert.equal(updates[0].rowNumber, 2)
  assert.equal(appends.length, 1)
  // running it again: both are now exact matches, nothing is appended
  const after = [updates[0].values, appends[0]]
  const again = planUpsert([...columns, 'Rasa'], after, [scraped('SM', 430), scraped('HF', 400)])
  assert.equal(again.appends.length, 0)
  assert.equal(again.updates.length, 2)
})
