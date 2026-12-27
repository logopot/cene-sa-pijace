// The nightly breed (Rasa) backfill: `node backfill-rasa.js --next=5 [--write-rasa] [--state=file]`.
// Takes the NEWEST weeks whose STIPS livestock rows (Meso) still have no breed and are not on the list of
// finished weeks, fills in the breed of every row that can be matched SAFELY (planRasaBackfill - never a guess)
// and reports the rest. Everything the sheet and STIPS are asked for goes through the dependencies handed to
// runNightly, so the rules below are tested without a network.
//
// Rules that are in the code, not in a promise:
//  - writes go only to Prices!S<row> (assertAllowedWrite, checked BEFORE a request is sent);
//  - A:R of every row is kept in memory before the first write and compared after every write; any difference,
//    another row count, or a Rasa column that is not column S ends the run with an error;
//  - at least 1.1 s between two requests; a 403 or 429 stops the run at once;
//  - before the first write a copy of the tab must exist whose A:R rows are all the same as the FIRST rows of the live
//    tab (copyIsPrefix): rows added at the end of the live tab since the copy are fine, a different old part is not;
//  - right before EVERY write the sheet is read again and compared (A:R and column S) with the state expected: if
//    anything differs (rows added, sorted...) the row numbers no longer hold and nothing is written;
//  - a week goes on the list of finished weeks only after its write and a clean A:R check. A STIPS error, an
//    empty or incomplete answer, or a run that stops halfway leaves it off, so it is tried again next night;
//    the same week failing three runs in a row makes the run fail loudly.
import { planRasaBackfill } from './upsertPlan.js'

export const PAUSE_MS = 1100
export const MAX_FAILURES = 3
export const MIN_COPY_SHARE = 0.9
export const COPY_IGNORED_COLUMNS = ['ScrapedAt', 'RBr']
export const MAX_SKIPPED_LINES = 50
const AR_COLUMNS = 18 // A:R
const RASA_INDEX = 18 // column S
const ALLOWED_RANGE = /^Prices!S([2-9]|[1-9]\d+)$/

// Throws unless every item writes ONE non-empty text into Prices!S<row>, row 2 or later.
export function assertAllowedWrite(data) {
  for (const item of data) {
    if (!ALLOWED_RANGE.test(String(item?.range))) throw new Error(`Refused before sending: the range "${item?.range}" is not Prices!S<row>`)
    const ok = Array.isArray(item.values) && item.values.length === 1 && item.values[0].length === 1 && typeof item.values[0][0] === 'string' && item.values[0][0] !== ''
    if (!ok) throw new Error(`Refused before sending: ${item.range} must get exactly one non-empty text`)
  }
}

// The command line of the nightly mode. null: not asked for (the old regime); otherwise { count, write, statePath }
// or an Error. ANY argument that starts with --next belongs here, so "--next", "--next=" and "--next=0" can never
// fall through to the old regime that writes every week.
export function parseNightlyArgs(argv) {
  const given = argv.filter((entry) => entry.startsWith('--next'))
  if (given.length === 0) return null
  const match = given.length === 1 ? /^--next=([0-9]+)$/.exec(given[0]) : null
  const count = match ? Number(match[1]) : NaN
  if (!Number.isInteger(count) || count < 1 || count > 10) throw new Error(`--next needs a whole number from 1 to 10 (got "${given.join(' ')}")`)
  const write = argv.includes('--write-rasa')
  const statePath = argv.find((entry) => entry.startsWith('--state='))?.slice('--state='.length) ?? ''
  if (write && !statePath) throw new Error('--next with --write-rasa needs --state=<file> (the list of finished weeks)')
  return { count, write, statePath }
}

// Is the copy (rows as read from A:R, header first) the same as the beginning of the live tab? Rows only the live
// tab has (added after the copy was made) are allowed; a copy with more rows, or any different cell, is not, and
// neither is one with less than 90% of the live rows (a copy of only the header or a few rows proves nothing).
// The columns ScrapedAt and RBr are not compared (see below); the A:R comparison around the writes has no exceptions.
export function copyIsPrefix(copyRows, liveRows) {
  if (copyRows.length > liveRows.length) return `the copy has more rows (${copyRows.length}) than the live tab (${liveRows.length})`
  if (copyRows.length < MIN_COPY_SHARE * liveRows.length) return `the copy has only ${copyRows.length} of ${liveRows.length} rows (less than ${MIN_COPY_SHARE * 100}%)`
  const copy = snapshotAR(copyRows)
  const live = snapshotAR(liveRows)
  // Only these two columns, found by their NAME in the live header, may differ: a re-scrape refreshes ScrapedAt (and
  // can renumber RBr) of old rows. Every other column, prices above all, must be the same.
  const ignored = new Set(live[0].flatMap((name, index) => (COPY_IGNORED_COLUMNS.includes(name) ? [index] : [])))
  for (let i = 0; i < copy.length; i += 1) {
    const column = copy[i].findIndex((value, c) => !ignored.has(c) && value !== live[i][c])
    if (column >= 0) return `row ${i + 1}, column ${column + 1} differs (copy "${copy[i][column]}", live "${live[i][column]}")`
  }
  return ''
}

export const isRateLimit = (error) => /\((403|429)\)/.test(String(error?.message)) || [403, 429].includes(Number(error?.code ?? error?.status))

const padRow = (row, width) => Array.from({ length: width }, (_, i) => String(row[i] ?? ''))

// A:R of every row, in memory.
export function snapshotAR(rows) {
  return rows.map((row) => padRow(row, AR_COLUMNS))
}

// -> the differences between two snapshots (a different row count counts as one); [] means identical.
export function diffAR(before, after) {
  if (before.length !== after.length) return [`row count ${before.length} -> ${after.length}`]
  const differences = []
  before.forEach((row, index) => {
    row.forEach((value, column) => {
      if (value !== after[index][column]) differences.push(`row ${index + 2}, column ${column + 1}: "${value}" -> "${after[index][column]}"`)
    })
  })
  return differences
}

const oldRowsOf = (records) => records.filter(({ record }) => record.Kategorija === 'Meso' && !record.Rasa && !record.Source)

// The weeks that still wait: have old rows, are not finished. Newest first.
export function pendingWeeks(records, done) {
  const finished = new Set(done.map(String))
  return [...new Set(oldRowsOf(records).map(({ record }) => String(record.Nedelja)))].filter((id) => !finished.has(id)).sort((a, b) => Number(b) - Number(a))
}

export function pickNextWeeks(records, done, count) {
  return pendingWeeks(records, done).slice(0, count)
}

export function parseState(text) {
  try {
    const state = JSON.parse(text)
    return { done: Array.isArray(state.done) ? state.done.map(String) : [], failures: state.failures && typeof state.failures === 'object' ? state.failures : {} }
  } catch {
    return { done: [], failures: {} }
  }
}

// deps: { readSheet, listMarkets, fetchTable, writeCells, pause, loadState, saveState, log }
export async function runNightly({ count, write, deps }) {
  const { log } = deps
  const state = await deps.loadState()
  const { columns, rows } = await deps.readSheet()
  if (columns[RASA_INDEX] !== 'Rasa') {
    log(`ERROR: column S is "${columns[RASA_INDEX]}", not Rasa - nothing was written.`)
    return 1
  }
  const toRecords = (list) => list.map((values, index) => ({ rowNumber: index + 2, record: Object.fromEntries(columns.map((column, i) => [column, values[i] ?? ''])) }))
  const records = toRecords(rows)
  const weeks = pickNextWeeks(records, state.done, count)
  const waiting = pendingWeeks(records, state.done).length
  log(`Sheet: ${rows.length} rows, ${oldRowsOf(records).length} STIPS rows of Meso without a breed, ${waiting} weeks wait, ${state.done.length} weeks are finished. Mode: ${write ? 'WRITE' : 'check only (nothing is written)'}`)
  if (weeks.length === 0) {
    log('Sve nedelje su obrađene. Ovaj workflow može da se isključi.')
    return 0
  }
  log(`Weeks this run: ${weeks.join(', ')}`)

  const snapshot = snapshotAR(rows)
  const expectedRasa = rows.map((row) => String(row[RASA_INDEX] ?? ''))
  // everything that must be exactly as expected: A:R as it was read, column S as it was plus what was written
  const differencesOf = (current) => {
    const found = diffAR(snapshot, snapshotAR(current))
    if (current.length === expectedRasa.length) {
      current.forEach((row, index) => {
        if (String(row[RASA_INDEX] ?? '') !== expectedRasa[index]) found.push(`row ${index + 2}, column S: "${String(row[RASA_INDEX] ?? '')}" instead of "${expectedRasa[index]}"`)
      })
    }
    return found
  }
  if (write) {
    try {
      const copies = await deps.readCopies()
      if (copies.length === 0) throw new Error('no copy of the tab found (a tab named like "Copy of Prices") - nothing was written')
      const verdicts = copies.map((copy) => ({ title: copy.title, problem: copyIsPrefix(copy.rows, [columns, ...rows]) }))
      const good = verdicts.find((verdict) => !verdict.problem)
      if (!good) throw new Error(`the copy of the tab does not match the start of the live tab: ${verdicts.map((v) => `"${v.title}": ${v.problem}`).join('; ')} - nothing was written`)
      log(`Copy of the tab found: "${good.title}", the same as the first rows of the live tab (${copies.find((c) => c.title === good.title).rows.length} of ${rows.length + 1} rows).`)
    } catch (error) {
      log(`ERROR: ${error.message}`)
      return 1
    }
    await deps.pause()
  }
  const marketIds = new Map((await deps.listMarkets()).map((market) => [market.name, market.id]))
  await deps.pause()

  const skippedLines = []
  let exitCode = 0
  let finished = 0
  let totalWritten = 0
  let totalSkipped = 0
  const stop = async (code) => {
    if (write) await deps.saveState(state)
    return code
  }

  for (const weekId of weeks) {
    try {
      const ofWeek = oldRowsOf(records).filter(({ record }) => String(record.Nedelja) === weekId)
      const fill = []
      const skipped = []
      const mesta = [...new Set(ofWeek.map(({ record }) => record.Mesto))]
      // "market not in the list" is a reason to skip only when the list is sound: it has markets, and at least one of this week's is among them
      if (marketIds.size === 0) throw new Error('the STIPS list of Meso markets is empty')
      if (!mesta.some((mesto) => marketIds.has(mesto))) throw new Error(`none of the week's ${mesta.length} markets is in the STIPS list of Meso markets`)
      for (const mesto of mesta) {
        const mine = ofWeek.filter(({ record }) => record.Mesto === mesto)
        const mestoId = marketIds.get(mesto)
        if (!mestoId) {
          mine.forEach(({ rowNumber }) => skipped.push({ rowNumber, reason: `market "${mesto}" is not in the STIPS list of Meso markets` }))
          continue
        }
        const scraped = await deps.fetchTable({ godina: mine[0].record.Godina, nedeljaId: weekId, mestoId })
        await deps.pause()
        if (!Array.isArray(scraped) || scraped.length === 0) throw new Error(`STIPS returned an empty answer for ${mesto}, week ${weekId}`)
        const plan = planRasaBackfill(
          mine,
          scraped.map((product) => ({ Godina: mine[0].record.Godina, Nedelja: Number(weekId), Kategorija: 'Meso', Mesto: mesto, Proizvod: product.proizvod, Velicina: product.velicina, Pakovanje: product.pakovanje, Poreklo: product.poreklo, CenaMin: product.cenaMin, CenaMax: product.cenaMax, CenaDom: product.cenaDom, Rasa: product.rasa })),
        )
        fill.push(...plan.fill)
        skipped.push(...plan.skipped)
      }
      for (const { rowNumber, reason } of skipped) {
        const { record } = records[rowNumber - 2]
        skippedLines.push(`  week ${weekId} | ${record.Mesto} | ${record.Proizvod} | ${reason}`)
      }

      let differences = []
      if (write && fill.length > 0) {
        const data = fill.map(({ rowNumber, rasa }) => ({ range: `Prices!S${rowNumber}`, values: [[rasa]] }))
        assertAllowedWrite(data)
        const before = await deps.readSheet()
        await deps.pause()
        const changed = differencesOf(before.rows)
        if (changed.length > 0) {
          log(`ERROR: week ${weekId}: the sheet changed since it was read (${changed.length}: ${changed.slice(0, 5).join('; ')}) - the row numbers no longer hold, NOTHING was written.`)
          return await stop(1)
        }
        await deps.writeCells(data)
        await deps.pause()
        fill.forEach(({ rowNumber, rasa }) => { expectedRasa[rowNumber - 2] = rasa })
        const after = await deps.readSheet()
        await deps.pause()
        differences = differencesOf(after.rows)
      }
      if (differences.length > 0) {
        log(`ERROR: week ${weekId}: the sheet differs from what was expected after the write (${differences.length}): ${differences.slice(0, 5).join('; ')}. The run stops; the week is NOT finished.`)
        return await stop(1)
      }
      log(`Week ${weekId}: ${write ? 'written' : 'would write'} ${fill.length}, skipped ${skipped.length}, A:R differences: 0`)
      totalWritten += fill.length
      totalSkipped += skipped.length
      if (write) {
        state.done = [...new Set([...state.done, weekId])]
        delete state.failures[weekId]
        await deps.saveState(state)
      }
      finished += 1
    } catch (error) {
      if (isRateLimit(error)) {
        log(`ERROR: week ${weekId}: ${error.message}. 403/429 - the run stops at once; the week stays unfinished.`)
        return await stop(1)
      }
      state.failures[weekId] = (state.failures[weekId] ?? 0) + 1
      log(`FAILED: week ${weekId} (${state.failures[weekId]} in a row): ${error.message}. Not finished; it is tried again next time.`)
      if (state.failures[weekId] >= MAX_FAILURES) {
        log(`ERROR: week ${weekId} failed ${state.failures[weekId]} runs in a row - stopping with a failure so that it is looked at. Cause: ${error.message}`)
        exitCode = 1
      }
      if (write) await deps.saveState(state)
    }
  }

  log(`Skipped rows (never guessed)${skippedLines.length > MAX_SKIPPED_LINES ? `, first ${MAX_SKIPPED_LINES} of ${skippedLines.length}` : ''}:`)
  skippedLines.slice(0, MAX_SKIPPED_LINES).forEach((line) => log(line))
  const left = pendingWeeks(records, state.done).length
  log(`Summary: weeks finished ${finished}/${weeks.length}, ${write ? 'written' : 'would write'} ${totalWritten}, skipped ${totalSkipped}, A:R differences 0, weeks left ${write ? left : waiting} .`)
  return exitCode
}
