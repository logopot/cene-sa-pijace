import { useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router-dom'
import { Alert, Container } from 'react-bootstrap'
import SEO from '../../components/SEO/SEO.jsx'
import Breadcrumbs from '../../components/Breadcrumbs/Breadcrumbs.jsx'
import GlobalFilterBar from '../../components/FilterBar/GlobalFilterBar.jsx'
import PageSkeleton from '../../components/PageSkeleton/PageSkeleton.jsx'
import PriceHistoryChart from '../../components/PriceHistoryChart/PriceHistoryChart.jsx'
import TermNote from '../../components/TermNote/TermNote.jsx'
import TermHelp from '../../components/TermHelp/TermHelp.jsx'
import NotFound from '../NotFound/NotFound.jsx'
import { HubsContext, HubsRefreshContext } from '../../context/hubsContext.js'
import { wasServedWithContent } from '../../utils/snapshot.js'
import { fetchHub } from '../../services/dataService.js'
import { SITE_URL } from '../../constants/seo.js'
import { theme } from '../../styles/theme.js'
import { translateDataValue } from '../../utils/translateValue.js'
import { findHubBySlug, buildHubRoute } from '../../utils/hubRoutes.js'
import { buildHubView, hubFactsOf, hubName, collapseRows, FRESH_PLACES_SHOWN, FRESH_PLACES_SHOWN_PHONE } from '../../utils/hubView.js'
import { getCategoryIconBySlug } from '../../utils/categoryIcons.js'
import { buildBreadcrumbJsonLd } from '../../utils/hubJsonLd.js'
import { hubCopy } from '../../utils/seoCopy.js'
import {
  Title,
  TitleRow,
  IconWrap,
  SectionNav,
  SectionNavLink,
  TermLegend,
  TermItem,
  AnchorSection,
  ToggleRow,
  ToggleButton,
  Section,
  SectionTitle,
  Lead,
  KindList,
  TableWrap,
  Table,
  Row,
  PlaceLink,
  Figure,
  Unit,
  MedianWrap,
  MedianTable,
  Fine,
  ChartNote,
  Status,
  Meta,
} from './ProductHub.styled.js'

// One color per line of the history chart (a product with variants or two units draws
// one line each).
const LINE_COLORS = [theme.colors.primaryGreen, theme.colors.jkpBlue, theme.colors.chartSourceOrange, theme.colors.chartSourcePurple]

// The page "price of a product in all of Serbia" (/cena/kupus, /price/cabbage). It
// renders the model the build generated (public/data/hubs/<slug>.json) through the
// same view builder as the HTML snapshot (utils/hubView.js), so what a crawler reads
// and what the visitor sees are one text.
function ProductHub({ loading }) {
  const { t, i18n } = useTranslation()
  const { hubSlug } = useParams()
  const hubs = useContext(HubsContext)
  const { refresh, state: refreshState } = useContext(HubsRefreshContext)
  const { pathname } = useLocation()
  const entry = useMemo(() => findHubBySlug(hubs, hubSlug), [hubs, hubSlug])
  const [result, setResult] = useState({ slug: null, data: null, failed: false })
  // Per section: which hidden rows are shown ('more' = the other fresh places, 'older' = older prices).
  const [shown, setShown] = useState({})
  // Under 600px the table opens with 5 places instead of 10 (decided after mount: the served HTML has all rows).
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 599.98px)')
    const update = () => setPhone(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  const placesShown = phone ? FRESH_PLACES_SHOWN_PHONE : FRESH_PLACES_SHOWN
  const toggle = (key, level) => setShown((current) => ({ ...current, [key]: { ...current[key], [level]: !current[key]?.[level] } }))

  useEffect(() => {
    if (!entry) return undefined
    let cancelled = false
    fetchHub(entry.slug)
      .then((data) => {
        if (!cancelled) setResult({ slug: entry.slug, data, failed: false })
      })
      .catch(() => {
        if (!cancelled) setResult({ slug: entry.slug, data: null, failed: true })
      })
    return () => {
      cancelled = true
    }
  }, [entry])

  const lang = i18n.language
  const loaded = entry && result.slug === entry.slug ? result : null
  const view = useMemo(() => {
    if (!loaded?.data) return null
    return buildHubView({
      lang,
      hub: loaded.data.hub,
      model: loaded.data.model,
      tr: (key, vars) => t(key, vars),
      dv: (field, raw) => translateDataValue(t, field, raw),
    })
  }, [loaded, lang, t])

  // The list of groups has no such group: before deciding, the data is fetched once more past
  // the HTTP cache (it may be a copy older than this code). Loading is shown meanwhile - never a 404.
  const unknown = !loading && !entry
  useEffect(() => {
    if (unknown && refresh && refreshState === 'idle') refresh()
  }, [unknown, refresh, refreshState])

  if (loading) return <PageSkeleton />
  if (!entry) {
    if (refresh && refreshState !== 'done') return <PageSkeleton />
    // The server answered 200 with this page's own content: a failed lookup is a failure to
    // load, not a missing page - no 404 screen over a page that exists.
    if (wasServedWithContent(pathname)) {
      return (
        <Status>
          <Container>
            <Alert variant="danger">{t('productHub.loadError')}</Alert>
          </Container>
        </Status>
      )
    }
    return <NotFound />
  }

  if (loaded?.failed) {
    return (
      <Status>
        <Container>
          <Alert variant="danger">{t('productHub.loadError')}</Alert>
        </Container>
      </Status>
    )
  }
  if (!view) return <PageSkeleton />

  const { hub, model } = loaded.data
  const facts = hubFactsOf({ lang, hub, model })
  const copy = hubCopy(lang, {
    name: hubName(lang, hub),
    gen: lang === 'sr' ? hub.gen : undefined,
    ...facts,
    unit: facts.unitRaw ? translateDataValue(t, 'jedMere', facts.unitRaw) : '',
  })
  const url = `${SITE_URL}${buildHubRoute(hub, lang)}`
  const jsonLd = buildBreadcrumbJsonLd(view.breadcrumbs.map(({ label, href }) => ({ label, url: `${SITE_URL}${href === '/' ? '' : href}` })))
  const CategoryIcon = getCategoryIconBySlug(hub.category)
  const chart = view.chart && { ...view.chart, series: view.chart.series.map((line, index) => ({ ...line, color: LINE_COLORS[index % LINE_COLORS.length] })) }

  return (
    <>
      <SEO title={copy.title} description={copy.description} url={url} jsonLd={jsonLd} noindex={lang === 'en'} follow />
      <GlobalFilterBar />
      <Container>
        <Breadcrumbs items={view.breadcrumbs.map(({ label, href }, index) => (index === view.breadcrumbs.length - 1 ? { label } : { label, to: href }))} />
        <TitleRow>
          <IconWrap>
            {/* eslint-disable-next-line react-hooks/static-components -- stable module-level icon reference */}
            <CategoryIcon />
          </IconWrap>
          <Title>{view.h1}</Title>
        </TitleRow>
        {view.staleNote && <Meta>{view.staleNote}</Meta>}
        {view.intro && <Lead>{view.intro}</Lead>}
        {view.introTable && (
          <>
            <Lead>{view.introTitle}</Lead>
            <MedianWrap>
              <MedianTable>
                <thead>
                  <tr>
                    {view.introTable.headers.map((header) => (
                      <th key={header}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.introTable.rows.map((introRow) => (
                    <tr key={introRow.label}>
                      <th scope="row">{introRow.label}</th>
                      {introRow.cells.map((cell, index) => (
                        <td key={view.introTable.headers[index + 1]}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </MedianTable>
            </MedianWrap>
            <Lead>{view.introFooter}</Lead>
          </>
        )}
        <TermLegend>
          {['common', 'range', 'median'].map((term) => (
            <TermItem key={term}>
              {t(`termHelp.terms.${term}`)}
              <TermHelp term={term} />
            </TermItem>
          ))}
        </TermLegend>
        {view.method && <Meta>{view.method}</Meta>}
        {view.synonyms && <Meta>{view.synonyms}</Meta>}
        {view.showsTovljenici && <TermNote>{t('marketDetails.tovljeniciNote')}</TermNote>}

        {view.sectionNav.length > 0 && (
          <SectionNav aria-label={t('productHub.sectionNav')}>
            {view.sectionNav.map((item) => (
              <SectionNavLink key={item.id} href={`#${item.id}`}>
                {item.label}
              </SectionNavLink>
            ))}
          </SectionNav>
        )}

        {view.sections.map((section, sectionIndex) => {
          const collapsed = collapseRows(section.table.rows, placesShown)
          const open = shown[section.key] ?? {}
          return (
          <AnchorSection key={section.key} id={`section-${sectionIndex}`}>
            {section.heading && <SectionTitle>{section.heading}</SectionTitle>}
            {section.paragraph && <Lead>{section.paragraph}</Lead>}
            {section.kinds.length > 0 && (
              <KindList>
                {section.kinds.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </KindList>
            )}
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    {section.table.headers.map((header, index) => (
                      <th key={section.table.keys[index]}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {collapsed.items.map(({ row, level }, rowIndex) => (
                    <Row key={`${row.href}-${rowIndex}`} $stale={row.stale || row.extra} $hidden={level !== 0 && !open[level]}>
                      {row.cells.map((cell, index) => (
                        <td
                          key={section.table.keys[index]}
                          data-col={section.table.keys[index]}
                          data-label={section.table.headers[index]}
                          data-dup={row.dups.includes(section.table.keys[index]) ? 'true' : undefined}
                        >
                          {index === 0 && <PlaceLink to={row.href}>{cell}</PlaceLink>}
                          {index > 0 && !row.units[section.table.keys[index]] && cell}
                          {index > 0 && row.units[section.table.keys[index]] && (
                            <>
                              <Figure $bold={section.table.keys[index] === 'price'}>{cell}</Figure>
                              <Unit>{row.units[section.table.keys[index]]}</Unit>
                            </>
                          )}
                        </td>
                      ))}
                    </Row>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
            {collapsed.collapsible && (
              <ToggleRow>
                {collapsed.freshPlaces > placesShown && (
                  <ToggleButton type="button" aria-expanded={Boolean(open.more)} onClick={() => toggle(section.key, 'more')}>
                    {open.more ? t('productHub.showFewer') : t('productHub.showAllPlaces', { count: collapsed.freshPlaces })}
                  </ToggleButton>
                )}
                {collapsed.olderPlaces > 0 && (
                  <ToggleButton type="button" aria-expanded={Boolean(open.older)} onClick={() => toggle(section.key, 'older')}>
                    {open.older ? t('productHub.hideOlder') : t('productHub.showOlder', { count: collapsed.olderPlaces })}
                  </ToggleButton>
                )}
              </ToggleRow>
            )}
          </AnchorSection>
          )
        })}

        {view.excludedNote && <Fine>{view.excludedNote}</Fine>}

        {chart && (
          <Section>
            <SectionTitle>{chart.title}</SectionTitle>
            <PriceHistoryChart data={chart.data} series={chart.series} />
            <ChartNote>{chart.note}</ChartNote>
          </Section>
        )}
      </Container>
    </>
  )
}

export default ProductHub
