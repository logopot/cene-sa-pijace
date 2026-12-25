import styled from 'styled-components'
import { Link } from 'react-router-dom'

export const Wrap = styled.section`
  margin: 2.5rem 0;
`

export const Heading = styled.h2`
  font-size: 1.25rem;
  line-height: 1.3;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.primaryGreen};
  margin: 0 0 0.25rem;

  @media (min-width: 768px) {
    font-size: 1.375rem;
  }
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

export const AllButton = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  margin-top: 1rem;
  padding: 0.6rem 1.4rem;
  border-radius: ${({ theme }) => theme.radius.lg};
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
