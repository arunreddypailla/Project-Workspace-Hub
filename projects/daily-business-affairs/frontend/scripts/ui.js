import {
  getWatchlist,
  addToWatchlist,
  removeFromWatchlist,
  getComment,
  setComment,
  setSelectedStock,
} from "./state.js";

// Simple modal handling (sparkline, comment)
let sparklineModal = null;
let commentModal = null;

function createSparklineModal() {
  const modal = document.createElement("div");
  modal.className = "modal sparkline-modal";
  modal.innerHTML = `
    <div class="modal-content">
      <span class="close" data-close="sparkline">&times;</span>
      <canvas id="sparkline-canvas" width="400" height="200"></canvas>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => {
    if (e.target.dataset.close === "sparkline") modal.remove();
  });
  return modal;
}

function showSparkline(points) {
  if (!sparklineModal) sparklineModal = createSparklineModal();
  const canvas = sparklineModal.querySelector("#sparkline-canvas");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const w = canvas.width;
  const h = canvas.height;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  ctx.beginPath();
  points.forEach((v, i) => {
    const x = (i / (points.length - 1)) * w;
    const y = h - ((v - min) / range) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#0074d9";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function createCommentModal() {
  const modal = document.createElement("div");
  modal.className = "modal comment-modal";
  modal.innerHTML = `
    <div class="modal-content">
      <span class="close" data-close="comment">&times;</span>
      <h3>Note for <span id="comment-symbol"></span></h3>
      <textarea id="comment-text" rows="4" style="width:100%"></textarea>
      <button id="save-comment">Save</button>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => {
    if (e.target.dataset.close === "comment") modal.remove();
  });
  modal.querySelector("#save-comment").addEventListener("click", () => {
    const symbol = modal.querySelector("#comment-symbol").textContent;
    const text = modal.querySelector("#comment-text").value;
    setComment(symbol, text);
    modal.remove();
  });
  return modal;
}

function showComment(symbol) {
  if (!commentModal) commentModal = createCommentModal();
  commentModal.querySelector("#comment-symbol").textContent = symbol;
  commentModal.querySelector("#comment-text").value = getComment(symbol);
}

// Watchlist UI – simple list at the bottom of the page
function renderWatchlist() {
  const containerId = "watchlist-container";
  let container = document.getElementById(containerId);
  if (!container) {
    container = document.createElement("div");
    container.id = containerId;
    container.className = "watchlist-panel";
    document.body.appendChild(container);
  }
  const list = getWatchlist();
  container.innerHTML = `<h4>Watchlist</h4><ul>${list
    .map(
      (sym) =>
        `<li>${sym} <button class="remove-watch" data-symbol="${sym}">✖</button></li>`,
    )
    .join("")}</ul>`;
  container.querySelectorAll(".remove-watch").forEach((btn) => {
    btn.addEventListener("click", () => {
      removeFromWatchlist(btn.dataset.symbol);
      renderWatchlist();
    });
  });
}

// Attach global listeners (delegated)
document.addEventListener("click", (e) => {
  const target = e.target;
  if (target.matches(".sparkline-click")) {
    const points = JSON.parse(target.dataset.points);
    showSparkline(points);
  }
  if (target.matches(".watchlist-add")) {
    addToWatchlist(target.dataset.symbol);
    renderWatchlist();
  }
  if (target.matches(".comment-btn")) {
    showComment(target.dataset.symbol);
  }
  if (target.matches(".share-btn")) {
    const symbol = target.dataset.symbol;
    setSelectedStock(symbol);
    const shareUrl =
      `${window.location.origin}${window.location.pathname}?state=` +
      btoa(JSON.stringify({ watchlist: getWatchlist(), selected: symbol }));
    navigator.clipboard
      .writeText(shareUrl)
      .then(() => alert("Share link copied to clipboard"));
  }
});

// Initialise watchlist on page load
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", renderWatchlist);
} else {
  renderWatchlist();
}
