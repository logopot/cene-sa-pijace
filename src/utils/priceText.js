import { formatPriceValue } from './price.js'
import { translateDataValue } from './translateValue.js'

// "60 RSD/kg": a price always with its unit, whole numbers without ".00" (decimals only
// when the source has them). `unit` is the raw unit of the sheet ("kg", "kom"...).
export function priceText(t, value, unit) {
  const label = unit ? translateDataValue(t, 'jedMere', unit) : ''
  // A non-breaking space: the number and its unit never fall on two lines.
  return `${formatPriceValue(value)}\u00A0${label ? t('productCard.priceUnit', { unit: label }) : t('productCard.priceNoUnit')}`
}

// "800 i 1200 RSD/kg" (en: "800 and 1200 RSD/kg"): the prices a source lists for one offer when it
// lists several, with the unit once at the end.
export function pricesListText(t, prices, unit, language) {
  const label = unit ? translateDataValue(t, 'jedMere', unit) : ''
  const list = new Intl.ListFormat(language === 'en' ? 'en' : 'sr-Latn', { type: 'conjunction', style: 'long' }).format(prices.map(formatPriceValue))
  return `${list}\u00A0${label ? t('productCard.priceUnit', { unit: label }) : t('productCard.priceNoUnit')}`
}
