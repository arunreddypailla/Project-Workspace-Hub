import { extract } from "@extractus/article-extractor";
import { XMLParser } from "fast-xml-parser";
import {
  newsFeeds,
  yahooFinanceChartUrl,
  yahooFinanceSearchUrl,
  yahooFinanceSearchQuotesCount,
  yahooFinanceSearchNewsCount,
  marketRequestTimeoutMs,
  stockRequestTimeoutMs,
  feedRequestTimeoutMs,
  articleRequestTimeoutMs,
  marketCacheTtlMs,
  stockCacheTtlMs,
  articleCacheTtlMs,
  feedCacheTtlMs,
  appUserAgent,
  commonHeadlineWords,
} from "./server-config.js";
import type {
  FeedConfig,
  MarketIndex,
  MarketSnapshot,
  MarketPoint,
  StockPeriod,
  Story,
  StockQuote,
  NewsPage,
} from "./server-types.js";
import {
  asArray,
  classifyStory,
  cleanText,
  limitWords,
  normalizeTitle,
} from "./server-text.js";
import { createSummary } from "./summary-service.js";

const xmlParser = new XMLParser({ ignoreAttributes: false });
let marketCache: { expiresAt: number; value: MarketSnapshot | null } | null =
  null;
const stockCache = new Map<
  string,
  { expiresAt: number; value: StockQuote[] }
>();
const articleCache = new Map<string, { expiresAt: number; value: string }>();
const feedCache = new Map<string, { expiresAt: number; value: Story[] }>();

const fetchMarketIndex = async (
  symbol: string,
  name: string,
): Promise<MarketIndex> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), marketRequestTimeoutMs);
  try {
    const response = await fetch(
      `${yahooFinanceChartUrl}/${encodeURIComponent(symbol)}?range=1mo&interval=1d`,
      {
        headers: { "User-Agent": appUserAgent },
        signal: controller.signal,
      },
    );
    if (!response.ok)
      throw new Error(`Yahoo Finance returned ${response.status}`);
    const payload = (await response.json()) as {
      chart?: {
        result?: Array<{
          indicators?: { quote?: Array<{ close?: Array<number | null> }> };
        }>;
      };
    };
    const closes = payload.chart?.result?.[0]?.indicators?.quote?.[0]?.close;
    const points =
      closes?.filter((value): value is number => Number.isFinite(value)) ?? [];
    if (points.length < 2) throw new Error(`No ${name} market data returned`);
    const value = points.at(-1) as number;
    const firstValue = points[0];
    return {
      name,
      value,
      changePercent: ((value - firstValue) / firstValue) * 100,
      points,
    };
  } finally {
    clearTimeout(timeout);
  }
};

const fetchStockHistory = async (
  symbol: string,
  period: StockPeriod,
): Promise<MarketPoint[]> => {
  const ranges: Record<StockPeriod, { range: string; interval: string }> = {
    "1M": { range: "1mo", interval: "1d" },
    "1Y": { range: "1y", interval: "1d" },
    "5Y": { range: "5y", interval: "1wk" },
    MAX: { range: "max", interval: "1mo" },
  };
  const { range, interval } = ranges[period];
  try {
    const response = await fetch(
      `${yahooFinanceChartUrl}/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`,
      { headers: { "User-Agent": appUserAgent } },
    );
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
          indicators?: { quote?: Array<{ close?: Array<number | null> }> };
        }>;
      };
    };
    const result = payload.chart?.result?.[0];
    const timestamps = result?.timestamp ?? [];
    const closes = result?.indicators?.quote?.[0]?.close ?? [];
    return timestamps.reduce<MarketPoint[]>((points, timestamp, index) => {
      const value = closes[index];
      if (Number.isFinite(value))
        points.push({ timestamp, value: value as number });
      return points;
    }, []);
  } catch {
    return [];
  }
};

const estimateEndOfDayValue = (
  points: number[],
): { expectedValue: number; confidenceLow: number; confidenceHigh: number } => {
  // Guard: need at least two completed days
  if (points.length < 2) {
    const fallback = points[0] ?? 0;
    return {
      expectedValue: fallback,
      confidenceLow: fallback,
      confidenceHigh: fallback,
    };
  }

  // Exclude the most recent intraday point (if present) – we only use fully closed days
  const completedDays = points.slice(0, -1);
  // Use the configured look‑back window (default 20 days)
  const lookback = Math.min(completedDays.length, eodLookbackDays);
  const recentPoints = completedDays.slice(-lookback);

  // Compute daily returns
  const returns = recentPoints.slice(1).map((price, i) => {
    const prev = recentDays[i];
    return prev !== 0 ? (price - prev) / prev : 0;
  });

  // Choose arithmetic or geometric mean (configurable)
  const avgReturn = eodUseGeometricMean
    ? Math.exp(
        returns.reduce((sum, r) => sum + Math.log(1 + r), 0) / returns.length,
      ) - 1
    : returns.reduce((sum, r) => sum + r, 0) / returns.length;

  // Standard deviation of returns
  const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
  const variance =
    returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);

  // Yesterday's closing price (last fully completed day)
  const yesterdayClose = completedDays.at(-1)!;
  const expected = yesterdayClose * (1 + avgReturn);

  // 95 % confidence interval (z‑score * σ) – configurable multiplier
  const margin = yesterdayClose * stdDev * eodConfidenceMultiplier;
  const low = Math.max(0, expected - margin);
  const high = expected + margin;

  return { expectedValue: expected, confidenceLow: low, confidenceHigh: high };
};

const loadStockHistory = async (
  symbol: string,
): Promise<Record<StockPeriod, MarketPoint[]>> => {
  const periods = ["1M", "1Y", "5Y", "MAX"] as StockPeriod[];
  const results = await Promise.allSettled(
    periods.map((period) => fetchStockHistory(symbol, period)),
  );
  const history = Object.fromEntries(
    periods.map((period, index) => [
      period,
      results[index].status === "fulfilled" ? results[index].value : [],
    ]),
  ) as Record<StockPeriod, MarketPoint[]>;
  return history;
};

const resolveStockQuotes = async (title: string): Promise<StockQuote[]> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), stockRequestTimeoutMs);
  try {
    const headline = title.replace(/\s+-\s+[^-]+$/, "");
    const words = headline.match(/[A-Za-z][A-Za-z.&'-]*/g) ?? [];
    const titleCaseWords = words.filter(
      (word) => /^[A-Z][a-z]{2,}/.test(word) && !commonHeadlineWords.has(word),
    );
    const searchTerms = [
      ...titleCaseWords,
      ...titleCaseWords
        .slice(0, -1)
        .map((word, index) => `${word} ${titleCaseWords[index + 1]}`),
      ...words.filter(
        (word) =>
          /^[A-Z][A-Z0-9.&-]{2,}$/.test(word) && !commonHeadlineWords.has(word),
      ),
    ].filter((term, index, terms) => terms.indexOf(term) === index);
    const discovered = new Map<string, { symbol: string; name: string }>();
    for (const searchTerm of searchTerms) {
      const searchUrl = new URL(yahooFinanceSearchUrl);
      searchUrl.searchParams.set("q", searchTerm);
      searchUrl.searchParams.set("quotesCount", yahooFinanceSearchQuotesCount);
      searchUrl.searchParams.set("newsCount", yahooFinanceSearchNewsCount);
      const response = await fetch(searchUrl, {
        headers: { "User-Agent": appUserAgent },
        signal: controller.signal,
      });
      if (!response.ok) continue;
      const payload = (await response.json()) as {
        quotes?: Array<{
          symbol?: string;
          shortname?: string;
          longname?: string;
          quoteType?: string;
        }>;
      };
      const quoteCandidates = (payload.quotes ?? [])
        .filter(
          (candidate) =>
            candidate.quoteType === "EQUITY" &&
            candidate.symbol &&
            (candidate.shortname || candidate.longname),
        )
        .filter((candidate) => {
          const candidateName = (
            candidate.shortname ||
            candidate.longname ||
            ""
          ).toLowerCase();
          const queryWords = searchTerm
            .toLowerCase()
            .split(/\s+/)
            .filter((word) => word.length > 2);
          const candidateWords = candidateName
            .replace(/[^a-z0-9]+/g, " ")
            .trim()
            .split(/\s+/);
          return queryWords.every(
            (word, index) => candidateWords[index] === word,
          );
        })
        .sort((first, second) => {
          const firstIndia = /\.(ns|bo)$/i.test(first.symbol ?? "");
          const secondIndia = /\.(ns|bo)$/i.test(second.symbol ?? "");
          return Number(secondIndia) - Number(firstIndia);
        });
      const quote = quoteCandidates[0];
      if (quote?.symbol) {
        const name = quote.shortname || quote.longname || quote.symbol;
        const companyKey = name
          .toLowerCase()
          .replace(/\b(limited|ltd|inc|plc)\b/g, "")
          .trim();
        if (
          ![...discovered.values()].every(
            (existing) =>
              existing.name
                .toLowerCase()
                .replace(/\b(limited|ltd|inc|plc)\b/g, "")
                .trim() !== companyKey,
          )
        ) {
          continue;
        }
        discovered.set(quote.symbol, { symbol: quote.symbol, name });
      }
    }
    const quotes = await Promise.all(
      [...discovered.values()].slice(0, 5).map(async (quote) => {
        const name = quote.name;
        const [series, history] = await Promise.all([
          fetchMarketIndex(quote.symbol, name),
          loadStockHistory(quote.symbol),
        ]);
        const fallbackHistory =
          history.MAX.length > 0
            ? history
            : {
                ...history,
                MAX: history["1Y"].length ? history["1Y"] : history["1M"],
              };
        return {
          ...series,
          symbol: quote.symbol,
          expectedValue: estimateEndOfDayValue(series.points),
          history: fallbackHistory,
        };
      }),
    );
    return quotes.filter((quote): quote is StockQuote => quote !== null);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
};

const fetchStockQuotes = async (title: string): Promise<StockQuote[]> => {
  const cached = stockCache.get(title);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = await resolveStockQuotes(title);
  stockCache.set(title, { expiresAt: Date.now() + stockCacheTtlMs, value });
  return value;
};

const fetchMarketSnapshot = async (): Promise<MarketSnapshot | null> => {
  if (marketCache && marketCache.expiresAt > Date.now())
    return marketCache.value;
  const results = await Promise.allSettled([
    fetchMarketIndex("^BSESN", "BSE"),
    fetchMarketIndex("^NSEI", "NSE"),
  ]);
  if (results.some((result) => result.status === "rejected")) {
    marketCache = { expiresAt: Date.now() + marketCacheTtlMs, value: null };
    return null;
  }
  const value = {
    updatedAt: Date.now(),
    bse: (results[0] as PromiseFulfilledResult<MarketIndex>).value,
    nse: (results[1] as PromiseFulfilledResult<MarketIndex>).value,
  };
  marketCache = { expiresAt: Date.now() + marketCacheTtlMs, value };
  return value;
};

const resolveArticleText = async (url: string): Promise<string> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), articleRequestTimeoutMs);
  try {
    const article = await Promise.race([
      extract(url).catch(() => null),
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), articleRequestTimeoutMs),
      ),
    ]);
    return cleanText(article?.content || article?.description);
  } catch {
    return "";
  } finally {
    controller.abort();
    clearTimeout(timeout);
  }
};

const extractArticleText = async (url: string): Promise<string> => {
  const cached = articleCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = await resolveArticleText(url);
  articleCache.set(url, { expiresAt: Date.now() + articleCacheTtlMs, value });
  return value;
};

// Google News RSS links may expose only a headline, so keep a truthful short fallback.
const fetchFeed = async (feed: FeedConfig): Promise<Story[]> => {
  const cached = feedCache.get(feed.url);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), feedRequestTimeoutMs);
  let feedResponse: Response;
  try {
    feedResponse = await fetch(feed.url, {
      headers: { "User-Agent": appUserAgent },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
  if (!feedResponse.ok)
    throw new Error(`${feed.name} returned ${feedResponse.status}`);
  const parsedFeed = xmlParser.parse(await feedResponse.text());

  const stories = asArray(parsedFeed.rss?.channel?.item)
    .map((item: Record<string, unknown>): Story | null => {
      const title = cleanText(item.title);
      const link = cleanText(item.link);
      if (new URL(link).hostname === "news.google.com") return null;
      const publishedAt = Date.parse(cleanText(item.pubDate));
      if (!title || !link || Number.isNaN(publishedAt)) return null;
      const classification = classifyStory(title);
      const details =
        cleanText(item["content:encoded"]) ||
        cleanText(item.description) ||
        "Read the full report for the latest business developments.";
      const source = cleanText(item.source) || feed.name;
      return {
        date: new Date(publishedAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
        }),
        publishedAt,
        badge: classification.badge,
        title,
        summary: "",
        details,
        tags: [classification.sector],
        value: "Live report",
        sector: classification.sector,
        source,
        link,
        verification: "Single-source",
        market: null,
        stock: null,
        stocks: [],
      };
    })
    .filter((story): story is Story => story !== null);
  feedCache.set(feed.url, {
    expiresAt: Date.now() + feedCacheTtlMs,
    value: stories,
  });
  return stories;
};

export const getNews = async (
  tab: string,
  page = 1,
  pageSize = 10,
): Promise<NewsPage> => {
  const feeds = newsFeeds[tab];
  if (!feeds)
    return { stories: [], total: 0, page: 1, pageSize, totalPages: 0 };
  const results = await Promise.allSettled(feeds.map(fetchFeed));
  const stories = results
    .filter(
      (result): result is PromiseFulfilledResult<Story[]> =>
        result.status === "fulfilled",
    )
    .flatMap((result) => result.value);
  if (!stories.length) throw new Error("All configured news sources failed");

  const titleCounts = new Map<string, number>();
  stories.forEach((story) => {
    const key = normalizeTitle(story.title);
    titleCounts.set(key, (titleCounts.get(key) ?? 0) + 1);
  });

  const uniqueStories = new Map<string, Story>();
  stories.forEach((story) => {
    const key = normalizeTitle(story.title);
    const existing = uniqueStories.get(key);
    if (!existing || story.publishedAt > existing.publishedAt) {
      uniqueStories.set(key, {
        ...story,
        verification:
          (titleCounts.get(key) ?? 0) > 1 ? "Cross-source" : "Single-source",
      });
    }
  });

  const allStories = [...uniqueStories.values()].sort(
    (first, second) => second.publishedAt - first.publishedAt,
  );
  const safePageSize = Math.min(Math.max(Math.floor(pageSize), 1), 50);
  const total = allStories.length;
  const totalPages = Math.ceil(total / safePageSize);
  const safePage = totalPages
    ? Math.min(Math.max(Math.floor(page), 1), totalPages)
    : 1;
  const selectedStories = allStories.slice(
    (safePage - 1) * safePageSize,
    safePage * safePageSize,
  );
  const market = await fetchMarketSnapshot();
  const enrichedStories = await Promise.all(
    selectedStories.map(async (story) => {
      const [articleText, stocks] = await Promise.all([
        extractArticleText(story.link),
        fetchStockQuotes(story.title),
      ]);
      // Only the extracted article body may be sent to the AI summarizer.
      const details = articleText || story.details;
      if (!articleText) {
        return {
          ...story,
          details,
          market,
          stock: stocks[0] ?? null,
          stocks,
          summary: limitWords(
            story.details ||
              "The publisher did not provide an article excerpt in its feed.",
          ),
        };
      }
      let summary: string;
      try {
        summary = await createSummary(story.title, articleText, story.sector);
      } catch {
        summary = limitWords(articleText);
      }
      return {
        ...story,
        details,
        market,
        stock: stocks[0] ?? null,
        stocks,
        summary: limitWords(summary),
      };
    }),
  );
  return {
    stories: enrichedStories,
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
};
