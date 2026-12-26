import { parseMesto } from './market.js'
import { getRowTime, getRowRangeLabel, getRowLabel } from './week.js'
import { resolveUnit } from './unit.js'
import { weekIndexOf } from './weeklyDrops.js'
import { addSegments } from './historySeries.js'
import { slugify, normalizeProductName } from './productId.js'
import { median, comparablePrice, marketOf, buildCurrentPriceCheck } from './suspiciousPrice.js'
import { hasPrice } from './price.js'
import { offerKey, weightClassOf, weightClassKey, summarizeMarketOffers } from './offers.js'
import { isFreshRow, rowDay, isoOfDay, FRESH_WEEKS_STIPS } from '../data/freshness.js'
import { MIN_HUB_MARKETS, MIN_HISTORY_MARKETS, MIN_MEDIAN_MARKETS } from '../data/hubLimits.js'

// The data behind a "price of a product in all of Serbia" page (/cena/kupus). Pure
// functions, run at build time (scripts/generate-data.mjs writes the result to
// public/data/hubs/<slug>.json, scripts/generate-seo-map.mjs reads the same numbers
// for the titles and descriptions); the browser and the HTML snapshot only RENDER
// the result (utils/hubView.js), so a page can never disagree with its snapshot.
//
// Rules:
// - A group (data/productHubs.js) may list several sheet names; they are one product.
// - Only FRESH records (data/freshness.js) are counted; a price that looks like a
//   typing error (utils/suspiciousPrice.js) is left out of every number and row.
// - Units of measure are never mixed: a group sold per kg and per piece has one
//   section for each. Variants with their own price (white / red potatoes) too.
// - A page exists once its group has fresh prices from MIN_HUB_MARKETS markets, and
//   never disappears: a group that once reached that is kept (state "stale", with
//   its last price) when the data ages.

export { MIN_HUB_MARKETS, MIN_HISTORY_MARKETS, MIN_MEDIAN_MARKETS }

// Too few markets for a median (fewer than MIN_MEDIAN_MARKETS)?
export const isFewMarkets = (markets) => markets < MIN_MEDIAN_MARKETS

// The prices of these markets as the sources published them: STIPS - its price, JKP - the edges
// of its range -> { min, max } (null without any).
export function publishedSpan(entries) {
  const values = entries.flatMap((entry) => (entry.source === 'JKP' ? [entry.min, entry.max] : [entry.price]))
  return values.length > 0 ? { min: Math.min(...values), max: Math.max(...values) } : null
}

// The fresh markets of a section (of one kind when given).
export const freshEntries = (section, kind) => section.rows.filter((entry) => !entry.stale && (!kind || entry.kind === kind))
export const MAX_HISTORY_WEEKS = 104
// A group without a main variant (apples) draws at most this many lines.
const MAX_CHART_LINES = 4

const DAY_MS = 24 * 60 * 60 * 1000

// ---- kinds of market --------------------------------------------------------------

// The market's kind, read from the type word of its Mesto ("Beograd-kvantaška pijaca",
// "Kalenić-Beograd-zelena pijaca", "Južno-bački-klanica"). Retail, wholesale (the
// Kvantaš), procurement and farm prices are different things and are labelled as such.
const KIND_BY_TYPE = {
  'zelena pijaca': 'green',
  'kvantaška pijaca': 'wholesale',
  'kvantaska pijaca': 'wholesale',
  maloprodaja: 'retail',
  klanica: 'procurement',
  klanice: 'procurement',
  gazdinstvo: 'farm',
  'stočna pijaca': 'livestock',
  'stocna pijaca': 'livestock',
  mlekara: 'dairy',
  silos: 'silo',
  pijaca: 'market',
}

// The order kinds are listed in.
export const KIND_ORDER = ['green', 'market', 'wholesale', 'retail', 'livestock', 'procurement', 'farm', 'dairy', 'silo', 'other']

export function marketKindOf(mesto) {
  return KIND_BY_TYPE[parseMesto(mesto).type] ?? 'other'
}

// ---- groups -------------------------------------------------------------------------

// Every name of a group (its names plus those of its variants).
export function hubNames(hub) {
  return Array.from(new Set([...hub.names, ...(hub.variants ?? []).flatMap((variant) => variant.names)]))
}

// name -> group; throws when a name is in two groups or a slug is used twice.
export function indexHubs(hubs) {
  const byName = new Map()
  const slugs = new Set()
  const slugsEn = new Set()
  for (const hub of hubs) {
    if (slugs.has(hub.slug) || slugsEn.has(hub.slugEn)) throw new Error(`product hub: slug used twice: ${hub.slug} / ${hub.slugEn}`)
    slugs.add(hub.slug)
    slugsEn.add(hub.slugEn)
    for (const name of hubNames(hub)) {
      if (byName.has(name)) throw new Error(`product hub: "${name}" is in both "${byName.get(name).slug}" and "${hub.slug}"`)
      byName.set(name, hub)
    }
  }
  return byName
}

// The configured groups plus one group for every product name of the data that none
// lists - a product a scraper adds later gets its page without anybody touching the
// config. Returns { hubs, added } (added: the new groups, for the build log).
export function resolveHubs(hubs, rows, { englishName = (name) => name, categoryOf = () => '' } = {}) {
  const byName = indexHubs(hubs)
  const slugs = new Set(hubs.map((hub) => hub.slug))
  const slugsEn = new Set(hubs.map((hub) => hub.slugEn))
  const missing = Array.from(new Set(rows.map((row) => row.Proizvod).filter((name) => name && !byName.has(name)))).sort((a, b) => a.localeCompare(b, 'sr'))
  const added = []
  const unique = (wanted, used) => {
    let candidate = wanted || 'proizvod'
    for (let n = 2; used.has(candidate); n += 1) candidate = `${wanted}-${n}`
    used.add(candidate)
    return candidate
  }
  for (const name of missing) {
    const sample = rows.find((row) => row.Proizvod === name)
    const sr = normalizeProductName(name) || name.trim()
    added.push({
      slug: unique(slugify(sr), slugs),
      slugEn: unique(slugify(englishName(name)), slugsEn),
      sr,
      en: englishName(name),
      category: categoryOf(sample?.Kategorija) || '',
      names: [name],
    })
  }
  return { hubs: [...hubs, ...added], added }
}

// The section of a name: the variant it belongs to ("_" for a group without variants,
// "rest" for the names no variant lists).
function variantKeyOf(hub, name) {
  if (!hub.variants?.length) return '_'
  return hub.variants.find((variant) => variant.names.includes(name))?.key ?? 'rest'
}

// A section is one variant, in one unit of measure, of one weight class.
const sectionKey = (variant, unit, cls) => `${variant}|${unit}|${cls}`
const sectionKeyOfRow = (hub, row) => sectionKey(variantKeyOf(hub, row.Proizvod), resolveUnit(row.JedMere, row.Kategorija), weightClassKey(row))

// ---- the model ------------------------------------------------------------------------

function bounds(values) {
  return { min: Math.min(...values), max: Math.max(...values) }
}

// One market's entry in a section: its own offers (utils/offers.js) reduced to the
// price the market stands for - the domestic offer, an import only when there is no
// domestic one. Other offers (the import next to a domestic price) are listed as
// `extra` and never counted. Nothing is averaged across classes, origins or packagings.
// A row of the source as the page shows it: the published name, class, origin, packaging
// and the three published prices - untouched (no rounding, no arithmetic). `t` is the
// record's time, which together with the rest identifies the row in the sheet.
function rawLine(row, counted, multiple = null) {
  const price = (value) => (hasPrice(value) ? value : null)
  return {
    n: row.Proizvod,
    v: row.Velicina ?? '',
    o: row.Poreklo ?? '',
    p: row.Pakovanje ?? '',
    min: price(row.CenaMin),
    max: price(row.CenaMax),
    dom: price(row.CenaDom),
    t: getRowTime(row),
    date: getRowRangeLabel(row),
    day: isoOfDay(rowDay(row)),
    source: row.Source ? 'JKP' : 'STIPS',
    counted,
    // the source's own comment, as published, and - on the row the price comes from - the other
    // prices the source lists for the same offer
    c: String(row.Komentar ?? '').trim(),
    multiple,
  }
}

function marketEntry(rows, stale) {
  const first = rows[0]
  const { grad, pijaca } = parseMesto(first.Mesto)
  const { offers, price } = summarizeMarketOffers(rows)
  const counted = offers.filter((offer) => offer.counted)
  const edges = counted.flatMap((offer) => [offer.min, offer.max]).filter((value) => value !== null)
  const newest = rows.reduce((best, row) => ((getRowTime(row) ?? 0) > (getRowTime(best) ?? 0) ? row : best), first)
  const day = rowDay(newest)
  // Every published row of the market for this section, in the order of the offers; the ones
  // that are not in the median (an import next to a domestic price, a special packaging) say so.
  const countedRows = new Set(counted.map((offer) => offer.picked))
  const lines = [...offers]
    .sort((a, b) => Number(b.counted) - Number(a.counted))
    .flatMap((offer) => [...offer.rows].sort((a, b) => Number(b === offer.picked) - Number(a === offer.picked) || (comparablePrice(a) ?? Infinity) - (comparablePrice(b) ?? Infinity) || (a.CenaMin ?? Infinity) - (b.CenaMin ?? Infinity) || (a.CenaMax ?? Infinity) - (b.CenaMax ?? Infinity)).map((row) => rawLine(row, countedRows.has(row), row === offer.picked ? offer.multiple : null)))
  for (const row of rows) if (!offers.some((offer) => offer.rows.includes(row))) lines.push(rawLine(row, false))
  const describe = (offer) => ({ origin: offer.origin, country: offer.country, price: offer.price, min: offer.min, max: offer.max })
  return {
    mesto: first.Mesto,
    grad,
    pijaca,
    kind: marketKindOf(first.Mesto),
    source: first.Source ? 'JKP' : 'STIPS',
    price,
    ...bounds(edges.length > 0 ? edges : [price]),
    origin: counted[0].origin,
    country: counted.length === 1 ? counted[0].country : '',
    extra: offers.filter((offer) => !offer.counted).map(describe),
    lines,
    date: getRowRangeLabel(newest),
    // The first day of the record (a STIPS week starts six days before its end) and its last.
    dayFrom: isoOfDay(newest.Date ? day : day - 6),
    day: isoOfDay(day),
    stale,
  }
}

function summarize(entries) {
  const prices = entries.map((entry) => entry.price)
  return { median: median(prices), ...bounds(prices), markets: entries.length }
}

const unique = (values) => Array.from(new Set(values))

// Builds the model of ONE group.
//   latest   the latest-rows dataset (two newest records per product/market/source)
//   check    buildCurrentPriceCheck(latest, reference): which prices are typing errors
//   history  every record of the group's products (for the weekly medians)
//
// A group is shown as SECTIONS: one per variant (data/productHubs.js), unit of measure
// and weight class, each with its own median, table and history. There is no median
// over sections. What the intro, the description and the chart talk about
// (`mode`, `introKeys`, `chartKeys`):
//   main     one section (the group's main variant; the biggest unit of it)
//   classes  the weight classes of the main variant (Tovljenici: 80-120 kg and over 120 kg)
//   range    a group with no main variant (apples, grapes...): the range of the
//            varieties' medians
export function buildHubModel({ hub, latest, history, reference, check }) {
  const names = new Set(hubNames(hub))

  // Each market's newest record(s) of each offer: product name, weight class, origin.
  const newest = new Map()
  for (const row of latest) {
    if (!names.has(row.Proizvod)) continue
    const time = getRowTime(row)
    if (time === null) continue
    const key = `${marketOf(row)}|${row.Proizvod}|${offerKey(row)}`
    const entry = newest.get(key)
    if (!entry || time > entry.time) newest.set(key, { time, rows: [row] })
    else if (time === entry.time) entry.rows.push(row)
  }

  let excluded = 0
  const flagged = []
  const sections = new Map()
  for (const { rows } of newest.values()) {
    for (const row of rows) {
      if (comparablePrice(row) === null) continue
      if (check.isSuspicious(row)) {
        // Left out of every number, but still listed in the table as published.
        excluded += 1
        flagged.push(row)
        continue
      }
      const key = sectionKeyOfRow(hub, row)
      if (!sections.has(key)) {
        sections.set(key, { key, variant: variantKeyOf(hub, row.Proizvod), unit: resolveUnit(row.JedMere, row.Kategorija), cls: weightClassOf(row), fresh: new Map(), stale: new Map() })
      }
      const section = sections.get(key)
      const bucket = isFreshRow(row, reference) ? section.fresh : section.stale
      const market = marketOf(row)
      if (!bucket.has(market)) bucket.set(market, [])
      bucket.get(market).push(row)
    }
  }

  // The rows that look like typing errors: listed in the table of their section, as published.
  const flaggedBySection = new Map()
  for (const row of flagged) {
    const key = sectionKeyOfRow(hub, row)
    if (!sections.has(key)) continue
    if (!flaggedBySection.has(key)) flaggedBySection.set(key, [])
    const { grad, pijaca } = parseMesto(row.Mesto)
    flaggedBySection.get(key).push({ mesto: row.Mesto, grad, pijaca, kind: marketKindOf(row.Mesto), stale: !isFreshRow(row, reference), href: '', line: rawLine(row, false) })
  }

  // The main variant first, then the others in the config's order, the unnamed rest last.
  const variantOrder = [hub.main ?? '_', '_', ...(hub.variants ?? []).map((variant) => variant.key), 'rest']
  const built = Array.from(sections.values()).map((section) => {
    // A market with a fresh price in a section is listed by that price alone.
    const fresh = Array.from(section.fresh.values(), (rows) => marketEntry(rows, false)).sort((a, b) => a.price - b.price || a.mesto.localeCompare(b.mesto, 'sr'))
    const stale = Array.from(section.stale.entries())
      .filter(([market]) => !section.fresh.has(market))
      .map(([, rows]) => marketEntry(rows, true))
      .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.mesto.localeCompare(b.mesto, 'sr')))

    const kinds = []
    for (const kind of KIND_ORDER) {
      const ofKind = fresh.filter((entry) => entry.kind === kind)
      if (ofKind.length > 0) kinds.push({ kind, ...summarize(ofKind) })
    }
    // The last known price of a section with nothing fresh: the median of the markets
    // whose newest record is the newest of the section.
    const lastDay = stale.length > 0 ? stale[0].day : ''
    const lastEntries = stale.filter((entry) => entry.day === lastDay)
    return {
      key: section.key,
      variant: section.variant,
      unit: section.unit,
      cls: section.cls ? { key: section.cls.key, sr: section.cls.sr, en: section.cls.en, from: section.cls.from, weight: section.cls.weight, sub: section.cls.sub } : null,
      overall: fresh.length > 0 ? summarize(fresh) : null,
      kinds,
      sources: unique(fresh.map((entry) => entry.source)).sort(),
      // From the first day of the oldest week to the last day of the newest one.
      dateFrom: fresh.map((entry) => entry.dayFrom).sort()[0] ?? '',
      dateTo: fresh.map((entry) => entry.day).sort().pop() ?? '',
      last: fresh.length === 0 && lastEntries.length > 0 ? { ...summarize(lastEntries), day: lastDay } : null,
      rows: [...fresh, ...stale],
      flagged: (flaggedBySection.get(section.key) ?? []).sort((a, b) => a.mesto.localeCompare(b.mesto, 'sr')),
    }
  })
  built.sort(
    (a, b) =>
      variantOrder.indexOf(a.variant) - variantOrder.indexOf(b.variant) ||
      (a.cls?.from ?? 0) - (b.cls?.from ?? 0) ||
      (b.overall?.markets ?? 0) - (a.overall?.markets ?? 0) ||
      b.rows.length - a.rows.length,
  )

  // What is shown: while the group has fresh prices, a section with nothing fresh (an
  // old unit of measure or class) is not. A group with nothing fresh shows its
  // sections' last prices.
  // A section of a kind of goods (breed, "male calves") stays even with nothing fresh: its rows are listed
  // as last prices, so splitting a product by what the source says it is never makes a row disappear.
  const shown = built.some((section) => section.overall) ? built.filter((section) => section.overall || section.cls?.sub) : built
  const freshMarkets = new Set(shown.flatMap((section) => section.rows.filter((entry) => !entry.stale).map((entry) => entry.mesto)))
  const figures = (section) => section.overall ?? section.last
  const size = (section) => figures(section)?.markets ?? 0

  // what the numbers are about: the sections with fresh prices (all of them when none has)
  const live = shown.some((section) => section.overall) ? shown.filter((section) => section.overall) : shown
  // ---- what the intro, the description and the chart are about
  let mode = 'main'
  let introKeys
  let chartKeys
  if (hub.intro === 'range') {
    mode = 'range'
    const units = new Map()
    for (const section of live) units.set(section.unit, (units.get(section.unit) ?? 0) + size(section))
    const unit = Array.from(units.entries()).sort((a, b) => b[1] - a[1])[0]?.[0]
    const ofUnit = live.filter((section) => section.unit === unit)
    const solid = ofUnit.filter((section) => size(section) >= MIN_HUB_MARKETS)
    introKeys = (solid.length > 0 ? solid : ofUnit).map((section) => section.key)
    chartKeys = [...(solid.length > 0 ? solid : ofUnit)].sort((a, b) => size(b) - size(a)).slice(0, MAX_CHART_LINES).map((section) => section.key)
  } else {
    const mainVariant = hub.main ?? (live.some((section) => section.variant === '_') ? '_' : live[0]?.variant)
    const ofMain = live.filter((section) => section.variant === mainVariant)
    const pool = ofMain.length > 0 ? ofMain : live
    const units = new Map()
    for (const section of pool) units.set(section.unit, (units.get(section.unit) ?? 0) + size(section))
    const unit = Array.from(units.entries()).sort((a, b) => b[1] - a[1])[0]?.[0]
    const ofUnit = pool.filter((section) => section.unit === unit)
    if (ofUnit.filter((section) => section.cls).length > 1) {
      mode = 'classes'
      introKeys = ofUnit.filter((section) => section.cls).map((section) => section.key)
      chartKeys = introKeys
    } else {
      const primary = ofUnit.reduce((best, section) => (size(section) > size(best) ? section : best), ofUnit[0])
      introKeys = primary ? [primary.key] : []
      chartKeys = introKeys
    }
  }

  return {
    slug: hub.slug,
    state: freshMarkets.size > 0 ? 'fresh' : 'stale',
    markets: freshMarkets.size,
    excluded,
    mode,
    introKeys,
    chartKeys,
    primary: introKeys[0] ?? '',
    sections: shown,
    history: buildHubHistory(hub, history, shown.filter((section) => chartKeys.includes(section.key))),
  }
}

// ---- the weekly median ----------------------------------------------------------------

// One line per section: for every week, the median of the markets' prices of that week
// (a market's price is its domestic offer of the week - utils/offers.js - not an average
// of its classes or origins), shown only for weeks with MIN_HISTORY_MARKETS markets or
// more. The chart draws it with the product page's own component, so a silence longer
// than three weeks is a gap, not a line.
function buildHubHistory(hub, rows, sections) {
  const keys = new Set(sections.map((section) => section.key))
  const names = new Set(hubNames(hub))
  const byKey = new Map()
  for (const row of rows) {
    if (!names.has(row.Proizvod)) continue
    const time = getRowTime(row)
    if (time === null || comparablePrice(row) === null) continue
    const key = sectionKeyOfRow(hub, row)
    if (!keys.has(key)) continue
    const week = weekIndexOf(time)
    if (!byKey.has(key)) byKey.set(key, new Map())
    const weeks = byKey.get(key)
    if (!weeks.has(week)) weeks.set(week, new Map())
    const markets = weeks.get(week)
    const market = marketOf(row)
    if (!markets.has(market)) markets.set(market, [])
    markets.get(market).push(row)
  }

  const weekValues = new Map()
  const lines = []
  for (const section of sections) {
    const weeks = byKey.get(section.key)
    if (!weeks) continue
    let drawn = 0
    for (const [week, markets] of weeks) {
      if (markets.size < MIN_HISTORY_MARKETS) continue
      const prices = Array.from(markets.values(), (marketRows) => summarizeMarketOffers(marketRows).price).filter((price) => price !== null)
      if (prices.length < MIN_HISTORY_MARKETS) continue
      if (!weekValues.has(week)) weekValues.set(week, {})
      weekValues.get(week)[section.key] = median(prices)
      drawn += 1
    }
    if (drawn > 0) lines.push({ key: section.key, variant: section.variant, unit: section.unit, cls: section.cls, role: 'selected', kind: 'stips' })
  }

  const ordered = Array.from(weekValues.keys()).sort((a, b) => a - b).slice(-MAX_HISTORY_WEEKS)
  const data = ordered.map((week) => {
    const mondayDay = week * 7 - 3
    const monday = isoOfDay(mondayDay)
    return {
      time: mondayDay * DAY_MS,
      weekLabel: getRowLabel({ Date: monday }),
      ...weekValues.get(week),
    }
  })
  addSegments(lines, data)
  return { series: lines, data }
}

// What the index (/cena) says next to a product: the median of its main section, the range of
// the medians of several (varieties, weight classes), nothing for a stale one.
export function hubSummary(model) {
  if (!model || model.state === 'stale') return null
  const sections = model.sections.filter((section) => model.introKeys.includes(section.key) && section.overall)
  if (sections.length === 0) return null
  const few = sections.some((section) => isFewMarkets(section.overall.markets))
  const markets = new Set(sections.flatMap((section) => freshEntries(section).map((entry) => entry.mesto))).size
  if (few) {
    const spans = sections.map((section) => publishedSpan(freshEntries(section))).filter(Boolean)
    return { unit: sections[0].unit, few: true, markets, min: Math.min(...spans.map((span) => span.min)), max: Math.max(...spans.map((span) => span.max)) }
  }
  const medians = sections.map((section) => section.overall.median)
  return { unit: sections[0].unit, markets, min: Math.min(...medians), max: Math.max(...medians) }
}

// ---- does the page exist ----------------------------------------------------------------

// Did the group ever reach MIN_HUB_MARKETS markets with prices within the freshness
// window of one another? (A market counts in a week when it has a record in that week
// or in the FRESH_WEEKS_STIPS weeks before it.) This is what keeps a page alive once
// it existed, however old its data gets.
export function everQualified(hub, rows) {
  const names = new Set(hubNames(hub))
  const weeksByMarket = new Map()
  for (const row of rows) {
    if (!names.has(row.Proizvod) || comparablePrice(row) === null) continue
    const time = getRowTime(row)
    if (time === null) continue
    const market = marketOf(row)
    if (!weeksByMarket.has(market)) weeksByMarket.set(market, [])
    weeksByMarket.get(market).push(weekIndexOf(time))
  }
  if (weeksByMarket.size < MIN_HUB_MARKETS) return false
  const allWeeks = new Set(Array.from(weeksByMarket.values()).flat())
  for (const week of allWeeks) {
    let count = 0
    for (const weeks of weeksByMarket.values()) {
      if (weeks.some((other) => other <= week && other >= week - FRESH_WEEKS_STIPS)) count += 1
    }
    if (count >= MIN_HUB_MARKETS) return true
  }
  return false
}

// ---- everything ---------------------------------------------------------------------------

// The models of every group that has a page. `latest` and `all` are the sheet's rows
// after the source preference (src/data/sourcePreference.js): latest = selectLatestRows,
// all = every priced record. Returns { models, hubs (those with a page), skipped }.
export function buildHubModels({ hubs, latest, all, reference }) {
  const check = buildCurrentPriceCheck(latest, reference)
  const byName = indexHubs(hubs)
  const latestByHub = new Map()
  const allByHub = new Map()
  for (const [rows, target] of [[latest, latestByHub], [all, allByHub]]) {
    for (const row of rows) {
      const hub = byName.get(row.Proizvod)
      if (!hub) continue
      if (!target.has(hub.slug)) target.set(hub.slug, [])
      target.get(hub.slug).push(row)
    }
  }
  const models = new Map()
  const skipped = []
  for (const hub of hubs) {
    const own = latestByHub.get(hub.slug) ?? []
    const history = allByHub.get(hub.slug) ?? []
    const model = buildHubModel({ hub, latest: own, history, reference, check })
    if (model.markets >= MIN_HUB_MARKETS || (model.sections.length > 0 && everQualified(hub, history))) models.set(hub.slug, model)
    else skipped.push({ slug: hub.slug, markets: model.markets })
  }
  return { models, hubs: hubs.filter((hub) => models.has(hub.slug)), skipped }
}
