import { parseMesto } from './market.js'
import { getRowTime } from './week.js'
import { resolveUnit } from './unit.js'
import { weightClassOf, summarizeMarketOffers, pickRow } from './offers.js'
import { median, marketOf } from './suspiciousPrice.js'
import { marketKindOf } from './productHub.js'
import { isFreshRow, lastPriceLabel } from '../data/freshness.js'
import { isJkpRow, publishedRangeOf } from './publishedPrice.js'

// A midpoint only when JKP really published a range: one price (min = max) is just that price.
const isPublishedRange = (row) => isJkpRow(row) && row.CenaMin !== row.CenaMax
const isMidpoint = (rows) => rows.every(isJkpRow) && rows.some(isPublishedRange)

// What the product page compares. Two prices are only comparable when they are the same
// SECTION: the same product group (data/productHubs.js, so "Kupus" and "Kupus (sve
// sorte)" are one product and Beograd's JKP rows join the STIPS ones), the same variant
// (white / red potatoes), the same unit of measure and the same weight class. Nothing
// is ever averaged across sections or across domestic and imported offers
// (utils/offers.js: a market stands for its domestic offer). The same rules as /cena.
//
// And only markets of the same KIND are compared (green with green, wholesale with
// wholesale, livestock with livestock, procurement with procurement): a wholesale
// price next to a retail one says nothing about the city.

// hubs: the "hubs" list of latest.json ({ slug, names, variantByName? }).
export function makeSectionOf(hubs = []) {
  const byName = new Map()
  for (const hub of hubs) for (const name of hub.names ?? []) byName.set(name, hub)
  return (row) => {
    const hub = byName.get(row.Proizvod)
    const group = hub ? hub.slug : row.Proizvod
    const variant = hub?.variantByName ? (hub.variantByName[row.Proizvod] ?? 'rest') : '_'
    const unit = resolveUnit(row.JedMere, row.Kategorija)
    const cls = weightClassOf(row)
    return { key: `${group}|${variant}|${unit}|${cls?.key ?? ''}`, group, variant, unit, cls }
  }
}

// The group and variant the page is about (from the row its URL resolves to).
export function pageTargetOf(sectionOf, row) {
  const { group, variant } = sectionOf(row)
  return { group, variant }
}

const isTarget = (section, target) => section.group === target.group && section.variant === target.variant

// The newest record(s) of every market: Map(market -> { time, rows }).
function newestByMarket(rows, marketKey) {
  const byMarket = new Map()
  for (const row of rows) {
    const time = getRowTime(row)
    if (time === null) continue
    const key = marketKey(row)
    const entry = byMarket.get(key)
    if (!entry || time > entry.time) byMarket.set(key, { time, rows: [row] })
    else if (time === entry.time) entry.rows.push(row)
  }
  return byMarket
}

const bySectionOrder = (a, b) => (a.cls?.from ?? 0) - (b.cls?.from ?? 0)

// Each city's price of the product, per section, among the markets of ONE kind.
// A city with several markets of that kind is its MEDIAN (`median: true`, `markets: N`);
// with one it is that market's price. Fresh records only (`isFresh`). Cheapest first.
// -> [{ key, unit, cls, entries: [{ grad, price, midpoint, markets, median }] }]
export function computeCityComparisons(itemRows, { isFresh = () => true, sectionOf, kind, target }) {
  const sections = new Map()
  for (const row of itemRows) {
    if (!isFresh(row) || marketKindOf(row.Mesto) !== kind) continue
    const section = sectionOf(row)
    if (!isTarget(section, target)) continue
    if (!sections.has(section.key)) sections.set(section.key, { ...section, rows: [] })
    sections.get(section.key).rows.push(row)
  }
  return Array.from(sections.values())
    .map(({ rows, key, unit, cls }) => {
      const byCity = new Map()
      for (const { rows: marketRows } of newestByMarket(rows, marketOf).values()) {
        const price = summarizeMarketOffers(marketRows).price
        if (price === null) continue
        const { grad } = parseMesto(marketRows[0].Mesto)
        if (!byCity.has(grad)) byCity.set(grad, [])
        byCity.get(grad).push({ price, jkp: isMidpoint(marketRows) })
      }
      const entries = Array.from(byCity, ([grad, markets]) => ({
        grad,
        price: median(markets.map((entry) => entry.price)),
        midpoint: markets.every((entry) => entry.jkp),
        markets: markets.length,
        median: markets.length > 1,
      })).sort((a, b) => a.price - b.price || a.grad.localeCompare(b.grad, 'sr'))
      return { key, unit, cls, entries }
    })
    .filter((section) => section.entries.length > 0)
    .sort(bySectionOrder)
}

// The markets of one city, per section: every kind is listed (with its kind, so the
// chart can say "wholesale"), the stale ones apart. `lead` marks the markets of the
// page's own kind - only those make the cheapest / priciest.
// -> [{ key, unit, cls, entries: [{ pijaca, kind, price, midpoint, stale, lastDate, lead }] }]
export function computeMarketComparisons(itemRows, { grad, sectionOf, target, kind, reference }) {
  const sections = new Map()
  for (const row of itemRows) {
    if (parseMesto(row.Mesto).grad !== grad) continue
    const section = sectionOf(row)
    if (!isTarget(section, target)) continue
    if (!sections.has(section.key)) sections.set(section.key, { ...section, rows: [] })
    sections.get(section.key).rows.push(row)
  }
  return Array.from(sections.values())
    .map(({ rows, key, unit, cls }) => {
      const entries = []
      for (const { rows: marketRows } of newestByMarket(rows, (row) => parseMesto(row.Mesto).pijaca).values()) {
        const price = summarizeMarketOffers(marketRows).price
        if (price === null) continue
        const shown = pickRow(marketRows) ?? marketRows[0]
        const marketKind = marketKindOf(shown.Mesto)
        entries.push({
          pijaca: parseMesto(shown.Mesto).pijaca,
          row: shown,
          kind: marketKind,
          price,
          midpoint: isMidpoint(marketRows),
          stale: reference ? !isFreshRow(shown, reference) : false,
          lastDate: lastPriceLabel(shown),
          lead: marketKind === kind,
        })
      }
      entries.sort((a, b) => a.price - b.price || a.pijaca.localeCompare(b.pijaca, 'sr'))
      return { key, unit, cls, entries }
    })
    .filter((section) => section.entries.length > 0)
    .sort(bySectionOrder)
}

// What the product header shows: the sections with a FRESH price, big (`shown`), and the old ones
// small under them (`older`: "ovčije mleko: 1300 RSD/kg · Poslednja cena: ..."). When no section is
// fresh, the page says "no current data" and shows all of them as last prices (`noCurrent`).
export function splitCurrentSections(sections) {
  const fresh = sections.filter((section) => !section.stale)
  if (fresh.length === 0) return { shown: sections, older: [], noCurrent: sections.length > 0 }
  return { shown: fresh, older: sections.filter((section) => section.stale), noCurrent: false }
}

// The market the page is about, per section: its own newest record, its price
// (the domestic offer), the published range for JKP.
// -> [{ key, unit, cls, price, rangeText, sourceLabel, stale, lastDate }]
export function computeCurrentSections(itemRows, { grad, pijaca, sectionOf, target, reference }) {
  const sections = new Map()
  for (const row of itemRows) {
    const parsed = parseMesto(row.Mesto)
    if (parsed.grad !== grad || parsed.pijaca !== pijaca) continue
    const section = sectionOf(row)
    if (!isTarget(section, target)) continue
    if (!sections.has(section.key)) sections.set(section.key, { ...section, rows: [] })
    sections.get(section.key).rows.push(row)
  }
  const result = []
  for (const { rows, key, unit, cls } of sections.values()) {
    let latest = null
    for (const entry of newestByMarket(rows, () => 'x').values()) latest = entry
    if (!latest) continue
    const summary = summarizeMarketOffers(latest.rows)
    const price = summary.price
    if (price === null) continue
    const first = pickRow(latest.rows) ?? latest.rows[0]
    const counted = summary.offers.find((offer) => offer.counted)
    result.push({
      key,
      unit,
      cls,
      row: first,
      price,
      // the prices the source lists when it lists several for this offer (null otherwise)
      multiple: summary.multiple,
      // the source's own comment of the row the price comes from, as published
      comment: String(counted?.picked?.Komentar ?? '').trim(),
      rangeText: isJkpRow(first) ? publishedRangeOf(latest.rows) : '',
      rawUnit: first.JedMere,
      kategorija: first.Kategorija,
      mesto: first.Mesto,
      source: first.Source,
      stale: reference ? !isFreshRow(first, reference) : false,
      lastDate: lastPriceLabel(first),
    })
  }
  return result.sort(bySectionOrder)
}
