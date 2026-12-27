import { shuffleArray } from './shuffle.js'

export const SHOWCASE_COUNT = 8
export const MAX_PER_CITY = 2

// "Istražite pijace": `count` markets drawn at random (seeded Fisher-Yates), at most `perCity` of one city so a big
// city cannot fill the section. Fewer markets available than asked for is fine - they all come back.
export function pickShowcaseMarkets(markets, seed, count = SHOWCASE_COUNT, perCity = MAX_PER_CITY) {
  const picked = []
  const perCityCount = new Map()
  for (const market of shuffleArray(markets, seed)) {
    if (picked.length >= count) break
    const used = perCityCount.get(market.grad) ?? 0
    if (used >= perCity) continue
    perCityCount.set(market.grad, used + 1)
    picked.push(market)
  }
  return picked
}
