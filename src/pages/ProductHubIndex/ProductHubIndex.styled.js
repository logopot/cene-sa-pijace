import styled from 'styled-components'
import { Link } from 'react-router-dom'

export const Title = styled.h1`
  font-size: 1.6rem;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  margin: 0 0 0.5rem;
  color: ${({ theme }) => theme.colors.textDark};
`

export const Intro = styled.p`
  margin: 0 0 1.5rem;
  color: ${({ theme }) => theme.colors.textMuted};
`

export const Group = styled.section`
  margin: 1.5rem 0;
`

export const GroupTitle = styled.h2`
  font-size: 1.2rem;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  margin: 0 0 0.75rem;
  color: ${({ theme }) => theme.colors.textDark};
`

export const LinkList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
`

export const ProductLink = styled(Link)`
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
