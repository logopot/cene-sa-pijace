// Fills in the breed (Rasa) of OLD livestock rows - the ones scraped before the column existed -
// from a fresh download of the same week and market. NEVER a guess (see planRasaBackfill).
//
//   node backfill-rasa.js                     report only: reads the sheet and STIPS, writes NOTHING
//   node backfill-rasa.js --weeks=3290,3289   only these STIPS week ids
//   node backfill-rasa.js --limit-weeks=1     only the newest week the sheet has
//   node backfill-rasa.js --report=report.json   also write the report to a file
//   node backfill-rasa.js --next=5 [--write-rasa] [--state=weeks.json]
//                                             the nightly mode (src/rasaNightly.js): the 5 newest unfinished weeks;
//                                             --write-rasa writes only Prices!S<row>, --state keeps the finished weeks
//   node backfill-rasa.js --write-rasa        ALSO write the breeds into the sheet - only after the
//                                             check that a copy of the tab exists
//
// The sheet is only read unless --write-rasa is given, and then only the Rasa cells are written
// (never a price, never another column). At least one second between two STIPS requests.
import 'dotenv/config'
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { CATEGORIES } from './src/categories.js'
import { listWeeks, listMarketsForCategory, fetchPriceTable } from './src/stipsClient.js'
import { readSheet, assertBackupExists, writeRasaCells, writeRasaGuarded, readCopiesOfTab } from './src/sheetsClient.js'
import { runNightly, parseNightlyArgs, parseState, PAUSE_MS as NIGHTLY_PAUSE_MS } from './src/rasaNightly.js'
import { planRasaBackfill } from './src/upsertPlan.js'

const PAUSE_MS = 1100
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
const arg = (name) => process.argv.find((entry) => entry.startsWith(`--${name}=`))?.slice(name.length + 3)
const flag = (name) => process.argv.includes(`--${name}`)

const writeRasa = flag('write-rasa')

let nightlyArgs = null
try {
  nightlyArgs = parseNightlyArgs(process.argv)
} catch (error) {
  console.error(`ERROR: ${error.message}`)
  process.exit(1)
}
if (nightlyArgs) await nightly(nightlyArgs)
const category = CATEGORIES.find((entry) => entry.name === 'Meso')

const { columns, rows } = await readSheet()
const records = rows.map((values, index) => ({ rowNumber: index + 2, record: Object.fromEntries(columns.map((column, i) => [column, values[i] ?? ''])) }))
const old = records.filter(({ record }) => record.Kategorija === 'Meso' && !record.Rasa && !record.Source)
console.log(`Sheet: ${rows.length} rows, ${old.length} STIPS rows of Meso without a breed`)

const wanted = arg('weeks')?.split(',')
let weekIds = [...new Set(old.map(({ record }) => String(record.Nedelja)))].sort((a, b) => Number(b) - Number(a))
if (wanted) weekIds = weekIds.filter((id) => wanted.includes(id))
if (arg('limit-weeks')) weekIds = weekIds.slice(0, Number(arg('limit-weeks')))
console.log(`Weeks to check: ${weekIds.length}`)

const year = Number(process.env.STIPS_YEAR || new Date().getFullYear())
const marketIds = new Map((await listMarketsForCategory(category.id)).map((market) => [market.name, market.id]))
await pause()
void (await listWeeks(year))
await pause()

const fill = []
const skipped = []
let requests = 0
for (const weekId of weekIds) {
  const ofWeek = old.filter(({ record }) => String(record.Nedelja) === weekId)
  const mesta = [...new Set(ofWeek.map(({ record }) => record.Mesto))]
  for (const mesto of mesta) {
    const mestoId = marketIds.get(mesto)
    const mine = ofWeek.filter(({ record }) => record.Mesto === mesto)
    if (!mestoId) {
      for (const { rowNumber } of mine) skipped.push({ rowNumber, reason: `market "${mesto}" is not in the STIPS list of Meso markets` })
      continue
    }
    const scraped = await fetchPriceTable({ kategorijaId: category.id, godina: mine[0].record.Godina, nedeljaId: weekId, mestoId })
    requests += 1
    await pause()
    const rowsOfStips = scraped.map((product) => ({
      Godina: mine[0].record.Godina,
      Nedelja: Number(weekId),
      Kategorija: 'Meso',
      Mesto: mesto,
      Proizvod: product.proizvod,
      Velicina: product.velicina,
      Pakovanje: product.pakovanje,
      Poreklo: product.poreklo,
      CenaMin: product.cenaMin,
      CenaMax: product.cenaMax,
      CenaDom: product.cenaDom,
      Rasa: product.rasa,
    }))
    const plan = planRasaBackfill(mine, rowsOfStips)
    fill.push(...plan.fill)
    skipped.push(...plan.skipped)
  }
}

const report = { rowsChecked: fill.length + skipped.length, willFill: fill.length, skipped: skipped.length, requests, details: { fill, skipped } }
console.log(`STIPS requests: ${requests}. Rows to fill: ${fill.length}. Skipped (reported, never guessed): ${skipped.length}`)
for (const entry of skipped.slice(0, 20)) console.log(`  row ${entry.rowNumber}: ${entry.reason}`)
if (arg('report')) writeFileSync(arg('report'), JSON.stringify(report, null, 2))

if (!writeRasa) {
  console.log('Nothing was written (add --write-rasa to write the breeds, after making a copy of the tab).')
} else {
  const copy = await assertBackupExists()
  console.log(`Copy of the tab found: "${copy}". Writing the Rasa column...`)
  console.log(`Written: ${await writeRasaCells(fill)} cells`)
}

// ---- the nightly mode: --next=N -------------------------------------------------------------------
async function nightly({ count, write, statePath }) {
  const category = CATEGORIES.find((entry) => entry.name === 'Meso')
  const deps = {
    log: (line) => console.log(line),
    pause: () => new Promise((resolve) => setTimeout(resolve, NIGHTLY_PAUSE_MS)),
    readSheet,
    readCopies: readCopiesOfTab,
    writeCells: writeRasaGuarded,
    listMarkets: () => listMarketsForCategory(category.id),
    fetchTable: ({ godina, nedeljaId, mestoId }) => fetchPriceTable({ kategorijaId: category.id, godina, nedeljaId, mestoId }),
    loadState: () => parseState(statePath && existsSync(statePath) ? readFileSync(statePath, 'utf8') : ''),
    saveState: (state) => (statePath ? writeFileSync(statePath, JSON.stringify(state, null, 2)) : undefined),
  }
  let code
  try {
    code = await runNightly({ count, write, deps })
  } catch (error) {
    console.error(`ERROR: ${error.message}`)
    code = 1
  }
  process.exit(code)
}
