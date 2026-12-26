import styled, { css } from 'styled-components'
import { Link } from 'react-router-dom'

// The one look of a plain text link on the site (taken from the footer): grey text, 14px, weight 500,
// a thin underline that turns green together with the text on hover and keyboard focus.
const textLinkStyles = css`
  font-family: ${({ theme }) => theme.font.body};
  font-size: 0.875rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textSecondary};
  text-decoration: none;
  border-bottom: 1px solid ${({ theme }) => `${theme.colors.textSecondary}40`};
  padding-bottom: 2px;
  cursor: pointer;
  transition: color 0.2s ease-in-out, border-color 0.2s ease-in-out;

  &:hover,
  &:focus-visible {
    color: ${({ theme }) => theme.colors.primaryGreen};
    border-color: ${({ theme }) => theme.colors.primaryGreen};
  }
`

export const RouteTextLink = styled(Link)`
  ${textLinkStyles}
`

export const AnchorTextLink = styled.a`
  ${textLinkStyles}
`
