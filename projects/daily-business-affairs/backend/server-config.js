import { fileURLToPath } from "node:url";
export const preferredPort = Number(process.env.PORT ?? 8083);
export const root = fileURLToPath(new URL("../frontend", import.meta.url));
export const openAiApiKey = process.env.OPENAI_API_KEY;
export const openAiModel = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
export const ollamaUrl = process.env.OLLAMA_URL ?? "http://127.0.0.1:11434";
export const ollamaModel = process.env.OLLAMA_MODEL ?? "llama3.2:3b";
export const contentTypes = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
};
export const newsFeeds = {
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
