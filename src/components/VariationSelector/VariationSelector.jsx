import { useTranslation } from 'react-i18next'
import { extractVariation } from '../../utils/productId.js'
import { translateDataValue } from '../../utils/translateValue.js'
import { TabList, TabButton } from './VariationSelector.styled.js'

// Segmented tab group above the Price History Chart: a product with several
// varieties (see useProductAnalytics.js's availableVariations) draws ONE of them at a
// time - there is no merged "all varieties" line. Hidden entirely once there's nothing to disambiguate
// - a single variety (or none at all, e.g. a JKP-only product) makes an
// "all vs. that one variety" toggle pointless clutter above the chart.
function VariationSelector({ variations, selected, onSelect }) {
  const { t } = useTranslation()

  if (variations.length <= 1) return null

  // The tab shows the qualifier of the product's displayed (translated) name, so
  // English pages read "Black Hamburg", not the Serbian "Crno Hamburg".
  const labelOf = (variation) =>
    (variation.sample && extractVariation(translateDataValue(t, 'proizvod', variation.sample))?.label) ||
    variation.label ||
    (variation.rest ? t('analytics.variationRest') : translateDataValue(t, 'proizvod', variation.sample))

  return (
    <TabList role="tablist" aria-label={t('analytics.variationSelectorLabel')}>
      {variations.map((variation) => (
        <TabButton
          key={variation.key}
          type="button"
          role="tab"
          aria-selected={selected === variation.key}
          $isActive={selected === variation.key}
          onClick={() => onSelect(variation.key)}
        >
          {labelOf(variation)}
        </TabButton>
      ))}
    </TabList>
  )
}

export default VariationSelector
