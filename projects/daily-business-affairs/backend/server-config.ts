import { fileURLToPath } from "node:url";
import type { FeedConfig } from "./server-types.js";

export const preferredPort = Number(process.env.PORT ?? 8070);
export const root = fileURLToPath(new URL("../frontend", import.meta.url));
export const openAiApiKey = process.env.OPENAI_API_KEY;
export const openAiModel = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
export const ollamaUrl = process.env.OLLAMA_URL ?? "http://127.0.0.1:11434";
export const ollamaModel = process.env.OLLAMA_MODEL ?? "llama3.2:3b";

export const contentTypes: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
};

export const newsFeeds: Record<string, FeedConfig[]> = {
  india: [
    {
      name: "Economic Times",
      url: "https://economictimes.indiatimes.com/rssfeedsdefault.cms",
    },
    {
      name: "Mint",
      url: "https://www.livemint.com/rss/markets",
    },
    {
      name: "Business Standard",
      url: "https://www.business-standard.com/rss/home_page_top_stories.rss",
    },
    {
      name: "Moneycontrol",
      url: "https://www.moneycontrol.com/rss/latestnews.xml",
    },
    {
      name: "The Hindu BusinessLine",
      url: "https://www.thehindubusinessline.com/feeder/default.rss",
    },
  ],
  international: [
    {
      name: "CNBC",
      url: "https://www.cnbc.com/id/10001147/device/rss/rss.html",
    },
    {
      name: "Financial Times",
      url: "https://www.ft.com/rss/home",
    },
    {
      name: "TechCrunch",
      url: "https://techcrunch.com/feed/",
    },
  ],
};

// App Defaults
export const defaultPageSize = Number(process.env.DEFAULT_PAGE_SIZE ?? 10);
export const defaultNewsTab = process.env.DEFAULT_NEWS_TAB ?? "india";
export const appUserAgent =
  process.env.APP_USER_AGENT ?? "Daily Business Brief/1.0";

// External API Configs
export const yahooFinanceChartUrl =
  process.env.YAHOO_FINANCE_CHART_URL ??
  "https://query1.finance.yahoo.com/v8/finance/chart";
export const yahooFinanceSearchUrl =
  process.env.YAHOO_FINANCE_SEARCH_URL ??
  "https://query1.finance.yahoo.com/v1/finance/search";

export const yahooFinanceSearchQuotesCount =
  process.env.YAHOO_FINANCE_SEARCH_QUOTES_COUNT ?? "10";
export const yahooFinanceSearchNewsCount =
  process.env.YAHOO_FINANCE_SEARCH_NEWS_COUNT ?? "0";

// Request Timeouts (ms)
export const marketRequestTimeoutMs = Number(
  process.env.MARKET_REQUEST_TIMEOUT_MS ?? 5000,
);
export const stockRequestTimeoutMs = Number(
  process.env.STOCK_REQUEST_TIMEOUT_MS ?? 15000,
);
export const aiRequestTimeoutMs = Number(
  process.env.AI_REQUEST_TIMEOUT_MS ?? 3000,
);
export const feedRequestTimeoutMs = Number(
  process.env.FEED_REQUEST_TIMEOUT_MS ?? 10000,
);
export const articleRequestTimeoutMs = Number(
  process.env.ARTICLE_REQUEST_TIMEOUT_MS ?? 8000,
);

export const eodLookbackDays = Number(process.env.EOD_LOOKBACK_DAYS ?? 20);
export const eodUseGeometricMean =
  (process.env.EOD_USE_GEOMETRIC_MEAN ?? "true").toLowerCase() === "true";
export const eodConfidenceMultiplier = Number(
  process.env.EOD_CONFIDENCE_MULTIPLIER ?? 1.96,
); // 95% confidence z‑score
export const marketCacheTtlMs = Number(
  process.env.MARKET_CACHE_TTL_MS ?? 60000,
);
export const stockCacheTtlMs = Number(process.env.STOCK_CACHE_TTL_MS ?? 300000);
export const articleCacheTtlMs = Number(
  process.env.ARTICLE_CACHE_TTL_MS ?? 600000,
);
export const feedCacheTtlMs = Number(process.env.FEED_CACHE_TTL_MS ?? 120000);

export const commonHeadlineWords = new Set(
  (
    process.env.COMMON_HEADLINE_WORDS ??
    "Africa,American,Air,AI,Bank,Banks,Business,Charges,Company,CEO,Defence,FDA,Federal,Government,India,Indian,International,HC,Karnataka,Makers,Mobile,Markets,Oil,South,Stocks,Tuesday,United,UPI,UK,US,Vietnam,WPI,GCT,What"
  ).split(","),
);

export const aiSummaryPrompt =
  process.env.AI_SUMMARY_PROMPT ?? "Summarize succinctly...";
export const minSummaryWords = Number(process.env.MIN_SUMMARY_WORDS ?? 30);
export const maxSummaryWords = Number(process.env.MAX_SUMMARY_WORDS ?? 150);
