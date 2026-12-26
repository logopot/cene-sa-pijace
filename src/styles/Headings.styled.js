import styled from 'styled-components'

// The one look of headings on every inner page (the homepage's section headings are the
// model): H2 green 20px on a phone, 22px from 768px; H1 dark, one size for all pages.
// Pages re-export these under their own names instead of declaring their own sizes.
export const PageHeading = styled.h1`
  font-size: 1.375rem;
  line-height: 1.25;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  margin: 0;
  color: ${({ theme }) => theme.colors.textDark};

  @media (min-width: 768px) {
    font-size: 1.6rem;
  }
`

export const SectionHeading = styled.h2`
  font-size: 1.25rem;
  line-height: 1.3;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  color: ${({ theme }) => theme.colors.primaryGreen};
  margin: 0 0 ${({ theme }) => theme.spacing.md};

  @media (min-width: 768px) {
    font-size: 1.375rem;
  }
`
