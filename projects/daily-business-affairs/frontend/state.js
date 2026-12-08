// Simple client‑side state utils using localStorage

export const STORAGE_KEYS = {
  watchlist: "watchlist",
  comments: "comments",
  selected: "selectedStock",
};

// ---------- Watchlist ----------
export function getWatchlist() {
  const raw = localStorage.getItem(STORAGE_KEYS.watchlist);
  return raw ? JSON.parse(raw) : [];
}
export function setWatchlist(list) {
  localStorage.setItem(STORAGE_KEYS.watchlist, JSON.stringify(list));
}
export function addToWatchlist(symbol) {
  const list = getWatchlist();
  if (!list.includes(symbol)) {
    list.push(symbol);
    setWatchlist(list);
  }
}
export function removeFromWatchlist(symbol) {
  const list = getWatchlist().filter((s) => s !== symbol);
  setWatchlist(list);
}

// ---------- Comments ----------
export function getComment(symbol) {
  const comments = JSON.parse(
    localStorage.getItem(STORAGE_KEYS.comments) || "{}",
  );
  return comments[symbol] || "";
}
export function setComment(symbol, text) {
  const comments = JSON.parse(
    localStorage.getItem(STORAGE_KEYS.comments) || "{}",
  );
  comments[symbol] = text;
  localStorage.setItem(STORAGE_KEYS.comments, JSON.stringify(comments));
}

// ---------- Selected Stock (for share link) ----------
export function setSelectedStock(symbol) {
  localStorage.setItem(STORAGE_KEYS.selected, symbol);
}
export function getSelectedStock() {
  return localStorage.getItem(STORAGE_KEYS.selected);
}
