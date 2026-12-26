import { PRODUCT_HUBS } from '../../src/data/productHubs.js'
import { buildHubModels, resolveHubs } from '../../src/utils/productHub.js'
import { getCategorySlug } from '../../src/utils/categoryIcons.js'
import { translateDataValue } from './productLabels.mjs'
import { parseMesto } from '../../src/utils/market.js'
import { getRowTime, getRowRangeLabel } from '../../src/utils/week.js'
import { hasPrice } from '../../src/utils/price.js'
import { weightClassOf } from '../../src/utils/offers.js'
import { withPieceUnit } from '../../src/utils/unitComment.js'
import { resolveUnit } from '../../src/utils/unit.js'
import { publishedRangeText } from '../../src/utils/publishedPrice.js'
import { isFreshRow, rowDay, isoOfDay } from '../../src/data/freshness.js'
import { formatIsoDay } from '../../src/utils/hubView.js'

// The "price of a product in all of Serbia" groups that have a page, computed from
// the sheet's rows (after the source preference). Shared by generate-data.mjs (page
// data, snapshots) and generate-seo-map.mjs (titles, descriptions, sitemap), so both
// see the same groups and the same numbers.
//   latestRows  selectLatestRows(allRows)
// Returns { hubs, models, added, skipped }: `hubs` the full config entries of the
// groups with a page, `models` slug -> model.
export function computeHubs({ allRows, latestRows, reference }) {
  const { hubs: resolved, added } = resolveHubs(PRODUCT_HUBS, allRows, {
    englishName: (name) => translateDataValue('en', 'proizvod', name.trim()),
    categoryOf: (kategorija) => getCategorySlug(kategorija),
  })
  const { models, hubs, skipped } = buildHubModels({ hubs: resolved, latest: latestRows, all: allRows, reference })
  return { hubs, models, added, skipped }
}

// The short entry of a group in latest.json's "hubs" list (links, the product page's
// "price in all cities" link, the index): no variants, no history.
export function hubListEntry(hub) {
  const { slug, slugEn, sr, en, gen, category, names, variants, synonyms } = hub
  const all = Array.from(new Set([...names, ...(variants ?? []).flatMap((variant) => variant.names)]))
  // name -> variant key, for the groups that have variants (white / red potatoes): the product
  // page compares only the same variant.
  const variantByName = variants?.length ? Object.fromEntries(variants.flatMap((variant) => variant.names.map((name) => [name, variant.key]))) : null
  return { slug, slugEn, sr, en, ...(gen ? { gen } : {}), category, names: all, ...(synonyms ? { synonyms } : {}), ...(variantByName ? { variantByName } : {}) }
}

// ---- the check against the source ----------------------------------------------------
// Every row of every table on a /cena or /price page is compared with the row the
// source published: same market, name, weight class, origin, packaging, week, source,
// and the very same CenaMin, CenaMax, CenaDom - as numbers and as the text on the page.
// The build fails if one row differs (scripts/generate-data.mjs).

const rawKey = (mesto, name, velicina, poreklo, pakovanje, time, source) => [mesto, name, velicina ?? '', poreklo ?? '', pakovanje ?? '', time, source].join('|')

// The rows of the sheet by identity. `rows`: what the sheet returned, untouched.
export function indexRawRows(rows) {
  const index = new Map()
  for (const row of rows) {
    const key = rawKey(row.Mesto, row.Proizvod, row.Velicina, row.Poreklo, row.Pakovanje, getRowTime(row), row.Source ? 'JKP' : 'STIPS')
    if (!index.has(key)) index.set(key, [])
    index.get(key).push(row)
  }
  return index
}

const published = (value) => (hasPrice(value) ? value : null)

// The unit written next to each price is the source row's own unit of measure ("RSD/kg"; "RSD"
// when the row has none), and nothing stands next to a price the source did not publish.
// What the price column of a row says: STIPS - its most common price (CenaDom); JKP - the range it
// published (or its one price). "-" when the source published none.
function shownPrice(raw) {
  if (raw.Source) return publishedRangeText(raw) || '-'
  return hasPrice(raw.CenaDom) ? String(raw.CenaDom) : '-'
}

function unitsMatch(units, raw, dv) {
  // (a per-piece price listed under kg has the unit of its comment in the data files - utils/unitComment.js)
  const unit = dv('jedMere', resolveUnit(withPieceUnit(raw).JedMere, raw.Kategorija))
  return (
    units.price === (shownPrice(raw) === '-' ? '' : unit ? `RSD/${unit}` : 'RSD') &&
    units.min === (hasPrice(raw.CenaMin) ? 'RSD' : '') &&
    units.max === (hasPrice(raw.CenaMax) ? 'RSD' : '')
  )
}

// Returns { checked, problems: [text] } for one page's view (utils/hubView.js).
export function verifyHubView({ view, slug, lang, index, reference, tr, dv }) {
  const problems = []
  let checked = 0
  for (const section of view.sections) {
    const { keys } = section.table
    for (const row of section.table.rows) {
      checked += 1
      const ref = row.ref
      const where = `${lang}/${slug} "${section.heading || slug}" ${ref.mesto} / ${ref.n} / ${ref.v} / ${ref.o}`
      const candidates = index.get(rawKey(ref.mesto, ref.n, ref.v, ref.o, ref.p, ref.t, ref.source)) ?? []
      const cell = Object.fromEntries(keys.map((key, at) => [key, row.cells[at]]))
      const matching = candidates.filter((raw) => {
        const same = (shown, text) => (shown === null ? text === '-' : Number(text) === shown)
        return (
          published(raw.CenaMin) === ref.min &&
          published(raw.CenaMax) === ref.max &&
          published(raw.CenaDom) === ref.dom &&
          same(published(raw.CenaMin), cell.min) &&
          same(published(raw.CenaMax), cell.max) &&
          (raw.Source ? cell.price === shownPrice(raw) : same(published(raw.CenaDom), cell.price)) &&
          cell.place === dv('pijaca', parseMesto(raw.Mesto).pijaca) &&
          cell.city === dv('grad', parseMesto(raw.Mesto).grad) &&
          (!('name' in cell) || cell.name === dv('proizvod', raw.Proizvod)) &&
          (!('origin' in cell) || cell.origin === (raw.Poreklo ? dv('poreklo', raw.Poreklo) : '-')) &&
          unitsMatch(row.units, raw, dv) &&
          cell.source === (raw.Source ? 'JKP' : 'STIPS') &&
          cell.date === (isFreshRow(raw, reference) ? getRowRangeLabel(raw) : tr('productCard.lastPrice', { date: formatIsoDay(isoOfDay(rowDay(raw))) })) &&
          (weightClassOf(raw)?.key ?? '') === (section.classKey ?? '')
        )
      })
      if (candidates.length === 0) problems.push(`${where}: no such row in the source`)
      else if (matching.length === 0) problems.push(`${where}: differs from the source row (shown ${keys.map((key) => `${key}=${cell[key]}`).join(', ')})`)
    }
  }
  return { checked, problems }
}
