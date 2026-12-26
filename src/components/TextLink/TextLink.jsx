import { RouteTextLink, AnchorTextLink } from './TextLink.styled.js'

// A plain text link: `to` for a page of the site (router), `href` for anything else.
function TextLink({ to, href, ...props }) {
  if (to !== undefined) return <RouteTextLink to={to} {...props} />
  return <AnchorTextLink href={href} {...props} />
}

export default TextLink
