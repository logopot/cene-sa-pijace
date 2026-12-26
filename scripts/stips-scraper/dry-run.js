// A dry run: downloads ONE category / market / week from STIPS and prints the rows the scraper
// WOULD write. It never touches Google Sheets (nothing of googleapis or sheetsClient is loaded),
// writes no file and changes no workflow. At least one second passes between two requests.
//
//   node dry-run.js                                   Meso, Sombor-stočna, week 50 of 2026
//   STIPS_DRY_CATEGORY=Meso STIPS_DRY_MARKET="Sombor-stočna" STIPS_DRY_YEAR=2026 STIPS_DRY_WEEK=50 node dry-run.js
import { CATEGORIES } from './src/categories.js'
import { listWeeks, listMarketsForCategory, fetchPriceTable } from './src/stipsClient.js'

const PAUSE_MS = 1100
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS))

const categoryName = process.env.STIPS_DRY_CATEGORY || 'Meso'
const marketPart = (process.env.STIPS_DRY_MARKET || 'Sombor-stočna').toLowerCase()
const year = Number(process.env.STIPS_DRY_YEAR || 2026)
const weekNumber = String(process.env.STIPS_DRY_WEEK || 50)

const category = CATEGORIES.find((entry) => entry.name === categoryName)
if (!category) throw new Error(`Unknown category "${categoryName}"`)

const weeks = await listWeeks(year)
await pause()
const week = weeks.find((entry) => entry.label.startsWith(`${weekNumber}.`))
if (!week) throw new Error(`Week ${weekNumber} of ${year} not found`)
const markets = await listMarketsForCategory(category.id)
await pause()
const market = markets.find((entry) => entry.name.toLowerCase().includes(marketPart))
if (!market) throw new Error(`No market like "${marketPart}" in ${categoryName}`)

console.log(`DRY RUN (nothing is written): ${category.name} / ${market.name} / ${week.label}`)
const products = await fetchPriceTable({ kategorijaId: category.id, godina: year, nedeljaId: week.id, mestoId: market.id })
for (const product of products) {
  console.log(
    [product.proizvod, product.velicina || '-', `Rasa=${product.rasa || '-'}`, `min ${product.cenaMin}`, `max ${product.cenaMax}`, `dom ${product.cenaDom}`, `unit=${product.jedMere || '-'}`, `Komentar=${product.komentar || '-'}`].join(' | '),
  )
}
console.log(`${products.length} rows`)
