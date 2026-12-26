import { formatPriceValue } from './price.js'
import { originOf } from './offers.js'
import { publishedRangeText } from './publishedPrice.js'
import { buildMarketRoute } from './market.js'
import { SUSPICIOUS_RATIO } from './suspiciousPrice.js'
import { hubHeading, hubLinkLabel } from './seoCopy.js'
import { buildHubIndexRoute, buildHubRoute } from './hubRoutes.js'
import { MIN_HISTORY_MARKETS } from '../data/hubLimits.js'
import { searchTextOf } from './hubSearch.js'
import { isFewMarkets, publishedSpan, freshEntries } from './productHub.js'

// Turns a hub's model (utils/productHub.js, language-independent numbers) into
// the TEXT of its page: heading, sentences, table rows, chart data. The React page
// (pages/ProductHub) and the HTML snapshot (scripts/lib/snapshot.mjs) both render this one
// structure, so the page and what a crawler reads cannot differ.
//
//   tr(key, vars)   translator ("productHub.lead", ...) - i18next's t in the browser,
//                   the locale files read straight from disk in the build
//   dv(field, raw)  translateDataValue for the data's own words ('pijaca', 'grad', 'jedMere')

const WEEKS_IN_SNAPSHOT_LIST = 8

// "2026-12-17" -> "17.12.2026"
export function formatIsoDay(iso) {
  if (!iso) return ''
  const [year, month, day] = iso.slice(0, 10).split('-')
  return `${day}.${month}.${year}`
}

const priceUnit = (unit) => (unit ? `RSD/${unit}` : 'RSD')
// Prices on these pages are whole dinars.
const whole = (value) => formatPriceValue(Math.round(value))
// Non-breaking: a number and its unit (and both ends of a range) stay on one line.
const priceText = (value, unit) => `${whole(value)}\u00A0${priceUnit(unit)}`
const spanText = (min, max) => (Math.round(min) === Math.round(max) ? whole(min) : `${whole(min)}\u2060–\u2060${whole(max)}`)

// A long table opens with the first `limit` places that have a FRESH price; the other fresh places
// are behind "show all places", the places with only an older price behind "show older prices".
// Every row stays in the list - `level` says which button reveals it (0: always shown).
// Rows of one place (its counted row and the extra ones) stay together.
export const FRESH_PLACES_SHOWN = 10
// On a phone (under 600px) the first FRESH_PLACES_SHOWN_PHONE places; every row stays in the HTML.
export const FRESH_PLACES_SHOWN_PHONE = 5
export function collapseRows(rows, limit = FRESH_PLACES_SHOWN) {
  let place = ''
  let fresh = 0
  let older = 0
  let current = 0
  const items = rows.map((row) => {
    const id = `${row.ref.mesto}|${row.ref.source}|${row.stale ? 'old' : 'new'}`
    if (id !== place) {
      place = id
      if (row.stale) older += 1
      else fresh += 1
      current = row.stale ? -1 : fresh
    }
    const level = row.stale ? 'older' : current > limit ? 'more' : 0
    return { row, level }
  })
  return { items, freshPlaces: fresh, olderPlaces: older, collapsible: fresh > limit || older > 0 }
}

export const hubName = (lang, hub) => (lang === 'en' ? hub.en : hub.sr)

// The name of a section: its variant ("Paradajz (sve sorte)", "Ljuta paprika"), plus its
// weight class when it has one ("Tovljenici 80–120 kg").
function sectionName(lang, hub, section) {
  let base
  if (section.variant === '_') base = hubName(lang, hub)
  else if (section.variant === 'rest') base = hub.rest?.[lang] ?? hubName(lang, hub)
  else base = hub.variants?.find((variant) => variant.key === section.variant)?.[lang] ?? hubName(lang, hub)
  return section.cls ? `${base} ${section.cls[lang]}` : base
}

const sectionByKey = (model, key) => model.sections.find((section) => section.key === key)

// The numbers the title, the description and the manifest quote (see seoCopy.js's
// hubCopy for the shapes). Never a median over sections: the group's main section, or
// its weight classes each, or - a group with no main variant - the range of the
// varieties' medians. Dates are "dd.mm.yyyy": from the FIRST day of the oldest week.
export function hubFactsOf({ lang, hub, model }) {
  const stale = model.state === 'stale'
  const sections = model.introKeys.map((key) => sectionByKey(model, key)).filter(Boolean)
  const first = sections[0]
  const figures = (section) => (stale ? section.last : section.overall)
  if (!first || !figures(first)) return { stale, mode: 'main', median: null }
  const marketsOf = new Set(sections.flatMap((section) => section.rows.filter((entry) => entry.stale === stale).map((entry) => entry.mesto)))
  const base = {
    stale,
    mode: stale ? 'main' : model.mode,
    subject: model.mode === 'range' || model.mode === 'classes' ? hubName(lang, hub) : sectionName(lang, hub, first),
    unitRaw: first.unit,
    sources: stale ? [] : unique(sections.flatMap((section) => section.sources)).sort(),
    dateFrom: stale ? '' : formatIsoDay(sections.map((section) => section.dateFrom).sort()[0]),
    dateTo: stale ? '' : formatIsoDay(sections.map((section) => section.dateTo).sort().pop()),
    lastDate: stale ? formatIsoDay(first.last?.day) : '',
  }
  if (!stale && model.mode === 'classes') {
    const splits = sections.map(splitKinds)
    if (splits.every(Boolean)) {
      // Livestock: the description quotes the livestock markets; the purchasing points are in the page.
      return {
        ...base,
        median: null,
        min: 0,
        max: 0,
        markets: new Set(sections.flatMap((section) => section.rows.filter((entry) => !entry.stale && entry.kind === 'livestock').map((entry) => entry.mesto))).size,
        kindLabel: KIND_LABEL[lang === 'en' ? 'en' : 'sr'],
        few: sections.some((section, index) => isFewMarkets(splits[index][0].markets)),
        parts: sections.map((section, index) => ({ label: section.cls[lang], median: medianOrSpan(splits[index][0], freshEntries(section, 'livestock')) })),
      }
    }
    return {
      ...base,
      median: null,
      min: 0,
      max: 0,
      markets: marketsOf.size,
      few: sections.some((section) => isFewMarkets(section.overall.markets)),
      parts: sections.map((section) => ({ label: section.cls[lang], median: medianOrSpan(section.overall, freshEntries(section)) })),
    }
  }
  if (!stale && model.mode === 'range') {
    const lows = sections.map((section) => (isFewMarkets(section.overall.markets) ? publishedSpan(freshEntries(section)).min : section.overall.median))
    const highs = sections.map((section) => (isFewMarkets(section.overall.markets) ? publishedSpan(freshEntries(section)).max : section.overall.median))
    const few = sections.some((section) => isFewMarkets(section.overall.markets))
    return { ...base, median: null, min: Math.min(...lows), max: Math.max(...highs), markets: marketsOf.size, varieties: sections.length, ...(few && { few }) }
  }
  const split = !stale && model.mode === 'main' ? splitKinds(first) : null
  if (split) return { ...base, ...pickFigures(split[0], freshEntries(first, split[0].kind)), kindLabel: KIND_LABEL[lang === 'en' ? 'en' : 'sr'] }
  const own = figures(first)
  return { ...base, ...pickFigures(own, stale ? [] : freshEntries(first)) }
}

// The figures a title / description quotes: the median, or - with fewer than three markets - the
// published price or range (`few`, no median).
const pickFigures = ({ median, min, max, markets }, entries) => {
  if (!isFewMarkets(markets) || entries.length === 0) return { median, min, max, markets }
  const span = publishedSpan(entries)
  return { median: null, min: span.min, max: span.max, markets, few: true }
}
// A weight class's figure: its median (a number), or - fewer than three markets - the published span as text.
const medianOrSpan = (figures, entries) => (isFewMarkets(figures.markets) && entries.length > 0 ? spanText(publishedSpan(entries).min, publishedSpan(entries).max) : figures.median)
const KIND_LABEL = { sr: 'stočne pijace', en: 'livestock markets' }
const unique = (values) => Array.from(new Set(values))

export { hubLinkLabel, hubHeading }

// A price as the source published it: no rounding, no arithmetic ("-" when it published none).
// ("80", "80.50"; a value with more decimals than that is written out in full.)
const published = (value) => (value !== null && value !== undefined && Number(value.toFixed(2)) !== value ? String(value) : formatPriceValue(value))

// The table of a section: ONE ROW PER PUBLISHED ROW of the source, with its original name,
// origin and the three published prices (CenaMin, CenaMax, CenaDom) untouched. A row that
// is not in the median (an import next to a domestic price, a special packaging, a price
// that looks like a typing error) stays, and says so. `keys` name the columns; each row
// carries `ref`, the identity of its sheet row, so the build can check it against the
// source (scripts/lib/hubs.mjs).
// "Otkup" next to "Otkupna mesta / Klanice", "Zelena pijaca" next to "Zelena pijaca": the type
// says nothing the market's name does not (a bracketed note of the type does not count).
function repeatsPlace(kind, place) {
  const word = kind.replace(/\s*\(.*\)\s*$/, '').trim().toLocaleLowerCase()
  return word !== '' && place.toLocaleLowerCase().startsWith(word)
}

function tableView({ section, lang, tr, dv, unit }) {
  const items = []
  for (const entry of section.rows) for (const line of entry.lines) items.push({ entry, line })
  for (const entry of section.flagged ?? []) items.push({ entry, line: entry.line })
  const withName = new Set(items.map(({ line }) => line.n)).size > 1
  const withOrigin = items.some(({ line }) => originOf({ Poreklo: line.o }).type === 'import')
  const withNote = items.some(({ line }) => !line.counted || line.c || line.multiple)
  const listFormat = new Intl.ListFormat(lang === 'en' ? 'en' : 'sr-Latn', { type: 'conjunction', style: 'long' })
  const keys = ['place', 'city', ...(withName ? ['name'] : []), 'kind', ...(withOrigin ? ['origin'] : []), 'price', 'min', 'max', 'source', 'date', ...(withNote ? ['note'] : [])]
  const rows = items.map(({ entry, line }) => {
    const stale = entry.stale
    const cell = {
      place: dv('pijaca', entry.pijaca),
      city: dv('grad', entry.grad),
      name: dv('proizvod', line.n),
      kind: tr(`productHub.kind.${entry.kind}`),
      origin: line.o ? dv('poreklo', line.o) : '-',
      // STIPS publishes a most common price (CenaDom); JKP only a range, or one price.
      price: line.source === 'JKP' ? publishedRangeText({ CenaMin: line.min, CenaMax: line.max, CenaDom: line.dom }) || '-' : published(line.dom),
      min: published(line.min),
      max: published(line.max),
      source: line.source,
      date: stale ? tr('productCard.lastPrice', { date: formatIsoDay(line.day) }) : line.date,
      // What the source wrote, as published; that it lists several prices; that the row is not counted.
      note: [
        line.c,
        line.multiple ? tr('analytics.multiPrices', { prices: `${listFormat.format(line.multiple.map(published))}\u00A0${priceUnit(unit)}` }) : '',
        line.counted ? '' : tr('productHub.origin.notCounted'),
      ]
        .filter(Boolean)
        .join('. '),
    }
    return {
      href: buildMarketRoute(entry.grad, entry.pijaca, lang),
      stale,
      extra: !line.counted,
      ref: { mesto: entry.mesto, n: line.n, v: line.v, o: line.o, p: line.p, t: line.t, source: line.source, min: line.min, max: line.max, dom: line.dom },
      // The unit written next to a price ("RSD/kg", "RSD/komad"; just "RSD" when the source gives none);
      // nothing next to a price the source did not publish.
      units: { price: cell.price === '-' ? '' : priceUnit(unit), min: line.min === null ? '' : 'RSD', max: line.max === null ? '' : 'RSD' },
      // A cell that only repeats the market's own name ("Stočna pijaca" twice) is left out on a phone.
      dups: repeatsPlace(cell.kind, cell.place) ? ['kind'] : [],
      cells: keys.map((key) => cell[key]),
    }
  })
  return { keys, headers: keys.map((key) => tr(`productHub.table.${key}`)), rows }
}

// "Kupus: medijana 80 RSD/kg, cene po mestima od 40 do 150 RSD/kg, broj mesta: 40."
// With one price only (one market, or all the same) there is no "from - to".
function leadText(tr, key, subject, figures, unit, entries) {
  const { median, min, max, markets } = figures
  // One or two markets: no median - the published price (or range) and the number of markets.
  if (isFewMarkets(markets)) {
    const span = publishedSpan(entries)
    return tr('productHub.leadFew', { subject, price: `${spanText(span.min, span.max)}\u00A0${priceUnit(unit)}`, places: tr('productHub.places', { count: markets }) })
  }
  if (Math.round(min) === Math.round(max)) return tr('productHub.leadOne', { subject, median: priceText(median, unit), count: markets })
  return tr(key, { subject, kind: subject, median: priceText(median, unit), min: whole(min), max: `${whole(max)}\u00A0${priceUnit(unit)}`, count: markets })
}

// The livestock markets' and the purchasing points' figures of a section that has both ([] -> null).
function splitKinds(section) {
  const stock = section.kinds.find((entry) => entry.kind === 'livestock')
  const buying = section.kinds.find((entry) => entry.kind === 'procurement')
  return stock && buying ? [stock, buying] : null
}

function sectionView({ lang, hub, model, section, many, tr, dv }) {
  const name = sectionName(lang, hub, section)
  const unit = section.unit ? dv('jedMere', section.unit) : ''
  const heading = many ? tr(unit ? 'productHub.sectionHeading' : 'productHub.sectionHeadingNoUnit', { name, unit }) : ''
  void model

  let paragraph
  const kinds = []
  if (section.overall) {
    const { overall } = section
    const sentences = [
      leadText(tr, 'productHub.lead', name, overall, unit, freshEntries(section)),
      section.dateFrom && section.dateFrom !== section.dateTo
        ? tr('productHub.dateRange', { from: formatIsoDay(section.dateFrom), to: formatIsoDay(section.dateTo) })
        : tr('productHub.dateOne', { date: formatIsoDay(section.dateTo) }),
      tr('productHub.sources', { sources: section.sources.join(', ') }),
    ]
    // Livestock: the prices of the livestock markets and of the purchasing points /
    // slaughterhouses are two different prices; each gets its own sentence, no median over both.
    const split = splitKinds(section)
    if (split) {
      sentences.splice(0, 1, ...split.map((entry) => leadText(tr, 'productHub.leadKind', tr(`productHub.kindPlural.${entry.kind}`), entry, unit, freshEntries(section, entry.kind))))
    }
    paragraph = sentences.join(' ')
    // Retail and wholesale (and the rest) are different prices: listed apart as soon
    // as the section has more than one kind of market.
    if (!split && section.kinds.length > 1) {
      for (const entry of section.kinds) {
        kinds.push(
          leadText(tr, 'productHub.leadKind', tr(`productHub.kindPlural.${entry.kind}`), entry, unit, freshEntries(section, entry.kind)),
        )
      }
    }
  } else if (section.last) {
    paragraph = tr('productHub.sectionStale', {
      subject: name,
      price: `${spanText(section.last.min, section.last.max)}\u00A0${priceUnit(unit)}`,
      date: formatIsoDay(section.last.day),
    })
  } else {
    paragraph = ''
  }

  return { key: section.key, classKey: section.cls?.key ?? '', name, heading, paragraph, kinds, table: tableView({ section, lang, tr, dv, unit }) }
}

// The intro of a page whose numbers are not one section's. Weight classes (and, for
// livestock, the type of market) become a small table of medians - rows: the types of
// market, columns: the classes - with the number of markets, the period and the source
// under it; a group with no main variant gets the range of its varieties' medians as a
// sentence. Nothing for a page with a main section (its own paragraph opens the page).
// "260 RSD/kg" for a median, "150–200 RSD/kg" for a published span (text).
const cellText = (value, unit) => (typeof value === 'string' ? `${value}\u00A0${priceUnit(unit)}` : priceText(value, unit))

function introView({ lang, hub, model, tr, dv }) {
  const none = { intro: '', introTitle: '', introTable: null, introFooter: '' }
  if (model.state === 'stale' || (model.mode !== 'classes' && model.mode !== 'range')) return none
  const facts = hubFactsOf({ lang, hub, model })
  const unit = facts.unitRaw ? dv('jedMere', facts.unitRaw) : ''
  const dates = facts.dateFrom && facts.dateFrom !== facts.dateTo ? tr('productHub.dateRange', { from: facts.dateFrom, to: facts.dateTo }) : tr('productHub.dateOne', { date: facts.dateTo })
  const tail = `${dates} ${tr('productHub.sources', { sources: facts.sources.join(', ') })}`
  if (model.mode === 'classes') {
    const locale = lang === 'en' ? 'en' : 'sr'
    const sections = model.introKeys.map((key) => sectionByKey(model, key))
    const splits = sections.map(splitKinds)
    const headers = [tr('productHub.introTable.kind'), ...sections.map((section) => section.cls[lang])]
    let rows
    let counts
    if (splits.every(Boolean)) {
      // Livestock markets first, the purchasing points second.
      const kinds = [0, 1].map((index) => splits[0][index].kind)
      rows = kinds.map((kind, index) => ({
        label: tr(`productHub.kindPlural.${kind}`),
        cells: sections.map((section, at) => cellText(medianOrSpan(splits[at][index], freshEntries(section, kind)), unit)),
      }))
      counts = kinds
        .map((kind) => `${tr(`productHub.kindPlural.${kind}`).toLocaleLowerCase(locale)} ${new Set(sections.flatMap((section) => section.rows.filter((entry) => !entry.stale && entry.kind === kind).map((entry) => entry.mesto))).size}`)
        .join(', ')
    } else {
      rows = [{ label: tr('productHub.introTable.all'), cells: facts.parts.map((part) => cellText(part.median, unit)) }]
      counts = String(facts.markets)
    }
    return { intro: '', introTitle: tr(`productHub.introTitle${sections.some((section) => section.cls.weight) ? '' : 'Types'}${facts.few ? 'Few' : ''}`, { subject: hubName(lang, hub) }), introTable: { headers, rows }, introFooter: `${tr('productHub.introCounts', { counts })} ${tail}` }
  }
  const sentence = `${tr(facts.few ? 'productHub.leadRangeFew' : 'productHub.leadRange', { subject: hubName(lang, hub), min: whole(facts.min), max: `${whole(facts.max)}\u00A0${priceUnit(unit)}`, varieties: facts.varieties, count: facts.markets })} ${tail}`
  return { ...none, intro: sentence }
}

// "Medijanu računa Cene sa pijace na osnovu cena koje objavljuju STIPS i JKP Beogradske pijace."
// Only the sources whose prices this page actually uses; '' for a page without a median.
const SOURCE_NAMES = { STIPS: 'STIPS', JKP: 'JKP Beogradske pijace' }
function methodView({ model, tr }) {
  if (model.state === 'stale') return ''
  const used = unique(model.sections.filter((section) => section.overall).flatMap((section) => section.sources))
  const names = used.sort((a, b) => Object.keys(SOURCE_NAMES).indexOf(a) - Object.keys(SOURCE_NAMES).indexOf(b)).map((source) => SOURCE_NAMES[source] ?? source)
  if (names.length === 0) return ''
  const key = used.length > 1 ? 'productHub.methodBoth' : used[0] === 'JKP' ? 'productHub.methodJkp' : 'productHub.methodStips'
  return tr(key)
}

// The whole page of one hub. `hub` is the group's config entry (the generated hub file
// carries it), `model` its generated model.
export function buildHubView({ lang, hub, model, tr, dv }) {
  const many = model.sections.length > 1
  const sections = model.sections.map((section) => sectionView({ lang, hub, model, section, many, tr, dv }))
  // The buttons at the top that lead to a section (when there are several): the section's name,
  // with its unit when two sections share a name.
  const nameCount = new Map()
  for (const section of sections) nameCount.set(section.name, (nameCount.get(section.name) ?? 0) + 1)
  const sectionNav = many ? sections.map((section, index) => ({ id: `section-${index}`, label: nameCount.get(section.name) > 1 ? section.heading : section.name })) : []

  const synonyms = hub.synonyms?.[lang]?.length ? tr('productHub.synonyms', { names: hub.synonyms[lang].join(', ') }) : ''
  const days = model.sections.flatMap((section) => section.rows.map((entry) => entry.day)).sort()
  const staleNote = model.state === 'stale' ? tr('productHub.staleNote', { date: formatIsoDay(days[days.length - 1]) }) : ''

  const series = model.history.series.map((line, index) => {
    const section = sectionByKey(model, line.key)
    const unit = line.unit ? dv('jedMere', line.unit) : ''
    const name = section ? sectionName(lang, hub, section) : hubName(lang, hub)
    return { ...line, index, label: unit && !section?.cls ? `${name}, ${unit}` : name }
  })
  const chart =
    model.history.data.length > 0 && series.length > 0
      ? { title: tr('productHub.historyTitle'), note: tr('productHub.historyNote', { count: MIN_HISTORY_MARKETS }), series, data: model.history.data }
      : null

  // The last weeks as plain text (the chart is drawn by the browser; the HTML snapshot
  // carries this list instead).
  const weekly = chart
    ? {
        title: tr('productHub.historyTitle'),
        headers: [tr('productHub.weekHeader'), ...series.map((line) => line.label)],
        rows: model.history.data
          .slice(-WEEKS_IN_SNAPSHOT_LIST)
          .reverse()
          .map((point) => [point.weekLabel, ...series.map((line) => (typeof point[line.key] === 'number' ? whole(point[line.key]) : '-'))]),
      }
    : null

  return {
    h1: hubHeading(lang, { name: hubName(lang, hub), gen: hub.gen }),
    ...introView({ lang, hub, model, tr, dv }),
    synonyms,
    // The note on how the median is calculated is only there when a median is shown.
    method: model.sections.some((section) => section.overall && !isFewMarkets(section.overall.markets)) ? methodView({ model, tr }) : '',
    staleNote,
    excludedNote: model.excluded > 0 ? tr('productHub.excludedNote', { ratio: SUSPICIOUS_RATIO }) : '',
    sections,
    sectionNav,
    chart,
    weekly,
    showsTovljenici: hub.slug === 'tovljenici',
    breadcrumbs: [
      { label: tr('breadcrumbs.home'), href: '/' },
      { label: tr('productHub.indexTitle'), href: buildHubIndexRoute(lang) },
      { label: hubName(lang, hub), href: buildHubRoute(hub, lang) },
    ],
  }
}

// ---- the index page (/cena, /price) ------------------------------------------------------

const CATEGORY_ORDER = ['vegetables', 'fruit', 'meat', 'dairy', 'milk', 'eggsPoultry', 'grains']

// "median: 80 RSD/kg" (one section) or "medians: 60–90 RSD/kg" (several); nothing for a stale group.
function medianLine(summary, tr, dv) {
  if (!summary) return ''
  const unit = summary.unit ? dv('jedMere', summary.unit) : ''
  if (summary.few) return tr('productHub.indexFew', { price: `${spanText(summary.min, summary.max)}\u00A0${priceUnit(unit)}`, places: tr('productHub.places', { count: summary.markets }) })
  if (Math.round(summary.min) === Math.round(summary.max)) return tr('productHub.indexMedian', { price: priceText(summary.min, unit) })
  return tr('productHub.indexMedianRange', { range: `${spanText(summary.min, summary.max)}\u00A0${priceUnit(unit)}` })
}

// All groups, by category: [{ category, heading, links: [{ label, href }] }].
export function buildHubIndexView({ lang, hubs, tr, dv = (field, raw) => raw }) {
  const locale = lang === 'en' ? 'en' : 'sr'
  const known = new Set(CATEGORY_ORDER)
  const keys = [...CATEGORY_ORDER, ...Array.from(new Set(hubs.map((hub) => hub.category).filter((key) => key && !known.has(key))))]
  const groups = keys
    .map((category) => ({
      category,
      heading: tr(`categories.${category}`),
      links: hubs
        .filter((hub) => hub.category === category)
        .sort((a, b) => hubName(lang, a).localeCompare(hubName(lang, b), locale))
        .map((hub) => ({ label: hubName(lang, hub), href: buildHubRoute(hub, lang), median: medianLine(hub.summary, tr, dv), search: searchTextOf(hub, lang) })),
    }))
    .filter((group) => group.links.length > 0)
  return {
    h1: tr('productHub.indexTitle'),
    intro: tr('productHub.indexIntro'),
    groups,
    breadcrumbs: [
      { label: tr('breadcrumbs.home'), href: '/' },
      { label: tr('productHub.indexTitle'), href: buildHubIndexRoute(lang) },
    ],
  }
}
