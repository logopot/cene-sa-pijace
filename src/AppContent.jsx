import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Route, Routes, useLocation } from 'react-router-dom'
import Header from './components/Header/Header.jsx'
import Footer from './components/Footer/Footer.jsx'
import MarketExplorer from './components/MarketExplorer/MarketExplorer.jsx'
import DisclaimerPage from './components/DisclaimerPage/DisclaimerPage.jsx'
import GuidePage from './components/GuidePage/GuidePage.jsx'
import Feedback from './pages/Feedback/Feedback.jsx'
import ScrollToTop from './components/ScrollToTop/ScrollToTop.jsx'
import ScrollToTopButton from './components/ScrollToTopButton/ScrollToTopButton.jsx'
import ChunkErrorBoundary, { SlowLoadFallback } from './components/ChunkErrorBoundary/ChunkErrorBoundary.jsx'
import { loadAnalytics, loadProductHub } from './routes/lazyPages.js'
import ProductHubIndex from './pages/ProductHubIndex/ProductHubIndex.jsx'
import CityDetails from './pages/CityDetails/CityDetails.jsx'
import MarketDetails from './pages/MarketDetails/MarketDetails.jsx'
import MarketCategoryDetails from './pages/MarketCategoryDetails/MarketCategoryDetails.jsx'
import NotFound from './pages/NotFound/NotFound.jsx'
import { CITY_PATH_PREFIX, HUB_PATH_PREFIX, DISCLAIMER_PATH, GUIDE_PATH, FEEDBACK_PATH, getRouteLanguage } from './constants/routeLocales.js'
import { rememberRoute } from './utils/lastRoute.js'
import { dropServerRobots, loadedPath } from './utils/serverRobots.js'
import { getPageViewTracker } from './utils/pageView.js'
import { FilterProvider } from './context/FilterContext.jsx'
import { FreshnessContext } from './context/freshnessContext.js'
import { HubsContext, HubsRefreshContext } from './context/hubsContext.js'
import { getReference } from './data/freshness.js'
import { GlobalStyle } from './styles/globalStyle.js'
import { AppShell, Main } from './App.styled.js'

// The product page is the only one that pulls in the charting library, so
// it's split out of the entry bundle and fetched on demand.
const Analytics = lazy(loadAnalytics)
const ProductHub = lazy(loadProductHub)

const NO_HUBS = []

// The whole page tree for already-loaded data. Kept free of data fetching so
// the exact same component renders both in the browser (see App.jsx) and at
// build time for the homepage prerender (see src/prerender.jsx and
// scripts/prerender-home.mjs).
function AppContent({ rows, hubs = NO_HUBS, loading, error, seed, refresh = null, refreshState = 'idle' }) {
  const refreshValue = useMemo(() => ({ refresh, state: refreshState }), [refresh, refreshState])
  const location = useLocation()
  const { i18n } = useTranslation()

  // The first load already starts in the route's language (src/i18n.js); this keeps
  // it so across in-app navigation, before the new page paints.
  useLayoutEffect(() => {
    const routeLanguage = getRouteLanguage(location.pathname)
    if (routeLanguage && i18n.language !== routeLanguage) i18n.changeLanguage(routeLanguage)
  }, [location.pathname, i18n])

  // <html lang> follows the page language on every page, including those that set
  // no head tags of their own (the disclaimer): the server sends the route's
  // language there, and this keeps it so after hydration.
  useLayoutEffect(() => {
    document.documentElement.setAttribute('lang', i18n.language)
  }, [i18n.language])

  // Once another page than the loaded one is shown, the server's robots tag no longer describes it. (A noindex
  // page's own tag comes from its own SEO, so it is there again when the visitor comes back.)
  useEffect(() => {
    if (location.pathname !== loadedPath) dropServerRobots()
  }, [location.pathname])

  // Remember the last page that is not the suggestions form, for the form
  // to send along (see utils/lastRoute.js).
  useEffect(() => {
    rememberRoute(location.pathname)
  }, [location.pathname])

  // One page_view per route, sent once the page has set its title and canonical.
  useEffect(() => {
    const tracker = getPageViewTracker()
    tracker?.routeChanged()
    return () => tracker?.cancel()
  }, [location.pathname])

  return (
    <FreshnessContext.Provider value={getReference(rows)}>
    <HubsContext.Provider value={hubs}>
    <HubsRefreshContext.Provider value={refreshValue}>
    <FilterProvider rows={rows}>
      <AppShell>
        <GlobalStyle />
        <ScrollToTop />
        <Header rows={rows} />
        <Main>
          {/* A chunk that cannot be loaded reloads the page once, then shows a message with
              a Refresh button; a load that takes over 15 s shows the same message (never
              a spinner without end). */}
          <ChunkErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<SlowLoadFallback />}>
          <Routes>
            <Route
              path="/"
              element={<MarketExplorer key={location.key} rows={rows} loading={loading} error={error} seed={seed} />}
            />

            {/* One route tree per language's city-path prefix (/grad/... for
                sr, /city/... for en, see routeLocales.js) - both shapes share
                the same param names and page components, so a URL built under
                either language always resolves. */}
            {Object.values(CITY_PATH_PREFIX).map((prefix) => (
              <Fragment key={prefix}>
                <Route
                  path={`/${prefix}/:citySlug`}
                  element={<CityDetails key={location.key} rows={rows} loading={loading} error={error} />}
                />
                <Route
                  path={`/${prefix}/:citySlug/:marketSlug`}
                  element={<MarketDetails key={location.key} rows={rows} loading={loading} error={error} />}
                />
                <Route
                  path={`/${prefix}/:citySlug/:marketSlug/:categorySlug`}
                  element={<MarketCategoryDetails key={location.key} rows={rows} loading={loading} error={error} />}
                />
                <Route
                  path={`/${prefix}/:citySlug/:marketSlug/:categorySlug/:productSlug`}
                  element={<Analytics key={location.key} rows={rows} loading={loading} error={error} />}
                />
              </Fragment>
            ))}

            {/* The price of a product in all of Serbia: /cena, /cena/:hubSlug (sr) and
                /price, /price/:hubSlug (en). A slug of either language resolves. */}
            {Object.values(HUB_PATH_PREFIX).map((prefix) => (
              <Fragment key={prefix}>
                <Route path={`/${prefix}`} element={<ProductHubIndex key={location.key} loading={loading} />} />
                <Route path={`/${prefix}/:hubSlug`} element={<ProductHub key={location.key} loading={loading} />} />
              </Fragment>
            ))}

            {/* One route per language's disclaimer path (see routeLocales.js),
                all rendering the same DisclaimerPage component. */}
            {Object.values(GUIDE_PATH).map((path) => (
              <Route key={path} path={path} element={<GuidePage />} />
            ))}
            {Object.values(DISCLAIMER_PATH).map((path) => (
              <Route key={path} path={path} element={<DisclaimerPage />} />
            ))}
            {Object.values(FEEDBACK_PATH).map((path) => (
              <Route key={path} path={path} element={<Feedback key={location.key} />} />
            ))}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          </ChunkErrorBoundary>
        </Main>
        <Footer />
        <ScrollToTopButton />
      </AppShell>
    </FilterProvider>
    </HubsRefreshContext.Provider>
    </HubsContext.Provider>
    </FreshnessContext.Provider>
  )
}

export default AppContent
