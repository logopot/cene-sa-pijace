import styled from 'styled-components'
import { PageHeading, SectionHeading } from '../../styles/Headings.styled.js'
import { AppIconWrapper } from '../../styles/Card.styled.js'
import { Link } from 'react-router-dom'

export const Title = PageHeading

export const Meta = styled.p`
  margin: 0 0 0.5rem;
  color: ${({ theme }) => theme.colors.textMuted};
`

export const Section = styled.section`
  margin: 1.75rem 0;
`

export const SectionTitle = SectionHeading

export const Lead = styled.p`
  margin: 0 0 0.75rem;
  color: ${({ theme }) => theme.colors.textDark};
`

export const KindList = styled.ul`
  margin: 0 0 1rem;
  padding-left: 1.2rem;
  color: ${({ theme }) => theme.colors.textDark};
`

export const TableWrap = styled.div`
  overflow-x: auto;
  border: 1px solid ${({ theme }) => theme.colors.borderLight};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.colors.surface};
`

export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.font.size.body};

  th,
  td {
    padding: 0.55rem 0.75rem;
    text-align: left;
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderLight};
  }

  td[data-col='price'],
  td[data-col='min'],
  td[data-col='max'],
  td[data-col='date'] {
    white-space: nowrap;
  }

  th {
    color: ${({ theme }) => theme.colors.textMuted};
    font-weight: ${({ theme }) => theme.font.weight.bold};
  }

  tbody tr:last-child td {
    border-bottom: 0;
  }

  /* A phone: the same table, each row a compact block - the market and the typical price
     on the first line, the city under the market, the rest in small print. */
  @media (max-width: 600px) {
    display: block;

    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }

    tbody {
      display: block;
    }

    tbody tr {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.1rem 0.75rem;
      padding: 0.65rem 0.75rem;
      border-bottom: 1px solid ${({ theme }) => theme.colors.borderLight};
    }

    tbody tr:last-child {
      border-bottom: 0;
    }

    td {
      display: block;
      padding: 0;
      border: 0;
      white-space: normal;
      order: 4;
      font-size: ${({ theme }) => theme.font.size.sm};
      color: ${({ theme }) => theme.colors.textMuted};
    }

    td::before {
      content: attr(data-label) ': ';
    }

    td:empty {
      display: none;
    }

    td[data-dup] {
      display: none;
    }

    td[data-col='place']::before,
    td[data-col='city']::before,
    td[data-col='price']::before {
      content: none;
    }

    /* The city first (bold, green), the market's name under it; the one link of the row
       covers the whole block. */
    td[data-col='city'] {
      order: 1;
      flex: 1 1 0;
      min-width: 0;
      font-size: ${({ theme }) => theme.font.size.md};
      font-weight: ${({ theme }) => theme.font.weight.bold};
      color: ${({ theme }) => theme.colors.primaryGreen};
      overflow-wrap: anywhere;
    }

    td[data-col='place'] {
      order: 3;
      flex: 1 0 100%;
      font-size: ${({ theme }) => theme.font.size.body};
      color: ${({ theme }) => theme.colors.textDark};
      overflow-wrap: anywhere;

      a {
        color: inherit;

        &::after {
          content: '';
          position: absolute;
          inset: 0;
        }
      }
    }

    td[data-col='price'] {
      order: 2;
      flex: 0 0 auto;
      font-size: ${({ theme }) => theme.font.size.lg};
      font-weight: ${({ theme }) => theme.font.weight.bold};
      color: ${({ theme }) => theme.colors.textDark};
    }

  }
`

// A row whose price is old (or that is not in the median): shown, but quieter.
export const Row = styled.tr`
  color: ${({ theme }) => theme.colors.textDark};
  opacity: ${({ $stale }) => ($stale ? 0.6 : 1)};
  ${({ $hidden }) => ($hidden ? 'display: none !important;' : '')}
`

export const Figure = styled.span`
  white-space: nowrap;
  font-weight: ${({ $bold, theme }) => ($bold ? theme.font.weight.bold : 'inherit')};
`

// The unit written next to a figure: smaller, in the same line.
export const Unit = styled.span`
  margin-left: 0.25rem;
  font-size: ${({ theme }) => theme.font.size.xs};
  font-weight: normal;
  color: ${({ theme }) => theme.colors.textMuted};
  white-space: nowrap;
`

// The small table of medians at the top of a page with several weight classes.
export const MedianWrap = styled.div`
  margin: 0 0 0.75rem;
  border: 1px solid ${({ theme }) => theme.colors.borderLight};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.colors.surface};
  max-width: 36rem;
`

export const MedianTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.font.size.body};

  th,
  td {
    padding: 0.5rem 0.65rem;
    text-align: left;
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderLight};
  }

  thead th {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  tbody th {
    font-weight: ${({ theme }) => theme.font.weight.bold};
  }

  td {
    font-weight: ${({ theme }) => theme.font.weight.bold};
  }

  tbody tr:last-child th,
  tbody tr:last-child td {
    border-bottom: 0;
  }
`

export const PlaceLink = styled(Link)`
  color: ${({ theme }) => theme.colors.primaryGreen};
  text-decoration: none;

  &:hover,
  &:focus-visible {
    color: ${({ theme }) => theme.colors.primaryHover};
    text-decoration: underline;
  }
`

export const Fine = styled.p`
  margin: 1rem 0 0;
  font-size: ${({ theme }) => theme.font.size.body};
  color: ${({ theme }) => theme.colors.textMuted};
`

export const ChartNote = styled(Fine)`
  margin: 0.5rem 0 0;
`

export const Status = styled.div`
  min-height: 30vh;
`

// The buttons at the top that lead to a section.
export const SectionNav = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.xs};
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
`

export const SectionNavLink = styled.a`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 ${({ theme }) => theme.spacing.md};
  border: 1px solid ${({ theme }) => theme.colors.primaryGreen};
  border-radius: ${({ theme }) => theme.radius.pill};
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.primaryGreen};
  font-weight: ${({ theme }) => theme.font.weight.semibold};
  text-decoration: none;

  &:hover,
  &:focus-visible {
    background: ${({ theme }) => theme.colors.iconBg};
    color: ${({ theme }) => theme.colors.primaryHover};
    text-decoration: none;
  }
`

// A section's anchor target: the page's own header does not cover its heading.
export const AnchorSection = styled(Section)`
  scroll-margin-top: ${({ theme }) => theme.spacing.lg};
`

export const ToggleRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.xs};
  margin-top: ${({ theme }) => theme.spacing.sm};
`

export const ToggleButton = styled.button`
  min-height: 44px;
  padding: 0 ${({ theme }) => theme.spacing.md};
  border: 1px solid ${({ theme }) => theme.colors.primaryGreen};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.primaryGreen};
  font-weight: ${({ theme }) => theme.font.weight.semibold};

  &:hover,
  &:focus-visible {
    background: ${({ theme }) => theme.colors.iconBg};
    color: ${({ theme }) => theme.colors.primaryHover};
  }
`

// Icon + H1 of the page, as on the product page.
export const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
`

export const IconWrap = styled(AppIconWrapper)`
  background-color: ${({ theme }) => theme.colors.iconBg};
  color: ${({ theme }) => theme.colors.primaryGreen};
`

// "Najčešća cena ?  Raspon ?  Medijana ?": the three terms with their notes.
export const TermLegend = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.lg};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  padding: 0;
  list-style: none;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: ${({ theme }) => theme.font.size.sm};
`

export const TermItem = styled.li`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xxs};
`
