import { parseMesto } from './market.js'
import { classifyComment } from './comment.js'
import { spaceBeforeParens } from './formatText.js'
import { formatPriceValue, hasPrice } from './price.js'
import { isJkpRow, publishedRangeText } from './publishedPrice.js'
import { isBlank } from './blank.js'
import { resolveUnit } from './unit.js'
import { dropPercent } from './weeklyDrops.js'
import { weightPart } from './offers.js'
import { breedOf } from '../data/goodsComments.js'
import { lastPriceLabel } from '../data/freshness.js'

// The ONE place that decides what a product card says and in which order - the React card
// (components/ProductCard) and the HTML snapshot (scripts/lib/snapshot.mjs) both draw from it,
// so they can never disagree.
//
//   tr(key, vars)       the translation of a key
//   dv(field, value)    a value from the data in the active language (falls back to the original)
//   capitalize(text)    first letter up
//
// Returns { name, place, unit, price, trend, facts, source, stale }
//   price  { label, amount, unit, text, stale }  label: "Najčešća cena" | "Raspon" | "Cena" ('' for a stale record)
//   trend  { kind: 'pad' | 'rast' | 'bez promene' | '', text }   always its own row
//   facts  [{ key, label, value }]  empty ones are never in it

const KNOWN_TRENDS = new Set(['rast', 'pad', 'bez promene'])
// A number of animals written as a range of heads: "51-80", ">300", "0-5".
const HEAD_COUNT = /^[<>]?\s*\d+(\s*-\s*\d+)?$/

// The number and its unit never part at a line break.
const NBSP = ' '
// ...and a range never breaks after its dash (word joiner).
const noBreak = (text) => text.replace('–', '–⁠')
const unitSuffix = (tr, unit) => (unit ? tr('productCard.priceUnit', { unit }).replace('/', '⁠/⁠') : tr('productCard.priceNoUnit'))

// The price a source published, with its unit: STIPS - the most common price, JKP - the range
// (or the one price). Never a midpoint.
function headline(row, tr, suffix) {
  if (isJkpRow(row)) {
    const text = publishedRangeText(row)
    if (!text) return null
    return { label: tr(text.includes('–') ? 'productCard.range' : 'productCard.single'), amount: text, unit: suffix, text: `${text}${NBSP}${suffix}` }
  }
  if (hasPrice(row.CenaDom)) return { label: tr('productCard.avgPrice'), amount: formatPriceValue(row.CenaDom), unit: suffix, text: `${formatPriceValue(row.CenaDom)}${NBSP}${suffix}` }
  const text = publishedRangeText(row)
  if (!text) return null
  return { label: tr(text.includes('–') ? 'productCard.range' : 'productCard.single'), amount: text, unit: suffix, text: `${text}${NBSP}${suffix}` }
}

// "Prošle nedelje": what the source published the week before - never a midpoint.
function previousText(previousRow, tr, suffix) {
  if (!previousRow) return ''
  const text = isJkpRow(previousRow) ? publishedRangeText(previousRow) : hasPrice(previousRow.CenaDom) ? formatPriceValue(previousRow.CenaDom) : publishedRangeText(previousRow)
  return text ? `${noBreak(text)}${NBSP}${suffix}` : ''
}

export function cardView({ row, previousRow = null, change, stale = false, lang, tr, dv, capitalize, sourceLabel }) {
  const { grad, pijaca } = parseMesto(row.Mesto)
  const unit = dv('jedMere', resolveUnit(row.JedMere, row.Kategorija))
  const suffix = unitSuffix(tr, unit)
  const jkp = isJkpRow(row)

  const shown = headline(row, tr, suffix)
  const price = stale
    ? { label: '', text: tr('productCard.lastPrice', { date: lastPriceLabel(row, { short: true }) }), stale: true }
    : shown && { ...shown, stale: false }

  const hasDrop = !stale && typeof change === 'number' && change < 0
  let trend = { kind: '', text: '', aria: '' }
  if (hasDrop) trend = { kind: 'pad', text: tr('productCard.dropPercent', { percent: dropPercent(change) }), aria: tr('productCard.dropAria', { percent: dropPercent(change) }) }
  else if (!stale && KNOWN_TRENDS.has(row.Trend)) {
    const text = tr(`productCard.trend.${row.Trend === 'bez promene' ? 'flat' : row.Trend}`)
    trend = { kind: row.Trend, text, aria: text }
  }

  const rawOffer = String(row.Ponuda ?? '').trim()
  const offerIsCount = HEAD_COUNT.test(rawOffer)
  const rawPackaging = resolveUnit(row.Pakovanje, row.Kategorija)
  // The packaging is only news when it is not the standard one and not just the unit of measure.
  const packaging =
    isBlank(rawPackaging) || String(rawPackaging).trim().toLowerCase() === 'standardno' || String(rawPackaging).trim().toLowerCase() === String(resolveUnit(row.JedMere, row.Kategorija)).trim().toLowerCase()
      ? ''
      : dv('pakovanje', rawPackaging)
  const comment = classifyComment(row.Komentar)
  const range = !jkp && shown?.label === tr('productCard.avgPrice') ? publishedRangeText({ CenaMin: row.CenaMin, CenaMax: row.CenaMax }) : ''

  const facts = [
    ['previous', 'productCard.previousWeek', hasDrop ? previousText(previousRow, tr, suffix) : ''],
    ['range', 'productCard.range', stale || !range || !String(range).includes('–') ? '' : `${noBreak(range)}${NBSP}${suffix}`],
    ['measured', 'productCard.measuredOn', jkp && !stale ? `${lastPriceLabel(row)}.` : ''],
    ['weightClass', 'productCard.weightClass', weightPart(row)?.[lang === 'en' ? 'en' : 'sr'] ?? ''],
    ['breed', 'productCard.breed', breedOf(row)?.[lang === 'en' ? 'en' : 'sr'] ?? ''],
    ['origin', 'productCard.origin', spaceBeforeParens(dv('poreklo', row.Poreklo))],
    [offerIsCount ? 'heads' : 'offer', offerIsCount ? 'productCard.heads' : 'productCard.offer', offerIsCount ? rawOffer : dv('ponuda', row.Ponuda)],
    ['packaging', 'productCard.packaging', packaging],
    ['country', 'productCard.importCountry', comment?.type === 'country' ? capitalize(dv('countries', comment.value)) : ''],
    ['extraPackaging', 'productCard.extraPackaging', comment?.type === 'packaging' ? comment.value : ''],
    ['note', 'productCard.note', comment?.type === 'text' ? comment.value : ''],
  ]
    .filter(([, , value]) => !isBlank(value))
    .map(([key, labelKey, value]) => ({ key, label: tr(labelKey), value: String(value) }))

  return {
    name: dv('proizvod', row.Proizvod),
    place: { pijaca: dv('pijaca', pijaca), grad: dv('grad', grad) },
    price,
    trend,
    facts,
    source: tr('productCard.source', { source: sourceLabel }),
    stale,
  }
}
