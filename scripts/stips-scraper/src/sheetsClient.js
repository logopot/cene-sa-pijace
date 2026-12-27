import { google } from 'googleapis'
import { HEADER, columnLetter, planUpsert } from './upsertPlan.js'
import { assertAllowedWrite, PAUSE_MS } from './rasaNightly.js'

async function getSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  })
  return google.sheets({ version: 'v4', auth })
}

async function ensureSheetExists(sheets, spreadsheetId, sheetName) {
  const { data } = await sheets.spreadsheets.get({ spreadsheetId })
  const exists = data.sheets.some((s) => s.properties.title === sheetName)
  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title: sheetName } } }] },
    })
  }
}

// The sheet's own header row is the truth: columns are found by NAME, never by position. A
// column of ours that the sheet does not have yet ("Rasa") is added to the END of the header
// row - no existing column moves. Returns the header the sheet has after that.
async function ensureHeader(sheets, spreadsheetId, sheetName) {
  const { data } = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetName}!A1:Z1`,
  })
  const existing = data.values?.[0]
  if (!existing || existing.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!A1`,
      valueInputOption: 'RAW',
      requestBody: { values: [HEADER] },
    })
    return HEADER
  }
  const missing = HEADER.filter((column) => !existing.includes(column))
  if (missing.length > 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!${columnLetter(existing.length + 1)}1`,
      valueInputOption: 'RAW',
      requestBody: { values: [missing] },
    })
  }
  return [...existing, ...missing]
}

// Upserts price rows (see upsertPlan.js): existing rows are updated in place, everything else is
// appended. Re-running the scraper for a week you've already scraped refreshes prices instead of
// duplicating rows.
export async function upsertRows(rows) {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID
  const sheetName = process.env.GOOGLE_SHEETS_SHEET_NAME || 'Prices'
  if (!spreadsheetId) throw new Error('GOOGLE_SHEETS_SPREADSHEET_ID is not set')

  const sheets = await getSheetsClient()
  await ensureSheetExists(sheets, spreadsheetId, sheetName)
  const columns = await ensureHeader(sheets, spreadsheetId, sheetName)
  const last = columnLetter(columns.length)

  const { data } = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetName}!A2:${last}`,
  })
  const { updates, appends, blocked } = planUpsert(columns, data.values || [], rows)
  if (blocked.length > 0) {
    console.warn(`WARNING: ${blocked.length} rows were NOT written: ${blocked[0].reason}`)
    process.exitCode = 1
  }

  if (updates.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: 'RAW',
        data: updates.map(({ rowNumber, values }) => ({ range: `${sheetName}!A${rowNumber}:${last}${rowNumber}`, values: [values] })),
      },
    })
  }
  if (appends.length > 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${sheetName}!A1`,
      valueInputOption: 'RAW',
      insertDataOption: 'INSERT_ROWS',
      requestBody: { values: appends },
    })
  }

  return { updated: updates.length, appended: appends.length, blocked: blocked.length }
}

// ---- the breed backfill (backfill-rasa.js) ----------------------------------------------------

function sheetConfig() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID
  const sheetName = process.env.GOOGLE_SHEETS_SHEET_NAME || 'Prices'
  if (!spreadsheetId) throw new Error('GOOGLE_SHEETS_SPREADSHEET_ID is not set')
  return { spreadsheetId, sheetName }
}

// READ ONLY: the sheet's header and rows.
export async function readSheet() {
  const { spreadsheetId, sheetName } = sheetConfig()
  const sheets = await getSheetsClient()
  const { data } = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${sheetName}!A:Z` })
  const [columns = [], ...rows] = data.values || []
  return { columns, rows }
}

// A copy of the tab must exist before anything is written into the sheet: a tab whose name holds
// the live tab's name and the word "copy" / "kopija" / "backup", with as many rows as the live one.
// Returns the copy's title, or throws.
export async function assertBackupExists() {
  const { spreadsheetId, sheetName } = sheetConfig()
  const sheets = await getSheetsClient()
  const { data } = await sheets.spreadsheets.get({ spreadsheetId })
  const titles = data.sheets.map((sheet) => sheet.properties.title)
  const copies = titles.filter((title) => title !== sheetName && title.toLowerCase().includes(sheetName.toLowerCase()) && /copy|kopija|backup/i.test(title))
  if (copies.length === 0) throw new Error(`No copy of the tab "${sheetName}" found (a tab named like "Copy of ${sheetName}"). Make one first - nothing was written.`)
  const count = async (title) => ((await sheets.spreadsheets.values.get({ spreadsheetId, range: `'${title}'!A:A` })).data.values || []).length
  const live = await count(sheetName)
  for (const title of copies) if ((await count(title)) === live) return title
  throw new Error(`The copy of "${sheetName}" (${copies.join(', ')}) does not have the same number of rows as the live tab (${live}) - make a fresh copy. Nothing was written.`)
}

// WRITES: only the Rasa cell of the given rows (and the "Rasa" header cell if it is missing).
export async function writeRasaCells(fill) {
  const { spreadsheetId, sheetName } = sheetConfig()
  const sheets = await getSheetsClient()
  const columns = await ensureHeader(sheets, spreadsheetId, sheetName)
  const letter = columnLetter(columns.indexOf('Rasa') + 1)
  const data = fill.map(({ rowNumber, rasa }) => ({ range: `${sheetName}!${letter}${rowNumber}`, values: [[rasa]] }))
  for (let i = 0; i < data.length; i += 500) {
    await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: 'RAW', data: data.slice(i, i + 500) } })
  }
  return data.length
}

// READ ONLY: the copies of the live tab (a tab named like "Copy of Prices"), A:R of each, header first. The nightly
// mode compares them with the start of the live tab (rasaNightly.js, copyIsPrefix) - the copy only has to be the same
// as the live tab's beginning, it may have fewer rows (the weekly scrape adds rows).
export async function readCopiesOfTab() {
  const { spreadsheetId, sheetName } = sheetConfig()
  const sheets = await getSheetsClient()
  const { data } = await sheets.spreadsheets.get({ spreadsheetId })
  const titles = data.sheets.map((sheet) => sheet.properties.title)
  const copies = []
  for (const title of titles.filter((entry) => entry !== sheetName && entry.toLowerCase().includes(sheetName.toLowerCase()) && /copy|kopija|backup/i.test(entry))) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    const values = (await sheets.spreadsheets.values.get({ spreadsheetId, range: `'${title}'!A:R` })).data.values || []
    copies.push({ title, rows: values })
  }
  return copies
}

// The nightly backfill's only write (rasaNightly.js): Prices!S<row>, checked BEFORE a request is sent. No header is
// touched, nothing else is reachable from here.
export async function writeRasaGuarded(data) {
  const { spreadsheetId, sheetName } = sheetConfig()
  if (sheetName !== 'Prices') throw new Error(`Refused before sending: the tab is "${sheetName}", only Prices may be written`)
  assertAllowedWrite(data)
  const sheets = await getSheetsClient()
  for (let i = 0; i < data.length; i += 500) {
    await sheets.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: 'RAW', data: data.slice(i, i + 500) } })
  }
  return data.length
}
