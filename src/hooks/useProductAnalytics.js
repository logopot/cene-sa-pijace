import { useMemo } from 'react'
import { parseMesto } from '../utils/market.js'
import { productMatchesSlug, normalizeProductName, extractVariation } from '../utils/productId.js'
import { buildHistorySeries } from '../utils/historySeries.js'
import { isFreshRow } from '../data/freshness.js'
import { getSourceLabel } from '../utils/marketTime.js'
import { marketKindOf } from '../utils/productHub.js'
import { makeSectionOf, pageTargetOf, computeCityComparisons, computeMarketComparisons, computeCurrentSections } from '../utils/comparison.js'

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
export function useProductAnalytics(rows, productSlug, selectedGrad, categoryName, selectedPijaca, selectedVariation, reference, hubs = []) {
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

  // City-scoped, unfiltered-by-variation - the baseline historyRows narrows
  // further from (see below), and also what missingHistorySources compares
  // against to tell "this source has no data for the selected city" apart
  // from "this source has no data for this specific variety".
  const cityRows = useMemo(
    () => itemRows.filter((row) => parseMesto(row.Mesto).grad === selectedGrad),
    [itemRows, selectedGrad],
  )

  // What is compared: the product group and variant of the page, per unit and weight
  // class (utils/comparison.js) - never averaged across classes or origins - and only
  // markets of the page's own kind (green with green, wholesale with wholesale...).
  const sectionOf = useMemo(() => makeSectionOf(hubs), [hubs])
  const target = useMemo(() => (exactRows[0] ? pageTargetOf(sectionOf, exactRows[0]) : null), [sectionOf, exactRows])
  const kind = useMemo(() => {
    const row = itemRows.find((entry) => {
      const parsed = parseMesto(entry.Mesto)
      return parsed.grad === selectedGrad && parsed.pijaca === selectedPijaca
    })
    return row ? marketKindOf(row.Mesto) : 'other'
  }, [itemRows, selectedGrad, selectedPijaca])

  // The page's own market, one entry per weight class (Tovljenici: 80-120 kg and over 120 kg).
  const currentSections = useMemo(() => {
    if (!selectedGrad || !selectedPijaca || !target) return []
    return computeCurrentSections(itemRows, { grad: selectedGrad, pijaca: selectedPijaca, sectionOf, target, reference }).map((entry) => ({
      ...entry,
      sourceLabel: entry.source || getSourceLabel(selectedGrad, selectedPijaca),
    }))
  }, [itemRows, selectedGrad, selectedPijaca, sectionOf, target, reference])
  // Comparisons are only drawn for sections the page's own market has a FRESH price for.
  const currentKeys = useMemo(() => new Set(currentSections.filter((entry) => !entry.stale).map((entry) => entry.key)), [currentSections])
  const hasFreshSection = currentKeys.size > 0

  // The tabs above the history chart: the product's varieties as the hub groups them
  // (data/productHubs.js: "Kupus" and "Kupus (sve sorte)" are one, "Kupus (mladi)" another;
  // a JKP name without a variety is the group's "rest" section). Exactly ONE is drawn at a
  // time - the page's own product by default - and its line is never filled from another
  // variety. First-seen order keeps the tabs stable.
  const availableVariations = useMemo(() => {
    const seen = new Map()
    for (const row of cityRows) {
      const section = sectionOf(row)
      const key = `${section.group}|${section.variant}`
      const variation = extractVariation(row.Proizvod)
      const entry = seen.get(key)
      if (!entry) seen.set(key, { key, label: variation?.label ?? '', sample: row.Proizvod, rest: section.variant === 'rest', hasVariation: Boolean(variation) })
      else if (!entry.hasVariation && variation) seen.set(key, { ...entry, label: variation.label, sample: row.Proizvod, hasVariation: true })
    }
    return Array.from(seen.values())
  }, [cityRows, sectionOf])
  const defaultVariation = target ? `${target.group}|${target.variant}` : ''
  const selectedKey = availableVariations.some((entry) => entry.key === selectedVariation)
    ? selectedVariation
    : availableVariations.some((entry) => entry.key === defaultVariation)
      ? defaultVariation
      : (availableVariations[0]?.key ?? '')
  // The unit of the market's own price: a price per piece or bunch never joins a line of kg prices.
  const ownUnit = (currentSections.find((entry) => !entry.stale) ?? currentSections[0])?.unit ?? ''
  const historyRows = useMemo(
    () =>
      cityRows.filter((row) => {
        const section = sectionOf(row)
        return `${section.group}|${section.variant}` === selectedKey && (!ownUnit || section.unit === ownUnit)
      }),
    [cityRows, sectionOf, selectedKey, ownUnit],
  )
  // The chart's lines (see utils/historySeries.js): the prices of the market this page is
  // about and, next to them, those of the city's wholesale market, each the price of one
  // published row of the selected variety.
  const historyData = useMemo(() => buildHistorySeries(historyRows, selectedGrad, selectedPijaca), [historyRows, selectedGrad, selectedPijaca])
  const history = historyData.history
  const historySeries = historyData.series

  // Each city's price among the markets of the same kind: the median when a city has several.
  const cityComparisons = useMemo(() => {
    if (!target) return []
    const isFresh = (row) => (reference ? isFreshRow(row, reference) : true)
    return computeCityComparisons(itemRows, { isFresh, sectionOf, kind, target }).filter((section) => !hasFreshSection || currentKeys.has(section.key))
  }, [itemRows, sectionOf, kind, target, reference, currentKeys, hasFreshSection])

  // The markets of the selected city, fresh ones in the chart, stale ones listed apart.
  const marketComparisons = useMemo(() => {
    if (!selectedGrad || !target) return []
    return computeMarketComparisons(itemRows, { grad: selectedGrad, sectionOf, target, kind, reference })
      .filter((section) => !hasFreshSection || currentKeys.has(section.key))
      .map((section) => ({
        ...section,
        entries: section.entries.filter((entry) => !entry.stale),
        stale: section.entries.filter((entry) => entry.stale),
      }))
      // a section with no fresh price at all is not shown
      .filter((section) => section.entries.length > 0 || !reference)
  }, [itemRows, selectedGrad, sectionOf, target, kind, reference, currentKeys, hasFreshSection])

  const cityComparison = cityComparisons[0]?.entries ?? []
  // the header's source line and unit come from the first FRESH section (else the first)
  const currentMarket = currentSections.find((entry) => !entry.stale) ?? currentSections[0] ?? null

  return {
    identity,
    availableVariations,
    selectedVariation: selectedKey,
    history,
    historySeries,
    missingHistorySeries: [],
    kind,
    cityComparison,
    cityComparisons,
    marketComparisons,
    currentSections,
    cheapest: cityComparison[0] ?? null,
    priciest: cityComparison[cityComparison.length - 1] ?? null,
    currentMarket,
  }
}
