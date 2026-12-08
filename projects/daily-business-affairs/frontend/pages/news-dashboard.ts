import type { FeedError, NewsPage, StockPeriod, Story } from "../types/news.js";
import {
  getHistoryPoints,
  renderMarketSnapshot,
  renderSparkline,
} from "../components/market-panel.js";
import { renderStoryCard } from "../components/story-card.js";
import { escapeHtml, formatDate, formatUpdatedTime } from "../utils/html.js";

const apiBaseUrl = "http://localhost:8070";
const refreshInterval = 5 * 60 * 1000;

export const initNewsDashboard = (): void => {
  const tabButtons =
    document.querySelectorAll<HTMLButtonElement>(".tab-button");
  const newsList = document.querySelector<HTMLElement>("#newsList");
  const pagination = document.querySelector<HTMLElement>("#pagination");
  const marketPulse = document.querySelector<HTMLElement>("#marketPulse");
  const dateChip = document.querySelector<HTMLElement>("#dateChip");
  const dealCount = document.querySelector<HTMLElement>("#dealCount");
  const topTheme = document.querySelector<HTMLElement>("#topTheme");
  const storyDialog = document.querySelector<HTMLDialogElement>("#storyDialog");
  const storyDialogContent = document.querySelector<HTMLElement>(
    "#storyDialogContent",
  );
  const closeStoryDialog =
    document.querySelector<HTMLButtonElement>("#closeStoryDialog");
  if (
    !newsList ||
    !pagination ||
    !marketPulse ||
    !dateChip ||
    !dealCount ||
    !topTheme ||
    !storyDialog ||
    !storyDialogContent ||
    !closeStoryDialog
  )
    throw new Error("The application markup is incomplete.");

  let currentStories: Story[] = [];
  let currentTab = "india";
  let currentPage = 1;
  let activeRequest: AbortController | null = null;

  const renderLoading = (): void => {
    marketPulse.innerHTML =
      '<section class="market-strip market-unavailable" aria-label="Market prices loading">Loading market prices...</section>';
    newsList.innerHTML =
      '<p class="feed-status">Fetching the latest business news...</p>';
    dealCount.textContent = "...";
    topTheme.textContent = "Loading";
    pagination.innerHTML = "";
  };

  const renderError = (message: string): void => {
    marketPulse.innerHTML =
      '<section class="market-strip market-unavailable" aria-label="Market prices unavailable">Market prices unavailable</section>';
    newsList.innerHTML = `<p class="feed-status feed-error">${escapeHtml(message)}</p>`;
    dealCount.textContent = "0";
    topTheme.textContent = "Unavailable";
    pagination.innerHTML = "";
  };

  const renderPagination = (result: NewsPage): void => {
    if (result.totalPages <= 1) {
      pagination.innerHTML = "";
      return;
    }
    const buttons = Array.from({ length: result.totalPages }, (_, index) => {
      const page = index + 1;
      return `<button class="page-button${page === result.page ? " active" : ""}" type="button" data-page="${page}" aria-label="Go to page ${page}" aria-current="${page === result.page ? "page" : "false"}">${page}</button>`;
    }).join("");
    pagination.innerHTML = `<span class="pagination-count">${result.total} stories</span><div class="pagination-buttons">${buttons}</div>`;
  };

  const renderStories = (result: NewsPage): void => {
    const stories = result.stories;
    currentStories = stories;
    currentPage = result.page;
    marketPulse.innerHTML = renderMarketSnapshot(stories[0]?.market ?? null);
    dealCount.textContent = String(stories.length);
    topTheme.textContent = stories[0]?.badge || "Business";
    newsList.innerHTML = stories.length
      ? stories.map(renderStoryCard).join("")
      : '<p class="feed-status">No stories were returned for this section.</p>';
    renderPagination(result);
  };

  const openStoryDetails = (story: Story | undefined): void => {
    if (!story) return;
    storyDialogContent.innerHTML = `
      <div class="story-dialog-meta"><span class="story-date">${escapeHtml(story.date)}</span><span class="story-badge">${escapeHtml(story.badge)}</span></div>
      <p class="eyebrow">${escapeHtml(story.source)} &middot; ${escapeHtml(story.sector)}</p>
      <h2 id="storyDialogTitle">${escapeHtml(story.title)}</h2>
      <p class="story-dialog-summary">${escapeHtml(story.details)}</p>
      <p class="story-verification"><strong>Source check:</strong> ${escapeHtml(story.verification)}. This indicates feed agreement, not a guarantee of factual accuracy.</p>
      <div class="story-tags">${story.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>
      ${story.link ? `<a class="source-link" href="${escapeHtml(story.link)}" target="_blank" rel="noreferrer">Read the original article</a>` : ""}`;
    storyDialog.showModal();
  };

  const loadStories = async (
    tab: string,
    page = currentPage,
  ): Promise<void> => {
    activeRequest?.abort();
    const request = new AbortController();
    activeRequest = request;
    renderLoading();
    try {
      const response = await fetch(
        `${apiBaseUrl}/api/news?tab=${encodeURIComponent(tab)}&page=${page}&pageSize=10`,
        { signal: request.signal },
      );
      const payload = (await response.json()) as NewsPage | FeedError;
      if (
        !response.ok ||
        !("stories" in payload) ||
        !Array.isArray(payload.stories)
      )
        throw new Error(
          ("error" in payload && payload.error) ||
            "The news feed could not be loaded.",
        );
      renderStories(payload);
      dateChip.textContent = `Updated ${formatDate()} ${formatUpdatedTime()}`;
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      renderError(
        error instanceof Error
          ? `${error.message} Try refreshing in a moment.`
          : "The news feed could not be loaded. Try refreshing in a moment.",
      );
    } finally {
      if (activeRequest === request) activeRequest = null;
    }
  };

  const setActiveTab = (tab: string): void => {
    currentTab = tab;
    currentPage = 1;
    tabButtons.forEach((button) => {
      const active = button.dataset.tab === tab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    void loadStories(tab);
  };

  tabButtons.forEach((button) =>
    button.addEventListener("click", () =>
      setActiveTab(button.dataset.tab ?? "india"),
    ),
  );
  pagination.addEventListener("click", (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const page = Number(target.dataset.page);
    if (Number.isInteger(page) && page > 0) void loadStories(currentTab, page);
  });
  newsList.addEventListener("click", (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element) || target.closest("a, select")) return;
    const card = target.closest<HTMLElement>(".news-card");
    if (card) openStoryDetails(currentStories[Number(card.dataset.storyIndex)]);
  });
  newsList.addEventListener("change", (event: Event) => {
    const target = event.target;
    if (
      !(target instanceof HTMLSelectElement) ||
      !target.matches(".stock-period")
    )
      return;
    const card = target.closest<HTMLElement>(".news-card");
    const story = card ? currentStories[Number(card.dataset.storyIndex)] : null;
    const stockIndex = Number(target.dataset.stockIndex ?? "0");
    const stock = story?.stocks[stockIndex];
    if (!card || !stock) return;
    const panel = target.closest<HTMLElement>(".story-stock");
    const chart = panel?.querySelector<HTMLElement>(".stock-history-chart");
    if (chart)
      chart.innerHTML = renderSparkline(
        stock,
        getHistoryPoints(stock, target.value as StockPeriod),
      );
  });
  newsList.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const card =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(".news-card")
        : null;
    if (!card) return;
    event.preventDefault();
    openStoryDetails(currentStories[Number(card.dataset.storyIndex)]);
  });
  closeStoryDialog.addEventListener("click", () => storyDialog.close());
  storyDialog.addEventListener("click", (event: MouseEvent) => {
    if (event.target === storyDialog) storyDialog.close();
  });
  window.setInterval(() => {
    if (document.visibilityState === "visible") void loadStories(currentTab);
  }, refreshInterval);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void loadStories(currentTab);
  });
  dateChip.textContent = `Updated ${formatDate()} ${formatUpdatedTime()}`;
  setActiveTab("india");
};
