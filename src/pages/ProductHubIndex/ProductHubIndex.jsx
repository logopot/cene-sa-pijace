import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Container } from 'react-bootstrap'
import SEO from '../../components/SEO/SEO.jsx'
import Breadcrumbs from '../../components/Breadcrumbs/Breadcrumbs.jsx'
import PageSkeleton from '../../components/PageSkeleton/PageSkeleton.jsx'
import { HubsContext } from '../../context/hubsContext.js'
import { SITE_URL } from '../../constants/seo.js'
import { buildHubIndexRoute } from '../../utils/hubRoutes.js'
import { buildHubIndexView } from '../../utils/hubView.js'
import { buildBreadcrumbJsonLd } from '../../utils/hubJsonLd.js'
import { hubIndexCopy } from '../../utils/seoCopy.js'
import { Title, Intro, Group, GroupTitle, LinkList, ProductLink } from './ProductHubIndex.styled.js'

// /cena and /price: every product that has a "price in all of Serbia" page, by category.
function ProductHubIndex({ loading }) {
  const { t, i18n } = useTranslation()
  const hubs = useContext(HubsContext)
  const lang = i18n.language
  const view = useMemo(() => buildHubIndexView({ lang, hubs, tr: (key, vars) => t(key, vars) }), [lang, hubs, t])

  if (loading) return <PageSkeleton />

  const copy = hubIndexCopy(lang)
  const jsonLd = buildBreadcrumbJsonLd(view.breadcrumbs.map(({ label, href }) => ({ label, url: `${SITE_URL}${href === '/' ? '' : href}` })))

  return (
    <>
      <SEO title={copy.title} description={copy.description} url={`${SITE_URL}${buildHubIndexRoute(lang)}`} jsonLd={jsonLd} />
      <Container>
        <Breadcrumbs items={view.breadcrumbs.map(({ label, href }, index) => (index === view.breadcrumbs.length - 1 ? { label } : { label, to: href }))} />
        <Title>{view.h1}</Title>
        <Intro>{view.intro}</Intro>
        {view.groups.length === 0 && <Intro>{t('productHub.emptyIndex')}</Intro>}
        {view.groups.map((group) => (
          <Group key={group.category}>
            <GroupTitle>{group.heading}</GroupTitle>
            <LinkList>
              {group.links.map((link) => (
                <li key={link.href}>
                  <ProductLink to={link.href}>{link.label}</ProductLink>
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
