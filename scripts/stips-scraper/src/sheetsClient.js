import { google } from 'googleapis'
import { HEADER, columnLetter, planUpsert } from './upsertPlan.js'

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
  const { updates, appends } = planUpsert(columns, data.values || [], rows)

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

  return { updated: updates.length, appended: appends.length }
}
