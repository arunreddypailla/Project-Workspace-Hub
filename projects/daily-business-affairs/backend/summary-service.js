import { ollamaModel, ollamaUrl } from "./server-config.js";
/*
const createArticleSummary = (
  title: string,
  articleText: string,
  sector: string,
): string => {
  const headline = title.replace(/\s+-\s+[^-]+$/, "");
  const distinctText = articleText
    .replace(
      new RegExp(`^${headline.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"),
      "",
    )
    .replace(/^[\s:;,\.\-]+/, "");
  const sourceWords = distinctText.split(/\s+/).filter(Boolean);
  const sourceWordCount = sourceWords.length;
  // Do not invent details when neither AI provider can summarize a short source.
  if (sourceWordCount < 20) {
    return "AI summary unavailable. Install and run Ollama with the configured free model to generate a detailed summary from this article.";
  }
  const context = `This ${sector.toLowerCase()} update examines a current development and its business implications.`;
  return `${context} ${sourceWords.slice(0, 100 - context.split(/\s+/).length).join(" ")}`;
};
*/
const limitWords = (text, maxWords = 100) => text.split(/\s+/).filter(Boolean).slice(0, maxWords).join(" ");
/*
const createAiSummary = async (
  title: string,
  articleText: string,
  sector: string,
): Promise<string> => {
  if (!openAiApiKey) throw new Error("OPENAI_API_KEY is not configured");
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openAiApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: openAiModel,
      temperature: 0.2,
      max_tokens: 240,
      messages: [
        {
          role: "system",
          content:
            "You are a careful business-news editor. Write a factual news summary in exactly 100 words using only the supplied article. Do not repeat the headline or invent facts. Cover where, what, why, when, who, whom, and how when available. Include important companies, dates, figures, and outcomes.",
        },
        {
          role: "user",
          content: `Sector: ${sector}\nHeadline: ${title}\nArticle text:\n${articleText.slice(0, 6000)}`,
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`OpenAI returned ${response.status}`);
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const summary = payload.choices?.[0]?.message?.content?.trim();
  if (!summary || summary.split(/\s+/).length < 40) {
    throw new Error("OpenAI returned an unusable summary");
  }
  return limitWords(summary);
};
*/
const createOllamaSummary = async (title, articleText, sector) => {
    const abortController = new AbortController();
    const timeout = setTimeout(() => abortController.abort(), 3000);
    try {
        const response = await fetch(`${ollamaUrl}/api/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: abortController.signal,
            body: JSON.stringify({
                model: ollamaModel,
                stream: false,
                options: { temperature: 0.2 },
                prompt: `Write a factual news summary in exactly 100 words using only this article. Do not repeat the headline or invent facts. Cover where, what, why, when, who, whom, and how when available. Include companies, dates, figures, and outcomes.\n\nSector: ${sector}\nHeadline: ${title}\nArticle:\n${articleText.slice(0, 6000)}`,
            }),
        });
        if (!response.ok)
            throw new Error(`Ollama returned ${response.status}`);
        const payload = (await response.json());
        const summary = payload.response?.trim();
        if (!summary || summary.split(/\s+/).length < 40) {
            throw new Error("Ollama returned an unusable summary");
        }
        return limitWords(summary);
    }
    finally {
        clearTimeout(timeout);
    }
};
export const createSummary = async (title, articleText, sector) => {
    // Only an AI-generated summary is accepted; do not fall back to raw or fabricated text.
    return createOllamaSummary(title, articleText, sector);
};
