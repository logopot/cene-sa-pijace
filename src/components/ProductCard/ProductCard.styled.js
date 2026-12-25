import styled, { css } from "styled-components";
import { Link } from "react-router-dom";
import { Card } from "react-bootstrap";
import { AppIconWrapper } from "../../styles/Card.styled.js";

// The card is four rows - header, price, list, footer - that it shares with the cards beside
// it (subgrid): each row is as tall as the tallest card needs, so the same part of every card in
// a row sits at the same height with no space reserved. The parent (a grid, see ProductGrid and
// WeeklyTrends) has no row gap; the space between cards is the bottom margin of the link.
export const CARD_ROWS = 4;

// For the parent grid's direct child and every wrapper down to the card body.
export const cardSubgrid = css`
  display: grid;
  grid-row: span ${CARD_ROWS};
  grid-template-rows: subgrid;
  row-gap: 0;
`;

export const StyledCard = styled(Card)`
  ${cardSubgrid}
  position: relative;
  z-index: 1;
  border: none;
  border-radius: ${({ theme }) => theme.radius.xl};
  background-color: ${({ theme }) => theme.colors.surface};
  cursor: pointer;
  box-shadow: ${({ theme }) => theme.shadow.sm};
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;

  .card-body {
    ${cardSubgrid}
    padding: ${({ theme }) => theme.spacing.lg};
    min-width: 0;
  }

  /* Without position+z-index a hovered card is still a static-flow sibling,
     so its enlarged shadow paints *underneath* the next card in DOM order
     (grid row-wrap or the WeeklyTrends carousel) and reads as clipped at
     that shared edge, even though nothing is actually overflow:hidden. */
  &:hover {
    z-index: 10;
    transform: translateY(-2px);
    box-shadow: ${({ theme }) => theme.shadow.cardHover};
  }
`;

// Wraps StyledCard rather than replacing its tag via "as" - an <a> taking over
// the card's own rules previously collapsed it to content width. This wrapper only
// contributes the shared rows, the space under the card and link resets.
export const CardLink = styled(Link)`
  ${cardSubgrid}
  margin-bottom: ${({ theme }) => theme.spacing.md};
  color: inherit;
  text-decoration: none;
  border-radius: ${({ theme }) => theme.radius.xl};

  &:hover,
  &:focus-visible {
    color: inherit;
    text-decoration: none;
  }

  &:hover ${StyledCard} {
    outline: 1px solid ${({ theme }) => theme.colors.primaryGreen};
    outline-offset: -1px;
  }

  &:focus-visible {
    outline: none;
  }

  &:focus-visible ${StyledCard} {
    box-shadow: ${({ theme }) => theme.shadow.cardHover};
    outline: 3px solid ${({ theme }) => theme.colors.primaryGreen};
    outline-offset: 2px;
  }
`;

// Icon on the left, name and - right under it - the place on the right; all top-aligned.
// Long names and places wrap, nothing is cut.
export const CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing.md};
  min-width: 0;
`;

export const IconCircle = styled(AppIconWrapper)`
  flex-shrink: 0;
  background-color: ${({ theme }) => theme.colors.iconBg};
  color: ${({ theme }) => theme.colors.primaryGreen};
`;

export const TitleBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xxs};
  min-width: 0;
  text-align: left;
`;

export const ProductTitle = styled(Card.Title)`
  overflow-wrap: anywhere;
  font-size: 1.15rem;
  line-height: 1.25;
  font-weight: ${({ theme }) => theme.font.weight.medium};
  letter-spacing: -0.01em;
  color: ${({ theme }) => theme.colors.titleDark};
  margin: 0;
  min-width: 0;
`;

export const MarketSubtitle = styled(Card.Subtitle)`
  overflow-wrap: anywhere;
  font-size: 0.875rem;
  line-height: 1.3;
  font-weight: ${({ theme }) => theme.font.weight.regular};
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0;
  text-align: left;
`;

// 16px under the header: the caption row is 24px (room for the trend tag when it moves up) with
// the caption at its bottom, so with 8px above it the caption sits 16px below the header.
export const PriceBlock = styled.div`
  display: grid;
  grid-template-rows: 1.5rem 2.1rem;
  margin-top: ${({ theme }) => theme.spacing.xs};
  min-width: 0;
  /* The size of the price follows the width of the card. (Not on the card itself: containment
     would stop it from sharing its rows with the cards beside it.) */
  container-type: inline-size;
`;

// Grey like the names in the list, so the price is the only strongly emphasised thing; 2px above the price.
export const PriceLabel = styled.div`
  align-self: end;
  padding-bottom: 2px;
  font-size: 0.8125rem;
  line-height: 1rem;
  font-weight: ${({ theme }) => theme.font.weight.regular};
  color: ${({ theme }) => theme.colors.textMuted};
`;

// Price on the left, trend tag at the right edge. When both do not fit on one line the tag wraps
// UPWARDS (wrap-reverse) into the caption row, at the right edge - never below the price, so the
// height of the block never changes. The price itself never wraps.
export const PriceRow = styled.div`
  display: flex;
  flex-wrap: wrap-reverse;
  align-content: flex-start;
  align-items: center;
  justify-content: space-between;
  column-gap: ${({ theme }) => theme.spacing.xs};
  height: 2.1rem;
  min-width: 0;
`;

// A big bold number with the unit small beside it on the same baseline.
export const PriceValue = styled.div`
  display: flex;
  align-items: baseline;
  gap: 0.3rem;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  line-height: 2.1rem;
`;

export const PriceAmount = styled.span`
  font-size: 1.75rem;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  color: ${({ theme }) => theme.colors.titleDark};
  letter-spacing: -0.02em;

  @container (max-width: 330px) {
    font-size: 1.5rem;
  }

  @container (max-width: 270px) {
    font-size: 1.25rem;
  }
`;

export const PriceUnit = styled.span`
  font-size: 0.875rem;
  font-weight: ${({ theme }) => theme.font.weight.medium};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

// The "Last price: 24.09." of a stale card: in the place of the price, quieter.
export const StalePrice = styled.div`
  grid-row: 2;
  font-size: 1rem;
  line-height: 2.1rem;
  font-weight: ${({ theme }) => theme.font.weight.medium};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const TREND_VARIANTS = {
  rast: {
    bg: ({ theme }) => theme.colors.dangerTintSoft,
    fg: ({ theme }) => theme.colors.danger,
  },
  pad: {
    bg: ({ theme }) => theme.colors.primaryTintSoft,
    fg: ({ theme }) => theme.colors.primaryGreen,
  },
  "bez promene": {
    bg: ({ theme }) => theme.colors.neutralTintSoft,
    fg: ({ theme }) => theme.colors.textSecondary,
  },
};

export const TrendIndicator = styled.span`
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  margin-left: auto;
  white-space: nowrap;
  gap: 0.2rem;
  font-size: 0.8125rem;
  height: 1.5rem;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  border-radius: ${({ theme }) => theme.radius.lg};
  padding: 0 0.4rem;
  background-color: ${(props) => TREND_VARIANTS[props.$trend].bg(props)};
  color: ${(props) => TREND_VARIANTS[props.$trend].fg(props)};

  svg {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }
`;

// Name in grey on the left, value on the right; no boxes. 16px under the price.
export const FactList = styled.dl`
  display: flex;
  flex-direction: column;
  align-self: start;
  gap: ${({ theme }) => theme.spacing.xs};
  margin: ${({ theme }) => theme.spacing.md} 0 0;
  min-width: 0;
`;

export const FactRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.sm};
  font-size: 0.875rem;
  line-height: 1.3;
`;

export const FactName = styled.dt`
  flex-shrink: 0;
  margin: 0;
  font-weight: ${({ theme }) => theme.font.weight.regular};
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const FactValue = styled.dd`
  margin: 0;
  min-width: 0;
  text-align: right;
  font-weight: ${({ theme }) => theme.font.weight.medium};
  color: ${({ theme }) => theme.colors.textDark};
  overflow-wrap: anywhere;
`;

// The line and the whole source, at the bottom edge of the card; at least 16px under the list.
export const CardFooter = styled.div`
  margin-top: ${({ theme }) => theme.spacing.md};
  padding-top: ${({ theme }) => theme.spacing.sm};
  border-top: 1px solid ${({ theme }) => theme.colors.borderLight};
`;

export const SourceTag = styled.span`
  display: block;
  font-size: 0.8125rem;
  line-height: 1.3;
  font-weight: ${({ theme }) => theme.font.weight.regular};
  color: ${({ theme }) => theme.colors.textMuted};
  overflow-wrap: anywhere;
`;
