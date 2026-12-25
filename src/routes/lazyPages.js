// The lazily loaded page chunks, in one place: AppContent wraps them in React.lazy,
// main.jsx prefetches them when the browser is idle (see utils/prefetch.js). Both use
// the same import() so Vite keeps ONE chunk for each.
export const loadAnalytics = () => import('../pages/Analytics/Analytics.jsx')

// The "price of a product in all of Serbia" page. (Its small index page is not lazy:
// with a third lazy page the homepage prerender (scripts/prerender-home.mjs) failed
// with "A component suspended while responding to synchronous input".)
export const loadProductHub = () => import('../pages/ProductHub/ProductHub.jsx')

// What to prefetch in the background: the product page first.
export const PREFETCH_LOADERS = [loadAnalytics]
