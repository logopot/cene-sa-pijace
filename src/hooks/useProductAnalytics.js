import { useMemo } from 'react'
import { parseMesto } from '../utils/market.js'
import { productMatchesSlug, normalizeProductName, extractVariation } from '../utils/productId.js'
import { getRowTime } from '../utils/week.js'
import { buildHistorySeries } from '../utils/historySeries.js'
import { isFreshRow, lastPriceLabel } from '../data/freshness.js'
import { getAveragePrice as getComparablePrice } from '../utils/price.js'
import { resolveUnit } from '../utils/unit.js'
import { getSourceLabel } from '../utils/marketTime.js'
import { computeCityComparison } from '../utils/productJsonLd.js'
import { isJkpRow, publishedRangeOf } from '../utils/publishedPrice.js'

function average(values) {
  const valid = values.filter((value) => value !== null && value !== undefined)
  if (valid.length === 0) return null
  return valid.reduce((sum, value) => sum + value, 0) / valid.length
}

// categoryName comes from the URL's :categorySlug segment and always
// applies (works even for a direct/bookmarked visit with no router state).
function matchesExactSlug(row, productSlug, categoryName) {
  if (!productMatchesSlug(row.Proizvod, productSlug)) return false
  if (categoryName && row.Kategorija !== categoryName) return false
  return true
}

// `reference` (data/freshness.js) tells fresh records from stale ones: a stale record
// never takes part in a computed price (city/market comparison), it is only reported
// as "last price".
export function useProductAnalytics(rows, productSlug, selectedGrad, categoryName, selectedPijaca, selectedVariation, reference) {
  // Two passes: first, the exact clicked variant/slug (e.g. "Krompir
  // (beli)") purely to discover which product *family* this page is about;
  // then every row anywhere - any market, any city, any source - whose name
  // normalizes to that same base family (see normalizeProductName). STIPS
  // often splits one generic product into several named varieties
  // ("Krompir (beli)"/"Krompir (crveni)") while JKP never does (it's always
  // just "Krompir") - matching on the exact name alone left JKP's data (and
  // every STIPS sibling variety) invisible to a page opened from one
  // specific variety's card. This also drops the old Velicina/Pakovanje/
  // Poreklo attribute filter entirely: JKP rows never populate those fields
  // (see sheetsService.js's normalizeJkpRow), so requiring an exact match
  // silently excluded every JKP row from a STIPS-originated page (and vice
  // versa) even when the base name lined up.
  const exactRows = useMemo(
    () => rows.filter((row) => matchesExactSlug(row, productSlug, categoryName)),
    [rows, productSlug, categoryName],
  )

  // No categoryName filter here (unlike matchesExactSlug above) - STIPS
  // itself files several identical product names under both "Povrće" and
  // "Voće" (e.g. "Lubenica (sve sorte)"/"Paprika (Babura)"/"Tikvice (sve
  // sorte)" each appear verbatim in both), and JKP disagrees with STIPS on
  // a few others too ("Lubenica"/"Dinja" as Voće, "Breskva" as Povrće,
  // where STIPS has the reverse) - a source-side classification
  // inconsistency, not two different products. Requiring the URL's single
  // resolved category to match every row was silently dropping the
  // opposite-category half of a product's own data (e.g. Lubenica's STIPS
  // rows were entirely invisible from a JKP-originated, "Voće"-categorized
  // page). Name identity alone is the reliable signal here.
  const itemRows = useMemo(() => {
    if (exactRows.length === 0) return []
    const baseName = normalizeProductName(exactRows[0].Proizvod)
    return rows.filter((row) => normalizeProductName(row.Proizvod) === baseName)
  }, [rows, exactRows])

  // Title/breadcrumb identity stays pinned to the exact variety that was
  // clicked (e.g. "Krompir (beli)", not whichever sibling variety happens
  // to be first in itemRows' broadened set) - only the aggregation widgets
  // below (history, cityComparison, marketComparison, currentMarket) widen
  // out to the whole product family.
  const identity = useMemo(() => {
    const row = exactRows[0]
    return {
      kategorija: row?.Kategorija ?? '',
      proizvod: (row?.Proizvod ?? '').trim(),
    }
  }, [exactRows])

  // Sub-variety tabs above the Price History Chart (see VariationSelector) -
  // first-seen order across itemRows so tab order stays stable between
  // renders. A row with no qualifier at all (e.g. JKP's plain "Krompir")
  // contributes no tab of its own - it's only ever visible under "all".
  const availableVariations = useMemo(() => {
    const seen = new Map()
    for (const row of itemRows) {
      const variation = extractVariation(row.Proizvod)
      if (variation && !seen.has(variation.key)) seen.set(variation.key, { label: variation.label, sample: row.Proizvod })
    }
    return Array.from(seen, ([key, { label, sample }]) => ({ key, label, sample }))
  }, [itemRows])

  // City-scoped, unfiltered-by-variation - the baseline historyRows narrows
  // further from (see below), and also what missingHistorySources compares
  // against to tell "this source has no data for the selected city" apart
  // from "this source has no data for this specific variety".
  const cityRows = useMemo(
    () => itemRows.filter((row) => parseMesto(row.Mesto).grad === selectedGrad),
    [itemRows, selectedGrad],
  )

  // Only the Price History Chart narrows by variation (see
  // VariationSelector) - cityComparison/marketComparison/currentMarket stay
  // at the whole-family level regardless of which tab is selected.
  const historyRows = useMemo(() => {
    if (!selectedVariation || selectedVariation === 'all') return cityRows
    return cityRows.filter((row) => extractVariation(row.Proizvod)?.key === selectedVariation)
  }, [cityRows, selectedVariation])

  // The chart's lines (see utils/historySeries.js): the prices of the market this
  // page is about and, next to them, those of the city's wholesale market - each
  // named "{market} ({source})". Built from the variation-narrowed rows.
  const historyData = useMemo(() => buildHistorySeries(historyRows, selectedGrad, selectedPijaca), [historyRows, selectedGrad, selectedPijaca])
  const history = historyData.history
  const historySeries = historyData.series

  // Lines the whole family has but the selected variation does not - e.g. JKP only
  // ever reports a generic "Krompir" with no Beli/Crveni/Mladi breakdown, so those
  // tabs drop its line; the chart says so instead of silently drawing one line
  // fewer. Empty for "all" and whenever every line survives the narrowing.
  const missingHistorySeries = useMemo(() => {
    if (!selectedVariation || selectedVariation === 'all') return []
    const shown = new Set(historySeries.map((entry) => entry.key))
    return buildHistorySeries(cityRows, selectedGrad, selectedPijaca).series.filter((entry) => !shown.has(entry.key))
  }, [cityRows, historySeries, selectedVariation, selectedGrad, selectedPijaca])

  // Each city's own latest record for this product (see computeCityComparison).
  const cityComparison = useMemo(
    () => computeCityComparison(itemRows, (row) => (reference ? isFreshRow(row, reference) : true)),
    [itemRows, reference],
  )

  // Same "each grouping's own latest record" convention as cityComparison
  // above, but grouped by market instead of city and pre-scoped to
  // selectedGrad - a market whose scraper ran even a day earlier than a
  // sibling market in the same city shouldn't be dropped from the comparison.
  const marketComparison = useMemo(() => {
    if (!selectedGrad) return []
    const byMarket = new Map()
    itemRows.forEach((row) => {
      const { grad, pijaca } = parseMesto(row.Mesto)
      if (grad !== selectedGrad) return
      const time = getRowTime(row)
      if (time === null) return
      const existing = byMarket.get(pijaca)
      if (!existing || time > existing.time) {
        byMarket.set(pijaca, { time, rows: [row] })
      } else if (time === existing.time) {
        existing.rows.push(row)
      }
    })
    return Array.from(byMarket.entries())
      .map(([pijaca, { rows: marketRows }]) => ({
        pijaca,
        price: average(marketRows.map(getComparablePrice)),
        stale: reference ? !isFreshRow(marketRows[0], reference) : false,
        lastDate: lastPriceLabel(marketRows[0]),
        // a JKP market's figure is the midpoint of its published range
        midpoint: marketRows.every(isJkpRow),
      }))
      .filter((entry) => entry.price !== null)
      .sort((a, b) => a.price - b.price)
  }, [itemRows, selectedGrad, reference])

  // Fresh markets only: the cheapest/priciest of the comparison come from these. Stale
  // ones are listed apart as "last price".
  const freshMarketComparison = useMemo(() => marketComparison.filter((entry) => !entry.stale), [marketComparison])
  const staleMarkets = useMemo(() => marketComparison.filter((entry) => entry.stale), [marketComparison])

  // The exact row(s) for the market currently being viewed - not every
  // market in the city (marketComparison) and not aggregated across markets
  // (cityComparison) - so the product header's own price/unit/source badge
  // always match whatever this page's breadcrumb/title already say the user
  // is looking at. sourceLabel mirrors ProductCard.jsx's own `row.Source ||
  // getSourceLabel(grad, pijaca)` exactly (the row's own attributed source
  // text - e.g. "JKP Beogradske pijace" - when present, falling back to
  // marketInfo.json's per-market institution name or the generic "STIPS"
  // only when the row carries neither) rather than a generic STIPS/JKP
  // category label, so both widgets always show the identical source string
  // for the same row.
  const currentMarket = useMemo(() => {
    if (!selectedGrad || !selectedPijaca) return null
    const matches = itemRows.filter((row) => {
      const parsed = parseMesto(row.Mesto)
      return parsed.grad === selectedGrad && parsed.pijaca === selectedPijaca
    })
    let latestTime = null
    for (const row of matches) {
      const time = getRowTime(row)
      if (time !== null && (latestTime === null || time > latestTime)) latestTime = time
    }
    if (latestTime === null) return null
    const latestRows = matches.filter((row) => getRowTime(row) === latestTime)
    const price = average(latestRows.map(getComparablePrice))
    if (price === null) return null
    return {
      price,
      // JKP publishes a range, never a most common price: the header shows the range.
      rangeText: isJkpRow(latestRows[0]) ? publishedRangeOf(latestRows) : '',
      unit: resolveUnit(latestRows[0].JedMere, latestRows[0].Kategorija),
      sourceLabel: latestRows[0].Source || getSourceLabel(selectedGrad, selectedPijaca),
      // A record too old to be called current: the page says "No current data. Last
      // price: 24.09.2026." above the price (which stays visible).
      stale: reference ? !isFreshRow(latestRows[0], reference) : false,
      lastDate: lastPriceLabel(latestRows[0]),
    }
  }, [itemRows, selectedGrad, selectedPijaca, reference])

  return {
    identity,
    availableVariations,
    history,
    historySeries,
    missingHistorySeries,
    cityComparison,
    cheapest: cityComparison[0] ?? null,
    priciest: cityComparison[cityComparison.length - 1] ?? null,
    marketComparison: freshMarketComparison,
    staleMarkets,
    currentMarket,
  }
}
