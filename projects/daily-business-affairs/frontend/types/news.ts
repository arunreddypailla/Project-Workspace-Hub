export interface MarketIndex {
  name: string;
  value: number;
  changePercent: number;
  points: number[];
}

export interface StockQuote extends MarketIndex {
  symbol: string;
  expectedValue: number;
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
  badge: string;
  title: string;
  summary: string;
  details: string;
  tags: string[];
  sector: string;
  source: string;
  link: string;
  verification: "Cross-source" | "Single-source";
  market: MarketSnapshot | null;
  stock: StockQuote | null;
  stocks: StockQuote[];
}

export interface FeedError {
  error?: string;
}

export interface NewsPage {
  stories: Story[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
