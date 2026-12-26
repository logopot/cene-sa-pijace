// The robots tags the edge middleware wrote into the HTML (functions/_middleware.js) describe the page that was
// loaded from the server. They are remembered here, at load, before React renders anything, and this module is
// the ONLY code that ever removes them. The tags a page puts in <head> itself (components/SEO) belong to React,
// which removes them when the page goes away - nothing here can reach them, because they did not exist yet.

// doc: the document (null where there is none: the build-time prerender); pathname: the path that was loaded.
export function captureServerRobots(doc, pathname) {
  const tags = doc ? Array.from(doc.querySelectorAll('meta[name="robots"]')) : []
  return {
    loadedPath: pathname ?? null,
    drop() {
      tags.forEach((tag) => tag.remove())
    },
  }
}

const server = captureServerRobots(
  typeof document === 'undefined' ? null : document,
  typeof window === 'undefined' ? null : window.location.pathname,
)

export const loadedPath = server.loadedPath
export const dropServerRobots = () => server.drop()
