import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

// Reads what `npm run generate:seo-map` wrote; skipped on a checkout that has not generated it.
const manifestUrl = new URL('../functions/lib/seo-manifest.mjs', import.meta.url)
const sitemapUrl = new URL('../public/sitemap.xml', import.meta.url)
const ready = existsSync(manifestUrl) && existsSync(sitemapUrl)
const { SEO_MANIFEST } = ready ? await import(manifestUrl.href) : { SEO_MANIFEST: {} }
const sitemap = ready ? readFileSync(sitemapUrl, 'utf8') : ''
const inSitemap = (path) => sitemap.includes(`<loc>https://cenesapijace.org${path}</loc>`)
const options = { skip: !ready }

test('/price and /price/<slug>: noindex, follow, no hreflang, not in the sitemap', options, () => {
  const paths = Object.keys(SEO_MANIFEST).filter((path) => path === '/price' || path.startsWith('/price/'))
  assert.ok(paths.length > 50)
  for (const path of paths) {
    const entry = SEO_MANIFEST[path]
    assert.equal(entry.noindex, 1, path)
    assert.equal(entry.follow, 1, path)
    assert.equal(entry.alt, undefined, `${path} has no hreflang`)
    assert.equal(inSitemap(path), false, path)
  }
})

test('/cena and /cena/<slug>: indexable, no hreflang, in the sitemap', options, () => {
  const paths = Object.keys(SEO_MANIFEST).filter((path) => path === '/cena' || path.startsWith('/cena/'))
  assert.ok(paths.length > 50)
  for (const path of paths) {
    const entry = SEO_MANIFEST[path]
    assert.equal(entry.noindex, undefined, path)
    assert.equal(entry.alt, undefined, `${path} has no hreflang`)
    assert.equal(inSitemap(path), true, path)
  }
})

test('the old English pages (/city/*) are unchanged: indexable, in the sitemap, paired with /grad', options, () => {
  const city = Object.keys(SEO_MANIFEST).filter((path) => path.startsWith('/city/'))
  assert.ok(city.length > 100)
  assert.ok(city.every((path) => !SEO_MANIFEST[path].follow))
  assert.ok(city.some((path) => SEO_MANIFEST[path].alt && inSitemap(path)))
})

test('robots.txt does not block /price (Google has to see the noindex)', () => {
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8')
  assert.doesNotMatch(robots, /Disallow:\s*\/price/)
})
