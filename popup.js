"use strict";

const STORAGE_KEY = "recentSearches";
const MAX_HISTORY = 10;
const TRUNCATE_AT = 20;
const YOUTUBE_SEARCH_URL = "https://www.youtube.com/results?search_query=";

const els = {
  form: document.getElementById("search-form"),
  input: document.getElementById("search-input"),
  heading: document.getElementById("history-heading"),
  row: document.getElementById("history-row"),
  clear: document.getElementById("clear-history"),
};

/* ---------- i18n ---------- */
// Localize UI text and attributes using Chrome extension internationalization.
function applyI18n() {
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    const msg = chrome.i18n.getMessage(node.dataset.i18n);
    if (msg) node.textContent = msg;
  });
  document.querySelectorAll("[data-i18n-attr]").forEach((node) => {
    const [attr, key] = node.dataset.i18nAttr.split(":");
    const msg = chrome.i18n.getMessage(key);
    if (attr && msg) node.setAttribute(attr, msg);
  });
  document.documentElement.lang = chrome.i18n.getUILanguage() || "en";
}

/* ---------- Storage ---------- */
// Persist and retrieve recent search history in Chrome local storage.
async function getHistory() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const list = data[STORAGE_KEY];
  return Array.isArray(list) ? list : [];
}

async function setHistory(list) {
  await chrome.storage.local.set({ [STORAGE_KEY]: list });
}

async function addToHistory(rawKeyword) {
  const keyword = rawKeyword.trim();
  if (!keyword) return;
  const current = await getHistory();
  const deduped = current.filter(
    (item) => item.toLowerCase() !== keyword.toLowerCase()
  );
  deduped.unshift(keyword);
  await setHistory(deduped.slice(0, MAX_HISTORY));
}

async function removeFromHistory(keyword) {
  const current = await getHistory();
  const next = current.filter(
    (item) => item.toLowerCase() !== keyword.toLowerCase()
  );
  await setHistory(next);
}

/* ---------- Search ---------- */
// Build and execute YouTube search requests from the popup input.
function buildSearchUrl(keyword) {
  return YOUTUBE_SEARCH_URL + encodeURIComponent(keyword);
}

async function runSearchFromPopup(keyword) {
  const trimmed = keyword.trim();
  if (!trimmed) return;
  await addToHistory(trimmed);
  await chrome.tabs.create({ url: buildSearchUrl(trimmed), active: true });
  window.close();
}

/* ---------- Rendering ---------- */
// Render the search history UI and manage visible/hide states.
function truncate(text) {
  if (text.length <= TRUNCATE_AT) return text;
  return text.slice(0, TRUNCATE_AT) + "…";
}

function renderHistory(list) {
  els.row.replaceChildren();

  const isEmpty = list.length === 0;
  els.heading.hidden = isEmpty;
  els.row.hidden = isEmpty;
  els.clear.hidden = isEmpty;
  if (isEmpty) return;

  const searchAriaTemplate =
    chrome.i18n.getMessage("historyItemAria", ["%KEYWORD%"]) ||
    'Search YouTube for "%KEYWORD%"';
  const removeAriaTemplate =
    chrome.i18n.getMessage("historyItemRemoveAria", ["%KEYWORD%"]) ||
    'Remove "%KEYWORD%" from history';

  const fragment = document.createDocumentFragment();
  list.forEach((keyword) => {
    const chip = document.createElement("div");
    chip.className = "history-chip";
    chip.setAttribute("role", "listitem");

    const label = document.createElement("button");
    label.type = "button";
    label.className = "history-chip-label";
    label.dataset.keyword = keyword;
    label.textContent = truncate(keyword);
    label.title = keyword;
    label.setAttribute(
      "aria-label",
      searchAriaTemplate.replace("%KEYWORD%", keyword)
    );

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "history-chip-remove";
    remove.dataset.keyword = keyword;
    remove.dataset.action = "remove";
    remove.title = removeAriaTemplate.replace("%KEYWORD%", keyword);
    remove.setAttribute(
      "aria-label",
      removeAriaTemplate.replace("%KEYWORD%", keyword)
    );
    remove.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
      '<circle cx="8" cy="8" r="7" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" />' +
      '<path d="M5 5 L11 11 M11 5 L5 11" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />' +
      "</svg>";

    chip.appendChild(label);
    chip.appendChild(remove);
    fragment.appendChild(chip);
  });
  els.row.appendChild(fragment);
}

async function refreshHistory() {
  renderHistory(await getHistory());
}

/* ---------- Drag-to-scroll ---------- */
// Enable horizontal drag and wheel scrolling for the history chip row.
function enableDragScroll(row) {
  let isDown = false;
  let startX = 0;
  let startScroll = 0;
  let moved = false;

  row.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    isDown = true;
    moved = false;
    startX = e.clientX;
    startScroll = row.scrollLeft;
    row.classList.add("is-dragging");
  });

  row.addEventListener("pointermove", (e) => {
    if (!isDown) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 3) moved = true;
    row.scrollLeft = startScroll - dx;
  });

  const end = () => {
    isDown = false;
    row.classList.remove("is-dragging");
  };
  row.addEventListener("pointerup", end);
  row.addEventListener("pointercancel", end);
  row.addEventListener("pointerleave", end);

  // Suppress the chip click that would otherwise fire after a drag.
  row.addEventListener(
    "click",
    (e) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    },
    true
  );

  // Convert vertical wheel to horizontal scroll.
  row.addEventListener(
    "wheel",
    (e) => {
      if (e.deltaY === 0) return;
      row.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false }
  );
}

/* ---------- Events ---------- */
// Attach event handlers for form submission, chip clicks, keyboard navigation, and storage updates.
function bindEvents() {
  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    runSearchFromPopup(els.input.value);
  });

  els.row.addEventListener("click", async (e) => {
    const removeBtn = e.target.closest(".history-chip-remove");
    if (removeBtn) {
      e.preventDefault();
      e.stopPropagation();
      await removeFromHistory(removeBtn.dataset.keyword);
      return;
    }
    const label = e.target.closest(".history-chip-label");
    if (label) {
      runSearchFromPopup(label.dataset.keyword);
    }
  });

  // Keyboard navigation across chip labels with arrow keys (Tab already
  // works natively across both the label and the remove button).
  els.row.addEventListener("keydown", (e) => {
    const labels = Array.from(els.row.querySelectorAll(".history-chip-label"));
    const idx = labels.indexOf(document.activeElement);
    if (idx === -1) return;
    if (e.key === "ArrowRight" && idx < labels.length - 1) {
      labels[idx + 1].focus();
      e.preventDefault();
    } else if (e.key === "ArrowLeft" && idx > 0) {
      labels[idx - 1].focus();
      e.preventDefault();
    } else if (e.key === "Home") {
      labels[0].focus();
      e.preventDefault();
    } else if (e.key === "End") {
      labels[labels.length - 1].focus();
      e.preventDefault();
    }
  });

  els.clear.addEventListener("click", async (e) => {
    e.preventDefault();
    await setHistory([]);
    await refreshHistory();
    els.input.focus();
  });

  // Live-refresh if storage is mutated elsewhere (e.g. background.js after
  // a context-menu search).
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[STORAGE_KEY]) {
      renderHistory(changes[STORAGE_KEY].newValue || []);
    }
  });
}

/* ---------- Init ---------- */
// Initialize the popup by applying localization, binding event listeners, and loading history.
document.addEventListener("DOMContentLoaded", async () => {
  applyI18n();
  bindEvents();
  enableDragScroll(els.row);
  await refreshHistory();
  els.input.focus();
  els.input.select();
});
