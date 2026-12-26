import {
  parseMesto,
  resolveGradBySlug,
  resolveMarketSlug,
  buildCityRoute,
  buildMarketRoute,
  buildMarketCategoryRoute,
} from './market.js'
import { getCategoryUrlSlug, resolveCategoryBySlug } from './categoryIcons.js'
import { buildProductRoute, productMatchesSlug } from './productId.js'
import { CITY_PATH_PREFIX, HUB_PATH_PREFIX, isDisclaimerPath, getDisclaimerPath, isFeedbackPath, getFeedbackPath, isGuidePath, getGuidePath } from '../constants/routeLocales.js'
import { buildHubIndexRoute, buildHubRoute, findHubBySlug } from './hubRoutes.js'

// Re-localizes the current pathname for `targetLanguage` - swaps the
// /grad|city prefix and every dynamic segment's word, reusing the exact same
// resolver/builder pairs the rest of the app's routing already relies on
// (see market.js, categoryIcons.js, productId.js), so this stays correct by
// construction as new route shapes or slug tables are added there.
// Returns null for a static route with no per-language path (e.g. /) or an
// unresolvable/unknown segment, so the caller can fall back to a plain
// reload instead of redirecting to a broken URL.
export function translatePathForLanguage(pathname, rows, targetLanguage, hubs = []) {
  if (isDisclaimerPath(pathname)) return getDisclaimerPath(targetLanguage)
  if (isFeedbackPath(pathname)) return getFeedbackPath(targetLanguage)
  if (isGuidePath(pathname)) return getGuidePath(targetLanguage)

  const segments = pathname.split('/').filter(Boolean)
  if (segments.length === 0) return null

  // /cena, /cena/kupus <-> /price, /price/cabbage
  if (Object.values(HUB_PATH_PREFIX).includes(segments[0])) {
    if (segments.length === 1) return buildHubIndexRoute(targetLanguage)
    const hub = segments.length === 2 ? findHubBySlug(hubs, segments[1]) : null
    return hub ? buildHubRoute(hub, targetLanguage) : null
  }

  const [prefix, citySlug, marketSlug, categorySlug, productSlug] = segments
  if (!Object.values(CITY_PATH_PREFIX).includes(prefix) || !citySlug) return null

  const grad = resolveGradBySlug(rows, citySlug)
  if (!grad) return null
  if (!marketSlug) return buildCityRoute(grad, targetLanguage)

  const pijaca = resolveMarketSlug(rows, grad, marketSlug)
  if (!pijaca) return null
  if (!categorySlug) return buildMarketRoute(grad, pijaca, targetLanguage)

  const categoryName = resolveCategoryBySlug(categorySlug)
  if (!categoryName) return null
  if (!productSlug) {
    return buildMarketCategoryRoute(grad, pijaca, getCategoryUrlSlug(categoryName, targetLanguage), targetLanguage)
  }

  const productRow = rows.find((row) => {
    const parsed = parseMesto(row.Mesto)
    return (
      parsed.grad === grad &&
      parsed.pijaca === pijaca &&
      row.Kategorija === categoryName &&
      productMatchesSlug(row.Proizvod, productSlug)
    )
  })
  if (!productRow) return null

  return buildProductRoute(grad, pijaca, productRow, targetLanguage)
}
