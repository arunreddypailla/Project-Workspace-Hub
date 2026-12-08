import { createSummary } from "./summary-service.js";
import { getNews } from "./news-service.js";
import { fetchMarketSnapshot } from "./news-service.js"; // re‑use existing function

/**
 * Generate a short AI‑driven insight for the day.
 * It collects a few headline strings from the news feed, the latest market snapshot
 * and feeds them to the summarisation prompt defined in server‑config.
 */
export const generateDailyInsight = async (): Promise<string> => {
  // 1️⃣ Grab a handful of recent news headlines (titles only)
  const newsPayload = await getNews("latest", 1, 5); // page 1, 5 items
  const headlines = (newsPayload.stories || []).map((s) => s.title).join(" \n");

  // 2️⃣ Fetch current market snapshot (BSE/NSE indices)
  const market = await fetchMarketSnapshot();
  const marketInfo = market
    ? `BSE: ${market.bse.value.toFixed(2)} (${market.bse.changePercent.toFixed(2)}%), ` +
      `NSE: ${market.nse.value.toFixed(2)} (${market.nse.changePercent.toFixed(2)}%)`
    : "Market data unavailable";

  // 3️⃣ Build a synthetic article that the summariser can work with.
  const syntheticTitle = "Daily Business Insight";
  const syntheticArticle = `${marketInfo}\n\nHeadlines:\n${headlines}`;

  // 4️⃣ Ask the AI to summarise it. We reuse the existing summary service
  // which already applies the prompt and word‑limit logic.
  try {
    const summary = await createSummary(
      syntheticTitle,
      syntheticArticle,
      "Business",
    );
    return summary;
  } catch (e) {
    // Fallback – return a simple static message if AI fails.
    return "Unable to generate AI insight at the moment. Please try again later.";
  }
};
