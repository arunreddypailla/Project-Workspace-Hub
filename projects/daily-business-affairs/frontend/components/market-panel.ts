import type {
  MarketIndex,
  MarketSnapshot,
  StockPeriod,
  StockQuote,
} from "../types/news.js";
import { escapeHtml, formatNumber } from "../utils/html.js";

export const renderSparkline = (
  index: MarketIndex,
  points = index.points,
): string => {
  if (points.length < 2) return "";
  const width = 132;
  const height = 38;
  const padding = 3;
  const minimum = Math.min(...points);
  const maximum = Math.max(...points);
  const range = maximum - minimum || 1;
  const chartPoints = points
    .map((value, pointIndex) => {
      const x =
        padding + (pointIndex / (points.length - 1)) * (width - padding * 2);
      const y =
        height - padding - ((value - minimum) / range) * (height - padding * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const direction = index.changePercent >= 0 ? "up" : "down";
  return `<svg class="market-chart ${direction}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(index.name)} recent price graph"><polyline points="${chartPoints}" /></svg>`;
};

const renderIndex = (index: MarketIndex): string => `
  <div class="market-index ${index.changePercent >= 0 ? "up" : "down"}">
    <div class="market-index-heading">
      <strong>${escapeHtml(index.name)}</strong>
      <span>${index.changePercent >= 0 ? "+" : ""}${index.changePercent.toFixed(2)}%</span>
    </div>
    <div class="market-index-data">
      <strong>${formatNumber(index.value)}</strong>
      ${renderSparkline(index)}
    </div>
  </div>`;

export const renderMarketSnapshot = (market: MarketSnapshot | null): string =>
  market
    ? `<section class="market-strip" aria-label="Current market prices">
        <div class="market-strip-heading"><span>Market pulse</span><time datetime="${new Date(market.updatedAt).toISOString()}">Live</time></div>
        <div class="market-indexes">${renderIndex(market.bse)}${renderIndex(market.nse)}</div>
      </section>`
    : `<section class="market-strip market-unavailable" aria-label="Market prices unavailable">Market prices unavailable</section>`;

const renderStockPanel = (stock: StockQuote, index: number): string => `
  <section class="market-strip story-stock" aria-label="Stock mentioned in this news">
    <div class="market-strip-heading"><span>${escapeHtml(stock.name)} <small>${escapeHtml(stock.symbol)}</small></span><label>History <select class="stock-period" data-stock-index="${index}" aria-label="Select stock history period"><option>1M</option><option>1Y</option><option>5Y</option><option selected>MAX</option></select></label></div>
    <div class="market-indexes"><div class="market-index ${stock.changePercent >= 0 ? "up" : "down"}">
      <div class="market-index-heading"><strong>Current value</strong><span>${stock.changePercent >= 0 ? "+" : ""}${stock.changePercent.toFixed(2)}%</span></div>
      <div class="market-index-data stock-values"><strong>${formatNumber(stock.value)}</strong><strong class="expected-value" title="Estimate based on the recent average daily movement">Expected EOD ${formatNumber(stock.expectedValue)}</strong>${stock.geopoliticsImpact ? `<span class="geo-impact" title="Geopolitical factor: ${stock.geopoliticsImpact}">🌍 ${stock.geopoliticsImpact}</span>` : ""}<span class="stock-history-chart">${renderSparkline(
        stock,
        stock.history.MAX.map((point) => point.value),
      )}</span></div>
    </div></div>
  </section>`;

export const renderStockQuotes = (stocks: StockQuote[]): string =>
  stocks.length ? stocks.map(renderStockPanel).join("") : "";

export const renderStockQuote = (stock: StockQuote | null): string =>
  stock ? renderStockPanel(stock, 0) : "";

export const getHistoryPoints = (
  stock: StockQuote,
  period: StockPeriod,
): number[] => stock.history[period].map((point) => point.value);
