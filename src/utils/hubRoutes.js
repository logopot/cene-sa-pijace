import { HUB_PATH_PREFIX, getHubPathPrefix } from '../constants/routeLocales.js'

// URLs of the "price of a product in all of Serbia" pages. A group (data/productHubs.js)
// has a stable Serbian slug and an English one; the entries of latest.json's "hubs"
// list carry both.

// /cena  |  /price
export function buildHubIndexRoute(language) {
  return `/${getHubPathPrefix(language)}`
}

// /cena/kupus  |  /price/cabbage
export function buildHubRoute(hub, language) {
  return `${buildHubIndexRoute(language)}/${language === 'en' ? hub.slugEn : hub.slug}`
}

// The group a URL word belongs to, in any language (a link built under one language
// must still resolve after a language switch, like every other route of the site).
export function findHubBySlug(hubs, slug) {
  return hubs.find((hub) => hub.slug === slug || hub.slugEn === slug) ?? null
}

// Is this a hub path ("/cena", "/price/cabbage")?
export function isHubPath(pathname) {
  return Object.values(HUB_PATH_PREFIX).some((prefix) => pathname === `/${prefix}` || pathname.startsWith(`/${prefix}/`))
}

// The group a sheet product name belongs to (for the link on a product's page).
export function findHubByProductName(hubs, proizvod) {
  return hubs.find((hub) => hub.names.includes(proizvod)) ?? null
}
