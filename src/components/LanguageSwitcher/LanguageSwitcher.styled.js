import styled from "styled-components";

export const TextSwitcher = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0;
`;

export const LangTextButton = styled.button`
  background: none;
  border: none;
  /* A touch target of at least 40 x 40 px; the inactive language is readable on the green
     header (contrast 5.1:1 against 1.8:1 before), the active one is white, bold, underlined. */
  min-width: 40px;
  min-height: 40px;
  padding: 0 ${({ theme }) => theme.spacing.xs};
  cursor: pointer;
  font-size: ${({ theme }) => theme.font.size.sm};
  font-weight: ${({ $isActive, theme }) => ($isActive ? theme.font.weight.bold : theme.font.weight.semibold)};
  text-transform: lowercase;
  text-decoration: ${({ $isActive }) => ($isActive ? 'underline' : 'none')};
  text-underline-offset: 4px;
  color: ${({ $isActive, theme }) => ($isActive ? theme.colors.surface : theme.colors.primaryTint)};
  transition: color 0.2s ease;

  &:hover,
  &:focus-visible {
    color: ${({ theme }) => theme.colors.surface};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.surface};
    outline-offset: -2px;
  }
`;

export const Separator = styled.span`
  color: ${({ theme }) => theme.colors.glassBorder};
  font-size: ${({ theme }) => theme.font.size.sm};
  line-height: 1;
  user-select: none;
`;
