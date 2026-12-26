import styled from 'styled-components'
import { Link } from 'react-router-dom'

export const Wrap = styled.span`
  position: relative;
  display: inline-flex;
  vertical-align: middle;
`

// The visible mark is small; the button around it is a 40 x 40 px touch target.
export const Trigger = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  margin: -10px -8px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;

  span {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border: 1px solid ${({ theme }) => theme.colors.textSecondary};
    border-radius: ${({ theme }) => theme.radius.pill};
    color: ${({ theme }) => theme.colors.textSecondary};
    font-size: ${({ theme }) => theme.font.size.xs};
    font-weight: ${({ theme }) => theme.font.weight.bold};
    line-height: 1;
  }

  &:hover span,
  &:focus-visible span,
  &[aria-expanded='true'] span {
    background: ${({ theme }) => theme.colors.primaryGreen};
    border-color: ${({ theme }) => theme.colors.primaryGreen};
    color: ${({ theme }) => theme.colors.surface};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.primaryGreen};
    outline-offset: -4px;
    border-radius: ${({ theme }) => theme.radius.pill};
  }
`

export const Note = styled.span`
  position: absolute;
  top: 100%;
  ${({ $align }) => ($align === 'right' ? 'right: -8px;' : 'left: -8px;')}
  z-index: 20;
  display: block;
  width: min(280px, calc(100vw - 32px));
  margin-top: ${({ theme }) => theme.spacing.xs};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: ${({ theme }) => theme.shadow.tooltip};
  color: ${({ theme }) => theme.colors.textDark};
  font-size: ${({ theme }) => theme.font.size.sm};
  font-weight: ${({ theme }) => theme.font.weight.regular};
  line-height: 1.4;
  text-align: left;
  white-space: normal;
`

export const NoteText = styled.span`
  display: block;
`

export const NoteLink = styled(Link)`
  display: inline-block;
  margin-top: ${({ theme }) => theme.spacing.xs};
  font-weight: ${({ theme }) => theme.font.weight.semibold};
  color: ${({ theme }) => theme.colors.primaryGreen};

  &:hover,
  &:focus-visible {
    color: ${({ theme }) => theme.colors.primaryHover};
  }
`
