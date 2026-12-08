import { extract } from "@extractus/article-extractor";
import { XMLParser } from "fast-xml-parser";
import { newsFeeds } from "./server-config.js";
import { asArray, classifyStory, cleanText, limitWords, normalizeTitle, } from "./server-text.js";
import { createSummary } from "./summary-service.js";
const xmlParser = new XMLParser({ ignoreAttributes: false });
const marketCacheTtl = 60_000;
const stockCacheTtl = 300_000;
const articleCacheTtl = 600_000;
const feedCacheTtl = 120_000;
let marketCache = null;
const stockCache = new Map();
const articleCache = new Map();
const feedCache = new Map();
const fetchMarketIndex = async (symbol, name) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1mo&interval=1d`, {
            headers: { "User-Agent": "Daily Business Brief/1.0" },
            signal: controller.signal,
        });
        if (!response.ok)
            throw new Error(`Yahoo Finance returned ${response.status}`);
        const payload = (await response.json());
        const closes = payload.chart?.result?.[0]?.indicators?.quote?.[0]?.close;
        const points = closes?.filter((value) => Number.isFinite(value)) ?? [];
        if (points.length < 2)
            throw new Error(`No ${name} market data returned`);
        const value = points.at(-1);
        const firstValue = points[0];
        return {
            name,
            value,
            changePercent: ((value - firstValue) / firstValue) * 100,
            points,
        };
    }
    finally {
        clearTimeout(timeout);
    }
};
const fetchStockHistory = async (symbol, period) => {
    const ranges = {
        "1M": { range: "1mo", interval: "1d" },
        "1Y": { range: "1y", interval: "1d" },
        "5Y": { range: "5y", interval: "1wk" },
        MAX: { range: "max", interval: "1mo" },
    };
    const { range, interval } = ranges[period];
    try {
        const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`, { headers: { "User-Agent": "Daily Business Brief/1.0" } });
        if (!response.ok)
            return [];
        const payload = (await response.json());
        const result = payload.chart?.result?.[0];
        const timestamps = result?.timestamp ?? [];
        const closes = result?.indicators?.quote?.[0]?.close ?? [];
        return timestamps.reduce((points, timestamp, index) => {
            const value = closes[index];
            if (Number.isFinite(value))
                points.push({ timestamp, value: value });
            return points;
        }, []);
    }
    catch {
        return [];
    }
};
const estimateEndOfDayValue = (points) => {
    const recentPoints = points.slice(-6);
    const returns = recentPoints.slice(1).map((point, index) => {
        const previous = recentPoints[index];
        return (point - previous) / previous;
    });
    const averageReturn = returns.length > 0
        ? returns.reduce((total, value) => total + value, 0) / returns.length
        : 0;
    return points.at(-1) * (1 + averageReturn);
};
const loadStockHistory = async (symbol) => {
    const periods = ["1M", "1Y", "5Y", "MAX"];
    const results = await Promise.allSettled(periods.map((period) => fetchStockHistory(symbol, period)));
    const history = Object.fromEntries(periods.map((period, index) => [
        period,
        results[index].status === "fulfilled" ? results[index].value : [],
    ]));
    return history;
};
const resolveStockQuotes = async (title) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const headline = title.replace(/\s+-\s+[^-]+$/, "");
        const words = headline.match(/[A-Za-z][A-Za-z.&'-]*/g) ?? [];
        const commonHeadlineWords = new Set([
            "Africa",
            "American",
            "Air",
            "AI",
            "Bank",
            "Banks",
            "Business",
            "Charges",
            "Company",
            "CEO",
            "Defence",
            "FDA",
            "Federal",
            "Government",
            "India",
            "Indian",
            "International",
            "HC",
            "Karnataka",
            "Makers",
            "Mobile",
            "Markets",
            "Oil",
            "South",
            "Stocks",
            "Tuesday",
            "United",
            "UPI",
            "UK",
            "US",
            "Vietnam",
            "WPI",
            "GCT",
            "What",
        ]);
        const titleCaseWords = words.filter((word) => /^[A-Z][a-z]{2,}/.test(word) && !commonHeadlineWords.has(word));
        const searchTerms = [
            ...titleCaseWords,
            ...titleCaseWords.slice(0, -1).map((word, index) => `${word} ${titleCaseWords[index + 1]}`),
            ...words.filter((word) => /^[A-Z][A-Z0-9.&-]{2,}$/.test(word) &&
                !commonHeadlineWords.has(word)),
        ].filter((term, index, terms) => terms.indexOf(term) === index);
        const discovered = new Map();
        for (const searchTerm of searchTerms) {
            const searchUrl = new URL("https://query1.finance.yahoo.com/v1/finance/search");
            searchUrl.searchParams.set("q", searchTerm);
            searchUrl.searchParams.set("quotesCount", "10");
            searchUrl.searchParams.set("newsCount", "0");
            const response = await fetch(searchUrl, {
                headers: { "User-Agent": "Daily Business Brief/1.0" },
                signal: controller.signal,
            });
            if (!response.ok)
                continue;
            const payload = (await response.json());
            const quoteCandidates = (payload.quotes ?? [])
                .filter((candidate) => candidate.quoteType === "EQUITY" &&
                candidate.symbol &&
                (candidate.shortname || candidate.longname))
                .filter((candidate) => {
                const candidateName = (candidate.shortname ||
                    candidate.longname ||
                    "").toLowerCase();
                const queryWords = searchTerm
                    .toLowerCase()
                    .split(/\s+/)
                    .filter((word) => word.length > 2);
                const candidateWords = candidateName
                    .replace(/[^a-z0-9]+/g, " ")
                    .trim()
                    .split(/\s+/);
                return queryWords.every((word, index) => candidateWords[index] === word);
            })
                .sort((first, second) => {
                const firstIndia = /\.(ns|bo)$/i.test(first.symbol ?? "");
                const secondIndia = /\.(ns|bo)$/i.test(second.symbol ?? "");
                return Number(secondIndia) - Number(firstIndia);
            });
            const quote = quoteCandidates[0];
            if (quote?.symbol) {
                const name = quote.shortname || quote.longname || quote.symbol;
                const companyKey = name.toLowerCase().replace(/\b(limited|ltd|inc|plc)\b/g, "").trim();
                if (![...discovered.values()].every((existing) => existing.name.toLowerCase().replace(/\b(limited|ltd|inc|plc)\b/g, "").trim() !== companyKey)) {
                    continue;
                }
                discovered.set(quote.symbol, { symbol: quote.symbol, name });
            }
        }
        const quotes = await Promise.all([...discovered.values()].slice(0, 5).map(async (quote) => {
            const name = quote.name;
            const [series, history] = await Promise.all([
                fetchMarketIndex(quote.symbol, name),
                loadStockHistory(quote.symbol),
            ]);
            const fallbackHistory = history.MAX.length > 0
                ? history
                : { ...history, MAX: history["1Y"].length ? history["1Y"] : history["1M"] };
            return {
                ...series,
                symbol: quote.symbol,
                expectedValue: estimateEndOfDayValue(series.points),
                history: fallbackHistory,
            };
        }));
        return quotes.filter((quote) => quote !== null);
    }
    catch {
        return [];
    }
    finally {
        clearTimeout(timeout);
    }
};
const fetchStockQuotes = async (title) => {
    const cached = stockCache.get(title);
    if (cached && cached.expiresAt > Date.now())
        return cached.value;
    const value = await resolveStockQuotes(title);
    stockCache.set(title, { expiresAt: Date.now() + stockCacheTtl, value });
    return value;
};
const fetchMarketSnapshot = async () => {
    if (marketCache && marketCache.expiresAt > Date.now())
        return marketCache.value;
    const results = await Promise.allSettled([
        fetchMarketIndex("^BSESN", "BSE"),
        fetchMarketIndex("^NSEI", "NSE"),
    ]);
    if (results.some((result) => result.status === "rejected")) {
        marketCache = { expiresAt: Date.now() + marketCacheTtl, value: null };
        return null;
    }
    const value = {
        updatedAt: Date.now(),
        bse: results[0].value,
        nse: results[1].value,
    };
    marketCache = { expiresAt: Date.now() + marketCacheTtl, value };
    return value;
};
const resolveArticleText = async (url) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const article = await Promise.race([
            extract(url).catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
        ]);
        return cleanText(article?.content || article?.description);
    }
    catch {
        return "";
    }
    finally {
        controller.abort();
        clearTimeout(timeout);
    }
};
const extractArticleText = async (url) => {
    const cached = articleCache.get(url);
    if (cached && cached.expiresAt > Date.now())
        return cached.value;
    const value = await resolveArticleText(url);
    articleCache.set(url, { expiresAt: Date.now() + articleCacheTtl, value });
    return value;
};
// Google News RSS links may expose only a headline, so keep a truthful short fallback.
const fetchFeed = async (feed) => {
    const cached = feedCache.get(feed.url);
    if (cached && cached.expiresAt > Date.now())
        return cached.value;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let feedResponse;
    try {
        feedResponse = await fetch(feed.url, {
            headers: { "User-Agent": "Daily Business Brief/1.0" },
            signal: controller.signal,
        });
    }
    finally {
        clearTimeout(timeout);
    }
    if (!feedResponse.ok)
        throw new Error(`${feed.name} returned ${feedResponse.status}`);
    const parsedFeed = xmlParser.parse(await feedResponse.text());
    const stories = asArray(parsedFeed.rss?.channel?.item)
        .map((item) => {
        const title = cleanText(item.title);
        const link = cleanText(item.link);
        if (new URL(link).hostname === "news.google.com")
            return null;
        const publishedAt = Date.parse(cleanText(item.pubDate));
        if (!title || !link || Number.isNaN(publishedAt))
            return null;
        const classification = classifyStory(title);
        const details = cleanText(item["content:encoded"]) ||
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
        .filter((story) => story !== null);
    feedCache.set(feed.url, {
        expiresAt: Date.now() + feedCacheTtl,
        value: stories,
    });
    return stories;
};
export const getNews = async (tab, page = 1, pageSize = 10) => {
    const feeds = newsFeeds[tab];
    if (!feeds)
        return { stories: [], total: 0, page: 1, pageSize, totalPages: 0 };
    const results = await Promise.allSettled(feeds.map(fetchFeed));
    const stories = results
        .filter((result) => result.status === "fulfilled")
        .flatMap((result) => result.value);
    if (!stories.length)
        throw new Error("All configured news sources failed");
    const titleCounts = new Map();
    stories.forEach((story) => {
        const key = normalizeTitle(story.title);
        titleCounts.set(key, (titleCounts.get(key) ?? 0) + 1);
    });
    const uniqueStories = new Map();
    stories.forEach((story) => {
        const key = normalizeTitle(story.title);
        const existing = uniqueStories.get(key);
        if (!existing || story.publishedAt > existing.publishedAt) {
            uniqueStories.set(key, {
                ...story,
                verification: (titleCounts.get(key) ?? 0) > 1 ? "Cross-source" : "Single-source",
            });
        }
    });
    const allStories = [...uniqueStories.values()]
        .sort((first, second) => second.publishedAt - first.publishedAt);
    const safePageSize = Math.min(Math.max(Math.floor(pageSize), 1), 50);
    const total = allStories.length;
    const totalPages = Math.ceil(total / safePageSize);
    const safePage = totalPages
        ? Math.min(Math.max(Math.floor(page), 1), totalPages)
        : 1;
    const selectedStories = allStories.slice((safePage - 1) * safePageSize, safePage * safePageSize);
    const market = await fetchMarketSnapshot();
    const enrichedStories = await Promise.all(selectedStories.map(async (story) => {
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
                summary: limitWords(story.details ||
                    "The publisher did not provide an article excerpt in its feed."),
            };
        }
        let summary;
        try {
            summary = await createSummary(story.title, articleText, story.sector);
        }
        catch {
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
    }));
    return {
        stories: enrichedStories,
        total,
        page: safePage,
        pageSize: safePageSize,
        totalPages,
    };
};
