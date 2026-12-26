// What a row IS, said in STIPS's free-text "Komentar" or its "Rasa" column - things that make two
// rows of one product different goods with different prices (a male and a female calf, a cow's
// and a sheep's white cheese). Hand-reviewed from every comment of the sheet; the list is short
// on purpose. Anything not here ("PINK", "albanija", "otkup Matijević") is only SHOWN, as the
// source wrote it (utils/comment.js), and never splits a product into sorts.
//
// Keys of the comments are lowercase, trimmed, single-spaced.

export const GOODS_COMMENTS = {
  'muška telad': 'maleCalf',
  'cena za mušku telad': 'maleCalf',
  'ženska telad': 'femaleCalf',
  'jeftinija su ženska telad': 'femaleCalf',
  'kravlji sir': 'cowMilk',
  'kravlji': 'cowMilk',
  'kravlje mleko': 'cowMilk',
  'ovčiji sir': 'sheepMilk',
  'ovčije mleko': 'sheepMilk',
  'crveni': 'red',
}

export const GOODS_LABELS = {
  maleCalf: { order: 1, sr: 'muška telad', en: 'male calves' },
  femaleCalf: { order: 2, sr: 'ženska telad', en: 'female calves' },
  cowMilk: { order: 1, sr: 'kravlje mleko', en: "cow's milk" },
  sheepMilk: { order: 2, sr: 'ovčije mleko', en: "sheep's milk" },
  red: { order: 1, sr: 'crveni', en: 'red' },
}

// STIPS's "Rasa" column of the livestock report (the breed of the animal).
export const BREEDS = {
  HF: { order: 1, sr: 'HF (holštajn-frizijska)', en: 'HF (Holstein-Friesian)' },
  SM: { order: 2, sr: 'SM (simentalska)', en: 'SM (Simmental)' },
}

const normalize = (text) => String(text ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

// { key, sr, en, order } of the breed of a row, or null (no column, empty, "sve rase").
export function breedOf(row) {
  const raw = String(row.Rasa ?? '').trim()
  if (!raw || /^sve\s+rase$/i.test(raw)) return null
  const known = BREEDS[raw.toUpperCase()]
  return known ? { key: raw.toUpperCase(), ...known } : { key: raw, order: 9, sr: raw, en: raw }
}

// { key, sr, en, order } of the goods a comment describes, or null.
export function goodsOf(row) {
  const id = GOODS_COMMENTS[normalize(row.Komentar)]
  return id ? { key: id, ...GOODS_LABELS[id] } : null
}
