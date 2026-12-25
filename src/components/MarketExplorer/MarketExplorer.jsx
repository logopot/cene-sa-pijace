import { useTranslation } from 'react-i18next'
import { Alert, Container } from 'react-bootstrap'
import PageSkeleton from '../PageSkeleton/PageSkeleton.jsx'
import { useMarketExplorer } from '../../hooks/useMarketExplorer.js'
import { useRemoveSnapshotWhenReady } from '../../utils/snapshot.js'
import SEO from '../SEO/SEO.jsx'
import { SITE_URL } from '../../constants/seo.js'
import Hero from '../Hero/Hero.jsx'
import GlobalFilterBar from '../FilterBar/GlobalFilterBar.jsx'
import WeeklyTrends from '../WeeklyTrends/WeeklyTrends.jsx'
import HomeHubLinks from '../HomeHubLinks/HomeHubLinks.jsx'
import MarketShowcase from '../MarketShowcase/MarketShowcase.jsx'
import HowItWorks from '../HowItWorks/HowItWorks.jsx'
import { StatusSection } from './MarketExplorer.styled.js'

function MarketExplorer({ rows, loading, error, seed }) {
  const { t } = useTranslation()
  const explorer = useMarketExplorer(rows, seed)
  useRemoveSnapshotWhenReady()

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

  return (
    <>
      <SEO title={t('seo.home.title')} description={t('seo.home.description')} url={SITE_URL} />
      <Hero rows={rows} />
      <GlobalFilterBar />

      <WeeklyTrends drops={explorer.weeklyDrops} />
      <MarketShowcase markets={explorer.showcaseMarkets} />
      <HomeHubLinks />
      <HowItWorks />
    </>
  )
}

export default MarketExplorer
