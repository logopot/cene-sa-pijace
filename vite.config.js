import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

// The app's stylesheet (bootstrap + global CSS) is a render-blocking <link> by
// default, which holds back first paint even though the pre-rendered snapshot
// (see index.html's #snapshot) carries its own inline styles. Loading it as
// print-media-then-all keeps it off the critical path; React only renders
// after the JS bundle arrives, by which point the (far smaller) CSS is in.
function nonBlockingCss() {
  return {
    name: 'non-blocking-css',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(/<link rel="stylesheet"([^>]*?)href="([^"]+\.css)"([^>]*)>/g, (_, before, href, after) => {
        const tag = `<link rel="stylesheet"${before}href="${href}"${after}`
        return `${tag} media="print" onload="this.media='all'">\n    <noscript>${tag}></noscript>`
      })
    },
  }
}

// The version of the data files of this build (public/data/meta.json, written by
// scripts/generate-data.mjs before the build): baked into the code and into the preload tag
// of index.html, so both ask for the same, versioned URL of latest.json.
let DATA_VERSION = ''
try {
  DATA_VERSION = JSON.parse(readFileSync(new URL('./public/data/meta.json', import.meta.url), 'utf8')).version ?? ''
} catch {
  // no data generated (a bare dev server): unversioned URLs
}

function dataVersionInHtml() {
  return {
    name: 'data-version-in-html',
    transformIndexHtml: (html) => html.replaceAll('__DATA_VERSION__', DATA_VERSION),
  }
}

// https://vite.dev/config/
// Changes on every build; appended to the translation files' URL (src/i18n.js).
const BUILD_VERSION = Date.now().toString(36)

export default defineConfig({
  define: { __BUILD_VERSION__: JSON.stringify(BUILD_VERSION), __DATA_VERSION__: JSON.stringify(DATA_VERSION) },
  plugins: [react(), nonBlockingCss(), dataVersionInHtml()],
})
