// Builds the static HTML snapshots (public/snap/**.html) that
// functions/_middleware.js injects into the SPA shell's #snapshot container,
// so crawlers and no-JS visitors get real prices in the first HTML response.
// The React app removes the container as soon as it has rendered the same
// content itself (see src/App.jsx), so humans only ever see it for the
// moment before JS finishes - hence the card look in index.html's #snapshot
// styles mirrors ProductCard rather than being a bare list.
import { getDisplayPrice, formatDisplayPrice } from '../../src/utils/price.js'
import { isJkpRow, publishedRangeText } from '../../src/utils/publishedPrice.js'
import { isBlank } from '../../src/utils/blank.js'
import { resolveUnit } from '../../src/utils/unit.js'
import { spaceBeforeParens } from '../../src/utils/formatText.js'
import { latestRowsForMarket } from '../../src/utils/seoFacts.js'
import { placeWithComma, placeLabel } from '../../src/utils/seoCopy.js'
import { dropPercent } from '../../src/utils/weeklyDrops.js'
import { lastPriceLabel } from '../../src/data/freshness.js'
import { parseMesto } from '../../src/utils/market.js'
import { weightClassOf } from '../../src/utils/offers.js'
import { translateDataValue } from './productLabels.mjs'
import { readJsonFile } from './googleSheets.mjs'

const MARKET_INFO = readJsonFile('src/data/marketInfo.json')
const LOCALES = {
  sr: readJsonFile('public/locales/sr/translation.json'),
  en: readJsonFile('public/locales/en/translation.json'),
}

const KNOWN_TRENDS = new Set(['rast', 'pad', 'bez promene'])
const TREND_MARK = { rast: '↑', pad: '↓', 'bez promene': '-' }

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

// Plain dot-path lookup + {{var}} interpolation against the real locale
// files, so snapshot copy can never drift from the app's own translations.
export function tr(lang, key, vars = {}) {
  const raw = key.split('.').reduce((node, part) => node?.[part], LOCALES[lang] ?? LOCALES.sr) ?? ''
  return String(raw).replace(/\{\{(\w+)\}\}/g, (_, name) => vars[name] ?? '')
}

function getSourceLabel(row, grad, pijaca) {
  return row.Source || MARKET_INFO[`${grad}|${pijaca}`]?.sourceLabel || 'STIPS'
}

// One <li> per priced row. Empty secondary attributes are skipped entirely
// (same rule as the live ProductCard), never replaced with a placeholder.
export function renderCard(row, lang, href, { compact = false, change, stale = false } = {}) {
  const { grad, pijaca } = parseMesto(row.Mesto)
  const name = translateDataValue(lang, 'proizvod', row.Proizvod)
  const place = placeWithComma(translateDataValue(lang, 'pijaca', pijaca), translateDataValue(lang, 'grad', grad))
  const unit = translateDataValue(lang, 'jedMere', resolveUnit(row.JedMere, row.Kategorija))
  const priceText = isJkpRow(row) ? publishedRangeText(row) : formatDisplayPrice(getDisplayPrice(row))
  const price = stale
    ? tr(lang, 'productCard.lastPrice', { date: lastPriceLabel(row, { short: true }) })
    : priceText ? `${priceText} ${unit ? tr(lang, 'productCard.priceUnit', { unit }) : tr(lang, 'productCard.priceNoUnit')}` : ''

  const weightClass = weightClassOf(row)?.[lang === 'en' ? 'en' : 'sr'] ?? ''
  // The weight class is part of what the price is (pigs of 80-120 kg or over 120 kg), so it
  // is listed on compact cards too.
  const facts = [
    ['productCard.weightClass', weightClass],
    ...(compact ? [] : [
    ['productCard.packaging', translateDataValue(lang, 'pakovanje', resolveUnit(row.Pakovanje, row.Kategorija))],
    ['productCard.origin', spaceBeforeParens(translateDataValue(lang, 'poreklo', row.Poreklo))],
    ['productCard.offer', translateDataValue(lang, 'ponuda', row.Ponuda)],
    ]),
  ]
    .filter(([, value]) => !isBlank(value))
    .map(([key, value]) => `<span>${escapeHtml(tr(lang, key))}: ${escapeHtml(value)}</span>`)
    .join('')

  const computedDrop = typeof change === 'number' && change < 0
  const trend = computedDrop
    ? `<span class="snap-trend snap-trend-pad">↓ ${escapeHtml(tr(lang, 'productCard.dropPercent', { percent: dropPercent(change) }))}</span>`
    : !compact && KNOWN_TRENDS.has(row.Trend)
    ? `<span class="snap-trend snap-trend-${row.Trend === 'bez promene' ? 'flat' : row.Trend}">${TREND_MARK[row.Trend]} ${escapeHtml(translateDataValue(lang, 'trend', row.Trend))}</span>`
    : ''

  const title = href
    ? `<a href="${escapeHtml(href)}">${escapeHtml(name)}</a>`
    : escapeHtml(name)

  return [
    '<li class="snap-card">',
    `<strong class="snap-name">${title}</strong>`,
    `<span class="snap-place">${escapeHtml(place)}</span>`,
    price ? `<span class="snap-price${stale ? ' snap-stale' : ''}">${escapeHtml(price)}</span>` : '',
    isJkpRow(row) && computedDrop && !stale ? `<span class="snap-note">${escapeHtml(tr(lang, 'productCard.dropMidpointNote'))}</span>` : '',
    isJkpRow(row) && !stale && !compact ? `<span class="snap-facts"><span>${escapeHtml(tr(lang, 'productCard.measuredOn'))}: ${escapeHtml(`${lastPriceLabel(row)}.`)}</span></span>` : '',
    facts ? `<span class="snap-facts">${facts}</span>` : '',
    `<span class="snap-foot"><span>${escapeHtml(tr(lang, 'productCard.source', { source: getSourceLabel(row, grad, pijaca) }))}</span>${trend}</span>`,
    '</li>',
  ].join('')
}

// `intro`: one sentence, or a list of them (one paragraph each); `crumbs`: [{ label, href }]
// of a page that shows a breadcrumb trail above its heading.
function page({ lang, heading, intro = '', leadHtml = '', sections, crumbs = [] }) {
  const body = sections
    .filter(Boolean)
    .map(({ title, html }) => `<section>${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${html}</section>`)
    .join('')
  const trail =
    crumbs.length > 1
      ? `<nav class="snap-crumbs">${crumbs.map(({ label, href }, index) => (index === crumbs.length - 1 ? `<span>${escapeHtml(label)}</span>` : `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`)).join(' › ')}</nav>`
      : ''
  const paragraphs = (Array.isArray(intro) ? intro : [intro]).filter(Boolean)
  return [
    '<header class="snap-head"><a href="/" class="snap-logo">Cene sa pijace</a></header>',
    `<main class="snap-main" lang="${lang}">`,
    trail,
    `<h1>${escapeHtml(heading)}</h1>`,
    ...paragraphs.map((text) => `<p class="snap-intro">${escapeHtml(text)}</p>`),
    leadHtml,
    body,
    '</main>',
  ].join('')
}

export const cardList = (cards) => `<ul class="snap-grid">${cards.join('')}</ul>`
export const linkList = (links) =>
  `<ul class="snap-links">${links.map(({ href, label }) => `<li><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></li>`).join('')}</ul>`

export { latestRowsForMarket }

// `hubLinks`: the "Cene po proizvodu" section's links (utils/homeHubLinks.js), `hubIndex`
// the link to the page of all products.
export function renderHome({ lang, drops, cityLinks, lastUpdated, hubLinks = [], hubIndex = null }) {
  return page({
    lang,
    heading: tr(lang, 'hero.headline'),
    intro: tr(lang, 'hero.subtitle'),
    sections: [
      lastUpdated ? { html: `<p class="snap-updated">${escapeHtml(lastUpdated)}</p>` } : null,
      drops.length > 0 ? { title: tr(lang, 'weeklyTrends.title'), html: cardList(drops) } : null,
      hubLinks.length > 0
        ? { title: tr(lang, 'productHub.homeTitle'), html: linkList([...hubLinks, ...(hubIndex ? [{ href: hubIndex, label: tr(lang, 'productHub.homeAll') }] : [])]) }
        : null,
      cityLinks.length > 0 ? { title: tr(lang, 'nav.markets'), html: linkList(cityLinks) } : null,
    ],
  })
}

export function renderCity({ lang, city, marketLinks }) {
  return page({ lang, heading: city, sections: [{ title: tr(lang, 'nav.markets'), html: linkList(marketLinks) }] })
}

// `note` is the one visible sentence a page may carry under its heading (the
// Serbian Kvantaška pijaca pages, the livestock markets, see MarketDetails.jsx).
// `cityInHeading`: the generic livestock and green markets, whose heading holds
// the city ("Stočna pijaca Leskovac"), so the city is not repeated under it.
export function renderMarket({ lang, market, city, cards, note = '', cityInHeading = false }) {
  const heading = cityInHeading ? placeLabel(market, city) : market
  const intro = cityInHeading ? note : note ? `${city}. ${note}` : city
  return page({ lang, heading, intro, sections: [{ html: cardList(cards) }] })
}

export function renderCategory({ lang, category, market, city, cards, note = '' }) {
  return page({ lang, heading: `${category} - ${market}`, intro: note ? `${city}. ${note}` : city, sections: [{ html: cardList(cards) }] })
}

// The product's Product JSON-LD travels at the very start of its snapshot; the
// edge middleware lifts it out into <head> (see functions/_middleware.js) so it
// is part of the HTML the server returns. "<" is escaped so no text in a
// product name can close the script element.
export const PRODUCT_JSON_LD_ID = 'ld-product'
// The product-for-all-of-Serbia pages carry their BreadcrumbList the same way.
export const HUB_JSON_LD_ID = 'ld-hub'

export function renderJsonLd(jsonLd, id = PRODUCT_JSON_LD_ID) {
  const json = JSON.stringify(jsonLd).replaceAll('<', '\\u003c')
  return `<script type="application/ld+json" id="${id}">${json}</script>`
}

// `hubLink`: { href, label } of the product's "price in all cities" page.
export function renderProduct({ lang, product, current, cards, jsonLd, note = '', hubLink = null }) {
  return (jsonLd ? renderJsonLd(jsonLd) : '') + page({
    lang,
    heading: product,
    intro: note,
    sections: [
      { html: cardList([current, ...cards].filter(Boolean)) },
      hubLink ? { html: linkList([hubLink]) } : null,
    ],
  })
}

// ---- price of a product in all of Serbia (/cena/<slug>, /price/<slug>) -----------------

const renderTable = ({ headers, rows, keys = [] }) =>
  [
    '<div class="snap-table-wrap"><table class="snap-table"><thead><tr>',
    headers.map((header) => `<th>${escapeHtml(header)}</th>`).join(''),
    '</tr></thead><tbody>',
    rows
      .map(({ href, stale, extra, cells: plain, units = {} }) => {
        // A price carries its unit ("240 RSD/kg").
        const cells = plain.map((cell, index) => (units[keys[index]] ? `${cell} ${units[keys[index]]}` : cell))
        const [first, ...rest] = cells
        const label = href ? `<a href="${escapeHtml(href)}">${escapeHtml(first)}</a>` : escapeHtml(first)
        return `<tr${stale || extra ? ' class="snap-stale"' : ''}><td>${label}</td>${rest.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
      })
      .join(''),
    '</tbody></table></div>',
  ].join('')

// The page of one hub, from utils/hubView.js's view. Everything a visitor reads
// (heading, sentences, table with a link to every market) is real HTML; the chart is
// drawn by the browser, its data comes along as the list of the last weeks.
export function renderHub({ lang, view, jsonLd, termNote = '' }) {
  const sections = view.sections.map((section) => ({
    title: section.heading,
    html: [
      section.paragraph ? `<p>${escapeHtml(section.paragraph)}</p>` : '',
      section.kinds.length > 0 ? `<ul class="snap-plain">${section.kinds.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>` : '',
      renderTable(section.table),
    ].join(''),
  }))
  return (
    renderJsonLd(jsonLd, HUB_JSON_LD_ID) +
    page({
      lang,
      heading: view.h1,
      intro: [view.staleNote, view.intro],
      leadHtml: [
        view.introTable
          ? `<p class="snap-intro">${escapeHtml(view.introTitle)}</p>${renderTable({ headers: view.introTable.headers, rows: view.introTable.rows.map((row) => ({ cells: [row.label, ...row.cells] })) })}<p class="snap-intro">${escapeHtml(view.introFooter)}</p>`
          : '',
        ...[view.method, view.synonyms, termNote].filter(Boolean).map((text) => `<p class="snap-intro">${escapeHtml(text)}</p>`),
      ].join(''),
      crumbs: view.breadcrumbs,
      sections: [
        ...sections,
        view.excludedNote ? { html: `<p class="snap-fine">${escapeHtml(view.excludedNote)}</p>` } : null,
        view.weekly
          ? { title: view.weekly.title, html: renderTable({ headers: view.weekly.headers, rows: view.weekly.rows.map((cells) => ({ cells })) }) }
          : null,
      ],
    })
  )
}

// /cena and /price: every product, by category.
export function renderHubIndex({ lang, view, jsonLd }) {
  return (
    renderJsonLd(jsonLd, HUB_JSON_LD_ID) +
    page({
      lang,
      heading: view.h1,
      intro: view.intro,
      crumbs: view.breadcrumbs,
      sections: view.groups.map((group) => ({ title: group.heading, html: linkList(group.links) })),
    })
  )
}
