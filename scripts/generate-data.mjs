// Pre-build step (see package.json's "prebuild") that turns the Google Sheet -
// still the single source of truth - into static files the site serves
// instead of letting every visitor's browser download the whole sheet:
//
//   public/data/latest.json            latest datapoints only (homepage, market
//                                      and city pages, filter options)
//   public/data/products/{family}.json full history of one product family,
//                                      lazy-loaded by the product page's chart
//   public/data/meta.json              data version + generation time
//   public/snap/**/*.html              per-route HTML snapshots injected by
//                                      functions/_middleware.js for crawlers
//
// Values are never altered: rows are only filtered (unpriced rows were
// already dropped client-side before), grouped and re-encoded. Unlike the SEO
// manifest step this one fails the build when the sheet can't be read -
// shipping a site with no data is worse than keeping the previous deploy.
//
// Run by hand any time with `npm run generate:data`; production refreshes go
// through the scrape workflow's deploy hook (see .github/workflows).
import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseMesto, buildCityRoute, buildMarketRoute, buildMarketCategoryRoute } from '../src/utils/market.js'
import { getCategoryUrlSlug } from '../src/utils/categoryIcons.js'
import { getRowTime, getRowRangeLabel } from '../src/utils/week.js'
import { pickRow } from '../src/utils/offers.js'
import { normalizeProductName } from '../src/utils/productId.js'
import { getAveragePrice } from '../src/utils/price.js'
import { isKvantaskaMarket } from '../src/utils/seoCopy.js'
import { marketGroupOf } from '../src/utils/seoFacts.js'
import { TOVLJENICI } from '../src/data/livestockTerms.js'
import { buildProductJsonLd } from '../src/utils/productJsonLd.js'
import { makeSectionOf, pageTargetOf, computeCityComparisons } from '../src/utils/comparison.js'
import { verifyFreshness } from './lib/freshnessCheck.mjs'
import { withPieceUnit } from '../src/utils/unitComment.js'
import { getGuidePath } from '../src/constants/routeLocales.js'
import { GUIDE_SECTIONS } from '../src/constants/guide.js'
import { marketKindOf, hubSummary } from '../src/utils/productHub.js'

// Bump when the shape of a data file changes without its content changing.
const DATA_FORMAT = 4
import { analyzeWeeklyDrops } from '../src/utils/weeklyDrops.js'
import { applySourcePreference, describeSourcePreference } from '../src/data/sourcePreference.js'
import { computeReference, referenceAgeDays, isFreshRow, STALE_REFERENCE_WARN_DAYS } from '../src/data/freshness.js'
import { translateDataValue, translateCategory, getProductUrlSlug, SUPPORTED_LANGUAGES } from './lib/productLabels.mjs'
import { fetchAllMarketRows, readLocalEnvFile, ROOT } from './lib/googleSheets.mjs'
import {
  LATEST_COLUMNS,
  HISTORY_COLUMNS,
  encodeRows,
  keepPricedRows,
  selectLatestRows,
  groupByFamily,
  getFamilySlug,
} from './lib/dataset.mjs'
import { computeHubs, hubListEntry, indexRawRows, verifyHubView } from './lib/hubs.mjs'
import { verifyHistory } from './lib/historyCheck.mjs'
import { buildHubView, buildHubIndexView } from '../src/utils/hubView.js'
import { buildHomeHubLinks } from '../src/utils/homeHubLinks.js'
import { buildHubRoute, buildHubIndexRoute, findHubByProductName } from '../src/utils/hubRoutes.js'
import { buildBreadcrumbJsonLd } from '../src/utils/hubJsonLd.js'
import { hubLinkLabel } from '../src/utils/seoCopy.js'
import { HOME_HUB_SLUGS } from '../src/data/homeHubs.js'
import { SITE_URL } from '../src/constants/seo.js'
import {
  tr,
  renderCard,
  renderHome,
  renderHub,
  renderHubIndex,
  renderGuide,
  renderCity,
  renderMarket,
  renderCategory,
  renderProduct,
  latestRowsForMarket,
} from './lib/snapshot.mjs'

readLocalEnvFile()

const DATA_DIR = path.join(ROOT, 'public/data')
const SNAP_DIR = path.join(ROOT, 'public/snap')
const SNAPSHOT_PRODUCTS_PER_PAGE = 15

function writeJson(relativePath, value) {
  const file = path.join(DATA_DIR, relativePath)
  mkdirSync(path.dirname(file), { recursive: true })
  const body = JSON.stringify(value)
  writeFileSync(file, body)
  return body.length
}

// "/" -> /snap/index.html, "/grad/beograd" -> /snap/grad/beograd.html
function writeSnapshot(routePath, html) {
  const relative = routePath === '/' ? 'index.html' : `${routePath.replace(/^\//, '')}.html`
  const file = path.join(SNAP_DIR, relative)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, html)
}

function productPath(grad, pijaca, kategorija, proizvod, lang) {
  const categoryPath = buildMarketCategoryRoute(grad, pijaca, getCategoryUrlSlug(kategorija, lang), lang)
  return `${categoryPath}/${getProductUrlSlug(proizvod, lang)}`
}

function getLastUpdatedLabel(lang, latestRows) {
  const newest = (rows) => {
    let best = null
    let bestTime = -Infinity
    for (const row of rows) {
      const time = getRowTime(row)
      if (time !== null && time > bestTime) {
        bestTime = time
        best = row
      }
    }
    return best ? getRowRangeLabel(best) : null
  }
  const stips = newest(latestRows.filter((row) => !row.Source))
  const jkp = newest(latestRows.filter((row) => row.Source))
  if (!stips && !jkp) return ''
  if (stips && jkp && stips !== jkp) return tr(lang, 'hero.lastUpdated.bySource', { stips, jkp })
  return tr(lang, 'hero.lastUpdated.combined', { value: stips ?? jkp })
}

// The one-sentence note the Serbian Kvantaška pijaca pages show under their heading.
const kvantasNote = (lang, pijaca) => (isKvantaskaMarket(lang, translateDataValue(lang, 'pijaca', pijaca)) ? tr(lang, 'marketDetails.kvantasIntro') : '')

function buildSnapshots(latestRows, reference, hubData, sourceIndex) {
  const sourceCheck = { checked: 0, problems: [] }
  // Freshness (src/data/freshness.js): a record is fresh when it is close enough to
  // the newest data of its own source. Stale ones are shown as "last price", go to
  // the end of a list, and never feed a computed price range or JSON-LD.
  const isFresh = (row) => isFreshRow(row, reference)
  const freshFirst = (rows) => [...rows.filter(isFresh), ...rows.filter((row) => !isFresh(row))]
  // Each product's own newest priced row at its market, whatever its age.
  const ownLatest = new Map()
  for (const row of latestRows) {
    const key = `${row.Mesto}|${row.Kategorija}|${row.Proizvod}`
    const time = getRowTime(row)
    const existing = ownLatest.get(key)
    if (time !== null && (!existing || time > existing.time)) ownLatest.set(key, { time, row })
  }

  const cities = new Map()
  const markets = new Map()
  const marketCategories = new Map()
  const products = new Map()

  for (const row of latestRows) {
    const { grad, pijaca } = parseMesto(row.Mesto)
    if (!grad || !pijaca) continue
    cities.set(grad, grad)
    markets.set(`${grad}|${pijaca}`, { grad, pijaca })
    if (row.Kategorija && row.Proizvod) {
      marketCategories.set(`${grad}|${pijaca}|${row.Kategorija}`, { grad, pijaca, kategorija: row.Kategorija })
      products.set(`${grad}|${pijaca}|${row.Kategorija}|${row.Proizvod}`, {
        grad,
        pijaca,
        kategorija: row.Kategorija,
        proizvod: row.Proizvod,
        mesto: row.Mesto,
      })
    }
  }

  let count = 0
  const emit = (routePath, html) => {
    writeSnapshot(routePath, html)
    count += 1
  }

  const homeLang = 'sr'
  // The same selection the live homepage makes (src/utils/weeklyDrops.js), so the
  // text snapshot lists exactly the cards the page shows, with the same badge.
  const { drops, candidates, rejected } = analyzeWeeklyDrops(latestRows)
  console.log(`[generate-data] weekly drops: ${drops.length} shown of ${candidates} candidates, rejected ${JSON.stringify(rejected)}`)
  const dropCards = drops.map(({ row, previousRow, change }) => {
    const { grad, pijaca } = parseMesto(row.Mesto)
    return renderCard(row, homeLang, productPath(grad, pijaca, row.Kategorija, row.Proizvod, homeLang), { change, previousRow })
  })
  const cityLinks = Array.from(cities.values())
    .sort((a, b) => a.localeCompare(b))
    .map((grad) => ({ href: buildCityRoute(grad, homeLang), label: translateDataValue(homeLang, 'grad', grad) }))
  const hubLinks = buildHomeHubLinks({ lang: homeLang, hubs: hubData.list, slugs: HOME_HUB_SLUGS })
  emit(
    '/',
    renderHome({
      lang: homeLang,
      drops: dropCards,
      cityLinks,
      lastUpdated: getLastUpdatedLabel(homeLang, latestRows),
      hubLinks,
      hubIndex: hubData.list.length > 0 ? buildHubIndexRoute(homeLang) : null,
    }),
  )

  // Per product family: every market's own latest rows for it, cheapest
  // first. Computed once per family instead of once per product page.
  const familyLatest = groupByFamily(latestRows)
  const familyCache = new Map()
  const familyMarketRows = (base) => {
    if (familyCache.has(base)) return familyCache.get(base)
    const family = (familyLatest.get(getFamilySlug(base)) ?? []).filter((row) => normalizeProductName(row.Proizvod) === base)
    const seen = new Set()
    const rows = []
    for (const row of family) {
      const parsed = parseMesto(row.Mesto)
      const key = `${parsed.grad}|${parsed.pijaca}`
      if (seen.has(key)) continue
      seen.add(key)
      rows.push(...latestRowsForMarket(family, parsed.grad, parsed.pijaca))
    }
    rows.sort((a, b) => (getAveragePrice(a) ?? Infinity) - (getAveragePrice(b) ?? Infinity))
    familyCache.set(base, rows)
    return rows
  }

  // Rows of one product family (same normalized name), the set the product
  // page's own comparison widgets work from (see useProductAnalytics).
  const rowsByBase = new Map()
  for (const row of latestRows) {
    const base = normalizeProductName(row.Proizvod)
    if (!rowsByBase.has(base)) rowsByBase.set(base, [])
    rowsByBase.get(base).push(row)
  }
  const cityComparisonByBase = new Map()
  // The cities' prices of the page's own section (same group, variant, unit and weight
  // class) among the markets of its kind - the same numbers the page itself computes.
  const sectionOf = makeSectionOf(hubData.list)
  const cityComparisonFor = (base, row) => {
    if (!row) return []
    const target = pageTargetOf(sectionOf, row)
    const kind = marketKindOf(row.Mesto)
    const key = `${base}|${kind}|${target.group}|${target.variant}|${sectionOf(row).key}`
    if (!cityComparisonByBase.has(key)) {
      const sections = computeCityComparisons(rowsByBase.get(base) ?? [], { isFresh, sectionOf, kind, target })
      cityComparisonByBase.set(key, sections.find((section) => section.key === sectionOf(row).key)?.entries ?? [])
    }
    return cityComparisonByBase.get(key)
  }

  // No stale price is shown as a current one on any product page (header, comparisons).
  const freshnessVerdict = verifyFreshness({ rowsByBase, products: products.values(), reference, sectionOf, normalize: normalizeProductName })
  console.log(`[generate-data] product page prices checked for freshness: ${freshnessVerdict.checked}, stale shown as current: ${freshnessVerdict.problems.length}`)
  if (freshnessVerdict.problems.length > 0) {
    for (const problem of freshnessVerdict.problems.slice(0, 20)) console.error(`[generate-data] ${problem}`)
    throw new Error(`${freshnessVerdict.problems.length} stale prices are shown as current - refusing to build`)
  }

  for (const lang of SUPPORTED_LANGUAGES) {
    // Routes that several rows resolve to (e.g. one slug shared by two origins)
    // take the markup of the first of them - the row the live page picks too.
    const jsonLdByPath = new Map()

    for (const grad of cities.values()) {
      const marketLinks = Array.from(markets.values())
        .filter((market) => market.grad === grad)
        .sort((a, b) => a.pijaca.localeCompare(b.pijaca))
        .map(({ pijaca }) => ({
          href: buildMarketRoute(grad, pijaca, lang),
          label: translateDataValue(lang, 'pijaca', pijaca),
        }))
      emit(buildCityRoute(grad, lang), renderCity({ lang, city: translateDataValue(lang, 'grad', grad), marketLinks }))
    }

    for (const { grad, pijaca } of markets.values()) {
      const rows = freshFirst(latestRowsForMarket(latestRows, grad, pijaca))
      const cards = rows.map((row) =>
        renderCard(row, lang, productPath(grad, pijaca, row.Kategorija, row.Proizvod, lang), { compact: true, stale: !isFresh(row) }),
      )
      emit(
        buildMarketRoute(grad, pijaca, lang),
        renderMarket({
          lang,
          market: translateDataValue(lang, 'pijaca', pijaca),
          city: translateDataValue(lang, 'grad', grad),
          cards,
          // The Serbian Kvantaška pijaca sentence, or the "Tovljenici" explanation on
          // livestock markets (whose heading holds the city, like the live page).
          note: marketGroupOf(pijaca) === 'livestock' ? tr(lang, 'marketDetails.tovljeniciNote') : kvantasNote(lang, pijaca),
          cityInHeading: Boolean(marketGroupOf(pijaca)),
        }),
      )
    }

    for (const { grad, pijaca, kategorija } of marketCategories.values()) {
      const rows = freshFirst(latestRowsForMarket(latestRows, grad, pijaca).filter((row) => row.Kategorija === kategorija))
      const cards = rows.map((row) =>
        renderCard(row, lang, productPath(grad, pijaca, row.Kategorija, row.Proizvod, lang), { compact: true, stale: !isFresh(row) }),
      )
      const categoryPath = buildMarketCategoryRoute(grad, pijaca, getCategoryUrlSlug(kategorija, lang), lang)
      emit(
        categoryPath,
        renderCategory({
          lang,
          category: translateCategory(lang, kategorija),
          market: translateDataValue(lang, 'pijaca', pijaca),
          city: translateDataValue(lang, 'grad', grad),
          cards,
          note: kvantasNote(lang, pijaca),
        }),
      )
    }

    for (const { grad, pijaca, kategorija, proizvod, mesto } of products.values()) {
      const base = normalizeProductName(proizvod)
      const ownKey = `${grad}|${pijaca}`

      // This market's own row(s) for the exact product first, then the same
      // product family at the cheapest other markets (each at its own latest
      // time), as compact lines to keep the snapshot payload small.
      const here = latestRowsForMarket(latestRows, grad, pijaca).filter((row) => row.Proizvod === proizvod)
      const ownRow = ownLatest.get(`${mesto}|${kategorija}|${proizvod}`)?.row
      const cards = familyMarketRows(base)
        .filter(isFresh)
        .filter((row) => {
          const parsed = parseMesto(row.Mesto)
          return `${parsed.grad}|${parsed.pijaca}` !== ownKey
        })
        .slice(0, SNAPSHOT_PRODUCTS_PER_PAGE)
        .map((row) => {
          const parsed = parseMesto(row.Mesto)
          return renderCard(row, lang, productPath(parsed.grad, parsed.pijaca, row.Kategorija, row.Proizvod, lang), {
            compact: true,
          })
        })

      const route = productPath(grad, pijaca, kategorija, proizvod, lang)
      const name = translateDataValue(lang, 'proizvod', proizvod.trim())
      // The row this page is about: the market's own listing of the product (its
      // newest record). A stale one gets no Product/AggregateOffer markup - it
      // must not claim a current price - and a fresh one gets a price range made
      // of fresh rows only.
      const shown = pickRow(here) ?? here[0] ?? ownRow
      const stale = shown ? !isFresh(shown) : false
      if (!jsonLdByPath.has(route)) {
        jsonLdByPath.set(
          route,
          stale ? null : buildProductJsonLd({ name, category: kategorija, cityComparison: cityComparisonFor(base, shown) }),
        )
      }

      const productHub = findHubByProductName(hubData.list, proizvod)
      emit(
        route,
        renderProduct({
          lang,
          hubLink: productHub
            ? { href: buildHubRoute(productHub, lang), label: hubLinkLabel(lang, { name: lang === 'en' ? productHub.en : productHub.sr, gen: productHub.gen }) }
            : null,
          product: translateDataValue(lang, 'proizvod', proizvod),
          current: shown ? renderCard(shown, lang, null, { compact: true, stale }) : '',
          cards,
          jsonLd: jsonLdByPath.get(route),
          note: proizvod === TOVLJENICI ? tr(lang, 'marketDetails.tovljeniciNote') : '',
        }),
      )
    }
  }

  // Price of a product in all of Serbia: /cena/<slug>, /price/<slug> and the index.
  for (const lang of SUPPORTED_LANGUAGES) {
    const trl = (key, vars) => tr(lang, key, vars)
    const dv = (field, raw) => translateDataValue(lang, field, raw)
    for (const hub of hubData.hubs) {
      // The model as the pages get it (through its JSON file), checked row by row against the sheet.
      const model = JSON.parse(JSON.stringify(hubData.models.get(hub.slug)))
      const view = buildHubView({ lang, hub, model, tr: trl, dv })
      const verdict = verifyHubView({ view, slug: hub.slug, lang, index: sourceIndex, reference, tr: trl, dv })
      sourceCheck.checked += verdict.checked
      sourceCheck.problems.push(...verdict.problems)
      const jsonLd = buildBreadcrumbJsonLd(view.breadcrumbs.map(({ label, href }) => ({ label, url: `${SITE_URL}${href === '/' ? '' : href}` })))
      emit(buildHubRoute(hub, lang), renderHub({ lang, view, jsonLd, termNote: view.showsTovljenici ? tr(lang, 'marketDetails.tovljeniciNote') : '' }))
    }
    emit(
      getGuidePath(lang),
      renderGuide({
        lang,
        title: tr(lang, 'guide.title'),
        intro: tr(lang, 'guide.intro'),
        sections: GUIDE_SECTIONS.map(({ id, more }) => ({
          title: tr(lang, `guide.sections.${id}.title`),
          paragraphs: [tr(lang, `guide.sections.${id}.body`), ...(more ? [tr(lang, `guide.sections.${id}.more`)] : [])],
        })),
      }),
    )
    if (hubData.list.length > 0) {
      const view = buildHubIndexView({ lang, hubs: hubData.list, tr: trl, dv })
      const jsonLd = buildBreadcrumbJsonLd(view.breadcrumbs.map(({ label, href }) => ({ label, url: `${SITE_URL}${href === '/' ? '' : href}` })))
      emit(buildHubIndexRoute(lang), renderHubIndex({ lang, view, jsonLd }))
    }
  }

  console.log(`[generate-data] table rows of /cena and /price compared with the sheet: ${sourceCheck.checked}, differing: ${sourceCheck.problems.length}`)
  if (sourceCheck.problems.length > 0) {
    for (const problem of sourceCheck.problems.slice(0, 20)) console.error(`[generate-data] ${problem}`)
    throw new Error(`${sourceCheck.problems.length} table rows of /cena and /price differ from the source - refusing to build`)
  }
  return count
}

async function main() {
  // One source per market where two overlap (src/data/sourcePreference.js): applied
  // here, before anything is written, so latest.json, the product histories and
  // the snapshots never contain the other source's rows of those markets.
  const fetched = await fetchAllMarketRows()
  const sourceIndex = indexRawRows(fetched)
  const preferred = applySourcePreference(keepPricedRows(fetched))
  for (const line of describeSourcePreference(preferred, 'generate-data')) console.log(line)
  // A price the source gives per piece or per bunch (comment "cena za 1 kom.") although the row says
  // "kg" gets the unit of its comment (utils/unitComment.js): it stays on the site as published but
  // never mixes with kg prices. The sheet itself is not touched.
  const allRows = preferred.rows.map(withPieceUnit)
  console.log(`[generate-data] prices per piece or bunch listed under kg: ${allRows.filter((row, index) => row !== preferred.rows[index]).length}`)
  if (allRows.length === 0) throw new Error('Sheet returned no priced rows - refusing to publish an empty dataset')

  rmSync(DATA_DIR, { recursive: true, force: true })
  rmSync(SNAP_DIR, { recursive: true, force: true })

  const latestRows = selectLatestRows(allRows)
  // The newest data of each source - the yardstick of freshness (src/data/freshness.js),
  // written into latest.json so every consumer uses the same values.
  const reference = computeReference(allRows)
  const age = referenceAgeDays(reference)
  console.log(`[generate-data] freshness reference: JKP ${reference.jkp} (${age.jkp} days old), STIPS week from ${reference.stipsWeek} (${age.stips} days old)`)
  for (const [source, days] of Object.entries(age)) {
    if (days !== null && days > STALE_REFERENCE_WARN_DAYS) {
      console.warn(`[generate-data] WARNING: newest ${source.toUpperCase()} data is ${days} days older than this build (> ${STALE_REFERENCE_WARN_DAYS}) - are the scrapers running? Nothing changes because of it.`)
    }
  }
  const hubResult = computeHubs({ allRows, latestRows, reference })
  for (const hub of hubResult.added) console.warn(`[generate-data] WARNING: "${hub.names[0]}" is in no group of src/data/productHubs.js - made its own group "${hub.slug}"`)
  const hubData = { ...hubResult, list: hubResult.hubs.map((hub) => ({ ...hubListEntry(hub), summary: hubSummary(hubResult.models.get(hub.slug)) })) }
  console.log(`[generate-data] product hubs: ${hubData.hubs.length} pages (${hubResult.skipped.length} groups below the market threshold)`)
  const latestPayload = encodeRows(latestRows, LATEST_COLUMNS)
  // The version is in the URL of every data file (src/services/dataService.js), so it must change
  // whenever ANY of them does: it covers the latest rows, the product groups with their numbers
  // and the size of the history - not just the latest rows.
  const version = createHash('sha1')
    .update(JSON.stringify([DATA_FORMAT, latestPayload, hubData.list, Array.from(hubData.models.entries()), allRows.length, reference]))
    .digest('hex')
    .slice(0, 10)
  const generatedAt = new Date().toISOString()

  const latestBytes = writeJson('latest.json', { version, generatedAt, reference, hubs: hubData.list, ...latestPayload })
  for (const hub of hubData.hubs) writeJson(`hubs/${hub.slug}.json`, { version, hub, model: hubData.models.get(hub.slug) })

  const families = groupByFamily(allRows)
  let largestFamily = { slug: '', bytes: 0 }
  for (const [slug, rows] of families) {
    const bytes = writeJson(`products/${slug}.json`, { version, ...encodeRows(rows, HISTORY_COLUMNS) })
    if (bytes > largestFamily.bytes) largestFamily = { slug, bytes }
  }

  writeJson('meta.json', {
    version,
    generatedAt,
    sourceRows: allRows.length,
    latestRows: latestRows.length,
    productFamilies: families.size,
  })

  // Every point of every price-history chart is one published price (never a mean of varieties).
  const historyVerdict = verifyHistory({ rows: allRows, hubs: hubData.list })
  console.log(`[generate-data] history chart points compared with the source: ${historyVerdict.checked}, differing: ${historyVerdict.problems.length} (${historyVerdict.ambiguous} points where the source still lists several different prices for one market, week, variety and class - the lowest is drawn, with a note)`)
  if (historyVerdict.problems.length > 0) {
    for (const problem of historyVerdict.problems.slice(0, 20)) console.error(`[generate-data] ${problem}`)
    throw new Error(`${historyVerdict.problems.length} history chart points are not a published price - refusing to build`)
  }
  const snapshots = buildSnapshots(latestRows, reference, hubData, sourceIndex)

  console.log(
    `[generate-data] ${allRows.length} source rows -> latest.json ${latestRows.length} rows (${(latestBytes / 1024).toFixed(0)} KB raw), ` +
      `${families.size} product files (largest ${largestFamily.slug} ${(largestFamily.bytes / 1024).toFixed(0)} KB), ${snapshots} HTML snapshots, version ${version}`,
  )
}

main().catch((error) => {
  console.error('[generate-data] failed:', error.message)
  process.exit(1)
})
