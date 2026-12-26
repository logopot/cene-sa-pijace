import { parseMesto } from '../../src/utils/market.js'
import { marketKindOf } from '../../src/utils/productHub.js'
import { isFreshRow } from '../../src/data/freshness.js'
import { computeCurrentSections, computeCityComparisons, computeMarketComparisons, splitCurrentSections, pageTargetOf } from '../../src/utils/comparison.js'

// Every price a product page shows WITHOUT the words "last price" must be a fresh one
// (data/freshness.js). Checked for every product page of every market:
//  - the header: the big prices are fresh sections (or - when no section is fresh - the page says
//    "no current data" and shows all of them as last prices); the small old ones are stale;
//  - the city comparison: recomputed from the fresh rows alone, it is the same - no stale price in it;
//  - the market comparison: its fresh entries stand on fresh rows, its stale ones on stale rows,
//    and a section with no fresh entry at all is not shown.
// -> { checked, problems }
export function verifyFreshness({ rowsByBase, products, reference, sectionOf, normalize }) {
  const isFresh = (row) => isFreshRow(row, reference)
  const problems = []
  let checked = 0
  const cityCache = new Map()
  const marketCache = new Map()
  for (const { grad, pijaca, proizvod } of products) {
    const base = normalize(proizvod)
    const itemRows = rowsByBase.get(base) ?? []
    const own = itemRows.find((row) => row.Proizvod === proizvod && parseMesto(row.Mesto).grad === grad && parseMesto(row.Mesto).pijaca === pijaca)
    if (!own) continue
    const target = pageTargetOf(sectionOf, own)
    const where = `${grad} / ${pijaca} / ${proizvod}`

    const sections = computeCurrentSections(itemRows, { grad, pijaca, sectionOf, target, reference })
    const split = splitCurrentSections(sections)
    for (const section of split.shown) {
      checked += 1
      if (!split.noCurrent && !isFresh(section.row)) problems.push(`${where}: "${section.key}" is shown as a current price but is not fresh`)
    }
    for (const section of split.older) {
      checked += 1
      if (isFresh(section.row)) problems.push(`${where}: "${section.key}" is shown as an old price but is fresh`)
    }
    if (split.noCurrent && sections.some((section) => isFresh(section.row))) problems.push(`${where}: "no current data" although a section is fresh`)

    const kind = marketKindOf(own.Mesto)
    const cityKey = `${base}|${kind}|${target.group}|${target.variant}`
    if (!cityCache.has(cityKey)) {
      const real = computeCityComparisons(itemRows, { isFresh, sectionOf, kind, target })
      const freshOnly = computeCityComparisons(itemRows.filter(isFresh), { isFresh: () => true, sectionOf, kind, target })
      checked += real.length
      if (JSON.stringify(real) !== JSON.stringify(freshOnly)) problems.push(`${where}: the city comparison contains a stale price`)
      cityCache.set(cityKey, true)
    }
    const marketKey = `${base}|${grad}|${target.group}|${target.variant}`
    if (!marketCache.has(marketKey)) {
      for (const section of computeMarketComparisons(itemRows, { grad, sectionOf, target, kind, reference })) {
        for (const entry of section.entries) {
          checked += 1
          if (entry.stale === isFresh(entry.row)) problems.push(`${where}: market comparison entry ${entry.pijaca} has the wrong freshness`)
        }
      }
      marketCache.set(marketKey, true)
    }
  }
  return { checked, problems }
}
