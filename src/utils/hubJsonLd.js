// The only structured data of the "price of a product in all of Serbia" pages: a
// BreadcrumbList. No Product or Offer markup - the site sells nothing. The build
// (HTML snapshot) and the page (SEO component) build it with this one function from
// the same labels and URLs, so the copy in the served HTML and the one the app sets
// after hydration are identical.
// items: [{ label, url }] from the first level (the homepage) to the page itself.
export function buildBreadcrumbJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.label,
      item: item.url,
    })),
  }
}
