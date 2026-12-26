import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { theme } from '../../styles/theme.js'
import { ROTATED_AXIS_HEIGHT, ROTATED_AXIS_MARGIN_BOTTOM, RotatedAxisTick } from '../../utils/chartAxisTick.js'
import { useIsMobile } from '../../hooks/useIsMobile.js'
import { priceText } from '../../utils/priceText.js'
import {
  ChartWrap,
  EmptyState,
  Note,
  Leaderboard,
  LeaderCard,
  LeaderLabel,
  LeaderName,
  LeaderValue,
  LeaderNote,
} from './ResponsiveBarChart.styled.js'

// Below this many entries, a mobile horizontal bar reads fine at the 300px
// floor; past it, each row gets a fixed 36px so a long list never squeezes
// its bars/labels together.
const MOBILE_ROW_HEIGHT = 36
const MOBILE_MIN_HEIGHT = 300
const DESKTOP_HEIGHT = 360

// Shared by every price bar-chart-with-leaderboard on the product analytics
// page (see CityComparisonChart.jsx and MarketComparisonChart.jsx, both thin
// adapters over this one implementation) - keeps the mobile/desktop
// orientation switch, dynamic mobile height, and leaderboard/tooltip
// behavior identical everywhere instead of drifting between copies.
// `data` entries are `{ key, label, price }`, already sorted ascending by
// price (every caller's own hook already produces that order for its own
// cheapest/priciest fields) - cheapest/priciest here are read directly off
// the first/last entry rather than recomputed.
// `unit`: the raw unit of the data ("kg"); an entry may carry `lead: false` (listed in the chart
// but not a candidate for cheapest / priciest) and `median` + `markets` (a city's median).
function ResponsiveBarChart({ data, highlightKey, emptyMessage, note, unit = '' }) {
  const { t, i18n } = useTranslation()
  const isMobile = useIsMobile()

  if (data.length === 0) {
    return <EmptyState>{emptyMessage}</EmptyState>
  }

  // Cheapest / priciest come only from entries of the page's own kind of market.
  const leaders = data.filter((entry) => entry.lead !== false)
  const cheapest = leaders[0]
  const priciest = leaders[leaders.length - 1]
  // Widest label sets the category axis's own width on mobile (see YAxis
  // below) - a fixed width either clips long names or wastes space on a page
  // of short ones, so this scales with whatever's actually in the data.
  const longestLabelLength = Math.max(...data.map((entry) => entry.label.length))
  const yAxisWidth = Math.min(140, Math.max(70, longestLabelLength * 7))
  // Room under the axis for the rotated names: only as much as the longest one needs (about 5px a
  // letter at 45 degrees, the axis itself holds ROTATED_AXIS_HEIGHT) - no empty band under short names.
  const rotatedMarginBottom = Math.min(ROTATED_AXIS_MARGIN_BOTTOM, Math.max(8, longestLabelLength * 5 - ROTATED_AXIS_HEIGHT + 8))
  const chartHeight = isMobile ? Math.max(MOBILE_MIN_HEIGHT, data.length * MOBILE_ROW_HEIGHT) : DESKTOP_HEIGHT
  // Recharts' own layout terminology: "vertical" lays bars out horizontally
  // (value grows left-to-right, categories stack down the Y axis) - the
  // mobile orientation this switches to once rotated desktop labels (see
  // RotatedAxisTick) would rather be full-height rows of horizontal,
  // left-aligned names instead.
  const barRadius = isMobile ? [0, 4, 4, 0] : [4, 4, 0, 0]
  // A bar of JKP data is the midpoint of the range JKP published, and says so.
  const noteOf = (entry) => {
    const parts = []
    if (entry.median) parts.push(t('analytics.medianCount', { count: entry.markets }))
    if (entry.midpoint) parts.push(t('analytics.midpointLabel').toLocaleLowerCase(i18n.language))
    return parts
  }
  const tooltipFormatter = (value, _name, item) => {
    const parts = noteOf(item?.payload ?? {})
    return [priceText(t, Number(value), unit), parts.length > 0 ? `${t('analytics.priceLabel')} (${parts.join(', ')})` : t('analytics.priceLabel')]
  }
  const midpointNote = (entry) => {
    const parts = noteOf(entry)
    return parts.length > 0 ? `(${parts.join(', ')})` : ''
  }

  return (
    <>
      {leaders.length > 1 && (
      <Leaderboard>
        <LeaderCard $variant="cheapest">
          <LeaderLabel>{t('analytics.cheapest')}</LeaderLabel>
          <LeaderName>{cheapest.label}</LeaderName>
          <LeaderValue>{priceText(t, cheapest.price, unit)}</LeaderValue>
          {midpointNote(cheapest) && <LeaderNote>{midpointNote(cheapest)}</LeaderNote>}
        </LeaderCard>
        <LeaderCard $variant="priciest">
          <LeaderLabel>{t('analytics.priciest')}</LeaderLabel>
          <LeaderName>{priciest.label}</LeaderName>
          <LeaderValue>{priceText(t, priciest.price, unit)}</LeaderValue>
          {midpointNote(priciest) && <LeaderNote>{midpointNote(priciest)}</LeaderNote>}
        </LeaderCard>
      </Leaderboard>
      )}

      <ChartWrap>
        <ResponsiveContainer width="100%" height={chartHeight}>
          {isMobile ?
            <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 0, bottom: 8 }} barSize={16}>
              <CartesianGrid strokeDasharray="3 3" stroke={theme.colors.borderLight} />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis dataKey="label" type="category" tick={{ fontSize: 11 }} width={yAxisWidth} interval={0} />
              <Tooltip formatter={tooltipFormatter} />
              <Bar dataKey="price" radius={barRadius}>
                {data.map((entry) => (
                  <Cell
                    key={entry.key}
                    fill={entry.key === highlightKey ? theme.colors.primaryGreen : theme.colors.border}
                  />
                ))}
              </Bar>
            </BarChart>
          : <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: rotatedMarginBottom }} barSize={16}>
              <CartesianGrid strokeDasharray="3 3" stroke={theme.colors.borderLight} />
              <XAxis
                dataKey="label"
                tick={<RotatedAxisTick fontSize={14} />}
                height={ROTATED_AXIS_HEIGHT}
                interval={0}
              />
              <YAxis tick={{ fontSize: 11 }} width={48} />
              <Tooltip formatter={tooltipFormatter} />
              <Bar dataKey="price" radius={barRadius}>
                {data.map((entry) => (
                  <Cell
                    key={entry.key}
                    fill={entry.key === highlightKey ? theme.colors.primaryGreen : theme.colors.border}
                  />
                ))}
              </Bar>
            </BarChart>
          }
        </ResponsiveContainer>
      </ChartWrap>

      {note && <Note>{note}</Note>}
    </>
  )
}

export default ResponsiveBarChart
