import { getAveragePrice } from './price.js'
import { resolveUnit } from './unit.js'
import { getRowTime } from './week.js'
import { isFreshRow } from '../data/freshness.js'
import { offerKey } from './offers.js'

// Protection against typing errors in the source data (a price entered with an extra
// zero: 1200 instead of 120 for potatoes). ONE function decides, and everything that
// must not be fooled by such a price asks it: the homepage's "biggest price drops"
// (utils/weeklyDrops.js) and the product pages for the whole country (utils/productHub.js).
// Raw data is never changed and the page of a single market keeps showing its price
// exactly as the source published it.
//
// A price is SUSPICIOUS when it is more than SUSPICIOUS_RATIO times the median of the
// fresh prices of the same product in the same unit of measure, or less than
// 1/SUSPICIOUS_RATIO of it - judged only when at least MIN_MARKETS markets report that
// product, so a rare product with a handful of prices is never second-guessed.
export const SUSPICIOUS_RATIO = 4
export const MIN_MARKETS = 6

// The price a row stands for in this comparison (CenaDom, else the middle of its range).
export const comparablePrice = getAveragePrice

export function median(values) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

// Same product (exact sheet name) in the same unit of measure, weight class and kind of
// origin (utils/offers.js): 80-120 kg pigs are never judged against over-120 kg pigs,
// nor domestic cucumbers against imported ones.
export function productUnitKey(row) {
  return `${row.Proizvod}|${resolveUnit(row.JedMere, row.Kategorija)}|${offerKey(row)}`
}

// Is `price` far from `reference` (a median)? Without a reference (not enough markets)
// nothing is suspicious.
export function isSuspiciousPrice(price, reference) {
  if (!Number.isFinite(price) || !Number.isFinite(reference) || reference <= 0) return false
  return price > reference * SUSPICIOUS_RATIO || price < reference / SUSPICIOUS_RATIO
}

export const marketOf = (row) => `${row.Mesto}|${row.Source ?? ''}`

// The median price per "product|unit" over the given records, one price per market
// (a market's own median when it reports several rows), for the keys that have at
// least MIN_MARKETS markets. `records`: [{ row, market }] already narrowed to what
// counts (the fresh rows, or the rows of one week).
export function medianByProduct(records) {
  const byKey = new Map()
  for (const { row, market } of records) {
    const price = comparablePrice(row)
    if (price === null) continue
    const key = productUnitKey(row)
    if (!byKey.has(key)) byKey.set(key, new Map())
    const markets = byKey.get(key)
    if (!markets.has(market)) markets.set(market, [])
    markets.get(market).push(price)
  }
  const medians = new Map()
  for (const [key, markets] of byKey) {
    if (markets.size < MIN_MARKETS) continue
    medians.set(key, median(Array.from(markets.values(), median)))
  }
  return medians
}

// Each market's newest record(s) of a product (rows sharing the newest time all stay).
function newestPerMarket(rows) {
  const newest = new Map()
  for (const row of rows) {
    const time = getRowTime(row)
    if (time === null) continue
    const key = `${marketOf(row)}|${productUnitKey(row)}`
    const entry = newest.get(key)
    if (!entry || time > entry.time) newest.set(key, { time, rows: [row] })
    else if (time === entry.time) entry.rows.push(row)
  }
  return Array.from(newest.values()).flatMap((entry) => entry.rows)
}

// Judges the CURRENT prices: the reference of a product is the median of the fresh
// prices (see data/freshness.js), each market counted by its newest record.
// Returns { isSuspicious(row), medians }.
export function buildCurrentPriceCheck(rows, reference) {
  const fresh = newestPerMarket(rows.filter((row) => isFreshRow(row, reference))).map((row) => ({ row, market: marketOf(row) }))
  const medians = medianByProduct(fresh)
  return {
    medians,
    isSuspicious(row) {
      return isSuspiciousPrice(comparablePrice(row), medians.get(productUnitKey(row)))
    },
  }
}
