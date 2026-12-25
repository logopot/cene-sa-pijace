import { getDisplayPrice, formatPriceValue } from './price.js'

// JKP Beogradske pijace publishes a RANGE (400-1000) or one price - never a "most common
// price". The sheet's CenaDom of a JKP row is the middle of that range, computed by our
// scraper: it serves sorting, charts, medians and price drops, but is never presented as
// the price. Only STIPS publishes a most common price (CenaDom).
export const isJkpRow = (row) => Boolean(row?.Source)

// The price as the source published it: "400–1000" for a range, "700" for one price
// (also when min = max); '' when the row carries no price.
export function publishedRangeText(row) {
  const price = getDisplayPrice(row)
  if (!price) return ''
  if (price.type === 'single') return formatPriceValue(price.value)
  return price.min === price.max ? formatPriceValue(price.min) : `${formatPriceValue(price.min)}–${formatPriceValue(price.max)}`
}

// The same for several rows of one market and time (variants): from the lowest published
// minimum to the highest published maximum.
export function publishedRangeOf(rows) {
  const edges = rows.map(getDisplayPrice).filter(Boolean).flatMap((price) => (price.type === 'range' ? [price.min, price.max] : [price.value]))
  if (edges.length === 0) return ''
  return publishedRangeText({ CenaMin: Math.min(...edges), CenaMax: Math.max(...edges) })
}
