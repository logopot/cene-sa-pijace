// Limits of the "price of a product in all of Serbia" pages that the browser needs
// too (so they live apart from utils/productHub.js, which only the build reads).

// A page exists once its group has fresh prices from this many markets.
export const MIN_HUB_MARKETS = 3

// A point of a page's weekly-median history is the median of at least this many markets.
export const MIN_HISTORY_MARKETS = 3

// The word "median" is only used for a figure that stands for at least this many markets; with
// one or two the page quotes the published price (or range) and the number of markets.
export const MIN_MEDIAN_MARKETS = 3
