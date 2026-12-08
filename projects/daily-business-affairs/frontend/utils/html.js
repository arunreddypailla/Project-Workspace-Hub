export const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
export const formatNumber = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);
// tab: "india" → ₹, anything else → $
export const formatCurrency = (value, tab) => {
  const symbol = tab === "india" ? "₹" : "$";
  return `${symbol}${new Intl.NumberFormat(tab === "india" ? "en-IN" : "en-US", { maximumFractionDigits: 2 }).format(value)}`;
};

/**
 * Returns a string describing time until market close, e.g. "in 1h 45m" or "Market closed".
 * India (BSE/NSE): closes at 15:30 IST  → UTC+5:30
 * International (NYSE): closes at 16:00 EST → UTC-5 (UTC-4 during DST)
 */
export const timeUntilClose = (tab = "india") => {
  const now = new Date();

  let closeUtc;
  if (tab === "india") {
    // 15:30 IST = 10:00 UTC
    closeUtc = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        10,
        0,
        0, // 10:00 UTC = 15:30 IST
      ),
    );
  } else {
    // 16:00 EST = 21:00 UTC (standard time); use 20:00 UTC for EDT
    // Detect DST roughly: EDT runs ~March–November
    const month = now.getUTCMonth(); // 0-indexed
    const isDST = month >= 2 && month <= 10; // approx March–November
    closeUtc = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        isDST ? 20 : 21,
        0,
        0,
      ),
    );
  }

  const diffMs = closeUtc - now;

  if (diffMs <= 0) return "Market closed";

  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;

  if (hours === 0) return `in ${mins}m`;
  if (mins === 0) return `in ${hours}h`;
  return `in ${hours}h ${mins}m`;
};
export const formatDate = () =>
  new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const formatUpdatedTime = () =>
  new Date().toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
