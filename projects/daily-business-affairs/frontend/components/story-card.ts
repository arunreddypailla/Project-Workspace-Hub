import type { Story } from "../types/news.js";
import { escapeHtml } from "../utils/html.js";
import { renderStockQuotes } from "./market-panel.js";

export const renderStoryCard = (story: Story, index: number): string => `
  <article class="news-card" data-story-index="${index}" tabindex="0" role="button" aria-label="Read details for ${escapeHtml(story.title)}">
    <div class="story-meta">
      <div class="story-date">${escapeHtml(story.date)}</div>
      <div class="story-badge">${escapeHtml(story.badge)}</div>
    </div>
    <div class="story-content">
      <h2>${escapeHtml(story.title)}</h2>
      <p class="story-label">Summary</p>
      <p class="story-summary">${escapeHtml(story.summary)}</p>
      ${renderStockQuotes(story.stocks)}
      <div class="story-tags">
        ${story.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}
      </div>
      <div class="story-footer">
        <span><strong>Source:</strong> ${escapeHtml(story.source)}</span>
        <span><strong>Sector:</strong> ${escapeHtml(story.sector)}</span>
        <span><strong>Check:</strong> ${escapeHtml(story.verification)}</span>
        ${story.link ? `<a href="${escapeHtml(story.link)}" target="_blank" rel="noreferrer">Read article</a>` : ""}
      </div>
    </div>
  </article>`;
