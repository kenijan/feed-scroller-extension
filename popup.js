// popup.js — FeedScroller v2 Popup Controller
'use strict';

async function sendToTab(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'FROM_POPUP', payload }, (resp) => {
      if (chrome.runtime.lastError) {
        resolve({ error: chrome.runtime.lastError.message });
      } else {
        resolve(resp || {});
      }
    });
  });
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function isSupportedPage(url) {
  return url && (
    url.includes('youtube.com/shorts') ||
    url.includes('instagram.com')
  );
}

function getPlatformFromUrl(url) {
  if (!url) return null;
  if (url.includes('youtube.com/shorts')) return 'youtube';
  if (url.includes('instagram.com')) return 'instagram';
  return null;
}

function platformLabel(p) {
  if (p === 'youtube') return '▶ YT Shorts';
  if (p === 'instagram') return '◈ Instagram';
  return '—';
}
function platformColor(p) {
  if (p === 'youtube') return '#ff4444';
  if (p === 'instagram') return '#c13584';
  return '#475569';
}

async function init() {
  const tab = await getActiveTab();
  const supported = isSupportedPage(tab?.url);
  const platform  = getPlatformFromUrl(tab?.url);

  // Update platform tag
  const platTag = document.getElementById('platform-chip');
  if (platform) {
    platTag.textContent = platformLabel(platform);
    platTag.style.color = platformColor(platform);
    platTag.style.borderColor = platformColor(platform) + '55';
  }

  // Show notice if not on supported page
  const noticeZone = document.getElementById('notice-zone');
  if (!supported) {
    noticeZone.innerHTML = `
      <div class="notice">
        <b>Not on a supported page.</b><br>
        Navigate to YouTube Shorts or Instagram Reels, then click the button below to open the panel.
      </div>
    `;
  }

  // Try to get live status from content script
  if (supported) {
    try {
      const resp = await sendToTab({ type: 'GET_STATUS' });
      if (resp && !resp.error) {
        updateStatus(resp.running, resp.paused);
        if (resp.scrollCount > 0) {
          document.getElementById('footer-scrolls').textContent = `${resp.scrollCount} scrolls this session`;
        }
      }
    } catch {}
  }

  // Open panel button
  document.getElementById('open-panel-btn').addEventListener('click', async () => {
    if (!tab) return;
    const resp = await sendToTab({ type: 'TOGGLE_PANEL' });
    if (!resp || resp.error) {
      // Content script might not be loaded; background will inject it
    }
    window.close();
  });

  // Navigate to YT Shorts
  document.getElementById('nav-yt').addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://www.youtube.com/shorts' });
    window.close();
  });

  // Navigate to IG Reels
  document.getElementById('nav-ig').addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://www.instagram.com/reels/' });
    window.close();
  });
}

function updateStatus(running, paused) {
  const dot  = document.getElementById('status-pulse');
  const text = document.getElementById('status-label');
  if (running && !paused) {
    dot.className  = 'status-pulse running';
    text.className = 'status-label running';
    text.textContent = 'RUNNING';
  } else if (paused) {
    dot.className  = 'status-pulse paused';
    text.className = 'status-label paused';
    text.textContent = 'PAUSED';
  } else {
    dot.className  = 'status-pulse';
    text.className = 'status-label';
    text.textContent = 'IDLE';
  }
}

document.addEventListener('DOMContentLoaded', init);
