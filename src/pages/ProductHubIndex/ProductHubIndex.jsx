import { useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Container } from 'react-bootstrap'
import SEO from '../../components/SEO/SEO.jsx'
import Breadcrumbs from '../../components/Breadcrumbs/Breadcrumbs.jsx'
import GlobalFilterBar from '../../components/FilterBar/GlobalFilterBar.jsx'
import { LuShoppingBasket } from 'react-icons/lu'
import PageSkeleton from '../../components/PageSkeleton/PageSkeleton.jsx'
import { HubsContext, HubsRefreshContext } from '../../context/hubsContext.js'
import { SITE_URL } from '../../constants/seo.js'
import { buildHubIndexRoute } from '../../utils/hubRoutes.js'
import { buildHubIndexView } from '../../utils/hubView.js'
import { translateDataValue } from '../../utils/translateValue.js'
import { matchesSearch } from '../../utils/hubSearch.js'
import { buildBreadcrumbJsonLd } from '../../utils/hubJsonLd.js'
import { hubIndexCopy } from '../../utils/seoCopy.js'
import { TitleRow, IconWrap } from '../ProductHub/ProductHub.styled.js'
import { Title, Intro, Group, GroupTitle, LinkList, ProductLink, Median, SearchLabel, SearchInput, NoResults } from './ProductHubIndex.styled.js'

// /cena and /price: every product that has a "price in all of Serbia" page, by category.
function ProductHubIndex({ loading }) {
  const { t, i18n } = useTranslation()
  const hubs = useContext(HubsContext)
  const { refresh, state: refreshState } = useContext(HubsRefreshContext)
  const lang = i18n.language
  const view = useMemo(() => buildHubIndexView({ lang, hubs, tr: (key, vars) => t(key, vars), dv: (field, raw) => translateDataValue(t, field, raw) }), [lang, hubs, t])
  const [query, setQuery] = useState('')
  // The search shows only the products that match (names and synonyms, no diacritics needed).
  const groups = useMemo(
    () =>
      view.groups
        .map((group) => ({ ...group, links: group.links.filter((link) => matchesSearch(link.search, query)) }))
        .filter((group) => group.links.length > 0),
    [view, query],
  )

  // No group at all: the data may be a copy older than this code - fetched once more past the
  // HTTP cache before the page says there is nothing to show.
  const empty = !loading && hubs.length === 0
  useEffect(() => {
    if (empty && refresh && refreshState === 'idle') refresh()
  }, [empty, refresh, refreshState])

  if (loading || (empty && refresh && refreshState !== 'done')) return <PageSkeleton />

  const copy = hubIndexCopy(lang)
  const jsonLd = buildBreadcrumbJsonLd(view.breadcrumbs.map(({ label, href }) => ({ label, url: `${SITE_URL}${href === '/' ? '' : href}` })))

  return (
    <>
      <SEO title={copy.title} description={copy.description} url={`${SITE_URL}${buildHubIndexRoute(lang)}`} jsonLd={jsonLd} noindex={lang === 'en'} follow />
      <GlobalFilterBar />
      <Container>
        <Breadcrumbs items={view.breadcrumbs.map(({ label, href }, index) => (index === view.breadcrumbs.length - 1 ? { label } : { label, to: href }))} />
        <TitleRow>
          <IconWrap>
            <LuShoppingBasket />
          </IconWrap>
          <Title>{view.h1}</Title>
        </TitleRow>
        <Intro>{view.intro}</Intro>
        {view.groups.length === 0 && <Intro>{t('productHub.emptyIndex')}</Intro>}
        {view.groups.length > 0 && (
          <>
            <SearchLabel htmlFor="hub-search">{t('productHub.search.label')}</SearchLabel>
            <SearchInput
              id="hub-search"
              type="search"
              value={query}
              placeholder={t('productHub.search.placeholder')}
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
            />
            {groups.length === 0 && <NoResults role="status">{t('productHub.search.empty')}</NoResults>}
          </>
        )}
        {groups.map((group) => (
          <Group key={group.category}>
            <GroupTitle>{group.heading}</GroupTitle>
            <LinkList>
              {group.links.map((link) => (
                <li key={link.href}>
                  <ProductLink to={link.href}>
                    {link.label}
                    {link.median && <Median>{link.median}</Median>}
                  </ProductLink>
                </li>
              ))}
            </LinkList>
          </Group>
        ))}
      </Container>
    </>
  )
}

export default ProductHubIndex
