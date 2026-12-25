import styled from 'styled-components'

export const Section = styled.section`
  padding: 2.5rem 0;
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
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 1.5rem;
`
