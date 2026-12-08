export interface FeedConfig {
  name: string;
  url: string;
}

export interface MarketIndex {
  name: string;
  value: number;
  changePercent: number;
  points: number[];
}

export interface StockQuote extends MarketIndex {
  symbol: string;
  expectedValue: number;
  confidenceLow: number;
  confidenceHigh: number;
  history: Record<StockPeriod, MarketPoint[]>;
}

export type StockPeriod = "1M" | "1Y" | "5Y" | "MAX";

export interface MarketPoint {
  timestamp: number;
  value: number;
}

export interface MarketSnapshot {
  updatedAt: number;
  bse: MarketIndex;
  nse: MarketIndex;
}

export interface Story {
  date: string;
  publishedAt: number;
  badge: string;
  title: string;
  summary: string;
  details: string;
  tags: string[];
  value: string;
  sector: string;
  source: string;
  link: string;
  verification: "Cross-source" | "Single-source";
  market: MarketSnapshot | null;
  stock: StockQuote | null;
  stocks: StockQuote[];
}

export interface NewsPage {
  stories: Story[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
