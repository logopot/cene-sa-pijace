import { useTranslation } from "react-i18next";
import { getCategoryIcon } from "../../utils/categoryIcons.js";
import { parseMesto } from "../../utils/market.js";
import { translateDataValue } from "../../utils/translateValue.js";
import { getTrendIcon } from "../../utils/trend.js";
import { getSourceLabel } from "../../utils/marketTime.js";
import { cardView } from "../../utils/cardView.js";
import { useFreshness } from "../../hooks/useFreshness.js";
import { weeklyDropDefault } from "../../constants/weeklyDropText.js";
import { buildProductRoute } from "../../utils/productId.js";
import {
  CardLink,
  StyledCard,
  CardHeader,
  IconCircle,
  TitleBlock,
  ProductTitle,
  MarketSubtitle,
  PriceBlock,
  PriceLabel,
  PriceRow,
  PriceValue,
  PriceAmount,
  PriceUnit,
  StalePrice,
  TrendIndicator,
  FactList,
  FactRow,
  FactName,
  FactValue,
  CardFooter,
  SourceTag,
} from "./ProductCard.styled.js";

const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);

// `change` (optional): the computed week-on-week change of this price (-0.06 = 6%
// cheaper), with `previousRow`, the record of the week before: given by the "biggest price
// drops" section, whose trend then shows that figure and whose list says what the price was.
// What the card says is decided in utils/cardView.js (shared with the HTML snapshot).
function ProductCard({ row, previousRow = null, selection, change }) {
  const { t, i18n } = useTranslation();
  // A record too old to be called a current price (data/freshness.js): the card
  // says "Last price: 24.09." instead, quietly, and shows no price caption or trend.
  const { isFresh } = useFreshness();
  const stale = !isFresh(row);

  const { grad, pijaca } = parseMesto(row.Mesto);
  const view = cardView({
    row,
    previousRow,
    change,
    stale,
    lang: i18n.language,
    tr: (key, vars) => t(key, { ...vars, defaultValue: weeklyDropDefault(i18n.language, key) }),
    dv: (field, value) => translateDataValue(t, field, value),
    capitalize,
    // JKP archive rows carry their own attributed Source; only STIPS rows need the marketInfo.json lookup.
    sourceLabel: row.Source || getSourceLabel(grad, pijaca),
  });

  const Icon = getCategoryIcon(row.Kategorija);
  const TrendIcon = getTrendIcon(view.trend.kind);
  const location = `${view.place.pijaca}, ${view.place.grad}`;

  return (
    <CardLink
      to={buildProductRoute(grad, pijaca, row, i18n.language)}
      state={{
        market: { grad, pijaca },
        returnTo: selection,
      }}
      aria-label={t("productCard.viewAnalytics", { product: view.name })}
    >
      <StyledCard>
        <div className="card-body">
          <CardHeader>
            <IconCircle>
              {/* eslint-disable-next-line react-hooks/static-components -- Icon is a stable module-level reference, not created during render */}
              <Icon />
            </IconCircle>
            <TitleBlock data-testid="product-title-container">
              <ProductTitle title={view.name}>{view.name}</ProductTitle>
              <MarketSubtitle title={location}>{location}</MarketSubtitle>
            </TitleBlock>
          </CardHeader>

          <PriceBlock>
            {view.price?.stale ? (
              <StalePrice>{view.price.text}</StalePrice>
            ) : (
              view.price && <PriceLabel>{view.price.label}</PriceLabel>
            )}
            {!view.price?.stale && (
              <PriceRow>
                {view.price && (
                  <PriceValue>
                    <PriceAmount>{view.price.amount}</PriceAmount>
                    <PriceUnit>{view.price.unit}</PriceUnit>
                  </PriceValue>
                )}
                {view.trend.kind && (
                  <TrendIndicator $trend={view.trend.kind} role="img" aria-label={view.trend.aria}>
                    {/* eslint-disable-next-line react-hooks/static-components -- TrendIcon is a stable module-level reference, not created during render */}
                    <TrendIcon aria-hidden="true" />
                    {view.trend.text}
                  </TrendIndicator>
                )}
              </PriceRow>
            )}
          </PriceBlock>

          <FactList>
            {view.facts.map(({ key, label, value }) => (
              <FactRow key={key}>
                <FactName>{label}</FactName>
                <FactValue>{value}</FactValue>
              </FactRow>
            ))}
          </FactList>

          <CardFooter>
            <SourceTag>{view.source}</SourceTag>
          </CardFooter>
        </div>
      </StyledCard>
    </CardLink>
  );
}

export default ProductCard;
