import { parseMesto } from './market.js'
import { getRowTime, getRowRangeLabel } from './week.js'
import { getDisplayPrice } from './price.js'
import { resolveUnit } from './unit.js'
import { isFreshRow, lastPriceLabel } from '../data/freshness.js'
import { LIVESTOCK_TERMS } from '../data/livestockTerms.js'
import { normalizeProductName } from './productId.js'
import { weightClassOf, originOf, standardRows, pickRow } from './offers.js'

// The facts the page-specific title/description copy (see seoCopy.js) is built
// from, read from the same latest rows the page itself renders - shared by the
// build (scripts/generate-seo-map.mjs) and the React pages, so the text the
// server sends and the text the app sets after hydration come from one rule.

// A market's rows at that market's own latest reporting time - what its page
// lists (see MarketDetails's useMarketData and scripts/lib/snapshot.mjs).
export function latestRowsForMarket(rows, grad, pijaca) {
  const marketRows = rows.filter((row) => {
    const parsed = parseMesto(row.Mesto)
    return parsed.grad === grad && parsed.pijaca === pijaca
  })
  let latest = null
  for (const row of marketRows) {
    const time = getRowTime(row)
    if (time !== null && (latest === null || time > latest)) latest = time
  }
  return latest === null ? [] : marketRows.filter((row) => getRowTime(row) === latest)
}

// Source badge + date of a market/category page, exactly as WeekStatus shows
// them (row.Source is only ever set on JKP rows). Empty when the page lists
// nothing.
export function listingFacts(rows) {
  const first = rows[0]
  if (!first) return { source: '', date: '' }
  return { source: first.Source ? 'JKP' : 'STIPS', date: getRowRangeLabel(first) }
}

// Every row of one market (any reporting time).
export function rowsForMarket(rows, grad, pijaca) {
  return rows.filter((row) => {
    const parsed = parseMesto(row.Mesto)
    return parsed.grad === grad && parsed.pijaca === pijaca
  })
}

// The product's own most recent priced row at its market - the price the
// product page shows for that market (see useProductAnalytics's currentMarket;
// a product can be reported on a different week than the rest of its market).
// `matches(row)` picks the product's rows out of the market's rows;
// `fallbackSource` is the market's attributed source for rows that carry none.
// Returns null when the market has no priced row for the product at all.
// `reference` (see data/freshness.js) is what decides `stale`; without it nothing is
// stale. A stale product's `lastDate` is the date of that record ("24.09.2026.").
export function productFacts(marketRows, matches, fallbackSource, reference) {
  // The newest record of the product at this market; when several rows share it (weight classes,
  // breeds, a source listing several prices) the one offers.js's pickRow picks - the same whatever
  // the order of the rows. A stale class never wins over a fresher one: the newest comes first.
  let newest = []
  let rowTime = null
  for (const candidate of marketRows) {
    if (!matches(candidate) || !getDisplayPrice(candidate)) continue
    const time = getRowTime(candidate)
    if (time === null) continue
    if (rowTime === null || time > rowTime) {
      newest = [candidate]
      rowTime = time
    } else if (time === rowTime) newest.push(candidate)
  }
  const row = pickRow(newest)
  if (!row) return null
  const price = getDisplayPrice(row)
  return {
    min: price.type === 'range' ? price.min : price.value,
    max: price.type === 'range' ? price.max : price.value,
    unitRaw: resolveUnit(row.JedMere, row.Kategorija),
    source: row.Source || fallbackSource,
    date: getRowRangeLabel(row),
    stale: reference ? !isFreshRow(row, reference) : false,
    lastDate: lastPriceLabel(row),
  }
}

// What tells a product page apart from another page of the same market whose
// title would otherwise read the same: the same name filed under two categories
// ("Paprika (babura)" under Povrće and Voće), or two sheet names with one
// translation. Decided from the market's own rows only, so the build and the
// browser reach the same answer without knowing about each other's pages.
// Returns '' when the page needs no variant.
export function productVariant(marketRows, own, displayName, categoryLabel) {
  const name = displayName(own.proizvod)
  const sameName = new Map()
  for (const row of marketRows) {
    if (!row.Proizvod || !row.Kategorija) continue
    if (row.Proizvod === own.proizvod && row.Kategorija === own.kategorija) continue
    if (displayName(row.Proizvod) === name) sameName.set(`${row.Kategorija}|${row.Proizvod}`, row)
  }
  if (sameName.size === 0) return ''
  const siblings = Array.from(sameName.values())
  const otherSpelling = siblings.some((row) => row.Proizvod !== own.proizvod)
  const otherCategory = siblings.some((row) => row.Kategorija !== own.kategorija)
  const category = categoryLabel(own.kategorija)
  if (otherSpelling && otherCategory) return `${category}, ${own.proizvod}`
  return otherSpelling ? own.proizvod : category
}

// ---- generic green and livestock markets ----------------------------------------

// The two kinds of generic market (raw name, as parseMesto gives it) whose pages carry
// the "what is on offer" copy: "Stočna pijaca Leskovac – cene svinja, prasadi, jagnjadi",
// "Zelena pijaca Pančevo – cene voća i povrća". Named markets (Kalenić, Zemun...) and
// the Kvantaška pijaca are not in this table and keep their titles.
export const MARKET_GROUPS = {
  'Stočna pijaca': 'livestock',
  'Zelena pijaca': 'green',
}

export function marketGroupOf(pijaca) {
  return MARKET_GROUPS[pijaca] ?? ''
}

// Staple products whose prices a green market's description quotes, in this order
// (by the product's name without its qualifier: "Krompir (beli)" is "Krompir").
const GREEN_STAPLES = ['Krompir', 'Kupus', 'Paradajz', 'Luk crni', 'Šargarepa', 'Jabuka', 'Paprika', 'Krastavac', 'Pasulj', 'Jaja']
const MAX_RANGES = 3

function priceBounds(rows) {
  let min = Infinity
  let max = -Infinity
  for (const row of rows) {
    const price = getDisplayPrice(row)
    if (!price) continue
    const [low, high] = price.type === 'range' ? [price.min, price.max] : [price.value, price.value]
    if (low < min) min = low
    if (high > max) max = high
  }
  return Number.isFinite(min) ? { min, max } : null
}

// What the title and description of a generic market page are made of, read from the
// market's own listing (`rows`: its rows at its latest reporting time, as
// latestRowsForMarket gives them) and only from FRESH records. Returns null when
// nothing in the listing is fresh (the page is then a stale one, see listingStatus).
//   displayName(raw) -> the product's name in the page language
//   unitLabel(raw)   -> the unit of measure in the page language
// Returns { kind, animals, hasVegetables, hasFruit, ranges, source, date }:
//   animals  keys of LIVESTOCK_TERMS in title order, only animals with a fresh price
//   ranges   [{ name, min, max, unit }] - up to MAX_RANGES real price ranges
export function marketGroupFacts({ kind, rows, reference, lang, displayName, unitLabel, isSuspicious = () => false }) {
  // A price that looks like a typing error (utils/suspiciousPrice.js) is never quoted: the
  // next product takes its place.
  const fresh = rows.filter((row) => isFreshRow(row, reference) && getDisplayPrice(row) && !isSuspicious(row))
  if (fresh.length === 0) return null
  const { source, date } = listingFacts(fresh)

  if (kind === 'livestock') {
    const byName = new Map()
    for (const row of fresh) {
      if (!byName.has(row.Proizvod)) byName.set(row.Proizvod, [])
      byName.get(row.Proizvod).push(row)
    }
    const known = Array.from(byName.keys()).filter((name) => LIVESTOCK_TERMS[name])
    const animals = []
    for (const name of known.sort((a, b) => LIVESTOCK_TERMS[a].rank - LIVESTOCK_TERMS[b].rank)) {
      if (!animals.includes(LIVESTOCK_TERMS[name].key)) animals.push(LIVESTOCK_TERMS[name].key)
    }
    // One range per animal - or per weight class when the market lists several (pigs of
    // 80-120 kg and over 120 kg are two prices; a range over both would be neither).
    const ranges = known
      .sort((a, b) => LIVESTOCK_TERMS[a].descRank - LIVESTOCK_TERMS[b].descRank)
      .flatMap((name) => {
        const label = LIVESTOCK_TERMS[name].name[lang] ?? LIVESTOCK_TERMS[name].name.sr
        const classes = new Map()
        for (const row of byName.get(name)) {
          const cls = weightClassOf(row)
          const key = cls?.key ?? ''
          if (!classes.has(key)) classes.set(key, { cls, rows: [] })
          classes.get(key).rows.push(row)
        }
        // Classes only when there are two or more; a single one adds no information.
        const separate = classes.size > 1 && Array.from(classes.keys()).every(Boolean)
        const groups = separate ? Array.from(classes.values()).sort((a, b) => a.cls.from - b.cls.from) : [{ cls: null, rows: byName.get(name) }]
        return groups.map(({ cls, rows: group }) => ({
          name: cls ? `${label} ${cls[lang === 'en' ? 'en' : 'sr']}` : label,
          ...priceBounds(group),
          unit: unitLabel(resolveUnit(group[0].JedMere, group[0].Kategorija)),
        }))
      })
      .slice(0, MAX_RANGES)
    return { kind, animals, hasVegetables: false, hasFruit: false, ranges, source, date }
  }

  // green market
  const byBase = new Map()
  for (const row of fresh) {
    const base = normalizeProductName(row.Proizvod)
    if (!byBase.has(base)) byBase.set(base, [])
    byBase.get(base).push(row)
  }
  const staples = GREEN_STAPLES.filter((base) => byBase.has(base))
  const others = Array.from(byBase.keys())
    .filter((base) => !GREEN_STAPLES.includes(base))
    .sort((a, b) => a.localeCompare(b, 'sr'))
  const ranges = [...staples, ...others].slice(0, MAX_RANGES).map((base) => {
    // Domestic prices; an import only when the market lists nothing else of the product.
    const all = standardRows(byBase.get(base))
    const domestic = all.filter((row) => originOf(row).type === 'domestic')
    const group = domestic.length > 0 ? domestic : all
    return {
      name: normalizeProductName(displayName(group[0].Proizvod)).toLocaleLowerCase(lang === 'en' ? 'en' : 'sr'),
      ...priceBounds(group),
      unit: unitLabel(resolveUnit(group[0].JedMere, group[0].Kategorija)),
    }
  })
  return {
    kind,
    animals: [],
    hasVegetables: fresh.some((row) => row.Kategorija === 'Povrće'),
    hasFruit: fresh.some((row) => row.Kategorija === 'Voće'),
    ranges,
    source,
    date,
  }
}
