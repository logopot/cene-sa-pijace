import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router-dom'
import { Alert, Container } from 'react-bootstrap'
import PageSkeleton from '../../components/PageSkeleton/PageSkeleton.jsx'
import { getCategoryIcon, getCategorySlug, getCategoryUrlSlug, resolveCategoryBySlug } from '../../utils/categoryIcons.js'
import { translateDataValue } from '../../utils/translateValue.js'
import { resolveGradBySlug, resolvePijacaBySlug, buildCityRoute, buildMarketRoute, buildMarketCategoryRoute } from '../../utils/market.js'
import { trackEvent } from '../../utils/analytics.js'
import SourceLink from '../../components/SourceLink/SourceLink.jsx'
import TermHelp from '../../components/TermHelp/TermHelp.jsx'
import TermNote from '../../components/TermNote/TermNote.jsx'
import { TOVLJENICI } from '../../data/livestockTerms.js'
import { getReference } from '../../data/freshness.js'
import { freshnessDefault } from '../../constants/freshnessText.js'
import { pricesListText } from '../../utils/priceText.js'
import { splitCurrentSections } from '../../utils/comparison.js'
import { formatPriceValue } from '../../utils/price.js'
import { useProductAnalytics } from '../../hooks/useProductAnalytics.js'
import { buildProductJsonLd } from '../../utils/productJsonLd.js'
import { useProductHistory } from '../../hooks/useProductHistory.js'
import { productMatchesSlug, normalizeProductName, slugify } from '../../utils/productId.js'
import PriceHistoryChart from '../../components/PriceHistoryChart/PriceHistoryChart.jsx'
import VariationSelector from '../../components/VariationSelector/VariationSelector.jsx'
import MarketComparisonChart from '../../components/MarketComparisonChart/MarketComparisonChart.jsx'
import CityComparisonChart from '../../components/CityComparisonChart/CityComparisonChart.jsx'
import SEO from '../../components/SEO/SEO.jsx'
import Breadcrumbs from '../../components/Breadcrumbs/Breadcrumbs.jsx'
import GlobalFilterBar from '../../components/FilterBar/GlobalFilterBar.jsx'
import { SITE_URL, getProductOgImage } from '../../constants/seo.js'
import { productCopy, placeWithComma, hubLinkLabel } from '../../utils/seoCopy.js'
import { HubsContext } from '../../context/hubsContext.js'
import { findHubByProductName, buildHubRoute } from '../../utils/hubRoutes.js'
import { rowsForMarket, productFacts, productVariant } from '../../utils/seoFacts.js'
import { getSourceLabel } from '../../utils/marketTime.js'
import NotFound from '../NotFound/NotFound.jsx'
import {
  StatusSection,
  ChartSkeleton,
  PageHeader,
  TitleGroup,
  IconWrap,
  ProductTitle,
  MarketSubtitle,
  PriceBlock,
  StaleNote,
  PriceValue,
  SourceLabel,
  Section,
  SectionTitle,
  PriceItem,
  PriceNote,
  OlderPrice,
  ClassLabel,
  HubButton,
} from './Analytics.styled.js'

function Analytics({ rows, loading, error }) {
  const { t, i18n } = useTranslation()
  const { citySlug, marketSlug, categorySlug, productSlug } = useParams()
  const location = useLocation()
  const hubs = useContext(HubsContext)

  const grad = useMemo(() => resolveGradBySlug(rows, citySlug), [rows, citySlug])
  const pijaca = useMemo(() => resolvePijacaBySlug(rows, grad, marketSlug), [rows, grad, marketSlug])
  const categoryName = useMemo(() => resolveCategoryBySlug(categorySlug), [categorySlug])
  const market = grad && pijaca ? { grad, pijaca } : null
  // Resets to the page's own variety automatically on every navigation - Analytics remounts
  // per route (see App.jsx's key={location.key}), so a fresh product page
  // never inherits the previous product's selected variation.
  const [selectedVariation, setSelectedVariation] = useState('')

  // The latest-only rows the app boots with are enough for the header and the
  // comparison widgets, but the price-history chart needs every past
  // datapoint of the product *family* (see useProductAnalytics's itemRows):
  // that file is fetched lazily here, keyed off the family of the product the
  // URL points at. Once it arrives it simply replaces the rows the analytics
  // hook works from - it is a superset of everything the hook reads.
  const familySlug = useMemo(() => {
    const match = rows.find(
      (row) => productMatchesSlug(row.Proizvod, productSlug) && (!categoryName || row.Kategorija === categoryName),
    )
    return match ? slugify(normalizeProductName(match.Proizvod)) : ''
  }, [rows, productSlug, categoryName])
  const productHistory = useProductHistory(familySlug)

  // What counts as current is judged against the newest data of each source (the app's
  // latest rows, not the product's own history) - see data/freshness.js.
  const reference = useMemo(() => getReference(rows), [rows])
  const analytics = useProductAnalytics(productHistory.rows ?? rows, productSlug, grad, categoryName, pijaca, selectedVariation, reference, hubs)
  const { identity } = analytics

  // Both product events carry the same parameters. This component remounts per
  // route (see AppContent), so a ref is "once per visit of a product page".
  const productParams = {
    product_name: identity.proizvod,
    market: pijaca,
    market_name: pijaca,
    city: grad,
    category: identity.kategorija,
  }
  const viewSent = useRef(false)
  const historySent = useRef(false)

  // view_product: once, as soon as the page has its product and market.
  const dataReady = !loading && !error && Boolean(grad && pijaca && categoryName && identity.proizvod)
  useEffect(() => {
    if (!dataReady || viewSent.current) return
    viewSent.current = true
    trackEvent('view_product', productParams)
  })

  // view_price_history: only when the visitor really uses the history chart
  // (first hover / tap / click on it, or a variety tab), at most once per visit.
  const handleHistoryInteraction = () => {
    if (historySent.current || !dataReady) return
    historySent.current = true
    trackEvent('view_price_history', productParams)
  }

  // Deep-linked/shared URLs land here before the app shell's own fetch has a
  // chance to run again - without these two gates, a data-fetch failure or a
  // still-loading rows array would fall straight into the not-found branch
  // below and misreport a real outage as "this page doesn't exist".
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

  if (!grad || !pijaca || !categoryName || !identity.proizvod) {
    return <NotFound />
  }

  const Icon = getCategoryIcon(identity.kategorija)
  const productName = translateDataValue(t, 'proizvod', identity.proizvod)
  // The page "price of this product in all of Serbia", when the product has one.
  const productHub = findHubByProductName(hubs, identity.proizvod)
  const gradLabel = market ? translateDataValue(t, 'grad', market.grad) : null
  const pijacaLabel = market ? translateDataValue(t, 'pijaca', market.pijaca) : null
  const unitLabelOf = (unit) => (unit ? translateDataValue(t, 'jedMere', unit) : '')
  const classLabel = (cls) => (cls ? (i18n.language === 'en' ? cls.en : cls.sr) : t('analytics.classUnstated'))
  // Several weight classes (Tovljenici): each has its own price, row and chart.
  const multiClass = analytics.currentSections.length > 1
  const split = splitCurrentSections(analytics.currentSections)
  // Sections that differ only by their unit (RSD/kg next to RSD/komad) need no class label: the unit says it.
  const unitTells = new Set(analytics.currentSections.map((entry) => entry.unit)).size === analytics.currentSections.length
  const labelled = (section) => Boolean(section.cls) || !unitTells
  const classSuffix = (cls) => (multiClass && (cls || !unitTells) ? ` · ${classLabel(cls)}` : '')

  const categoryLabel = t(`categories.${getCategorySlug(categoryName)}`)

  // Title and description are built from this market's own row for the product
  // (its min/max price, unit, source and date) by the same builder the edge
  // function uses for the HTML it serves (see seoCopy.js).
  const marketRows = rowsForMarket(rows, grad, pijaca)
  const matchesProduct = (row) => productMatchesSlug(row.Proizvod, productSlug) && row.Kategorija === categoryName
  const facts = productFacts(marketRows, matchesProduct, getSourceLabel(grad, pijaca), reference)
  // Stale (no record close enough to the newest data): the page says so, its copy
  // makes no current-price claim and it carries no Product/AggregateOffer markup.
  // Decided from this product's own row, exactly as the server HTML was.
  const stale = facts ? facts.stale : Boolean(analytics.currentMarket?.stale)
  const lastDate = facts?.lastDate ?? analytics.currentMarket?.lastDate ?? ''
  const jsonLd = stale
    ? undefined
    : buildProductJsonLd({ name: productName, category: identity.kategorija, cityComparison: analytics.cityComparison })
  const seoCopy = productCopy(i18n.language, {
    name: productName,
    market: pijacaLabel,
    city: gradLabel,
    min: facts?.min ?? null,
    max: facts?.max ?? null,
    unit: facts?.unitRaw ? translateDataValue(t, 'jedMere', facts.unitRaw) : '',
    source: facts?.source ?? '',
    date: facts?.date ?? '',
    stale,
    lastDate,
    variant: productVariant(
      marketRows,
      { proizvod: marketRows.find(matchesProduct)?.Proizvod ?? identity.proizvod, kategorija: categoryName },
      (raw) => translateDataValue(t, 'proizvod', raw),
      (category) => t(`categories.${getCategorySlug(category)}`),
    ),
  })

  const breadcrumbItems = [
    { label: t('breadcrumbs.home'), to: '/' },
    { label: gradLabel, to: buildCityRoute(grad, i18n.language) },
    { label: pijacaLabel, to: buildMarketRoute(grad, pijaca, i18n.language) },
    {
      label: categoryLabel,
      to: buildMarketCategoryRoute(grad, pijaca, getCategoryUrlSlug(categoryName, i18n.language), i18n.language),
    },
    { label: productName },
  ]

  return (
    <>
      <GlobalFilterBar />

      <Container>
        <SEO
          title={seoCopy.title}
          description={seoCopy.description}
          url={`${SITE_URL}${location.pathname}`}
          image={getProductOgImage(identity.proizvod)}
          jsonLd={jsonLd}
        />

        <Breadcrumbs items={breadcrumbItems} />

        <PageHeader>
          <TitleGroup>
            <IconWrap>
              {/* eslint-disable-next-line react-hooks/static-components -- Icon is a stable module-level reference, not created during render */}
              <Icon />
            </IconWrap>
            <div>
              <ProductTitle>{productName}</ProductTitle>
              {market && (
                <MarketSubtitle>
                  {placeWithComma(pijacaLabel, gradLabel)}
                </MarketSubtitle>
              )}
              {identity.proizvod === TOVLJENICI && <TermNote>{t('marketDetails.tovljeniciNote')}</TermNote>}
            </div>
          </TitleGroup>

          {analytics.currentSections.length > 0 && (
            <PriceBlock>
              {stale && (
                <StaleNote role="note">
                  {t('analytics.noCurrentData', { date: lastDate, defaultValue: freshnessDefault(i18n.language, 'analytics.noCurrentData') })}
                </StaleNote>
              )}
              {split.shown.map((section) => (
                <PriceItem key={section.key}>
                  {multiClass && labelled(section) && <ClassLabel>{classLabel(section.cls)}</ClassLabel>}
                  <PriceValue>
                    {section.rangeText || formatPriceValue(section.price)}{' '}
                    {unitLabelOf(section.unit) ? t('productCard.priceUnit', { unit: unitLabelOf(section.unit) }) : t('productCard.priceNoUnit')}
                  </PriceValue>
                  {section.multiple && (
                    <PriceNote>{t('analytics.multiPrices', { prices: pricesListText(t, section.multiple, section.rawUnit, i18n.language) })}</PriceNote>
                  )}
                  {section.comment && (
                    <PriceNote>
                      {t('productCard.note')}: {section.comment}
                    </PriceNote>
                  )}
                </PriceItem>
              ))}
              {split.older.map((section) => (
                    <OlderPrice key={section.key}>
                      {labelled(section) ? `${classLabel(section.cls)}: ` : ''}
                      {formatPriceValue(section.price)}{' '}
                      {unitLabelOf(section.unit) ? t('productCard.priceUnit', { unit: unitLabelOf(section.unit) }) : t('productCard.priceNoUnit')} ·{' '}
                      {t('productCard.lastPrice', { date: section.lastDate.replace(/\.$/, '') })}.
                    </OlderPrice>
                  ))}
              <SourceLabel>
                <SourceLink label={analytics.currentMarket.sourceLabel} productName={identity.proizvod}>
                  {t(analytics.currentMarket.rangeText ? 'analytics.rangeSourceLabel' : 'analytics.priceSourceLabel', {
                    source: t('productCard.source', { source: analytics.currentMarket.sourceLabel }),
                  })}
                </SourceLink>
                <TermHelp term={analytics.currentMarket.rangeText ? 'range' : 'common'} align="right" />
              </SourceLabel>
            </PriceBlock>
          )}
        </PageHeader>

        {productHub && (
          <HubButton to={buildHubRoute(productHub, i18n.language)}>
            {hubLinkLabel(i18n.language, { name: i18n.language === 'en' ? productHub.en : productHub.sr, gen: productHub.gen })}
          </HubButton>
        )}

        <Section>
          <SectionTitle>{t('analytics.historyTitle')}</SectionTitle>
          <VariationSelector
            variations={analytics.availableVariations}
            selected={analytics.selectedVariation}
            onSelect={(key) => {
              handleHistoryInteraction()
              setSelectedVariation(key)
            }}
          />
          {productHistory.loading ? (
            <ChartSkeleton role="status" aria-busy="true" aria-label={t('results.loading')} />
          ) : (
            <PriceHistoryChart
              unit={analytics.currentMarket?.unit ?? ''}
              onInteract={handleHistoryInteraction}
              data={analytics.history}
              series={analytics.historySeries}
              missingSeries={analytics.missingHistorySeries}
            />
          )}
        </Section>

        {analytics.marketComparisons.map((section) => (
          <Section key={`market-${section.key}`}>
            <SectionTitle>{t('analytics.marketComparisonTitle', { city: gradLabel })}{classSuffix(section.cls)}</SectionTitle>
            <MarketComparisonChart
              data={section.entries}
              staleMarkets={section.stale}
              highlightPijaca={market?.pijaca}
              unit={section.unit}
            />
          </Section>
        ))}

        {analytics.cityComparisons.length === 0 ? (
          <Section>
            <SectionTitle>{t('analytics.comparisonTitleKind', { kind: t(`analytics.kinds.${analytics.kind}`) })}</SectionTitle>
            <CityComparisonChart data={[]} highlightGrad={market?.grad} />
          </Section>
        ) : (
          analytics.cityComparisons.map((section) => (
            <Section key={`city-${section.key}`}>
              <SectionTitle>
                {t('analytics.comparisonTitleKind', { kind: t(`analytics.kinds.${analytics.kind}`) })}
                {classSuffix(section.cls)}
              </SectionTitle>
              <CityComparisonChart data={section.entries} highlightGrad={market?.grad} unit={section.unit} />
            </Section>
          ))
        )}
      </Container>
    </>
  )
}

export default Analytics
