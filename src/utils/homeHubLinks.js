import { buildHubRoute } from './hubRoutes.js'

// The anchor text of a hub's link in a list ("Cena kupusa", "Cabbage price").
export function hubShortLabel(lang, hub) {
  if (lang === 'en') return `${hub.en} price`
  return hub.gen ? `Cena ${hub.gen}` : `${hub.sr} – cena`
}

// The homepage section "Cene po proizvodu": links to the hubs of data/homeHubs.js that
// exist (`hubs` is the "hubs" list of latest.json), in that order. Used by the page and
// by the HTML snapshot.
export function buildHomeHubLinks({ lang, hubs, slugs }) {
  return slugs
    .map((slug) => hubs.find((hub) => hub.slug === slug))
    .filter(Boolean)
    .map((hub) => ({ label: hubShortLabel(lang, hub), href: buildHubRoute(hub, lang) }))
}
