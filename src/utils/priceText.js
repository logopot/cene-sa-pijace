import { formatPriceValue } from './price.js'
import { translateDataValue } from './translateValue.js'

// "60 RSD/kg": a price always with its unit, whole numbers without ".00" (decimals only
// when the source has them). `unit` is the raw unit of the sheet ("kg", "kom"...).
export function priceText(t, value, unit) {
  const label = unit ? translateDataValue(t, 'jedMere', unit) : ''
  // A non-breaking space: the number and its unit never fall on two lines.
  return `${formatPriceValue(value)}\u00A0${label ? t('productCard.priceUnit', { unit: label }) : t('productCard.priceNoUnit')}`
}
