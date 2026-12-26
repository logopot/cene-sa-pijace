// Title / meta description copy for the pages whose SEO text is built from the
// page's own facts (Kvantaška pijaca market + category pages in Serbian, every
// product page in both languages). Pure string builders with NO imports, so the
// same code runs in three places and the copy can never drift between them:
//   - scripts/generate-seo-map.mjs  (build: measures uniqueness, resolves duplicates)
//   - functions/_middleware.js      (edge: the <title>/<meta> crawlers get in the first HTML)
//   - the React pages               (client: the <title>/<meta> Helmet sets after hydration)
// Nothing here invents data: every number, source and date is passed in from
// the page's own rows.

import { LIVESTOCK_TERMS } from '../data/livestockTerms.js'

export const TITLE_MAX = 60
export const DESCRIPTION_MAX = 155

// Raw (Serbian) name of the market whose pages get the "Kvantaš" wording.
export const KVANTASKA_MARKET = 'Kvantaška pijaca'

// Only the Serbian pages of that market - in English the same market is
// "Wholesale Market" and gets no slang.
export function isKvantaskaMarket(lang, marketName) {
  return lang === 'sr' && marketName === KVANTASKA_MARKET
}

function truncate(text, max) {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:(–-]+$/, '')}…`
}

// Product names carry what tells them apart at both ends ("Kukuruz (okrunjen,
// prirodno sušen)" / "Kukuruz (okrunjen, veštački sušen)"), so a name that has
// to be cut loses its middle.
function truncateMiddle(text, max) {
  if (text.length <= max) return text
  const keep = max - 1
  const head = Math.ceil(keep / 2)
  return `${text.slice(0, head).trimEnd()}…${text.slice(text.length - (keep - head)).trimStart()}`
}

// First candidate that fits; if none does, the shortest one, cut at a word.
function fit(candidates, max) {
  const unique = candidates.filter((candidate, index) => candidates.indexOf(candidate) === index)
  return unique.find((candidate) => candidate.length <= max) ?? truncate(unique[unique.length - 1], max)
}

// Title builders in the order of shortening: build(name, market) -> title. When
// even the last one is over the limit, the market's name is cut (with an
// ellipsis, down to MIN_MARKET characters), then the product's name from the
// middle; the city is never touched.
const MIN_MARKET = 12
const MIN_NAME = 14

function fitTitle(max, name, builders) {
  for (const { market, build } of builders) {
    const title = build(name, market)
    if (title.length <= max) return title
  }
  const { market, build } = builders[builders.length - 1]
  const overBy = build(name, market).length - max
  const cutMarket = market.length > MIN_MARKET ? truncate(market, Math.max(MIN_MARKET, market.length - overBy)) : market
  const room = max - build('', cutMarket).length
  const title = build(name, cutMarket)
  return title.length <= max ? title : build(truncateMiddle(name, Math.max(MIN_NAME, room)), cutMarket)
}

const hasPijaca = (name) => /pijac/i.test(name)

// "skrati naziv pijace": drop the generic word ("Kvantaška pijaca" -> "Kvantaška",
// "Wholesale Market" -> "Wholesale"); a name that is only the generic word stays.
function shortMarketName(lang, market) {
  const stripped = (lang === 'en' ? market.replace(/\s*\bmarket\b\s*/i, ' ') : market.replace(/\s*\bpijaca\b\s*/i, ' ')).trim()
  return stripped || market
}

// Lowercase, no diacritics, words separated by single spaces: "Niš" -> "nis",
// "Đurđevo" -> "djurdjevo", "TC Novi Beograd" -> "tc novi beograd".
function plain(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'dj')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// True when the city already stands in the market's name as whole words, however
// it is cased or accented ("TC Novi Beograd" holds "Beograd", so nothing is
// added; "Zelena pijaca" does not hold "Niš"). Everything that puts a market and
// its city side by side uses this, so no page reads "TC Novi Beograd Beograd".
export function cityInMarketName(market, city) {
  const name = plain(market ?? '')
  const place = plain(city ?? '')
  return place !== '' && ` ${name} `.includes(` ${place} `)
}

// "{market} {city}" - or just the market when the city is already in its name.
export function placeLabel(market, city) {
  return cityInMarketName(market, city) ? market : `${market} ${city}`
}

// "{market}, {city}" with the same rule (headings, subtitles, snapshot cards).
export function placeWithComma(market, city) {
  return cityInMarketName(market, city) ? market : `${market}, ${city}`
}

// Market and category pages of a market whose name holds its city: the same
// copy as the templates in the locale files, without the city.
export function marketCopyWithoutCity({ lang, market, generic }) {
  if (lang === 'en') {
    return generic
      ? { title: `${market} - Current Price Overview`, description: `Fresh product prices at ${market}. Check the offer before you go shopping.` }
      : { title: `${market} Market - Current Price Overview`, description: `Fresh product prices at ${market} market. Check the offer before you go shopping.` }
  }
  return generic
    ? { title: `${market} - Pregled aktuelnih cena`, description: `Sveže cene proizvoda: ${market}. Proverite ponudu pre odlaska u kupovinu.` }
    : { title: `Pijaca ${market} - Pregled aktuelnih cena`, description: `Sveže cene proizvoda na pijaci ${market}. Proverite ponudu pre odlaska u kupovinu.` }
}

// The description of a market or category page whose whole list is stale (see
// listingStatus in data/freshness.js): it must not talk of current prices. The name
// part has the form the description had before (market and city; for a category the
// "city • market • category" line).
export function staleListingDescription({ lang, kind, market, city, category, lastReport }) {
  const sentence = lang === 'en' ? `No current data. Last report: ${lastReport}.` : `Nema aktuelnih podataka. Poslednja prijava: ${lastReport}.`
  if (kind === 'market') return fit([`${placeWithComma(market, city)}: ${sentence}`], DESCRIPTION_MAX)
  const name = cityInMarketName(market, city) ? `${market} • ${category}` : `${city} • ${market} • ${category}`
  return fit([`${name}. ${sentence}`], DESCRIPTION_MAX)
}

export function categoryCopyWithoutCity({ lang, category, market, generic }) {
  const description = `${market} • ${category}`
  if (lang === 'en') return { title: `${category} Prices at ${market}${generic ? '' : ' Market'}`, description }
  return { title: generic ? `${category} - Cene: ${market}` : `${category} - Cene na pijaci ${market}`, description }
}

// Dates come as "12.11.2026." / "09.11. – 15.11.2026." - already ending in a dot.
const closed = (text) => (text.endsWith('.') ? text : `${text}.`)

const formatPrice = (value) => (Number.isInteger(value) ? String(value) : value.toFixed(2))

// ---------------------------------------------------------------- Kvantaška

function kvantaskaSourceTail(source, date, dateWord) {
  if (source && date) return closed(` Izvor: ${source}, ${dateWord} ${date}`)
  if (source) return closed(` Izvor: ${source}`)
  return ''
}

// /grad/{grad}/kvantaska-pijaca
export function kvantaskaMarketCopy({ city, source, date }) {
  const head = `Kvantaška pijaca ${city}`
  const title = fit(
    [`${head} (Kvantaš) – cene povrća i voća`, `${head} (Kvantaš) – cene`, `${head} – cene`],
    TITLE_MAX,
  )
  const lead = `${head}: aktuelne cene povrća, voća i drugih namirnica`
  const description = fit(
    [
      `${lead} (Kvantaš cene po proizvodima).${kvantaskaSourceTail(source, date, 'datum merenja')}`,
      `${lead} (Kvantaš cene po proizvodima).${kvantaskaSourceTail(source, date, 'datum')}`,
      `${lead} (Kvantaš).${kvantaskaSourceTail(source, date, 'datum')}`,
      `${lead} (Kvantaš).${kvantaskaSourceTail(source, '', '')}`,
    ],
    DESCRIPTION_MAX,
  )
  return { title, description }
}

// /grad/{grad}/kvantaska-pijaca/{kategorija}
export function kvantaskaCategoryCopy({ category, city, source, date }) {
  const title = fit(
    [
      `${category} cene – Kvantaška pijaca ${city}`,
      `${category} cene – Kvantaška ${city}`,
    ],
    TITLE_MAX,
  )
  const lead = `${category} cene na Kvantaškoj pijaci ${city}`
  const description = fit(
    [
      `${lead} (Kvantaš): aktuelne cene po proizvodima.${kvantaskaSourceTail(source, date, 'datum merenja')}`,
      `${lead} (Kvantaš): aktuelne cene po proizvodima.${kvantaskaSourceTail(source, date, 'datum')}`,
      `${lead} (Kvantaš).${kvantaskaSourceTail(source, date, 'datum')}`,
      `${lead} (Kvantaš).${kvantaskaSourceTail(source, '', '')}`,
    ],
    DESCRIPTION_MAX,
  )
  return { title, description }
}

// ------------------------------------------------------------------ Product

// facts: { name, market, city, min, max, unit, source, date, variant }
// min/max are the product's own latest row at this market (null when that
// market has no priced row - the page is then noindex, see generate-seo-map).
// variant is only set to tell apart pages whose copy would otherwise be
// identical (same name under two categories, two names with one translation).
export function productCopy(lang, facts) {
  return lang === 'en' ? productCopyEn(facts) : productCopySr(facts)
}

function productCopySr({ name, market, city, min, max, unit, source, date, variant, stale, lastDate }) {
  const kvantas = isKvantaskaMarket('sr', market)
  const inName = cityInMarketName(market, city)
  const tag = variant ? ` (${variant})` : ''
  const titleFor = (marketName, withKvantas) => ({
    market: marketName,
    build: (text, shown) => `${text} cena – ${inName ? shown : `${shown} ${city}`}${withKvantas ? ' (Kvantaš)' : ''}${tag}`,
  })

  // Order of shortening: "(Kvantaš)", then the market's name, the city stays.
  const title = fitTitle(TITLE_MAX, name, [
    ...(kvantas ? [titleFor(market, true)] : []),
    titleFor(market, false),
    titleFor(shortMarketName('sr', market), false),
  ])

  if (stale && min !== null && min !== undefined) {
    // Nothing recent to quote: no "aktuelna cena" - the page says so and gives the
    // last recorded price with its date.
    const range = min === max ? formatPrice(min) : `${formatPrice(min)}–${formatPrice(max)}`
    const place = placeLabel(market, city)
    const label = `${name}${tag}, ${place}`
    const withUnit = `${label}: Nema aktuelnih podataka. Poslednja zabeležena cena: ${range} RSD${unit ? `/${unit}` : ''} (${lastDate}).`
    const noUnit = `${label}: Nema aktuelnih podataka. Poslednja cena: ${range} RSD (${lastDate}).`
    return { title, description: fit([withUnit, noUnit], DESCRIPTION_MAX) }
  }

  const generic = hasPijaca(market)
  const where = generic ? `, ${placeLabel(market, city)}` : ` na pijaci ${placeLabel(market, city)}`
  const label = `${name}${tag}`
  const unitPart = unit ? ` (${unit})` : ''
  const tail = (withDate) => (source ? closed(` Izvor: ${source}${withDate && date ? `, ${date}` : ''}`) : '')
  let body
  if (min === null || min === undefined) {
    body = `${label}: trenutno nema aktuelne cene${where}.`
  } else {
    const range = min === max ? `aktuelna cena ${formatPrice(min)} RSD` : `aktuelna cena od ${formatPrice(min)} do ${formatPrice(max)} RSD`
    body = `${label}: ${range}${unitPart}${where}.`
  }
  const description = fit([`${body}${tail(true)}`, `${body}${tail(false)}`, body], DESCRIPTION_MAX)
  return { title, description }
}

function productCopyEn({ name, market, city, min, max, unit, source, date, variant, stale, lastDate }) {
  const inName = cityInMarketName(market, city)
  const place = inName ? variant : variant ? `${city}, ${variant}` : city
  const titleFor = (marketName) => ({
    market: marketName,
    build: (text, shown) => `${text} price – ${shown}${place ? ` (${place})` : ''}`,
  })
  const title = fitTitle(TITLE_MAX, name, [titleFor(market), titleFor(shortMarketName('en', market))])

  if (stale && min !== null && min !== undefined) {
    const range = min === max ? formatPrice(min) : `${formatPrice(min)}–${formatPrice(max)}`
    const label = `${variant ? `${name} (${variant})` : name}, ${placeWithComma(market, city)}`
    const withUnit = `${label}: No current data. Last recorded price: ${range} RSD${unit ? ` per ${unit}` : ''} (${lastDate}).`
    const noUnit = `${label}: No current data. Last price: ${range} RSD (${lastDate}).`
    return { title, description: fit([withUnit, noUnit], DESCRIPTION_MAX) }
  }

  const label = variant ? `${name} (${variant})` : name
  const tail = (withDate) => (source ? closed(` Source: ${source}${withDate && date ? `, ${date}` : ''}`) : '')
  const unitPart = unit ? ` per ${unit}` : ''
  let body
  if (min === null || min === undefined) {
    body = `${label}: no current price at ${placeWithComma(market, city)}.`
  } else {
    const range = min === max ? `current price ${formatPrice(min)} RSD` : `current price from ${formatPrice(min)} to ${formatPrice(max)} RSD`
    body = `${label}: ${range}${unitPart} at ${placeWithComma(market, city)}.`
  }
  const description = fit([`${body}${tail(true)}`, `${body}${tail(false)}`, body], DESCRIPTION_MAX)
  return { title, description }
}

// ------------------------------------------- generic livestock and green markets

// "Stočna pijaca Leskovac – cene svinja, prasadi, jagnjadi" and "Zelena pijaca Pančevo –
// cene voća i povrća" (the market's generic name plus its city, then what the market
// really offers - only animals with a fresh price, only categories with a fresh price).
// facts come from marketGroupFacts (utils/seoFacts.js) and ride in the manifest:
//   kind 'livestock' | 'green'; animals [key]; hasVegetables; hasFruit;
//   ranges [{ name, min, max, unit }]; source; date.
// A market whose whole list is stale keeps its old title without the word "current"
// ("... - Pregled cena") and gets no price ranges (its description is the stale one).
const MAX_TITLE_ANIMALS = 3
const MAX_RANGES_IN_DESCRIPTION = 3

const termByKey = Object.values(LIVESTOCK_TERMS).reduce((map, term) => map.set(term.key, term), new Map())
const capitalize = (text) => text.charAt(0).toLocaleUpperCase() + text.slice(1)

function legacyMarketTitle(lang, market, city, stale) {
  if (lang === 'en') return `${market} (${city}) - ${stale ? 'Price Overview' : 'Current Price Overview'}`
  return `${market} (${city}) - ${stale ? 'Pregled cena' : 'Pregled aktuelnih cena'}`
}

function legacyMarketDescription(lang, market, city) {
  return lang === 'en'
    ? `Fresh product prices at ${market} in ${city}. Check the offer before you go shopping.`
    : `Sveže cene proizvoda: ${market}, ${city}. Proverite ponudu pre odlaska u kupovinu.`
}

function rangeText({ min, max }) {
  return min === max ? formatPrice(min) : `${formatPrice(min)}–${formatPrice(max)}`
}

// "tovljenici 230–250, prasad 350–450 RSD/kg": the unit once at the end when every
// range has the same one, otherwise after each range.
function rangesText(ranges) {
  const units = new Set(ranges.map((range) => range.unit))
  const common = units.size === 1
  const unitOf = (unit) => (unit ? `RSD/${unit}` : 'RSD')
  const parts = ranges.map((range) => `${range.name} ${rangeText(range)}${common ? '' : ` ${unitOf(range.unit)}`}`)
  return `${parts.join(', ')}${common ? ` ${unitOf(ranges[0].unit)}` : ''}`
}

export function marketGroupCopy({ lang, kind, market, city, stale = false, lastReport = '', animals = [], hasVegetables = false, hasFruit = false, ranges = [], source = '', date = '' }) {
  const place = placeLabel(market, city)
  const en = lang === 'en'

  if (stale) {
    return {
      title: legacyMarketTitle(lang, market, city, true),
      description: staleListingDescription({ lang, kind: 'market', market, city, lastReport }),
    }
  }

  let subjects = ''
  if (kind === 'livestock') {
    const words = animals.map((key) => termByKey.get(key)?.title[lang] ?? termByKey.get(key)?.title.sr).filter(Boolean)
    const candidates = []
    for (let count = Math.min(words.length, MAX_TITLE_ANIMALS); count >= 1; count -= 1) {
      const list = words.slice(0, count)
      candidates.push(en ? `${place} – Prices of ${list.map(capitalize).join(', ')}` : `${place} – cene ${list.join(', ')}`)
    }
    subjects = candidates.length > 0 ? fit(candidates, TITLE_MAX) : ''
  } else if (hasVegetables && hasFruit) {
    subjects = en ? `${place} – Fruit and Vegetable Prices` : `${place} – cene voća i povrća`
  } else if (hasVegetables) {
    subjects = en ? `${place} – Vegetable Prices` : `${place} – cene povrća`
  } else if (hasFruit) {
    subjects = en ? `${place} – Fruit Prices` : `${place} – cene voća`
  }
  const title = subjects || legacyMarketTitle(lang, market, city, false)

  if (ranges.length === 0) return { title, description: legacyMarketDescription(lang, market, city) }
  const tail = (withDate) => (source ? closed(` ${en ? 'Source' : 'Izvor'}: ${source}${withDate && date ? `, ${date}` : ''}`) : '')
  const candidates = []
  for (let count = Math.min(ranges.length, MAX_RANGES_IN_DESCRIPTION); count >= 1; count -= 1) {
    const body = `${place}: ${rangesText(ranges.slice(0, count))}.`
    candidates.push(`${body}${tail(true)}`, `${body}${tail(false)}`)
  }
  return { title, description: fit(candidates, DESCRIPTION_MAX) }
}

// ------------------------------------------------ price of a product in all of Serbia

// The pages /cena/<slug> (sr) and /price/<slug> (en), see utils/productHub.js.
// facts: { name, gen, median, min, max, markets, unit, sources: ['STIPS', 'JKP'],
//   dateFrom, dateTo, stale, lastDate }. The numbers are the page's own primary
// section: the one unit of measure with the most markets (never a mix of units).
// Names are the groups' own (data/productHubs.js); `gen` is the Serbian genitive
// ("kupusa") that makes "Cena kupusa u Srbiji"; without it the heading reads
// "Kupus – cena u Srbiji".

// "Cena kupusa u Srbiji" / "Kupus – cena u Srbiji" / "Cabbage price in Serbia".
// "fattening pigs" -> "Fattening Pigs": English titles are in title case.
const SMALL_WORDS = new Set(['of', 'for', 'in', 'and', 'or', 'on', 'the', 'to', 'with'])
export function titleCase(text) {
  return text.replace(/[^\s(]+/g, (word, offset) => (offset > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
}

export function hubHeading(lang, { name, gen }) {
  if (lang === 'en') return `${name} price in Serbia`
  return gen ? `Cena ${gen} u Srbiji` : `${name} – cena u Srbiji`
}

// "Cena kupusa u svim gradovima" - the link on a product's page.
export function hubLinkLabel(lang, { name, gen }) {
  if (lang === 'en') return `${name} price in all cities`
  return gen ? `Cena ${gen} u svim gradovima` : `${name} – cena u svim gradovima`
}

const priceUnit = (unit) => (unit ? `RSD/${unit}` : 'RSD')
// Prices are shown in whole dinars on these pages.
const whole = (value) => formatPrice(Math.round(value))
const spanText = (min, max) => (Math.round(min) === Math.round(max) ? whole(min) : `${whole(min)}–${whole(max)}`)

// facts: the numbers of one page (utils/hubView.js's hubFactsOf), by `mode`:
//   main     subject (the section's name), median, min, max (the lowest and highest
//            price by market), markets
//   classes  subject, parts [{ label, median }] (one per weight class), markets
//   range    subject, min, max (the lowest and the highest median of the varieties),
//            varieties, markets
// plus unit, sources, dateFrom, dateTo - or, when stale, lastDate and the last price.
export function hubCopy(lang, facts) {
  const { name, gen, kindLabel = '', mode = 'main', median, min, max, markets, unit, parts = [], varieties = 0, sources = [], dateFrom, dateTo, stale, lastDate, few = false } = facts
  const subject = facts.subject || name
  const en = lang === 'en'
  const title = fit(
    en
      ? [`${titleCase(name)} Prices at Markets in Serbia`, `${titleCase(name)} Prices in Serbia`]
      : gen
        ? [`Cena ${gen} na pijacama u Srbiji`, `Cena ${gen} u Srbiji`]
        : [`${name} – cena na pijacama u Srbiji`, `${name} – cena u Srbiji`],
    TITLE_MAX,
  )
  if (min === null || min === undefined) return { title, description: en ? `${name}: price in Serbia.` : `${name}: cena u Srbiji.` }

  if (stale) {
    const last = `${spanText(min, max)} ${priceUnit(unit)}`
    const sentence = en
      ? `${subject}: No current data. Last recorded price: ${last} (${lastDate}).`
      : `${subject}: Nema aktuelnih podataka. Poslednja zabeležena cena: ${last} (${lastDate}).`
    return { title, description: fit([sentence], DESCRIPTION_MAX) }
  }

  const from = dateFrom && dateTo && dateFrom !== dateTo ? `${dateFrom} – ${dateTo}` : dateTo || dateFrom
  // JKP publishes a range, not a most common price: our figure for it is the midpoint of the range.
  const named = sources.map((source) => (source === 'JKP' ? (en ? 'JKP (range midpoint)' : 'JKP (sredina raspona)') : source))
  const where = named.length > 0 ? named.join(en ? ' and ' : ' i ') : ''
  const tail = (withDate) => (where ? closed(` ${en ? 'Source' : 'Izvor'}: ${where}${withDate && from ? `, ${from}` : ''}`) : '')
  const u = priceUnit(unit)
  let body
  if (mode === 'classes') {
    const list = parts.map((part) => `${part.label} ${typeof part.median === 'string' ? part.median : whole(part.median)}`).join(', ')
    const kind = kindLabel ? `, ${kindLabel}` : ''
    // With fewer than three markets in a class the figure is a published price, not a median.
    body = en
      ? `${subject}${kind}: ${list} ${u}${few ? '' : ' (medians)'}, number of markets: ${markets}.`
      : `${subject}${kind}: ${list} ${u}${few ? '' : ' (medijane)'}, broj mesta: ${markets}.`
  } else if (mode === 'range') {
    body = en
      ? `${subject}: ${few ? 'prices' : 'medians'} by variety from ${whole(min)} to ${whole(max)} ${u}, number of markets: ${markets}.`
      : `${subject}: ${few ? 'cene' : 'medijane'} po sortama od ${whole(min)} do ${whole(max)} ${u}, broj mesta: ${markets}.`
  } else if (few) {
    // One or two markets: the published price (or range) and the number of markets, no median.
    const kind = kindLabel ? `, ${kindLabel}` : ''
    body = en
      ? `${subject}${kind}: ${spanText(min, max)} ${u} (${placesText(lang, markets)}).`
      : `${subject}${kind}: ${spanText(min, max)} ${u} (${placesText(lang, markets)}).`
  } else {
    const kind = kindLabel ? `, ${kindLabel}` : ''
    body = en
      ? `${subject}${kind}: median ${whole(median)} ${u}, prices by market from ${whole(min)} to ${whole(max)}, number of markets: ${markets}.`
      : `${subject}${kind}: medijana ${whole(median)} ${u}, cene po mestima od ${whole(min)} do ${whole(max)}, broj mesta: ${markets}.`
  }
  void varieties
  return { title, description: fit([`${body}${tail(true)}`, `${body}${tail(false)}`, body], DESCRIPTION_MAX) }
}

// "1 mesto", "2 mesta" / "1 market", "2 markets"
export const placesText = (lang, count) => (lang === 'en' ? `${count} ${count === 1 ? 'market' : 'markets'}` : `${count} ${count === 1 ? 'mesto' : 'mesta'}`)

// /cena and /price
export function hubIndexCopy(lang) {
  return lang === 'en'
    ? {
        title: 'Prices by Product at Markets in Serbia',
        description: 'Prices of vegetables, fruit, meat, dairy and grains at markets in Serbia. Pick a product and compare prices across all cities.',
      }
    : {
        title: 'Cene po proizvodu na pijacama u Srbiji',
        description: 'Cene povrća, voća, mesa, mlečnih proizvoda i žitarica na pijacama u Srbiji. Izaberite proizvod i uporedite cene u svim gradovima.',
      }
}

// ------------------------------------------------------- manifest entry glue

// The edge function and the build both turn a manifest entry (see
// scripts/generate-seo-map.mjs for the field list) into copy through this one
// function. Returns null for entry kinds that keep their existing templates.
export function manifestEntryCopy(entry) {
  if (entry.type === 'product') {
    const [min, max] = entry.pr ?? [null, null]
    return productCopy(entry.lang, {
      name: entry.name,
      market: entry.mk,
      city: entry.ct,
      min,
      max,
      unit: entry.un,
      source: entry.sr,
      date: entry.dt,
      variant: entry.vr,
      stale: Boolean(entry.st),
      lastDate: entry.lp,
    })
  }
  if (entry.type === 'hub') {
    return hubCopy(entry.lang, {
      name: entry.nm,
      gen: entry.gn,
      subject: entry.sj,
      kindLabel: entry.kl,
      mode: entry.mo,
      parts: (entry.pt ?? []).map(([label, median]) => ({ label, median })),
      few: Boolean(entry.fw),
      varieties: entry.vc,
      median: entry.md,
      min: entry.mn,
      max: entry.mx,
      markets: entry.ct,
      unit: entry.un,
      sources: entry.so,
      dateFrom: entry.df,
      dateTo: entry.dt,
      stale: Boolean(entry.st),
      lastDate: entry.lp,
    })
  }
  if (entry.type === 'hubIndex') return hubIndexCopy(entry.lang)
  if (entry.type === 'market' && entry.kd) {
    return marketGroupCopy({
      lang: entry.lang,
      kind: entry.kd,
      market: entry.market,
      city: entry.city,
      stale: Boolean(entry.ns),
      lastReport: entry.lr ?? '',
      animals: entry.an,
      hasVegetables: Boolean(entry.hv),
      hasFruit: Boolean(entry.hf),
      ranges: (entry.rg ?? []).map(([name, min, max, unit]) => ({ name, min, max, unit })),
      source: entry.sr,
      date: entry.dt,
    })
  }
  if (entry.type === 'market' && isKvantaskaMarket(entry.lang, entry.market)) {
    return kvantaskaMarketCopy({ city: entry.city, source: entry.sr, date: entry.dt })
  }
  if (entry.type === 'category' && isKvantaskaMarket(entry.lang, entry.market)) {
    return kvantaskaCategoryCopy({ category: entry.category, city: entry.city, source: entry.sr, date: entry.dt })
  }
  return null
}

