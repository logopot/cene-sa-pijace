// A price the source gives per PIECE or per BUNCH although the row says "kg".
//
// STIPS rows carry a unit of measure ("kg") and a free-text comment. Some markets write the price
// of a head of garlic or a bunch of celery into the row and say so in the comment: "cena za 1
// kom.", "cena za 1 vezu". Such a price is not a price per kg and must never be compared with one
// (a median, a price drop, a chart line of kg prices). The raw row stays as the source wrote it;
// the data files give it the unit its comment names ("komad", "veza"), which puts it in a section
// of its own everywhere (utils/comparison.js, utils/productHub.js).
//
// Only a comment that says it UNAMBIGUOUSLY counts:
//   - "cena za 1 kom.", "cena za 1 vezu", "cena po komadu", "cena za glavicu"...
//   - "200 din/kom." and the like, when a number of the comment IS the price of the row (then the
//     price is per piece); when no number of the comment is the row's price, the row stays per kg
//     (the comment only adds a second price)
// Anything else ("veza", "drske cena za vezu") is left alone.

const CLEAR = /^cena\s+(za|po)\s+(1\s+)?(kom|komad|komada|komadu|vez|vezu|vezi|veze|vezicu|veza|glavic)/i
const WITH_NUMBERS = /(\d+(?:[.,]\d+)?)(?:\s*[-,]\s*\d+(?:[.,]\d+)?)*\s*din[\s./]*(kom|komad|veza|vezu|vez)/i

const hasValue = (value) => value !== null && value !== undefined && value !== '' && !Number.isNaN(Number(value))

// 'komad' | 'veza' | null
export function pieceUnitOf(row) {
  const unit = String(row.JedMere ?? '').trim().toLowerCase()
  if (unit !== 'kg') return null
  const comment = String(row.Komentar ?? '').trim()
  if (!comment) return null
  const named = (word) => (/^vez/i.test(word) ? 'veza' : 'komad')

  const clear = comment.match(CLEAR)
  if (clear) return named(clear[3])

  const numbered = comment.match(WITH_NUMBERS)
  if (!numbered) return null
  const prices = [row.CenaMin, row.CenaMax, row.CenaDom].filter(hasValue).map(Number)
  if (prices.length === 0) return null
  const numbers = (comment.match(/\d+(?:[.,]\d+)?/g) ?? []).map((text) => Number(text.replace(',', '.')))
  return numbers.some((number) => prices.includes(number)) ? named(numbered[2]) : null
}

// The row as the data files carry it: a per-piece price gets the unit its comment names.
export function withPieceUnit(row) {
  const unit = pieceUnitOf(row)
  return unit ? { ...row, JedMere: unit } : row
}
