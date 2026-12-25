import { getAveragePrice as comparablePrice, getDisplayPrice } from './price.js'

function median(values) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

// One market can publish several rows of one product in the same week, and they are
// NOT the same price: a weight class (Tovljenici 80-120 kg = 230, over 120 kg = 200),
// the origin (domestic cucumbers 130, imported from Greece 330) or the packaging.
// Averaging them gives a price nobody published. This is the one place that tells such
// rows apart; the product pages for all of Serbia (productHub.js), the price check
// (suspiciousPrice.js) and the homepage's price drops (weeklyDrops.js) all use it.
//
// - weight class: the row's Velicina when it is a weight ("80-120kg", ">120kg", "<=15kg");
//   "sve težine" and size words ("srednja") are no class
// - origin: "Uvoz(Grčka)" is an import from Grčka; "Domaće" and an empty Poreklo are domestic
// - packaging: when a market lists a standard packaging ("standardno" or none) next to
//   others ("posebno", "džak 25kg"), the standard one is the price

const CLASS_RANGE = /^(\d+)\s*-\s*(\d+)\s*kg$/i
const CLASS_OVER = /^>=?\s*(\d+)\s*kg$/i
const CLASS_UNDER = /^<=?\s*(\d+)\s*kg$/i

// { key, sr, en } of a weight class, or null (no class).
export function weightClassOf(row) {
  const raw = String(row.Velicina ?? '').trim()
  if (!raw) return null
  let match = raw.match(CLASS_RANGE)
  if (match) return { key: `${match[1]}-${match[2]}`, sr: `${match[1]}–${match[2]} kg`, en: `${match[1]}–${match[2]} kg`, from: Number(match[1]) }
  match = raw.match(CLASS_OVER)
  if (match) return { key: `>${match[1]}`, sr: `preko ${match[1]} kg`, en: `over ${match[1]} kg`, from: Number(match[1]) + 0.5 }
  match = raw.match(CLASS_UNDER)
  if (match) return { key: `<${match[1]}`, sr: `do ${match[1]} kg`, en: `up to ${match[1]} kg`, from: 0 }
  return null
}

export const weightClassKey = (row) => weightClassOf(row)?.key ?? ''

// { type: 'domestic' | 'import', country }
export function originOf(row) {
  const raw = String(row.Poreklo ?? '').trim()
  const match = raw.match(/^uvoz\s*\((.*)\)$/i)
  // "Uvoz(uvoz)" says import and nothing more: no country.
  if (match) return { type: 'import', country: /^uvoz$/i.test(match[1].trim()) ? '' : match[1].trim() }
  if (/^uvoz/i.test(raw)) return { type: 'import', country: '' }
  return { type: 'domestic', country: '' }
}

const originKey = (row) => {
  const { type, country } = originOf(row)
  return type === 'import' ? `import:${country}` : 'domestic'
}

// Rows that are different offers of a market never share this key.
export const offerKey = (row) => `${weightClassKey(row)}|${originOf(row).type}`

const isStandardPacking = (row) => {
  const packing = String(row.Pakovanje ?? '').trim().toLowerCase()
  return packing === '' || packing === 'standardno'
}

// The rows to quote: those of the standard packaging when the market lists one next to others.
export function standardRows(rows) {
  const standard = rows.filter(isStandardPacking)
  return standard.length > 0 ? standard : rows
}

// The rows of ONE market, one product section and one weight class (all published
// at the same time) -> its offers, and the price the market stands for.
//   offers: [{ origin: 'domestic'|'import', country, price, min, max, counted }]
//   the market's price: the domestic offer; an import only when there is no domestic one
// Rows of a packaging other than the standard one are ignored when a standard exists.
export function summarizeMarketOffers(rows) {
  const used = standardRows(rows)
  const groups = new Map()
  for (const row of used) {
    const key = originKey(row)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  const offers = Array.from(groups.values()).map((group) => {
    const prices = group.map(comparablePrice).filter((price) => price !== null)
    const edges = group.map(getDisplayPrice).filter(Boolean).flatMap((price) => (price.type === 'range' ? [price.min, price.max] : [price.value]))
    const origin = originOf(group[0])
    return {
      origin: origin.type,
      country: origin.country,
      price: median(prices),
      min: edges.length > 0 ? Math.min(...edges) : null,
      max: edges.length > 0 ? Math.max(...edges) : null,
      counted: false,
      rows: group,
    }
  })
  offers.sort((a, b) => (a.origin === b.origin ? a.country.localeCompare(b.country, 'sr') : a.origin === 'domestic' ? -1 : 1))
  const domestic = offers.filter((offer) => offer.origin === 'domestic')
  const counted = domestic.length > 0 ? domestic : offers
  for (const offer of counted) offer.counted = true
  const price = median(counted.map((offer) => offer.price).filter((value) => value !== null))
  return { offers, price }
}
