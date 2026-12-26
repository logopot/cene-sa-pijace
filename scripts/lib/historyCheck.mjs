import { parseMesto } from '../../src/utils/market.js'
import { getRowTime } from '../../src/utils/week.js'
import { hasPrice } from '../../src/utils/price.js'
import { breedOf, goodsOf } from '../../src/data/goodsComments.js'
import { makeSectionOf } from '../../src/utils/comparison.js'
import { buildHistorySeries } from '../../src/utils/historySeries.js'

// The check of the price-history chart against the source. For every market, every variety
// (the tabs of the product page) the chart can draw, every point of every line must BE a
// price the source published for that week, market, variety and weight class: the most common
// price (or the middle of the range) of one row, or - JKP - the middle of one published range.
// A mean of two varieties, classes or origins is not among those numbers, so it fails.
// The build stops when one point does not match (scripts/generate-data.mjs).

// The prices a raw row can stand for, worked out here from the row alone (no shared code with
// the chart): STIPS - CenaDom, else the middle of min and max; JKP - the middle of min and max.
function candidates(row) {
  if (row.Source) {
    if (hasPrice(row.CenaMin) && hasPrice(row.CenaMax)) return [(row.CenaMin + row.CenaMax) / 2]
  } else if (hasPrice(row.CenaDom)) return [row.CenaDom]
  if (hasPrice(row.CenaMin) && hasPrice(row.CenaMax)) return [(row.CenaMin + row.CenaMax) / 2]
  return [row.CenaDom, row.CenaMin, row.CenaMax].filter(hasPrice).slice(0, 1)
}

// the history as text with every object's keys in sorted order (the order the keys were added in is no difference)
const canonical = (value) => JSON.stringify(value, (_key, item) => (item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item))

const classKeyOf = (row) => {
  const raw = String(row.Velicina ?? '').trim()
  const sub = breedOf(row)?.key ?? goodsOf(row)?.key
  const withSub = (weight) => (sub ? weight + '~' + sub : weight)
  let m = raw.match(/^(\d+)\s*-\s*(\d+)\s*kg$/i)
  if (m) return withSub(m[1] + '-' + m[2])
  m = raw.match(/^>=?\s*(\d+)\s*kg$/i)
  if (m) return withSub('>' + m[1])
  m = raw.match(/^<=?\s*(\d+)\s*kg$/i)
  return withSub(m ? '<' + m[1] : '')
}

// rows: the sheet's priced rows (after the source preference); hubs: the "hubs" list of latest.json.
// -> { checked, problems: [text], ambiguous }  (ambiguous: points where the source published
// several different prices for the same market, week and variety - the chart took one of them)
export function verifyHistory({ rows, hubs, build = buildHistorySeries }) {
  const sectionOf = makeSectionOf(hubs)
  const published = new Map() // grad|pijaca|time|source|variety|class (class '*' = any) -> Set of prices
  const cities = new Map() // grad -> variety -> rows
  const markets = new Set()
  const add = (key, row) => {
    if (!published.has(key)) published.set(key, new Set())
    for (const price of candidates(row)) published.get(key).add(price)
  }
  for (const row of rows) {
    const time = getRowTime(row)
    if (time === null) continue
    const { grad, pijaca } = parseMesto(row.Mesto)
    const section = sectionOf(row)
    const variety = `${section.group}|${section.variant}|${section.unit}`
    const base = `${grad}|${pijaca}|${time}|${row.Source ? 'JKP' : 'STIPS'}|${variety}`
    add(`${base}|*`, row)
    add(`${base}|${classKeyOf(row)}`, row)
    if (!cities.has(grad)) cities.set(grad, new Map())
    if (!cities.get(grad).has(variety)) cities.get(grad).set(variety, [])
    cities.get(grad).get(variety).push(row)
    markets.add(`${grad}|${pijaca}|${variety}`)
  }

  const problems = []
  let checked = 0
  let ambiguous = 0
  for (const marketKey of markets) {
    const [grad, pijaca, ...rest] = marketKey.split('|')
    const variety = rest.join('|')
    const cityRows = cities.get(grad).get(variety)
    const { series, history } = build(cityRows, grad, pijaca)
    // The same chart whatever the order of the source rows.
    const flipped = build([...cityRows].reverse(), grad, pijaca)
    if (canonical(flipped.history) !== canonical(history)) problems.push('history ' + grad + ' / ' + pijaca + ' / ' + variety + ': the chart depends on the order of the source rows')
    for (const line of series) {
      const market = line.role === 'reference' ? 'Kvantaška pijaca' : pijaca
      for (const point of history) {
        const value = point[line.key]
        if (value === null || value === undefined) continue
        checked += 1
        const found = published.get(`${grad}|${market}|${point.time}|${line.kind === 'jkp' ? 'JKP' : 'STIPS'}|${variety}|${line.cls ? line.cls.key : '*'}`) ?? new Set()
        if (point.multi?.[line.key]) ambiguous += 1
        if (!found.has(value)) problems.push(`history ${grad} / ${market} / ${variety} / ${point.weekLabel}: ${value} is not a published price (source: ${[...found].join(', ') || 'no row'})`)
      }
    }
  }
  return { checked, problems, ambiguous }
}
