import { useTranslation } from 'react-i18next'
import { translateDataValue } from '../../utils/translateValue.js'
import ResponsiveBarChart from '../ResponsiveBarChart/ResponsiveBarChart.jsx'
import { freshnessDefault } from '../../constants/freshnessText.js'
import { priceText } from '../../utils/priceText.js'
import { StaleList, StaleItem, SingleMarketNote } from './MarketComparisonChart.styled.js'

// `data`: the fresh markets (the cheapest/priciest come from these); `staleMarkets`:
// markets whose newest record is too old - listed apart as "Last price: dd.mm.yyyy.",
// never part of the lowest/highest price or the "cheapest" highlight.
// With ONE fresh market there is nothing to compare: no "cheapest / priciest" and no
// one-bar chart, only the sentence saying it is the only market of the city.
function MarketComparisonChart({ data, staleMarkets = [], highlightPijaca, unit = '' }) {
  const { t, i18n } = useTranslation()
  const items = data.map((entry) => ({
    key: entry.pijaca,
    // A wholesale market (the Kvantaš) is named as such: its prices are not retail prices.
    label: translateDataValue(t, 'pijaca', entry.pijaca) + (entry.kind === 'wholesale' ? ` (${t('analytics.wholesaleTag')})` : ''),
    price: entry.price,
    midpoint: entry.midpoint,
    lead: entry.lead,
  }))
  const single = items.filter((entry) => entry.lead).length <= 1 && items.length === 1

  return (
    <>
      {single ? (
        <SingleMarketNote>{t('analytics.singleMarketNote')}</SingleMarketNote>
      ) : (
        <ResponsiveBarChart data={items} highlightKey={highlightPijaca} unit={unit} emptyMessage={t('analytics.noMarketComparison')} />
      )}
      {staleMarkets.length > 0 && (
        <StaleList>
          {staleMarkets.map((entry) => (
            <StaleItem key={entry.pijaca}>
              {translateDataValue(t, 'pijaca', entry.pijaca)}: {priceText(t, entry.price, unit)}{entry.midpoint ? ` (${t('analytics.midpointLabel').toLocaleLowerCase(i18n.language)})` : ''} ·{' '}
              {t('analytics.lastPriceOn', {
                date: entry.lastDate,
                defaultValue: freshnessDefault(i18n.language, 'analytics.lastPriceOn'),
              })}
            </StaleItem>
          ))}
        </StaleList>
      )}
    </>
  )
}

export default MarketComparisonChart
