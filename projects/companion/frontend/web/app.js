const STORAGE_KEYS = {
  goals: "companion.goals.v1",
  events: "companion.events.v1"
};

const goalList = document.querySelector("#goal-list");
const eventList = document.querySelector("#event-list");
const toast = document.querySelector("#toast");
let goals = loadItems(STORAGE_KEYS.goals);
let events = loadItems(STORAGE_KEYS.events);
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3600);
}

function loadItems(key) {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return [];
    const items = JSON.parse(saved);
    if (!Array.isArray(items)) throw new Error("Saved data is not a list.");
    return items;
  } catch {
    showToast("Saved plans could not be read. You can still add new ones on this device.");
    return [];
  }
}

function saveItems(key, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch {
    showToast("Could not save your changes on this device. Check your available storage.");
    return false;
  }
}

function updateSummary() {
  document.querySelector("#goal-count").textContent = goals.filter((goal) => !goal.completed).length;
  const today = localDateKey(new Date());
  document.querySelector("#event-count").textContent = events.filter((event) => event.date === today).length;
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderGoals() {
  goalList.replaceChildren();
  document.querySelector("#goal-empty").hidden = goals.length > 0;
  for (const goal of goals) {
    const row = document.createElement("li");
    row.className = `goal-row${goal.completed ? " completed" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "goal-check";
    checkbox.checked = Boolean(goal.completed);
    checkbox.setAttribute("aria-label", `Mark ${goal.text} as ${goal.completed ? "incomplete" : "complete"}`);
    checkbox.addEventListener("change", () => {
      const nextGoals = goals.map((item) => item.id === goal.id ? { ...item, completed: checkbox.checked } : item);
      if (saveItems(STORAGE_KEYS.goals, nextGoals)) {
        goals = nextGoals;
        renderGoals();
      } else {
        checkbox.checked = goal.completed;
      }
    });

    const text = document.createElement("span");
    text.className = "goal-text";
    text.textContent = goal.text;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete-button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Delete goal: ${goal.text}`);
    remove.addEventListener("click", () => {
      const nextGoals = goals.filter((item) => item.id !== goal.id);
      if (saveItems(STORAGE_KEYS.goals, nextGoals)) {
        goals = nextGoals;
        renderGoals();
      }
    });

    row.append(checkbox, text, remove);
    goalList.append(row);
  }
  updateSummary();
}

function renderEvents() {
  const today = localDateKey(new Date());
  const todaysEvents = events
    .filter((event) => event.date === today)
    .sort((a, b) => a.time.localeCompare(b.time));
  eventList.replaceChildren();
  document.querySelector("#event-empty").hidden = todaysEvents.length > 0;

  for (const event of todaysEvents) {
    const row = document.createElement("li");
    row.className = "event-row";
    const time = document.createElement("time");
    time.className = "event-time";
    time.dateTime = event.time;
    time.textContent = formatTime(event.time);
    const title = document.createElement("span");
    title.className = "event-name";
    title.textContent = event.title;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete-button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Delete plan: ${event.title}`);
    remove.addEventListener("click", () => {
      const nextEvents = events.filter((item) => item.id !== event.id);
      if (saveItems(STORAGE_KEYS.events, nextEvents)) {
        events = nextEvents;
        renderEvents();
      }
    });
    row.append(time, title, remove);
    eventList.append(row);
  }
  updateSummary();
}

function formatTime(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

document.querySelector("#goal-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#goal-input");
  const text = input.value.trim();
  if (!text) return;
  const nextGoals = [...goals, { id: crypto.randomUUID(), text, completed: false }];
  if (saveItems(STORAGE_KEYS.goals, nextGoals)) {
    goals = nextGoals;
    input.value = "";
    renderGoals();
  }
});

document.querySelector("#event-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const titleInput = document.querySelector("#event-title");
  const timeInput = document.querySelector("#event-time");
  const title = titleInput.value.trim();
  if (!title || !timeInput.value) return;
  const nextEvents = [...events, {
    id: crypto.randomUUID(),
    title,
    time: timeInput.value,
    date: new Date().toLocaleDateString("en-CA")
  }];
  if (saveItems(STORAGE_KEYS.events, nextEvents)) {
    events = nextEvents;
    titleInput.value = "";
    timeInput.value = "";
    renderEvents();
  }
});

function appendMessage(role, text, className = "") {
  const message = document.createElement("div");
  message.className = `message ${role}${className ? ` ${className}` : ""}`;
  message.textContent = text;
  document.querySelector("#chat-messages").append(message);
  message.scrollIntoView({ block: "nearest", behavior: "smooth" });
  return message;
}

async function sendMessage(text) {
  const message = text.trim();
  if (!message) return;
  appendMessage("user", message);
  const pending = appendMessage("assistant", "Taking a moment to think…", "pending");
  const button = document.querySelector("#send-button");
  button.disabled = true;
  try {
    const response = await fetch("http://localhost:8082/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message })
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || "I couldn't reach the AI service just now.");
    }
    pending.textContent = result.reply;
    pending.classList.remove("pending");
  } catch (error) {
    pending.textContent = error.message || "I couldn't reach your Companion. Please try again.";
    pending.classList.remove("pending");
    pending.classList.add("error");
  } finally {
    button.disabled = false;
    document.querySelector("#chat-input").focus();
  }
}

document.querySelector("#chat-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#chat-input");
  const message = input.value;
  if (!message.trim()) return;
  input.value = "";
  sendMessage(message);
});

document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt));
});

document.querySelector("#today-date").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "long", month: "long", day: "numeric"
}).format(new Date());
const hour = new Date().getHours();
const greeting = document.querySelector("#greeting");
const greetingText = hour < 12 ? "Make this morning " : hour < 18 ? "Make today " : "End today with ";
const greetingEmphasis = document.createElement("em");
greeting.textContent = greetingText;
greetingEmphasis.textContent = hour < 18 ? "count." : "intention.";
greeting.append(greetingEmphasis);

document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
  });
});

renderGoals();
renderEvents();
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/service-worker.js")
    .catch(() => showToast("Offline access is unavailable in this browser right now.")));
}
