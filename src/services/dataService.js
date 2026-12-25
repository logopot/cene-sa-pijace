// Loads the static datasets generated at build time by
// scripts/generate-data.mjs (the Google Sheet stays the source of truth - it
// is just read once per build instead of once per visitor). Rows come over
// the wire as { columns, rows: [[...]] } and are expanded here into the same
// row shape the UI always worked with.
const NUMERIC_COLUMNS = new Set(['CenaMin', 'CenaMax', 'CenaDom'])

// Columns the build intentionally leaves out because nothing in the UI reads
// them; kept on the record so the row shape stays identical to before.
const OMITTED_DEFAULTS = { Godina: null, Nedelja: null, RBr: null, ScrapedAt: '' }

// The version of the data THIS BUILD was made with (a hash of its content, written into
// public/data/meta.json by scripts/generate-data.mjs and baked in by vite.config.js; the
// same value is in the preload tag of index.html). Every data file is asked for with it
// in the URL, so a new build or new weekly data is a new URL and a browser can never
// pair this build's code with an older copy of the data kept by its HTTP cache.
// eslint-disable-next-line no-undef
const BUILD_DATA_VERSION = typeof __DATA_VERSION__ === 'string' ? __DATA_VERSION__ : ''

let dataVersion = BUILD_DATA_VERSION

export function expandRows({ columns, rows }) {
  return rows.map((values) => {
    const record = { ...OMITTED_DEFAULTS }
    columns.forEach((column, index) => {
      const value = values[index]
      record[column] = NUMERIC_COLUMNS.has(column) ? (typeof value === 'number' ? value : null) : (value ?? '')
    })
    return record
  })
}

async function getJson(url, init) {
  const res = await fetch(url, init)
  if (!res.ok) throw new Error(`Data request failed (${res.status}): ${url}`)
  return res.json()
}

// Latest datapoints for every market/product - everything the homepage,
// market, city and category pages render.
const versionQuery = () => (dataVersion ? `?v=${encodeURIComponent(dataVersion)}` : '')

// A file that lacks what this build needs (no "hubs" list: a copy older than the code) is
// fetched once more past the HTTP cache before anything decides the data is missing.
export async function fetchLatestPrices({ reload = false } = {}) {
  let json = await getJson(`/data/latest.json${versionQuery()}`, reload ? { cache: 'reload' } : undefined)
  const outdated = !Array.isArray(json.hubs) || (BUILD_DATA_VERSION !== '' && json.version !== BUILD_DATA_VERSION)
  if (outdated && !reload) json = await getJson(`/data/latest.json${versionQuery()}`, { cache: 'reload' })
  dataVersion = json.version ?? BUILD_DATA_VERSION
  return { rows: expandRows(json), hubs: json.hubs ?? [], generatedAt: json.generatedAt, version: dataVersion }
}

// The data of one "price of a product in all of Serbia" page (public/data/hubs/<slug>.json,
// written by scripts/generate-data.mjs): { hub, model }. Loaded when such a page opens.
export async function fetchHub(slug) {
  return getJson(`/data/hubs/${encodeURIComponent(slug)}.json${versionQuery()}`)
}

// Full history of one product family (see getFamilySlug in
// scripts/lib/dataset.mjs), loaded only when a product page needs its chart.
// The version query keeps a long-cached file from outliving a data refresh.
export async function fetchProductHistory(familySlug) {
  const json = await getJson(`/data/products/${encodeURIComponent(familySlug)}.json${versionQuery()}`)
  return expandRows(json)
}
