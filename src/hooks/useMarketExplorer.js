import { useLayoutEffect, useMemo, useState } from 'react'
import { parseMesto, isConsumerMarketType } from '../utils/market.js'
import { shuffleArray } from '../utils/shuffle.js'
import { pickShowcaseMarkets } from '../utils/showcaseMarkets.js'
import { pickWeeklyDrops } from '../utils/weeklyDrops.js'
import { computeReference, isFreshRow } from '../data/freshness.js'
import { loadSeed, dropsSeed, isHydrating, endHydration, releaseShuffle } from '../utils/loadSeed.js'

// Owns the homepage's remaining rows-derived sections that don't depend on
// the global filter selection (see FilterContext.jsx, which now owns
// grad/category/pijaca and the FilterBar rendered globally in Header).
// `seed` (the data version) gives the build-time prerender its selection. In the browser every page load has its
// own seed (utils/loadSeed.js): the markets are drawn from it and the weekly-drop cards are shuffled with it, so
// a refresh shows other markets and another order. The pick of the drops itself is decided by the data alone.
export function useMarketExplorer(rows, seed) {
  // While the app takes over the prerendered markup its first render must equal it: the build's selection first,
  // the page load's own right after, before anything is painted (the state is set in a layout effect for that).
  const [marketSeed, setMarketSeed] = useState(() => (loadSeed && !isHydrating() ? loadSeed : seed))
  useLayoutEffect(() => {
    endHydration()
    if (marketSeed === loadSeed) releaseShuffle()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deliberate: swap the build's pick for this load's before paint
    else if (loadSeed) setMarketSeed(loadSeed)
  }, [marketSeed])

  const showcaseMarkets = useMemo(() => {
    const reference = computeReference(rows)
    const seen = new Set()
    const unique = []
    for (const row of rows) {
      if (seen.has(row.Mesto) || !isFreshRow(row, reference)) continue
      const parsed = parseMesto(row.Mesto)
      if (!isConsumerMarketType(parsed.type)) continue
      seen.add(row.Mesto)
      unique.push({ mesto: row.Mesto, ...parsed })
    }
    return pickShowcaseMarkets(unique, marketSeed === undefined ? undefined : `${marketSeed}:markets`)
  }, [rows, marketSeed])

  const weeklyDrops = useMemo(() => {
    const drops = pickWeeklyDrops(rows)
    return dropsSeed ? shuffleArray(drops, `${dropsSeed}:drops`) : drops
  }, [rows])

  return { showcaseMarkets, weeklyDrops }
}
