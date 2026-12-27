import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { HEADER } from '../scripts/stips-scraper/src/upsertPlan.js'
import { runNightly, copyIsPrefix, pickNextWeeks, assertAllowedWrite, diffAR, snapshotAR, parseNightlyArgs, parseState } from '../scripts/stips-scraper/src/rasaNightly.js'

// ---- a fake sheet, a fake STIPS, no network ----
const row = (week, mesto, proizvod, { rasa = '', price = 400, source = '' } = {}) => {
  const values = HEADER.map(() => '')
  const set = (column, value) => { values[HEADER.indexOf(column)] = String(value) }
  set('Godina', 2026); set('Nedelja', week); set('Kategorija', 'Meso'); set('Mesto', mesto); set('Proizvod', proizvod); set('Velicina', '>500kg')
  set('CenaMin', price); set('CenaMax', price); set('CenaDom', price); set('Rasa', rasa)
  return values
}
const product = (proizvod, rasa, price = 400) => ({ proizvod, velicina: '>500kg', pakovanje: '', poreklo: '', cenaMin: price, cenaMax: price, cenaDom: price, rasa })

function harness({ rows, stips = () => [product('Bikovi', 'HF')], markets = [{ id: 1, name: 'Novi Sad' }], state, copies, onWrite } = {}) {
  const sheet = rows.map((r) => [...r])
  const calls = { writes: [], stips: 0, reads: 0, pauses: 0 }
  let saved = state ?? { done: [], failures: {} }
  const logs = []
  const deps = {
    log: (line) => logs.push(line),
    pause: async () => { calls.pauses += 1 },
    readSheet: async () => { calls.reads += 1; return { columns: HEADER, rows: sheet.map((r) => [...r]) } },
    readCopies: async () => (copies ? copies(sheet) : [{ title: 'Copy of Prices', rows: [HEADER, ...sheet] }]),
    writeCells: async (data) => {
      calls.writes.push(data)
      data.forEach(({ range, values }) => { sheet[Number(range.slice('Prices!S'.length)) - 2][18] = values[0][0] })
      onWrite?.(sheet)
    },
    listMarkets: async () => markets,
    fetchTable: async (args) => { calls.stips += 1; return stips(args) },
    loadState: async () => JSON.parse(JSON.stringify(saved)),
    saveState: async (value) => { saved = JSON.parse(JSON.stringify(value)) },
  }
  return { deps, sheet, calls, logs, state: () => saved }
}
const run = (h, options = {}) => runNightly({ count: 5, write: true, deps: h.deps, ...options })

test('weeks: the newest N that still have old Meso rows and are not finished', () => {
  const records = [3291, 3290, 3289, 3288, 3287, 3286, 3285].map((w, i) => ({ rowNumber: i + 2, record: { Nedelja: String(w), Kategorija: 'Meso', Rasa: '', Source: '' } }))
  records.push({ rowNumber: 20, record: { Nedelja: '3300', Kategorija: 'Meso', Rasa: 'HF', Source: '' } }, { rowNumber: 21, record: { Nedelja: '3301', Kategorija: 'Meso', Rasa: '', Source: 'JKP' } }, { rowNumber: 22, record: { Nedelja: '3302', Kategorija: 'Povrće', Rasa: '', Source: '' } })
  assert.deepEqual(pickNextWeeks(records, [], 5), ['3291', '3290', '3289', '3288', '3287'])
  assert.deepEqual(pickNextWeeks(records, ['3291', '3289'], 3), ['3290', '3288', '3287'])
})

test('guard: only Prices!S<row> (row 2 or later), one non-empty text each', () => {
  assertAllowedWrite([{ range: 'Prices!S2', values: [['HF']] }, { range: 'Prices!S1234', values: [['SM']] }])
  for (const range of ['Prices!R5', 'Prices!S1', 'Prices!S0', 'Prices!S5:S6', 'Prices!A1:S5', 'JKP_Prices!S5', 'Prices!S', 'S5']) assert.throws(() => assertAllowedWrite([{ range, values: [['HF']] }]), /Refused/, range)
  assert.throws(() => assertAllowedWrite([{ range: 'Prices!S5', values: [['']] }]), /Refused/)
  assert.throws(() => assertAllowedWrite([{ range: 'Prices!S5', values: [['a', 'b']] }]), /Refused/)
})

test('A:R compare: one changed cell or another row count is a difference', () => {
  const a = snapshotAR([['1', '2'], ['3']])
  assert.deepEqual(diffAR(a, snapshotAR([['1', '2'], ['3']])), [])
  assert.equal(diffAR(a, snapshotAR([['1', 'x'], ['3']])).length, 1)
  assert.equal(diffAR(a, snapshotAR([['1', '2']])).length, 1)
})

test('everything done: says so, exit 0, no request to STIPS, nothing written', async () => {
  const h = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi', { rasa: 'HF' })] })
  h.deps.listMarkets = async () => { throw new Error('STIPS must not be asked') }
  assert.equal(await run(h), 0)
  assert.ok(h.logs.some((l) => l.includes('Sve nedelje su obrađene') && l.includes('Ovaj workflow može da se isključi')))
  assert.equal(h.calls.stips + h.calls.writes.length, 0)
})

test('a good week: written into S only, A:R untouched, the week goes on the list; check-only writes and remembers nothing', async () => {
  const rows = [row('3291', 'Novi Sad', 'Bikovi')]
  const check = harness({ rows })
  assert.equal(await run(check, { write: false }), 0)
  assert.equal(check.calls.writes.length, 0)
  assert.deepEqual(check.state().done, [])
  const h = harness({ rows })
  assert.equal(await run(h), 0)
  assert.equal(h.sheet[0][18], 'HF')
  assert.deepEqual(diffAR(snapshotAR(rows), snapshotAR(h.sheet)), [])
  assert.deepEqual(h.state().done, ['3291'])
  assert.ok(h.calls.pauses >= 3)
})

test('rows that cannot be matched safely are skipped and listed, the week is still finished (not picked every night)', async () => {
  const h = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi', { price: 999 })], stips: () => [product('Bikovi', 'HF', 400)] })
  assert.equal(await run(h), 0)
  assert.equal(h.calls.writes.length, 0)
  assert.deepEqual(h.state().done, ['3291'])
  assert.ok(h.logs.some((l) => l.includes('3291 | Novi Sad | Bikovi')))
})

test('STIPS error or an empty answer: the week is NOT finished; three runs in a row fail loudly', async () => {
  for (const stips of [() => [], () => { throw new Error('STIPS request failed (500)') }]) {
    let state
    for (let night = 1; night <= 3; night += 1) {
      const h = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi')], stips, state })
      const code = await run(h)
      assert.deepEqual(h.state().done, [])
      assert.equal(h.state().failures['3291'], night)
      assert.equal(code, night === 3 ? 1 : 0)
      state = h.state()
    }
  }
})

test('403/429 stops at once: nothing else is asked, the week is not finished', async () => {
  const h = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi'), row('3290', 'Novi Sad', 'Bikovi')], stips: () => { throw new Error('STIPS request failed (429): x') } })
  assert.equal(await run(h), 1)
  assert.equal(h.calls.stips, 1)
  assert.deepEqual(h.state().done, [])
})

test('after a write A:R differs: the run fails and the week is not finished', async () => {
  const h = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi')], onWrite: (sheet) => { sheet[0][11] = '1' } })
  assert.equal(await run(h), 1)
  assert.deepEqual(h.state().done, [])
})

// ---- the five corrections ----
test('1. an empty market list, or none of the week\'s markets in it, is an error: the week is not finished', async () => {
  for (const markets of [[], [{ id: 9, name: 'Negde Drugde' }]]) {
    const h = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi')], markets })
    await run(h)
    assert.deepEqual(h.state().done, [])
    assert.equal(h.state().failures['3291'], 1)
    assert.equal(h.calls.stips + h.calls.writes.length, 0)
  }
  // a sound list with at least one market of the week: the others are skipped with a reason
  const h = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi'), row('3291', 'Nepoznata', 'Bikovi')] })
  assert.equal(await run(h), 0)
  assert.equal(h.sheet[0][18], 'HF')
  assert.equal(h.sheet[1][18], '')
  assert.ok(h.logs.some((l) => l.includes('Nepoznata') && l.includes('not in the STIPS list')))
})

test('2. the sheet changed between reading and writing: nothing is written, the run fails', async () => {
  const h = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi')] })
  const read = h.deps.readSheet
  let reads = 0
  h.deps.readSheet = async () => {
    const result = await read()
    reads += 1
    if (reads === 2) result.rows.unshift(row('3000', 'Niš', 'Svinje')) // someone added a row: the numbers no longer hold
    return result
  }
  assert.equal(await run(h), 1)
  assert.equal(h.calls.writes.length, 0)
  assert.deepEqual(h.state().done, [])
})

test('3. the write needs a copy of the tab; without one nothing is written or asked', async () => {
  const none = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi')], copies: () => [] })
  assert.equal(await run(none), 1)
  assert.equal(none.calls.writes.length + none.calls.stips, 0)
  const check = harness({ rows: [row('3291', 'Novi Sad', 'Bikovi')], copies: () => { throw new Error('must not be asked in check-only') } })
  assert.equal(await run(check, { write: false }), 0)
})

test('3b. the copy only has to be the START of the live tab (at least 90% of its rows); a different old part or a stub stops the run', async () => {
  const rows = Array.from({ length: 10 }, (_, i) => row(String(3291 - i), 'Novi Sad', 'Bikovi'))
  const copyOf = (sheet, count, change) => [{ title: 'Copy of Prices', rows: [HEADER, ...sheet.slice(0, count).map((r, i) => (change ? change(r, i) : r).slice(0, 18))] }]
  // made before the last row was added (10 of 11 rows incl. header): fine
  const older = harness({ rows, copies: (sheet) => copyOf(sheet, 9) })
  assert.equal(await run(older, { count: 1 }), 0)
  assert.equal(older.sheet[0][18], 'HF')
  // an old row differs from the copy (a price was edited): stop before any write
  const edited = harness({ rows, copies: (sheet) => copyOf(sheet, 10, (r, i) => (i === 1 ? r.map((v, c) => (c === 13 ? '1' : v)) : r)) })
  assert.equal(await run(edited), 1)
  assert.equal(edited.calls.writes.length + edited.calls.stips, 0)
  assert.ok(edited.logs.some((l) => l.includes('does not match the start of the live tab') && l.includes('row 3')))
  // only the header, or a few rows: not a copy
  for (const count of [0, 3]) {
    const stub = harness({ rows, copies: (sheet) => copyOf(sheet, count) })
    assert.equal(await run(stub), 1)
    assert.equal(stub.calls.writes.length + stub.calls.stips, 0)
    assert.ok(stub.logs.some((l) => l.includes('less than 90%')))
  }
  // more rows than the live tab is not a copy of it either; a complete one passes
  assert.match(copyIsPrefix([HEADER, ...rows, rows[0]], [HEADER, ...rows]), /more rows/)
  assert.equal(copyIsPrefix([HEADER, ...rows], [HEADER, ...rows]), '')
})

test('3c. the copy may differ from the live tab in ScrapedAt and RBr only (by header name); a price that differs stops the run', async () => {
  const rows = Array.from({ length: 10 }, (_, i) => row(String(3291 - i), 'Novi Sad', 'Bikovi'))
  const at = (name) => HEADER.indexOf(name)
  const changed = (column, value) => (sheet) => [{ title: 'Copy of Prices', rows: [HEADER, ...sheet.map((r, i) => r.slice(0, 18).map((v, c) => (i === 4 && c === at(column) ? value : v)))] }]
  assert.ok(at('ScrapedAt') >= 0 && at('RBr') >= 0)
  const ok = harness({ rows, copies: (sheet) => changed('RBr', '99')(changed('ScrapedAt', '2020-01-01')(sheet)[0].rows.slice(1)) })
  assert.equal(await run(ok, { count: 1 }), 0)
  assert.equal(ok.sheet[0][18], 'HF')
  for (const column of ['CenaDom', 'CenaMin', 'Proizvod', 'Mesto']) {
    const bad = harness({ rows, copies: changed(column, '1') })
    assert.equal(await run(bad), 1, column)
    assert.equal(bad.calls.writes.length + bad.calls.stips, 0)
    assert.ok(bad.logs.some((l) => l.includes('does not match the start of the live tab')))
  }
  // the exception is by NAME in the header: the same difference in a column that is not ignored still stops
  assert.match(copyIsPrefix([HEADER, ['x']], [HEADER, ['y']]), /differs/)
})

test('4. --next must be a whole number from 1 to 10; anything starting with --next never reaches the old regime', () => {
  for (const bad of [['--next'], ['--next='], ['--next=0'], ['--next=11'], ['--next=-1'], ['--next=2.5'], ['--next=abc'], ['--next=1', '--next=2'], ['--nextweek=3'], ['--next', '--write-rasa']]) assert.throws(() => parseNightlyArgs(bad), /--next/, bad.join(' '))
  assert.deepEqual(parseNightlyArgs(['--next=5']), { count: 5, write: false, statePath: '' })
  assert.equal(parseNightlyArgs(['--next=10']).count, 10)
  assert.equal(parseNightlyArgs(['--write-rasa']), null)
  assert.equal(parseNightlyArgs([]), null)
})

test('5. --next with --write-rasa needs --state', () => {
  assert.throws(() => parseNightlyArgs(['--next=2', '--write-rasa']), /--state/)
  assert.throws(() => parseNightlyArgs(['--next=2', '--write-rasa', '--state=']), /--state/)
  assert.deepEqual(parseNightlyArgs(['--next=2', '--write-rasa', '--state=w.json']), { count: 2, write: true, statePath: 'w.json' })
  assert.equal(parseNightlyArgs(['--next=2']).write, false)
})

test('backfill-rasa.js checks its arguments before it reads the sheet or asks STIPS', () => {
  const source = fs.readFileSync(new URL('../scripts/stips-scraper/backfill-rasa.js', import.meta.url), 'utf8')
  const at = (text) => { const i = source.indexOf(text); assert.ok(i >= 0, text); return i }
  const parse = at('parseNightlyArgs(process.argv)')
  assert.ok(parse < at('const { columns, rows } = await readSheet()'))
  assert.ok(parse < at('await listMarketsForCategory('))
  assert.ok(parse < at('await fetchPriceTable('))
  assert.ok(parse < at('await writeRasaCells('))
  assert.ok(parse < at('await assertBackupExists()'))
  assert.ok(at('if (nightlyArgs) await nightly(nightlyArgs)') < at('const { columns, rows } = await readSheet()'))
  assert.ok(at('process.exit(1)') < at('const { columns, rows } = await readSheet()'))
})

test('the state file: a broken or missing one is an empty state', () => {
  assert.deepEqual(parseState(''), { done: [], failures: {} })
  assert.deepEqual(parseState('{"done":[3290,"3291"],"failures":{"3289":2}}'), { done: ['3290', '3291'], failures: { '3289': 2 } })
})
