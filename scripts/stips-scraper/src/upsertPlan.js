// The pure part of the sheet upsert and of the breed backfill: which sheet rows an incoming scrape
// updates in place, which it appends, and which old rows get their breed. No Google, no network -
// so it can be tested.

export const HEADER = [
  'Godina',
  'Nedelja',
  'NedeljaOpis',
  'Kategorija',
  'Mesto',
  'RBr',
  'Proizvod',
  'Velicina',
  'Pakovanje',
  'Poreklo',
  'JedMere',
  'CenaMin',
  'CenaMax',
  'CenaDom',
  'Trend',
  'Ponuda',
  'Komentar',
  'ScrapedAt',
  // Added later, ALWAYS at the end: the existing columns keep their places.
  'Rasa',
]

// Columns that make a price row unique for a given scrape run.
const GROUP_COLUMNS = ['Godina', 'Nedelja', 'Kategorija', 'Mesto', 'Proizvod', 'Velicina', 'Pakovanje', 'Poreklo']
const KEY_COLUMNS = [...GROUP_COLUMNS, 'Rasa']

const keyOf = (row, columns) => columns.map((column) => String(row[column] ?? '')).join('|')
const priceTriple = (row) => [row.CenaMin, row.CenaMax, row.CenaDom].map((value) => (value === null || value === undefined || value === '' ? '' : String(Number(String(value).replace(',', '.'))))).join('/')

// 1 -> A, 26 -> Z, 27 -> AA
export function columnLetter(number) {
  let letter = ''
  for (let n = number; n > 0; n = Math.floor((n - 1) / 26)) letter = String.fromCharCode(65 + ((n - 1) % 26)) + letter
  return letter
}

const recordOf = (columns, values) => Object.fromEntries(columns.map((column, i) => [column, values[i] ?? '']))

// columns: the sheet's own header row (the order the sheet has, which may lack the newest columns)
// existingValues: the sheet's rows below the header, as arrays in the sheet's column order
// rows: the scraped rows (objects by column name)
// -> { updates: [{ rowNumber, values }], appends: [values], blocked: [{ row, reason }] }
//    `values` in the SHEET'S column order.
//
// - A row is matched to a sheet row by its key (week, category, market, product, size, packaging,
//   origin and breed). Rows with the same key claim DIFFERENT sheet rows one after the other, so two
//   rows of the source that differ only in their comment are two rows, never one overwritten.
// - A scraped row WITH a breed that finds no row of that breed while the sheet still holds a row of
//   the same week/market/product WITHOUT a breed is BLOCKED, not appended: appending would duplicate
//   the old row. The breed of old rows is filled in by the backfill (planRasaBackfill), which runs first.
export function planUpsert(columns, existingValues, rows) {
  const claimable = new Map() // exact key -> sheet row numbers not yet claimed
  const withoutBreed = new Map() // group key -> number of old rows with no breed
  existingValues.forEach((values, index) => {
    const record = recordOf(columns, values)
    const rowNumber = index + 2 // header row + 1-based
    const exact = keyOf(record, KEY_COLUMNS)
    if (!claimable.has(exact)) claimable.set(exact, [])
    claimable.get(exact).push(rowNumber)
    if (!record.Rasa) {
      const group = keyOf(record, GROUP_COLUMNS)
      withoutBreed.set(group, (withoutBreed.get(group) ?? 0) + 1)
    }
  })

  const updates = []
  const appends = []
  const blocked = []
  for (const row of rows) {
    const values = columns.map((column) => row[column] ?? '')
    const list = claimable.get(keyOf(row, KEY_COLUMNS))
    const rowNumber = list && list.length > 0 ? list.shift() : null
    if (rowNumber) updates.push({ rowNumber, values })
    else if (row.Rasa && (withoutBreed.get(keyOf(row, GROUP_COLUMNS)) ?? 0) > 0) {
      blocked.push({ row, reason: 'the sheet still has a row of this product without a breed - run the Rasa backfill first' })
    } else appends.push(values)
  }
  return { updates, appends, blocked }
}

// The breed of OLD rows (no Rasa yet), from a fresh download of the same week and market.
// existing: [{ rowNumber, record }]  scraped: rows with a Rasa (objects by column name)
// -> { fill: [{ rowNumber, rasa }], skipped: [{ rowNumber, reason }] }
//
// NEVER a guess. Inside one group (week, category, market, product, size, packaging, origin):
//  - an old row is matched to the scraped row with the SAME prices (min, max, most common);
//  - exactly one such scraped row -> its breed;
//  - several with the SAME breed -> that breed; several with different breeds, or none, or two old
//    rows claiming the same scraped row -> the old row is skipped and reported.
export function planRasaBackfill(existing, scraped) {
  const byGroup = new Map()
  for (const row of scraped) {
    const group = keyOf(row, GROUP_COLUMNS)
    if (!byGroup.has(group)) byGroup.set(group, [])
    byGroup.get(group).push(row)
  }
  const fill = []
  const skipped = []
  const claims = new Map() // scraped row -> old row numbers
  const decided = []
  for (const { rowNumber, record } of existing) {
    const candidates = byGroup.get(keyOf(record, GROUP_COLUMNS)) ?? []
    if (candidates.length === 0) {
      skipped.push({ rowNumber, reason: 'STIPS returned no row of this product for that week and market' })
      continue
    }
    const same = candidates.filter((row) => priceTriple(row) === priceTriple(record))
    if (same.length === 0) {
      skipped.push({ rowNumber, reason: `no scraped row has the prices ${priceTriple(record)} (STIPS has ${candidates.map((row) => `${row.Rasa} ${priceTriple(row)}`).join('; ')})` })
      continue
    }
    const breeds = new Set(same.map((row) => row.Rasa))
    if (breeds.size > 1) {
      skipped.push({ rowNumber, reason: `the same prices belong to several breeds (${[...breeds].join(', ')})` })
      continue
    }
    for (const row of same) {
      if (!claims.has(row)) claims.set(row, [])
      claims.get(row).push(rowNumber)
    }
    decided.push({ rowNumber, rasa: same[0].Rasa, rows: same })
  }
  for (const entry of decided) {
    // two old rows with identical prices for one scraped row (or for scraped rows of one breed): not told apart
    const rivals = new Set(entry.rows.flatMap((row) => claims.get(row)))
    const sameBreedRows = entry.rows.length
    if (rivals.size > sameBreedRows) skipped.push({ rowNumber: entry.rowNumber, reason: 'two old rows match the same scraped row - not told apart' })
    else fill.push({ rowNumber: entry.rowNumber, rasa: entry.rasa })
  }
  return { fill, skipped }
}
