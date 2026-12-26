import { useTranslation } from 'react-i18next'
import ResponsiveBarChart from '../ResponsiveBarChart/ResponsiveBarChart.jsx'

function CityComparisonChart({ data, highlightGrad, unit }) {
  const { t } = useTranslation()
  const items = data.map((entry) => ({ key: entry.grad, label: entry.grad, price: entry.price, midpoint: entry.midpoint, median: entry.median, markets: entry.markets }))

  return <ResponsiveBarChart data={items} highlightKey={highlightGrad} unit={unit} emptyMessage={t('analytics.noComparison')} />
}

export default CityComparisonChart
