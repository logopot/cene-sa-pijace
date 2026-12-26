import styled from 'styled-components'
import { AppIconWrapper } from '../../styles/Card.styled.js'
import TextLink from '../TextLink/TextLink.jsx'

export const Section = styled.section`
  background-color: ${({ theme }) => theme.colors.borderLight};
  padding: 2.5rem 0;
  margin-top: 1rem;
`

export const Heading = styled.h2`
  font-size: 1.25rem;
  line-height: 1.3;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.primaryGreen};
  text-align: center;
  margin-bottom: 2rem;

  @media (min-width: 768px) {
    font-size: 1.375rem;
  }
`

// Four tiles: 4 columns on a desktop, 2x2 on a tablet, 1 on a phone. Each tile spans the same three rows
// of this grid (icon, title, text with its link) through a subgrid, so icons, titles, texts and links of
// neighbouring tiles line up even when a title or a text wraps to two lines.
export const Steps = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  column-gap: ${({ theme }) => theme.spacing.lg};
  row-gap: 0;
  margin-bottom: -${({ theme }) => theme.spacing.lg};

  @media (min-width: 768px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (min-width: 992px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-bottom: 0;
  }
`

export const StepCard = styled.div`
  display: grid;
  grid-row: span 3;
  grid-template-rows: subgrid;
  row-gap: 0;
  justify-items: center;
  align-content: start;
  text-align: center;
  padding: 0 0.5rem ${({ theme }) => theme.spacing.lg};

  @media (min-width: 992px) {
    padding-bottom: 0;
  }
`

export const StepIcon = styled(AppIconWrapper)`
  margin: 0 auto ${({ theme }) => theme.spacing.sm};
  background-color: ${({ theme }) => theme.colors.iconBg};
  color: ${({ theme }) => theme.colors.primaryGreen};
`

export const StepTitle = styled.h3`
  font-size: 1rem;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  color: ${({ theme }) => theme.colors.textDark};
  margin-bottom: 0.4rem;
`

// The text and, in the fourth tile, the link right under it.
export const StepBody = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
`

export const StepDescription = styled.p`
  font-size: 0.85rem;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0;
`

// "Pročitaj više" under the text of the fourth tile: the shared text link, with a larger tap area.
export const StepLink = styled(TextLink)`
  position: relative;
  margin-top: ${({ theme }) => theme.spacing.sm};

  &::after {
    content: '';
    position: absolute;
    inset: -14px -10px;
  }
`
