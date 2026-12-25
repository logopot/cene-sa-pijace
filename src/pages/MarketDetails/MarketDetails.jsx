import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { Alert, Container } from 'react-bootstrap'
import PageSkeleton from '../../components/PageSkeleton/PageSkeleton.jsx'
import { LuStore } from 'react-icons/lu'
import {
  parseMesto,
  resolveGradBySlug,
  resolvePijacaBySlug,
  buildCityRoute,
  buildMarketRoute,
  getMarketSeoKey,
} from '../../utils/market.js'
import { trackPageEvent } from '../../utils/analytics.js'
import { translateDataValue } from '../../utils/translateValue.js'
import { getRowTime, getRowRangeLabel, getLatestWeekTime } from '../../utils/week.js'
import WeekStatus from '../../components/WeekStatus/WeekStatus.jsx'
import ProductGrid from '../../components/ProductGrid/ProductGrid.jsx'
import SEO from '../../components/SEO/SEO.jsx'
import Breadcrumbs from '../../components/Breadcrumbs/Breadcrumbs.jsx'
import GlobalFilterBar from '../../components/FilterBar/GlobalFilterBar.jsx'
import { SITE_URL, getMarketOgImage } from '../../constants/seo.js'
import { isKvantaskaMarket, kvantaskaMarketCopy, cityInMarketName, marketCopyWithoutCity, staleListingDescription, marketGroupCopy, placeLabel } from '../../utils/seoCopy.js'
import { marketGroupOf, marketGroupFacts } from '../../utils/seoFacts.js'
import TermNote from '../../components/TermNote/TermNote.jsx'
import { useFreshness } from '../../hooks/useFreshness.js'
import { listingStatus } from '../../data/freshness.js'
import { buildCurrentPriceCheck } from '../../utils/suspiciousPrice.js'
import NotFound from '../NotFound/NotFound.jsx'
import {
  StatusSection,
  PageHeader,
  IconWrap,
  TitleGroup,
  MarketTitle,
  CityLabel,
  KvantasIntro,
} from './MarketDetails.styled.js'

// Products for this one specific market only (not the whole city - see
// CityDetails for the city-level aggregate), at that market's own latest
// available week.
function useMarketData(rows, grad, pijaca) {
  return useMemo(() => {
    if (!grad || !pijaca) return { filteredRows: [], weekLabel: '', isFallbackWeek: false, source: 'STIPS' }

    const marketRows = rows.filter((row) => {
      const parsed = parseMesto(row.Mesto)
      return parsed.grad === grad && parsed.pijaca === pijaca
    })
    const globalLatestWeek = getLatestWeekTime(rows)
    const marketLatestWeek = getLatestWeekTime(marketRows)

    const filteredRows =
      marketLatestWeek === null ? [] : marketRows.filter((row) => getRowTime(row) === marketLatestWeek)
    const isFallbackWeek =
      marketLatestWeek !== null && globalLatestWeek !== null && marketLatestWeek !== globalLatestWeek
    const weekLabel = filteredRows[0] ? getRowRangeLabel(filteredRows[0]) : ''
    // row.Source is only ever populated on JKP archive rows (see
    // useProductAnalytics.js's same convention) - every market here is
    // single-source, so the first row's shape speaks for the whole batch.
    const source = filteredRows[0]?.Source ? 'JKP' : 'STIPS'

    return { filteredRows, weekLabel, isFallbackWeek, source }
  }, [rows, grad, pijaca])
}

function MarketDetails({ rows, loading, error }) {
  const { t, i18n } = useTranslation()
  const { citySlug, marketSlug } = useParams()

  const grad = useMemo(() => resolveGradBySlug(rows, citySlug), [rows, citySlug])
  const pijaca = useMemo(() => resolvePijacaBySlug(rows, grad, marketSlug), [rows, grad, marketSlug])
  const { filteredRows, weekLabel, isFallbackWeek, source } = useMarketData(rows, grad, pijaca)
  const { reference } = useFreshness()
  // Prices that look like typing errors are never quoted in the description.
  const priceCheck = useMemo(() => (reference ? buildCurrentPriceCheck(rows, reference) : null), [rows, reference])

  useEffect(() => {
    if (grad && pijaca) trackPageEvent('view_market', { market_name: pijaca, city: grad })
  }, [grad, pijaca])

  if (loading) {
    return (
      <PageSkeleton />
    )
  }

  if (error) {
    return (
      <StatusSection>
        <Container>
          <Alert variant="danger">{t('results.error')}</Alert>
        </Container>
      </StatusSection>
    )
  }

  if (!grad || !pijaca) {
    return <NotFound />
  }

  const pijacaLabel = translateDataValue(t, 'pijaca', pijaca)
  const gradLabel = translateDataValue(t, 'grad', grad)
  const seoKey = getMarketSeoKey('market', pijacaLabel, i18n.language)
  // Serbian pages of Kvantaška pijaca carry the slang name people search for
  // (see seoCopy.js, shared with the edge function that serves the same text).
  const kvantas = isKvantaskaMarket(i18n.language, pijaca)
  const kvantasCopy = kvantas ? kvantaskaMarketCopy({ city: gradLabel, source, date: weekLabel }) : null
  // A market whose name already holds its city ("TC Novi Beograd" in Beograd): the
  // copy leaves the city out instead of repeating it.
  const noCityCopy =
    !kvantas && cityInMarketName(pijacaLabel, gradLabel)
      ? marketCopyWithoutCity({ lang: i18n.language, market: pijacaLabel, generic: seoKey.endsWith('Generic') })
      : null
  // Generic livestock and green markets: the title says what the market offers, the
  // description quotes real price ranges (same builder as the edge function).
  const listing = listingStatus(filteredRows, reference)
  const group = marketGroupOf(pijaca)
  const groupFacts =
    group && !listing.noFresh
      ? marketGroupFacts({
          kind: group,
          rows: filteredRows,
          reference,
          lang: i18n.language,
          displayName: (raw) => translateDataValue(t, 'proizvod', raw),
          unitLabel: (raw) => translateDataValue(t, 'jedMere', raw),
          isSuspicious: priceCheck?.isSuspicious,
        })
      : null
  const groupCopy = group
    ? marketGroupCopy({
        lang: i18n.language,
        kind: group,
        market: pijacaLabel,
        city: gradLabel,
        stale: listing.noFresh,
        lastReport: listing.lastReport,
        animals: groupFacts?.animals,
        hasVegetables: groupFacts?.hasVegetables,
        hasFruit: groupFacts?.hasFruit,
        ranges: groupFacts?.ranges,
        source: groupFacts?.source,
        date: groupFacts?.date,
      })
    : null
  const seoCopy = kvantasCopy ?? groupCopy ?? noCityCopy
  // Whole list stale: the description makes no claim of current prices.
  const staleDescription = listing.noFresh
    ? staleListingDescription({ lang: i18n.language, kind: 'market', market: pijacaLabel, city: gradLabel, lastReport: listing.lastReport })
    : null

  return (
    <>
      <SEO
        title={seoCopy?.title ?? t(`${seoKey}.title`, { market: pijacaLabel, city: gradLabel })}
        description={staleDescription ?? seoCopy?.description ?? t(`${seoKey}.description`, { market: pijacaLabel, city: gradLabel })}
        url={`${SITE_URL}${buildMarketRoute(grad, pijaca, i18n.language)}`}
        image={getMarketOgImage(grad, pijaca)}
      />
      <GlobalFilterBar />

      <Container>
        <Breadcrumbs
          items={[
            { label: t('breadcrumbs.home'), to: '/' },
            {
              label: gradLabel,
              to: buildCityRoute(grad, i18n.language),
              mobileLabel: t('navigation.backToCityMarkets', { city: gradLabel }),
            },
            { label: pijacaLabel },
          ]}
        />

        <PageHeader>
          <IconWrap>
            <LuStore />
          </IconWrap>
          <TitleGroup>
            {/* A generic livestock / green market's heading holds its city ("Stočna pijaca Leskovac"). */}
            <MarketTitle>{group ? placeLabel(pijacaLabel, gradLabel) : pijacaLabel}</MarketTitle>
            {!group && <CityLabel>{gradLabel}</CityLabel>}
            {kvantas && <KvantasIntro>{t('marketDetails.kvantasIntro')}</KvantasIntro>}
            {group === 'livestock' && <TermNote>{t('marketDetails.tovljeniciNote')}</TermNote>}
          </TitleGroup>
        </PageHeader>

        <WeekStatus weekLabel={weekLabel} isFallbackWeek={isFallbackWeek} source={source} />
      </Container>

      <ProductGrid rows={filteredRows} selection={{ category: '', grad, pijaca }} />
    </>
  )
}

export default MarketDetails
