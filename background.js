"use strict";

const CONTEXT_MENU_ID = "yt-quick-search-selection";
const STORAGE_KEY = "recentSearches";
const MAX_HISTORY = 10;
const YOUTUBE_SEARCH_URL = "https://www.youtube.com/results?search_query=";

function buildSearchUrl(keyword) {
  return YOUTUBE_SEARCH_URL + encodeURIComponent(keyword);
}

async function addToHistory(rawKeyword) {
  const keyword = (rawKeyword || "").trim();
  if (!keyword) return;
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const current = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
  const deduped = current.filter(
    (item) => item.toLowerCase() !== keyword.toLowerCase()
  );
  deduped.unshift(keyword);
  await chrome.storage.local.set({
    [STORAGE_KEY]: deduped.slice(0, MAX_HISTORY),
  });
}

function createContextMenu() {
  chrome.contextMenus.create(
    {
      id: CONTEXT_MENU_ID,
      title: chrome.i18n.getMessage("contextMenuTitle") || 'Search YouTube for "%s"',
      contexts: ["selection"],
    },
    () => {
      // Swallow "duplicate id" errors that occur on reload during dev.
      void chrome.runtime.lastError;
    }
  );
}

chrome.runtime.onInstalled.addListener(createContextMenu);
chrome.runtime.onStartup.addListener(createContextMenu);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  const selection = (info.selectionText || "").trim();
  if (!selection) return;

  await addToHistory(selection);

  await chrome.tabs.create({
    url: buildSearchUrl(selection),
    active: false,
    index: tab ? tab.index + 1 : undefined,
    openerTabId: tab ? tab.id : undefined,
  });
});
