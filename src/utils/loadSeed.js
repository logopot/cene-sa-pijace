// One seed per page load, made by the small inline script in index.html (window.__loadSeed) before anything is
// painted. The homepage's "Istražite pijace" pick and the order of the "Najveća pojeftinjenja" cards come from it,
// so a refresh shows another selection while moving around the site, switching language or scrolling keeps it.
// The script also reorders the prerendered cards with the same shuffle (utils/shuffle.js) and says so in
// window.__dropsOrdered - this module follows it, so React's first render always matches the markup it takes over.
// No seed (no script, no JavaScript) means the order from the build, as before.
const win = typeof window === 'undefined' ? null : window
const seed = win && typeof win.__loadSeed === 'string' && win.__loadSeed ? win.__loadSeed : undefined
const prerendered = typeof document !== 'undefined' && Boolean(document.getElementById('root')?.dataset.prerendered)

export const loadSeed = seed
// The seed for the cards order; undefined while the prerendered cards were left in the build's order.
export const dropsSeed = seed && (!prerendered || win.__dropsOrdered === true) ? seed : undefined

// True from main.jsx's hydrateRoot until the homepage has mounted: that first render must equal the prerendered HTML.
let hydrating = false
export const startHydration = () => {
  hydrating = true
}
export const endHydration = () => {
  hydrating = false
}
export const isHydrating = () => hydrating

// The prerendered "Istražite pijace" stays hidden (index.html) until the app shows its own selection.
export function releaseShuffle() {
  if (typeof document !== 'undefined') document.documentElement.classList.remove('shuffle-pending')
}
