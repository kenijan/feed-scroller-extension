// background.js — FeedScroller v2 Service Worker
'use strict';

// Relay messages from the popup to the active tab's content script
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'FROM_POPUP') {
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab) { sendResponse({ error: 'no active tab' }); return; }

        // Try sending to existing content script
        try {
          const resp = await chrome.tabs.sendMessage(tab.id, msg.payload);
          sendResponse(resp);
        } catch {
          // Content script not loaded yet — inject it
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['content.js'],
          });
          // Small delay then retry
          await new Promise(r => setTimeout(r, 300));
          try {
            const resp = await chrome.tabs.sendMessage(tab.id, msg.payload);
            sendResponse(resp);
          } catch (e2) {
            sendResponse({ error: 'Inject failed: ' + e2.message });
          }
        }
      } catch (e) {
        sendResponse({ error: e.message });
      }
    })();
    return true;
  }
});

// Keep SW alive during automation
chrome.runtime.onInstalled.addListener(() => {
  console.log('[FeedScroller] Installed v2.0');
});