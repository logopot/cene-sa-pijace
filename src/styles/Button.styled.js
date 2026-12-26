import styled from 'styled-components'
import { Link } from 'react-router-dom'

// The one look of a green link-button: "Sve cene po proizvodu" (home) and "Cena ... u svim gradovima"
// (product page). Callers only add their own margins.
export const LinkButton = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 ${({ theme }) => theme.spacing.lg};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.colors.primaryGreen};
  color: ${({ theme }) => theme.colors.surface};
  font-weight: ${({ theme }) => theme.font.weight.bold};
  text-decoration: none;
  transition: background-color 0.15s ease;

  &:hover,
  &:focus-visible {
    background: ${({ theme }) => theme.colors.primaryHover};
    color: ${({ theme }) => theme.colors.surface};
    text-decoration: none;
  }

  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.primaryGreen};
    outline-offset: 2px;
  }
`
