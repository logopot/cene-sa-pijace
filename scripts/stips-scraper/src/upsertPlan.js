// The pure part of the sheet upsert: which sheet rows an incoming scrape updates in place and
// which it appends. No Google, no network - so it can be tested.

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
const LEGACY_KEY_COLUMNS = ['Godina', 'Nedelja', 'Kategorija', 'Mesto', 'Proizvod', 'Velicina', 'Pakovanje', 'Poreklo']
const KEY_COLUMNS = [...LEGACY_KEY_COLUMNS, 'Rasa']

const keyOf = (row, columns) => columns.map((column) => String(row[column] ?? '')).join('|')

// 1 -> A, 26 -> Z, 27 -> AA
export function columnLetter(number) {
  let letter = ''
  for (let n = number; n > 0; n = Math.floor((n - 1) / 26)) letter = String.fromCharCode(65 + ((n - 1) % 26)) + letter
  return letter
}

// columns: the sheet's own header row (the order the sheet has, which may lack the newest columns)
// existingValues: the sheet's rows below the header, as arrays in the sheet's column order
// rows: the scraped rows (objects by column name)
// -> { updates: [{ rowNumber, values }], appends: [values] }, `values` in the SHEET'S column order.
//
// - A row is matched to a sheet row by its key (week, category, market, product, size, packaging,
//   origin and breed). Rows with the same key claim DIFFERENT sheet rows one after the other, so two
//   rows of the source that differ only in their comment are two rows, never one overwritten.
// - A scraped row with a breed that finds no row of that breed may fill in an OLD row of the same
//   week/market/product that has no breed yet (the sheet before the "Rasa" column): that row is
//   updated in place, so adding the column creates no duplicates. Each old row is used once.
export function planUpsert(columns, existingValues, rows) {
  const claimable = new Map() // exact key -> sheet row numbers not yet claimed
  const legacy = new Map() // legacy key -> sheet row numbers with no breed, not yet claimed
  existingValues.forEach((values, index) => {
    const record = Object.fromEntries(columns.map((column, i) => [column, values[i] ?? '']))
    const rowNumber = index + 2 // header row + 1-based
    const exact = keyOf(record, KEY_COLUMNS)
    if (!claimable.has(exact)) claimable.set(exact, [])
    claimable.get(exact).push(rowNumber)
    if (!record.Rasa) {
      const old = keyOf(record, LEGACY_KEY_COLUMNS)
      if (!legacy.has(old)) legacy.set(old, [])
      legacy.get(old).push(rowNumber)
    }
  })

  const used = new Set()
  const take = (list) => {
    while (list && list.length > 0) {
      const rowNumber = list.shift()
      if (!used.has(rowNumber)) {
        used.add(rowNumber)
        return rowNumber
      }
    }
    return null
  }

  const updates = []
  const appends = []
  for (const row of rows) {
    const values = columns.map((column) => row[column] ?? '')
    const rowNumber = take(claimable.get(keyOf(row, KEY_COLUMNS))) ?? (row.Rasa ? take(legacy.get(keyOf(row, LEGACY_KEY_COLUMNS))) : null)
    if (rowNumber) updates.push({ rowNumber, values })
    else appends.push(values)
  }
  return { updates, appends }
}
