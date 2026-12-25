import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Container } from 'react-bootstrap'
import { HubsContext } from '../../context/hubsContext.js'
import { HOME_HUB_SLUGS } from '../../data/homeHubs.js'
import { buildHomeHubLinks } from '../../utils/homeHubLinks.js'
import { buildHubIndexRoute } from '../../utils/hubRoutes.js'
import { Wrap, Heading, Subtitle, List, HubLink } from './HomeHubLinks.styled.js'

// The homepage section "Cene po proizvodu": links to the "price in all of Serbia" pages
// of the most searched products, and to the page of all of them.
function HomeHubLinks() {
  const { t, i18n } = useTranslation()
  const hubs = useContext(HubsContext)
  const links = useMemo(() => buildHomeHubLinks({ lang: i18n.language, hubs, slugs: HOME_HUB_SLUGS }), [hubs, i18n.language])
  if (links.length === 0) return null

  return (
    <Container>
      <Wrap>
        <Heading>{t('productHub.homeTitle')}</Heading>
        <Subtitle>{t('productHub.homeSubtitle')}</Subtitle>
        <List>
          {links.map((link) => (
            <li key={link.href}>
              <HubLink to={link.href}>{link.label}</HubLink>
            </li>
          ))}
          <li>
            <HubLink to={buildHubIndexRoute(i18n.language)}>{t('productHub.homeAll')}</HubLink>
          </li>
        </List>
      </Wrap>
    </Container>
  )
}

export default HomeHubLinks
