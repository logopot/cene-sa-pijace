import styled from 'styled-components'

// A short visible explanation of a term under a page heading.
export const Note = styled.p`
  margin: 0.35rem 0 0;
  font-size: ${({ theme }) => theme.font.size.body};
  color: ${({ theme }) => theme.colors.textMuted};
`
