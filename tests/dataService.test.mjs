import test from 'node:test'
import assert from 'node:assert/strict'

// What vite.config.js bakes into the build: the version of this build's data.
globalThis.__DATA_VERSION__ = 'v123'
const { fetchLatestPrices, fetchHub, fetchProductHistory } = await import('../src/services/dataService.js')

const payload = (extra = {}) => ({ version: 'v123', generatedAt: 'x', columns: ['Mesto'], rows: [['A-b']], ...extra })
function mockFetch(responses) {
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), cache: init?.cache })
    const body = responses[Math.min(calls.length - 1, responses.length - 1)]
    return { ok: true, status: 200, json: async () => body }
  }
  return calls
}

test('every data file is asked for with the version of the build', async () => {
  const calls = mockFetch([payload({ hubs: [] }), { hub: {}, model: {} }, { columns: ['Mesto'], rows: [] }])
  await fetchLatestPrices()
  await fetchHub('kupus')
  await fetchProductHistory('jaja')
  assert.deepEqual(calls.map((call) => call.url), ['/data/latest.json?v=v123', '/data/hubs/kupus.json?v=v123', '/data/products/jaja.json?v=v123'])
  assert.equal(calls[0].cache, undefined, 'the normal fetch uses the cache: the versioned URL is never stale')
})

test('a latest.json without "hubs" is fetched once more past the HTTP cache', async () => {
  const calls = mockFetch([payload(), payload({ hubs: [{ slug: 'kupus' }] })])
  const data = await fetchLatestPrices()
  assert.equal(calls.length, 2)
  assert.equal(calls[1].cache, 'reload')
  assert.deepEqual(data.hubs, [{ slug: 'kupus' }])
})

test('a copy of another version is fetched once more past the cache - and never more than once', async () => {
  const calls = mockFetch([payload({ version: 'old', hubs: [] }), payload({ version: 'old', hubs: [] })])
  await fetchLatestPrices()
  assert.equal(calls.length, 2)
  const reloaded = mockFetch([payload({ hubs: [] })])
  await fetchLatestPrices({ reload: true })
  assert.equal(reloaded.length, 1)
  assert.equal(reloaded[0].cache, 'reload')
})
