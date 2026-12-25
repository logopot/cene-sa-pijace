import styled from 'styled-components'
import { Link } from 'react-router-dom'

export const Wrap = styled.section`
  margin: 2.5rem 0;
`

export const Heading = styled.h2`
  font-size: 1.4rem;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  margin: 0 0 0.25rem;
  color: ${({ theme }) => theme.colors.textDark};
`

export const Subtitle = styled.p`
  margin: 0 0 1rem;
  color: ${({ theme }) => theme.colors.textMuted};
`

export const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
`

export const HubLink = styled(Link)`
  display: inline-block;
  padding: 0.4rem 0.9rem;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.primaryGreen};
  text-decoration: none;

  &:hover,
  &:focus-visible {
    color: ${({ theme }) => theme.colors.primaryHover};
    border-color: ${({ theme }) => theme.colors.primaryGreen};
    text-decoration: none;
  }
`
