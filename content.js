// content.js — FeedScroller v4
// Floating PiP Panel (Shadow DOM) + Automation Engine
// YouTube Shorts ✓  Instagram Reels ✓  video-end trigger ✓  light/dark ✓

(function () {
  'use strict';

  if (window.__feedScrollerV4) { window.__feedScrollerV4.togglePanel(); return; }

  // ═══════════════════════════════════════════════════════════════════════════
  //  STATE
  // ═══════════════════════════════════════════════════════════════════════════
  const S = {
    running:      false,
    paused:       false,
    delay:        30,
    countdown:    30,
    useVideoEnd:  false,
    extractMeta:  true,
    platform:     'unknown',
    scrollCount:  0,
    sessionSecs:  0,
    timer:        null,
    sessionTimer: null,
    videoPoller:  null,
    videoEl:      null,
    vedHandler:   null,
    vedFired:     false,
    metaLog:      [],
    minimized:    false,
    theme:        (localStorage.getItem('fs_theme') || 'dark'),
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  PLATFORM
  // ═══════════════════════════════════════════════════════════════════════════
  function getPlatform() {
    const h = location.hostname, p = location.pathname;
    if (h.includes('youtube') && p.startsWith('/shorts')) return 'youtube';
    if (h.includes('instagram')) return 'instagram';
    return 'unknown';
  }
  function platformLabel(pl) {
    return pl === 'youtube' ? '▶ YT Shorts' : pl === 'instagram' ? '◈ Instagram' : '— Unknown';
  }
  function platformColor(pl) {
    return pl === 'youtube' ? '#ff4545' : pl === 'instagram' ? '#e040fb' : '#475569';
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  FIND THE ACTIVE (PLAYING) VIDEO
  // ═══════════════════════════════════════════════════════════════════════════
  function findActiveVideo() {
    const vids = Array.from(document.querySelectorAll('video'));
    if (!vids.length) return null;

    const playing = vids.find(v =>
      !v.paused && !v.ended && v.readyState >= 2 && v.currentTime > 0
    );
    if (playing) return playing;

    const ready = vids.find(v =>
      isFinite(v.duration) && v.duration > 0 && !v.ended && v.readyState >= 2
    );
    if (ready) return ready;

    return vids.reduce((best, v) => {
      const r = v.getBoundingClientRect();
      const area = r.width * r.height;
      const bestR = best ? best.getBoundingClientRect() : { width: 0, height: 0 };
      return area > bestR.width * bestR.height ? v : best;
    }, null);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  VIDEO-END DETECTION ENGINE
  // ═══════════════════════════════════════════════════════════════════════════
  function startVideoPoller() {
    stopVideoPoller();
    S.videoPoller = setInterval(pollActiveVideo, 250);
  }

  function stopVideoPoller() {
    if (S.videoPoller) { clearInterval(S.videoPoller); S.videoPoller = null; }
    detachVideoEnd();
  }

  function pollActiveVideo() {
    if (!S.running || S.paused) return;
    const active = findActiveVideo();
    if (!active) return;
    if (active !== S.videoEl) {
      detachVideoEnd();
      attachVideoEndTo(active);
    }
  }

  function detachVideoEnd() {
    if (S.videoEl && S.vedHandler) {
      S.videoEl.removeEventListener('timeupdate', S.vedHandler);
      S.videoEl.removeEventListener('ended',      S.vedHandler);
    }
    S.videoEl   = null;
    S.vedHandler = null;
    S.vedFired  = false;
  }

  function attachVideoEndTo(vid) {
    S.videoEl  = vid;
    S.vedFired = false;

    S.vedHandler = function () {
      if (!S.running || S.paused || !S.useVideoEnd || S.vedFired) return;
      if (!isFinite(vid.duration) || vid.duration <= 0) return;

      const remaining = vid.duration - vid.currentTime;
      if (remaining <= 0.5 || vid.ended) {
        S.vedFired = true;
        clearTimer();
        doScroll();
      }
    };

    vid.addEventListener('timeupdate', S.vedHandler);
    vid.addEventListener('ended',      S.vedHandler);
  }

  function attachVideoEnd() {
    if (S.useVideoEnd) {
      startVideoPoller();
    } else {
      detachVideoEnd();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SCROLL — YouTube
  // ═══════════════════════════════════════════════════════════════════════════
  function scrollYouTube() {
    const YT_BTNS = [
      '#navigation-button-down button',
      'ytd-button-renderer[id="navigation-button-down"] button',
      'button[aria-label="Next video"]',
      'yt-icon-button.navigation-button:last-of-type button',
    ];
    for (const sel of YT_BTNS) {
      const b = document.querySelector(sel);
      if (b) { b.click(); return; }
    }
    const player = document.querySelector('#shorts-player, ytd-shorts, #player-container');
    const target = player || document.documentElement;
    target.focus?.();
    ['keydown','keyup'].forEach(t => target.dispatchEvent(new KeyboardEvent(t, {
      bubbles: true, cancelable: true, key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40,
    })));
    const reel = document.querySelector('#reel-video-manager, ytd-shorts #scroll-container');
    if (reel) reel.scrollBy({ top: window.innerHeight, behavior: 'smooth' });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SCROLL — Instagram
  // ═══════════════════════════════════════════════════════════════════════════
  function scrollInstagram() {
    const vid = findActiveVideo();

    const targets = [];
    let node = vid;
    while (node && node !== document.documentElement) { targets.push(node); node = node.parentElement; }
    targets.push(document.body, document);
    targets.forEach(el => {
      try { el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, composed: true, deltaY: 800, deltaX: 0, deltaMode: 0, view: window })); } catch {}
    });

    setTimeout(() => {
      const t = vid || document.body;
      const cx = window.innerWidth / 2;
      const sy = window.innerHeight * 0.70, ey = window.innerHeight * 0.25;
      const mk = (x, y) => { try { return new Touch({ identifier: Date.now() | 0, target: t, clientX: x, clientY: y, pageX: x, pageY: y, radiusX: 1, radiusY: 1 }); } catch { return null; } };
      const fire = (type, y) => { const tc = mk(cx, y); if (!tc) return; try { t.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [tc], targetTouches: type === 'touchend' ? [] : [tc], changedTouches: [tc] })); } catch {} };
      fire('touchstart', sy);
      [1,2,3,4,5,6].forEach(i => setTimeout(() => fire('touchmove', sy + (ey-sy)*(i/6)), i*18));
      setTimeout(() => fire('touchend', ey), 6*18+25);
    }, 60);

    setTimeout(() => {
      document.body.focus?.();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40 }));
    }, 200);

    setTimeout(() => {
      let el = vid?.parentElement;
      while (el && el !== document.body) {
        const { overflowY, overflow } = window.getComputedStyle(el);
        if (/scroll|auto/.test(overflowY + overflow) && el.scrollHeight > el.clientHeight + 50) {
          el.scrollBy({ top: el.clientHeight, behavior: 'smooth' }); return;
        }
        el = el.parentElement;
      }
      window.scrollBy({ top: window.innerHeight, behavior: 'smooth' });
    }, 350);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SCROLL DISPATCH
  // ═══════════════════════════════════════════════════════════════════════════
  function doScroll() {
    const pl = getPlatform();
    if      (pl === 'youtube')   scrollYouTube();
    else if (pl === 'instagram') scrollInstagram();
    else                         window.scrollBy({ top: window.innerHeight, behavior: 'smooth' });
    S.scrollCount++;
    updateFooter();
    setTimeout(afterScroll, 1200);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  METADATA
  // ═══════════════════════════════════════════════════════════════════════════
  function getMeta() {
    const pl  = getPlatform();
    const out = { platform: pl, url: location.href, ts: new Date().toLocaleTimeString(), title: '', creator: '', likes: '', comments: '', duration: '' };
    try {
      if (pl === 'youtube') {
        out.title   = qs('yt-shorts-video-title-view-model h2, h2[class*="ShortsVideoTitle"], ytd-reel-video-renderer h2');
        out.creator = qs('yt-shorts-channel-name-view-model a, #channel-info #channel-name a, #channel-name a');
        out.likes   = qs('like-button-view-model button span[class*="count"], ytd-toggle-button-renderer:first-of-type yt-formatted-string');
        out.comments= qs('button[aria-label*="comment" i] span');
      } else if (pl === 'instagram') {
        out.creator = qs('article header a[role="link"]:not([href*="/p/"]):not([href*="/reel/"]), header section a[tabindex="0"]');
        const cap = document.querySelector('div[class*="_a9zs"] span, span[class*="_aacl"]:not([class*="username"])');
        if (cap) { const raw = (cap.innerText||'').trim(); out.title = raw.length > 90 ? raw.slice(0,90)+'…' : raw; }
        out.likes   = qs('section span[class*="like"], button[aria-label*="like" i] span, a[href*="/liked_by/"] span');
        out.comments= qs('section a[href*="/comments/"] span');
      }
    } catch {}
    const vid = findActiveVideo();
    if (vid && isFinite(vid.duration) && vid.duration > 0)
      out.duration = `${Math.floor(vid.duration/60)}:${String(Math.round(vid.duration%60)).padStart(2,'0')}`;
    return out;
  }

  function qs(sel) {
    for (const s of sel.split(',')) {
      try { const el = document.querySelector(s.trim()); const t = (el?.innerText||el?.textContent||'').trim(); if (t) return t; } catch {}
    }
    return '';
  }
  function fmtSecs(s) { return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`; }

  // ═══════════════════════════════════════════════════════════════════════════
  //  TIMER
  // ═══════════════════════════════════════════════════════════════════════════
  function startTimer() {
    clearTimer(); S.countdown = S.delay; renderCountdown();
    S.timer = setInterval(() => {
      if (!S.running || S.paused) return;
      S.countdown = Math.max(0, S.countdown - 1); renderCountdown();
      if (S.countdown <= 0) { clearTimer(); doScroll(); if (S.running && !S.useVideoEnd) startTimer(); }
    }, 1000);
  }
  function clearTimer() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }

  function startSessionTimer() {
    S.sessionSecs = 0;
    if (S.sessionTimer) clearInterval(S.sessionTimer);
    S.sessionTimer = setInterval(() => { S.sessionSecs++; updateFooter(); }, 1000);
  }
  function stopSessionTimer() { if (S.sessionTimer) { clearInterval(S.sessionTimer); S.sessionTimer = null; } }

  // ═══════════════════════════════════════════════════════════════════════════
  //  AFTER SCROLL
  // ═══════════════════════════════════════════════════════════════════════════
  function afterScroll() {
    if (S.extractMeta) {
      const m = getMeta(); S.metaLog.unshift(m);
      if (S.metaLog.length > 50) S.metaLog.length = 50;
      renderMeta();
    }
    renderStatus();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  ACTIONS
  // ═══════════════════════════════════════════════════════════════════════════
  function actionStart() {
    S.running = true; S.paused = false; S.platform = getPlatform(); S.scrollCount = 0;
    startSessionTimer();
    if (S.extractMeta) { S.metaLog.unshift(getMeta()); renderMeta(); }
    if (S.useVideoEnd) startVideoPoller(); else startTimer();
    renderAll();
  }
  function actionStop() {
    S.running = false; S.paused = false;
    clearTimer(); stopSessionTimer(); stopVideoPoller(); renderAll();
  }
  function actionPause()  { S.paused = true;  renderAll(); }
  function actionResume() {
    S.paused = false;
    if (S.running) { if (S.useVideoEnd) startVideoPoller(); else if (!S.timer) startTimer(); }
    renderAll();
  }
  function actionSkip() {
    if (!S.running) return;
    clearTimer(); doScroll();
    if (!S.useVideoEnd) startTimer();
  }
  function setDelay(sec) {
    S.delay = sec;
    if (S.running && !S.paused && !S.useVideoEnd) { clearTimer(); startTimer(); }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SHADOW DOM PANEL
  // ═══════════════════════════════════════════════════════════════════════════
  const HOST_ID = '__fs_v4_host__';
  let host, shadow;

  // ─────────────────────────────────────────────────────────────────────────
  //  CSS — Premium Glass-Neo Professional Theme
  // ─────────────────────────────────────────────────────────────────────────
  const CSS = `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :host {
      --fs-bg: #0b0b18;
      --fs-surface: rgba(18, 18, 36, 0.78);
      --fs-surface-alt: rgba(22, 22, 48, 0.7);
      --fs-elevated: rgba(26, 26, 54, 0.88);
      --fs-primary: #818cf8;
      --fs-primary-glow: rgba(129, 140, 248, 0.35);
      --fs-primary-soft: rgba(129, 140, 248, 0.08);
      --fs-accent: #f59e0b;
      --fs-success: #34d399;
      --fs-success-soft: rgba(52, 211, 153, 0.08);
      --fs-danger: #f87171;
      --fs-danger-soft: rgba(248, 113, 113, 0.08);
      --fs-warning: #fbbf24;
      --fs-info: #60a5fa;
      --fs-text: #e2e8f0;
      --fs-text-secondary: #94a3b8;
      --fs-text-tertiary: #64748b;
      --fs-border: rgba(99, 102, 241, 0.12);
      --fs-border-hover: rgba(129, 140, 248, 0.3);
      --fs-ring: rgba(129, 140, 248, 0.3);
      --fs-shadow-panel: 0 0 0 1px rgba(99, 102, 241, 0.08), 0 20px 60px rgba(0, 0, 0, 0.7), 0 0 60px rgba(129, 140, 248, 0.06);
      --fs-shadow-pill: 0 8px 30px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(129, 140, 248, 0.18);
      --fs-glass-blur: blur(24px) saturate(180%);
      --fs-transition-ease: cubic-bezier(0.4, 0, 0.2, 1);
      --fs-transition-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
      --fs-transition-smooth: 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      --fs-font-sans: 'Inter', system-ui, -apple-system, sans-serif;
      --fs-font-mono: 'JetBrains Mono', 'Cascadia Code', monospace;
    }

    :host(.light) {
      --fs-bg: #f8fafc;
      --fs-surface: rgba(255, 255, 255, 0.72);
      --fs-surface-alt: rgba(248, 250, 252, 0.75);
      --fs-elevated: rgba(255, 255, 255, 0.88);
      --fs-primary: #6366f1;
      --fs-primary-glow: rgba(99, 102, 241, 0.25);
      --fs-primary-soft: rgba(99, 102, 241, 0.07);
      --fs-accent: #d97706;
      --fs-success: #059669;
      --fs-success-soft: rgba(5, 150, 105, 0.07);
      --fs-danger: #dc2626;
      --fs-danger-soft: rgba(220, 38, 38, 0.07);
      --fs-warning: #d97706;
      --fs-info: #2563eb;
      --fs-text: #1e293b;
      --fs-text-secondary: #64748b;
      --fs-text-tertiary: #94a3b8;
      --fs-border: rgba(148, 163, 184, 0.18);
      --fs-border-hover: rgba(99, 102, 241, 0.3);
      --fs-ring: rgba(99, 102, 241, 0.25);
      --fs-shadow-panel: 0 0 0 1px rgba(99, 102, 241, 0.08), 0 16px 40px rgba(0, 0, 0, 0.1);
      --fs-shadow-pill: 0 6px 20px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(99, 102, 241, 0.2);
      --fs-glass-blur: blur(20px) saturate(180%);
    }

    :host {
      all: initial;
      position: fixed;
      z-index: 2147483647;
      right: 20px; bottom: 20px;
      display: block;
      font-family: var(--fs-font-sans);
      pointer-events: none;
    }

    .fs-panel {
      pointer-events: all;
      width: 312px;
      max-height: 640px;
      background: var(--fs-elevated);
      backdrop-filter: var(--fs-glass-blur);
      -webkit-backdrop-filter: var(--fs-glass-blur);
      border: 1px solid var(--fs-border);
      border-radius: 18px;
      box-shadow: var(--fs-shadow-panel);
      overflow: hidden;
      user-select: none;
      display: flex;
      flex-direction: column;
      transition: opacity 0.3s var(--fs-transition-ease), transform 0.3s var(--fs-transition-spring);
      animation: fsPanelEnter 0.5s var(--fs-transition-spring);
    }
    @keyframes fsPanelEnter {
      from { opacity: 0; transform: translateY(16px) scale(0.96); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .fs-panel.hidden { display: none; }

    .fs-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 14px;
      background: var(--fs-surface);
      border-bottom: 1px solid var(--fs-border);
      cursor: grab;
      transition: background 0.3s var(--fs-transition-ease);
    }
    .fs-header:active { cursor: grabbing; }

    .fs-logo { display: flex; align-items: center; gap: 10px; }
    .fs-logo-icon {
      width: 32px; height: 32px; flex-shrink: 0;
      background: linear-gradient(135deg, var(--fs-primary), #7c3aed);
      border-radius: 10px;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 16px var(--fs-primary-glow);
      transition: transform 0.3s var(--fs-transition-spring), box-shadow 0.3s var(--fs-transition-ease);
    }
    .fs-logo-icon svg { width: 16px; height: 16px; }

    .fs-title { font-size: 11.5px; font-weight: 800; color: var(--fs-text); letter-spacing: 0.04em; line-height: 1; }
    .fs-sub { font-size: 7.5px; font-weight: 500; color: var(--fs-text-tertiary); letter-spacing: 0.08em; margin-top: 2px; font-family: var(--fs-font-mono); }

    .fs-header-right { display: flex; align-items: center; gap: 5px; }
    .fs-plat-tag {
      font-size: 7.5px; font-weight: 700; padding: 3px 9px;
      background: var(--fs-primary-soft); border: 1px solid var(--fs-border);
      border-radius: 6px; letter-spacing: 0.06em;
      font-family: var(--fs-font-mono); transition: all 0.3s var(--fs-transition-ease);
    }

    .fs-ico-btn {
      width: 26px; height: 26px;
      background: var(--fs-surface-alt); border: 1px solid var(--fs-border);
      border-radius: 8px; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      color: var(--fs-text-tertiary); transition: all 0.25s var(--fs-transition-spring);
    }
    .fs-ico-btn:hover {
      border-color: var(--fs-border-hover); color: var(--fs-text);
      transform: scale(1.06); box-shadow: 0 2px 10px rgba(0,0,0,0.08);
    }
    .fs-ico-btn:active { transform: scale(0.92); }
    .fs-ico-btn svg { width: 12px; height: 12px; }

    .fs-body {
      padding: 14px 14px 12px;
      display: flex; flex-direction: column; gap: 12px;
      overflow-y: auto; overflow-x: hidden;
      flex: 1;
    }
    .fs-body::-webkit-scrollbar { width: 3px; }
    .fs-body::-webkit-scrollbar-track { background: transparent; }
    .fs-body::-webkit-scrollbar-thumb { background: var(--fs-text-tertiary); border-radius: 2px; opacity: 0.3; }

    .fs-status-card {
      background: var(--fs-surface-alt);
      border: 1px solid var(--fs-border);
      border-radius: 14px;
      padding: 12px 14px;
      display: flex; align-items: center; justify-content: space-between;
      gap: 10px;
      transition: border-color 0.3s var(--fs-transition-ease);
    }
    .fs-status-left { display: flex; align-items: center; gap: 10px; min-width: 0; }

    .fs-dot {
      width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0;
      background: var(--fs-text-tertiary);
      transition: all 0.4s var(--fs-transition-ease);
    }
    .fs-dot.running {
      background: var(--fs-primary);
      box-shadow: 0 0 14px var(--fs-primary-glow);
      animation: fsPulse 2s ease-in-out infinite;
    }
    .fs-dot.paused {
      background: var(--fs-warning);
      box-shadow: 0 0 12px rgba(251, 191, 36, 0.4);
    }
    @keyframes fsPulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.5; transform: scale(0.8); }
    }

    .fs-status-lbl {
      font-size: 10px; font-weight: 700; color: var(--fs-text-tertiary);
      letter-spacing: 0.14em; line-height: 1; text-transform: uppercase;
      font-family: var(--fs-font-mono); transition: color 0.3s var(--fs-transition-ease);
    }
    .fs-status-lbl.running { color: var(--fs-primary); }
    .fs-status-lbl.paused { color: var(--fs-warning); }
    .fs-status-sub {
      font-size: 8px; color: var(--fs-text-tertiary); margin-top: 3px;
      font-family: var(--fs-font-mono); transition: color 0.3s var(--fs-transition-ease);
    }

    .fs-ring-wrap {
      position: relative; width: 50px; height: 50px; flex-shrink: 0;
    }
    .fs-ring-svg { width: 50px; height: 50px; transform: rotate(-90deg); }
    .fs-ring-bg { fill: none; stroke: var(--fs-border); stroke-width: 3; }
    .fs-ring-arc {
      fill: none; stroke: var(--fs-primary); stroke-width: 3;
      stroke-linecap: round; stroke-dasharray: 128.8;
      stroke-dashoffset: 128.8;
      transition: stroke-dashoffset 0.95s linear, stroke 0.3s var(--fs-transition-ease);
    }
    .fs-ring-arc.paused { stroke: var(--fs-warning); }
    .fs-ring-val {
      position: absolute; inset: 0;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
    }
    .fs-ring-num { font-size: 14px; font-weight: 700; color: var(--fs-primary); line-height: 1; font-family: var(--fs-font-mono); }
    .fs-ring-unit { font-size: 7px; color: var(--fs-text-tertiary); margin-top: 1px; }
    .fs-ring-wrap.paused .fs-ring-num { color: var(--fs-warning); }
    .fs-ring-wrap.hidden { display: none; }

    .fs-watch-badge {
      display: flex; align-items: center; gap: 5px;
      font-size: 8px; color: var(--fs-primary); font-weight: 700;
      padding: 4px 10px; border-radius: 7px;
      background: var(--fs-primary-soft); border: 1px solid rgba(129, 140, 248, 0.2);
      font-family: var(--fs-font-mono); letter-spacing: 0.05em;
    }
    .fs-watch-badge svg { width: 10px; height: 10px; }

    .fs-prog-track {
      height: 3px; background: var(--fs-border); border-radius: 2px; overflow: hidden;
    }
    .fs-prog-bar {
      height: 100%; width: 0%;
      background: linear-gradient(90deg, var(--fs-primary), #a78bfa);
      border-radius: 2px; transition: width 0.95s linear;
    }
    .fs-prog-bar.paused { background: var(--fs-warning); transition: none; }

    .fs-controls { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 6px; }

    .fs-btn {
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 5px; padding: 10px 4px; border-radius: 11px;
      cursor: pointer; border: 1px solid; font-family: var(--fs-font-mono);
      font-size: 7.5px; font-weight: 700; letter-spacing: 0.1em;
      transition: all 0.25s var(--fs-transition-spring); position: relative; overflow: hidden;
    }
    .fs-btn::after {
      content: ''; position: absolute; inset: 0; background: currentColor;
      opacity: 0; transition: opacity 0.2s var(--fs-transition-ease);
    }
    .fs-btn:hover:not(:disabled) { transform: translateY(-2px); }
    .fs-btn:hover:not(:disabled)::after { opacity: 0.06; }
    .fs-btn:active:not(:disabled) { transform: scale(0.94); }
    .fs-btn:disabled { opacity: 0.3; cursor: not-allowed; }
    .fs-btn svg { width: 16px; height: 16px; flex-shrink: 0; }

    .fs-btn-start { background: var(--fs-success-soft); border-color: rgba(52,211,153,.25); color: var(--fs-success); }
    .fs-btn-start:hover:not(:disabled) { border-color: var(--fs-success); box-shadow: 0 0 14px rgba(52,211,153,.2); }
    .fs-btn-pause { background: rgba(251,191,36,.08); border-color: rgba(251,191,36,.3); color: var(--fs-warning); }
    .fs-btn-pause:hover:not(:disabled) { border-color: var(--fs-warning); box-shadow: 0 0 14px rgba(251,191,36,.2); }
    .fs-btn-stop  { background: var(--fs-danger-soft); border-color: rgba(248,113,113,.25); color: var(--fs-danger); }
    .fs-btn-stop:hover:not(:disabled)  { border-color: var(--fs-danger); box-shadow: 0 0 14px rgba(248,113,113,.2); }
    .fs-btn-skip  { background: rgba(96,165,250,.08); border-color: rgba(96,165,250,.25); color: var(--fs-info); }
    .fs-btn-skip:hover:not(:disabled)  { border-color: var(--fs-info); box-shadow: 0 0 14px rgba(96,165,250,.2); }

    .fs-divider { height: 1px; background: var(--fs-border); margin: 0 -14px; }

    .fs-sec-lbl {
      font-size: 8px; font-weight: 700; color: var(--fs-text-tertiary);
      letter-spacing: 0.16em; text-transform: uppercase;
      display: flex; align-items: center; gap: 8px;
      font-family: var(--fs-font-mono);
    }
    .fs-sec-lbl::after { content: ''; flex: 1; height: 1px; background: var(--fs-border); }

    .fs-presets { display: flex; gap: 5px; flex-wrap: wrap; }
    .fs-preset {
      flex: 1; min-width: 38px;
      padding: 7px 6px;
      background: var(--fs-surface-alt); border: 1px solid var(--fs-border);
      border-radius: 8px; cursor: pointer;
      font-family: var(--fs-font-mono); font-size: 9px; font-weight: 600;
      color: var(--fs-text-secondary); transition: all 0.25s var(--fs-transition-spring);
    }
    .fs-preset:hover { border-color: var(--fs-border-hover); color: var(--fs-text); transform: translateY(-1px); }
    .fs-preset.active {
      background: var(--fs-primary-soft); border-color: var(--fs-primary);
      color: var(--fs-primary); box-shadow: 0 0 10px var(--fs-primary-glow);
    }

    .fs-custom-row { display: flex; align-items: center; gap: 6px; margin-top: 6px; }
    .fs-custom-input {
      flex: 1; background: var(--fs-surface-alt); border: 1px solid var(--fs-border-hover);
      border-radius: 8px; padding: 7px 10px;
      font-family: var(--fs-font-mono); font-size: 11px; font-weight: 500;
      color: var(--fs-text); outline: none; transition: border-color 0.25s var(--fs-transition-ease);
    }
    .fs-custom-input:focus { border-color: var(--fs-primary); box-shadow: 0 0 0 3px var(--fs-ring); }
    .fs-cust-unit { font-size: 9px; color: var(--fs-text-tertiary); font-family: var(--fs-font-mono); }
    .fs-apply-btn {
      padding: 7px 12px;
      background: var(--fs-primary-soft); border: 1px solid var(--fs-primary);
      border-radius: 8px; cursor: pointer;
      font-family: var(--fs-font-mono); font-size: 10px; font-weight: 700;
      color: var(--fs-primary); transition: all 0.25s var(--fs-transition-spring);
    }
    .fs-apply-btn:hover { background: var(--fs-primary); color: #fff; }

    .fs-toggle-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 9px 12px;
      background: var(--fs-surface-alt); border: 1px solid var(--fs-border);
      border-radius: 11px; cursor: pointer; transition: all 0.25s var(--fs-transition-spring);
    }
    .fs-toggle-row:hover { border-color: var(--fs-border-hover); transform: translateX(2px); }
    .fs-tgl-info { display: flex; flex-direction: column; gap: 2px; }
    .fs-tgl-name { font-size: 10px; font-weight: 600; color: var(--fs-text); }
    .fs-tgl-hint { font-size: 8px; color: var(--fs-text-tertiary); }

    .fs-sw { position: relative; width: 36px; height: 20px; flex-shrink: 0; display: grid; }
    .fs-sw input { grid-area: 1/1; opacity: 0; width: 0; height: 0; position: absolute; }
    .fs-sw-track {
      grid-area: 1/1; background: var(--fs-border); border-radius: 11px;
      transition: background 0.25s var(--fs-transition-ease);
    }
    .fs-sw-knob {
      grid-area: 1/1; align-self: start; justify-self: start;
      margin: 2px; width: 16px; height: 16px;
      background: var(--fs-text-tertiary); border-radius: 50%; z-index: 1;
      transition: transform 0.3s var(--fs-transition-spring), background 0.25s var(--fs-transition-ease), box-shadow 0.25s var(--fs-transition-ease);
    }
    .fs-sw input:checked ~ .fs-sw-track { background: var(--fs-primary); }
    .fs-sw input:checked ~ .fs-sw-knob {
      transform: translateX(16px); background: #fff;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    }

    .fs-meta-header { display: flex; align-items: center; justify-content: space-between; cursor: pointer; }
    .fs-meta-header-l { display: flex; align-items: center; gap: 8px; }
    .fs-meta-badge {
      font-size: 8px; font-weight: 700; padding: 2px 8px;
      background: var(--fs-primary-soft); border: 1px solid var(--fs-primary);
      color: var(--fs-primary); border-radius: 6px; font-family: var(--fs-font-mono);
    }
    .fs-meta-acts { display: flex; gap: 4px; align-items: center; }
    .fs-micro {
      padding: 3px 8px; background: var(--fs-surface-alt); border: 1px solid var(--fs-border);
      border-radius: 6px; cursor: pointer;
      font-family: var(--fs-font-mono); font-size: 8px; color: var(--fs-text-secondary);
      transition: all 0.25s var(--fs-transition-spring);
    }
    .fs-micro:hover { border-color: var(--fs-border-hover); color: var(--fs-text); }
    .fs-micro.danger:hover { border-color: var(--fs-danger); color: var(--fs-danger); }
    .fs-chevron { font-size: 10px; color: var(--fs-text-tertiary); transition: transform 0.3s var(--fs-transition-spring); line-height: 1; }
    .fs-chevron.open { transform: rotate(180deg); }

    .fs-meta-body { display: flex; flex-direction: column; gap: 7px; margin-top: 8px; }
    .fs-meta-card {
      border-radius: 12px; overflow: hidden; border: 1px solid var(--fs-border);
      transition: border-color 0.3s var(--fs-transition-ease);
    }
    .fs-meta-plat-stripe { height: 3px; width: 100%; }
    .fs-meta-card-inner {
      background: var(--fs-surface-alt); padding: 10px 12px;
      display: flex; flex-direction: column; gap: 5px;
    }
    .fs-meta-ts { font-size: 7.5px; color: var(--fs-text-tertiary); letter-spacing: 0.08em; font-family: var(--fs-font-mono); }
    .fs-meta-row { display: flex; gap: 8px; align-items: flex-start; }
    .fs-meta-key { font-size: 7.5px; font-weight: 700; color: var(--fs-text-tertiary); letter-spacing: 0.1em; min-width: 60px; text-transform: uppercase; font-family: var(--fs-font-mono); }
    .fs-meta-val { font-size: 9px; color: var(--fs-text-secondary); line-height: 1.45; word-break: break-word; }
    .fs-meta-val.hi { color: var(--fs-primary); font-weight: 600; }

    .fs-log-wrap { max-height: 140px; overflow-y: auto; }
    .fs-log-wrap::-webkit-scrollbar { width: 3px; }
    .fs-log-wrap::-webkit-scrollbar-thumb { background: var(--fs-text-tertiary); border-radius: 2px; }
    .fs-log-sep { font-size: 7.5px; color: var(--fs-text-tertiary); text-align: center; margin: 6px 0; font-family: var(--fs-font-mono); }
    .fs-log { display: flex; flex-direction: column; gap: 5px; }
    .fs-log-item {
      background: var(--fs-surface); border: 1px solid var(--fs-border);
      border-radius: 9px; padding: 7px 10px; transition: border-color 0.2s var(--fs-transition-ease);
    }
    .fs-log-item:hover { border-color: var(--fs-border-hover); }
    .fs-log-item-top { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; }
    .fs-log-creator { font-size: 9px; color: var(--fs-primary); font-weight: 700; font-family: var(--fs-font-mono); }
    .fs-log-ts { font-size: 7.5px; color: var(--fs-text-tertiary); font-family: var(--fs-font-mono); }
    .fs-log-caption { font-size: 8px; color: var(--fs-text-secondary); line-height: 1.4; }

    .fs-footer {
      display: flex; align-items: center; justify-content: space-between;
      padding: 6px 0 2px; border-top: 1px solid var(--fs-border);
      font-size: 8px; color: var(--fs-text-tertiary); font-family: var(--fs-font-mono); letter-spacing: 0.04em;
    }

    .fs-pill {
      pointer-events: all;
      display: flex; align-items: center; gap: 8px;
      background: var(--fs-elevated); backdrop-filter: var(--fs-glass-blur);
      -webkit-backdrop-filter: var(--fs-glass-blur);
      border: 1px solid var(--fs-border); border-radius: 100px;
      padding: 9px 16px 9px 11px; cursor: pointer;
      box-shadow: var(--fs-shadow-pill); transition: all 0.3s var(--fs-transition-spring);
    }
    .fs-pill:hover { border-color: var(--fs-primary); transform: scale(1.03); box-shadow: 0 8px 30px var(--fs-primary-glow); }
    .fs-pill-icon {
      width: 22px; height: 22px; border-radius: 7px;
      background: linear-gradient(135deg, var(--fs-primary), #7c3aed);
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .fs-pill-icon svg { width: 11px; height: 11px; }
    .fs-pill-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--fs-text-tertiary); transition: background 0.3s var(--fs-transition-ease); }
    .fs-pill-dot.running { background: var(--fs-primary); animation: fsPulse 2s ease-in-out infinite; }
    .fs-pill-dot.paused { background: var(--fs-warning); }
    .fs-pill-lbl { font-size: 9px; font-weight: 700; color: var(--fs-text-secondary); font-family: var(--fs-font-mono); letter-spacing: 0.08em; }
    .fs-pill-lbl.running { color: var(--fs-primary); }
    .fs-pill-lbl.paused { color: var(--fs-warning); }
    .fs-pill-cd { font-size: 9px; color: var(--fs-text-tertiary); font-weight: 600; font-family: var(--fs-font-mono); }
    .fs-pill-cd b { color: var(--fs-primary); }
  `;

  // ─────────────────────────────────────────────────────────────────────────
  //  HTML — Premium Panel Markup
  // ─────────────────────────────────────────────────────────────────────────
  function panelHTML() { return `
    <div class="fs-panel" id="fs-panel">
      <div class="fs-header" id="fs-header">
        <div class="fs-logo">
          <div class="fs-logo-icon">
            <svg viewBox="0 0 20 20" fill="none"><path d="M4 3l12 7-12 7V3z" fill="#fff" fill-opacity="0.95"/><rect x="16.5" y="3" width="2" height="14" rx="1" fill="#fff" fill-opacity="0.7"/></svg>
          </div>
          <div>
            <div class="fs-title">FEEDSCROLLER</div>
            <div class="fs-sub">PiP AUTO SCROLL v4</div>
          </div>
        </div>
        <div class="fs-header-right">
          <span class="fs-plat-tag" id="fs-plat">—</span>
          <button class="fs-ico-btn" id="fs-theme-btn" title="Toggle theme">
            <svg id="fs-icon-moon" viewBox="0 0 14 14"><path d="M11.5 7.5A5 5 0 01 6.5 2.5 5 5 0 10 11.5 7.5z" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <svg id="fs-icon-sun" viewBox="0 0 14 14" style="display:none"><circle cx="7" cy="7" r="2.8" stroke="currentColor" stroke-width="1.3"/><g stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><line x1="7" y1="1" x2="7" y2="2.5"/><line x1="7" y1="11.5" x2="7" y2="13"/><line x1="1" y1="7" x2="2.5" y2="7"/><line x1="11.5" y1="7" x2="13" y2="7"/></g></svg>
          </button>
          <button class="fs-ico-btn" id="fs-min-btn" title="Minimize">
            <svg viewBox="0 0 14 14"><rect x="2" y="6.5" width="10" height="1.5" rx="0.75" fill="currentColor"/></svg>
          </button>
          <button class="fs-ico-btn" id="fs-close-btn" title="Hide">
            <svg viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          </button>
        </div>
      </div>

      <div class="fs-body">
        <div class="fs-status-card" id="fs-status-card">
          <div class="fs-status-left">
            <span class="fs-dot" id="fs-dot"></span>
            <div class="fs-status-info">
              <div class="fs-status-lbl" id="fs-status-lbl">IDLE</div>
              <div class="fs-status-sub" id="fs-status-sub">ready to start</div>
            </div>
          </div>
          <div class="fs-ring-wrap hidden" id="fs-ring-wrap">
            <svg class="fs-ring-svg" viewBox="0 0 50 50">
              <circle class="fs-ring-bg" cx="25" cy="25" r="20.5"/>
              <circle class="fs-ring-arc" cx="25" cy="25" r="20.5" id="fs-ring-arc"/>
            </svg>
            <div class="fs-ring-val"><span class="fs-ring-num" id="fs-ring-num">--</span><span class="fs-ring-unit">SEC</span></div>
          </div>
          <div class="fs-watch-badge hidden" id="fs-watch-badge">
            <svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" stroke="currentColor" stroke-width="1.2" fill="none"/><path d="M4.5 4l4 2-4 2V4z" fill="currentColor"/></svg>
            WATCHING
          </div>
        </div>

        <div class="fs-prog-track"><div class="fs-prog-bar" id="fs-prog"></div></div>
        <div class="fs-divider"></div>

        <div class="fs-controls">
          <button class="fs-btn fs-btn-start" id="fs-start"><svg viewBox="0 0 16 16"><path d="M3 2.5l10 5.5-10 5.5V2.5z" fill="currentColor"/></svg>START</button>
          <button class="fs-btn fs-btn-pause" id="fs-pause" disabled>
            <svg id="fs-ico-pause" viewBox="0 0 16 16"><rect x="3" y="2" width="3.5" height="12" rx="1.5" fill="currentColor"/><rect x="9.5" y="2" width="3.5" height="12" rx="1.5" fill="currentColor"/></svg>
            <svg id="fs-ico-resume" viewBox="0 0 16 16" style="display:none"><path d="M3 2.5l10 5.5-10 5.5V2.5z" fill="currentColor"/></svg>
            <span id="fs-pause-lbl">PAUSE</span>
          </button>
          <button class="fs-btn fs-btn-stop" id="fs-stop" disabled><svg viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" fill="currentColor"/></svg>STOP</button>
          <button class="fs-btn fs-btn-skip" id="fs-skip" disabled><svg viewBox="0 0 16 16"><path d="M2 2.5l8 5.5-8 5.5V2.5z" fill="currentColor"/><rect x="12" y="2" width="2.5" height="12" rx="1" fill="currentColor"/></svg>SKIP</button>
        </div>

        <div class="fs-divider"></div>

        <div>
          <div class="fs-sec-lbl" style="margin-bottom:8px">DELAY</div>
          <div class="fs-presets" id="fs-presets">
            <button class="fs-preset" data-v="10">10s</button>
            <button class="fs-preset" data-v="20">20s</button>
            <button class="fs-preset active" data-v="30">30s</button>
            <button class="fs-preset" data-v="45">45s</button>
            <button class="fs-preset" data-v="60">60s</button>
            <button class="fs-preset" data-v="custom">···</button>
          </div>
          <div class="fs-custom-row" id="fs-custom-row" style="display:none">
            <input class="fs-custom-input" id="fs-custom-input" type="number" min="5" max="600" value="30" placeholder="sec"/>
            <span class="fs-cust-unit">s</span>
            <button class="fs-apply-btn" id="fs-apply">✓</button>
          </div>
        </div>

        <div class="fs-divider"></div>

        <div>
          <div class="fs-sec-lbl" style="margin-bottom:8px">OPTIONS</div>
          <div style="display:flex;flex-direction:column;gap:7px">
            <label class="fs-toggle-row">
              <div class="fs-tgl-info"><span class="fs-tgl-name">⏱ Video-end trigger</span><span class="fs-tgl-hint">Scroll when current video ends</span></div>
              <div class="fs-sw"><input type="checkbox" id="fs-opt-ve"/><div class="fs-sw-track"></div><div class="fs-sw-knob"></div></div>
            </label>
            <label class="fs-toggle-row">
              <div class="fs-tgl-info"><span class="fs-tgl-name">📋 Extract metadata</span><span class="fs-tgl-hint">Capture creator, title, likes…</span></div>
              <div class="fs-sw"><input type="checkbox" id="fs-opt-meta" checked/><div class="fs-sw-track"></div><div class="fs-sw-knob"></div></div>
            </label>
          </div>
        </div>

        <div class="fs-divider"></div>

        <div>
          <div class="fs-meta-header" id="fs-meta-toggle">
            <div class="fs-meta-header-l">
              <div class="fs-sec-lbl" style="margin:0">CAPTURED</div>
              <span class="fs-meta-badge" id="fs-meta-badge">0</span>
            </div>
            <div class="fs-meta-acts">
              <button class="fs-micro" id="fs-export-btn">⬇ JSON</button>
              <button class="fs-micro danger" id="fs-clear-btn">✕</button>
              <span class="fs-chevron open" id="fs-chevron">▾</span>
            </div>
          </div>
          <div id="fs-meta-body">
            <div class="fs-meta-card empty" id="fs-meta-current">
              <div class="fs-meta-plat-stripe"></div>
              <div class="fs-meta-card-inner"><span class="fs-meta-empty" style="font-size:9px;color:var(--fs-text-tertiary);text-align:center;padding:14px">No video captured yet.<br>Press START to begin.</span></div>
            </div>
            <div class="fs-log-wrap" id="fs-log-wrap" style="display:none">
              <div class="fs-log-sep">─── history ───</div>
              <div class="fs-log" id="fs-log-list"></div>
            </div>
          </div>
        </div>

        <div class="fs-footer">
          <span id="fs-scroll-count">0 scrolls</span>
          <span id="fs-session-dur">0:00</span>
        </div>
      </div>
    </div>

    <div class="fs-pill" id="fs-pill" style="display:none">
      <div class="fs-pill-icon"><svg viewBox="0 0 20 20" fill="none"><path d="M4 3l12 7-12 7V3z" fill="#fff" fill-opacity="0.95"/></svg></div>
      <span class="fs-pill-dot" id="fs-pill-dot"></span>
      <span class="fs-pill-lbl" id="fs-pill-lbl">IDLE</span>
      <span class="fs-pill-cd" id="fs-pill-cd" style="display:none">· <b id="fs-pill-cd-val">--</b>s</span>
    </div>
  `; }

  // ─────────────────────────────────────────────────────────────────────────
  //  BUILD
  // ─────────────────────────────────────────────────────────────────────────
  function buildPanel() {
    document.getElementById(HOST_ID)?.remove();
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed;z-index:2147483647;right:20px;bottom:20px;display:block;pointer-events:none;';
    document.documentElement.appendChild(host);

    shadow = host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    shadow.appendChild(styleEl);

    const root = document.createElement('div');
    root.innerHTML = panelHTML();
    shadow.appendChild(root);

    if (S.theme === 'light') host.classList.add('light');
    applyThemeIcons();

    bindEvents();
    makeDraggable();
    updatePlatformBadge();
    renderAll();
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  EVENTS
  // ─────────────────────────────────────────────────────────────────────────
  function $id(id) { return shadow?.getElementById(id); }

  function bindEvents() {
    $id('fs-start').onclick = () => {
      S.useVideoEnd = $id('fs-opt-ve').checked;
      S.extractMeta = $id('fs-opt-meta').checked;
      actionStart();
    };
    $id('fs-stop').onclick  = actionStop;
    $id('fs-pause').onclick = () => S.paused ? actionResume() : actionPause();
    $id('fs-skip').onclick  = actionSkip;
    $id('fs-min-btn').onclick   = (e) => { e.stopPropagation(); toggleMinimize(); };
    $id('fs-close-btn').onclick = () => { host.style.display = 'none'; };
    $id('fs-pill').onclick      = toggleMinimize;
    $id('fs-theme-btn').onclick = toggleTheme;

    $id('fs-presets').querySelectorAll('.fs-preset').forEach(btn => {
      btn.onclick = () => {
        $id('fs-presets').querySelectorAll('.fs-preset').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const v = btn.dataset.v;
        $id('fs-custom-row').style.display = v === 'custom' ? 'flex' : 'none';
        if (v !== 'custom') setDelay(parseInt(v));
      };
    });
    $id('fs-apply').onclick = () => {
      const v = parseInt($id('fs-custom-input').value);
      if (v >= 5 && v <= 600) { setDelay(v); $id('fs-custom-row').style.display = 'none'; }
    };

    $id('fs-opt-ve').onchange = (e) => {
      S.useVideoEnd = e.target.checked;
      if (S.running) {
        if (S.useVideoEnd) { clearTimer(); startVideoPoller(); }
        else { stopVideoPoller(); if (!S.timer) startTimer(); }
      }
    };
    $id('fs-opt-meta').onchange = (e) => { S.extractMeta = e.target.checked; };

    $id('fs-meta-toggle').onclick = () => {
      const body = $id('fs-meta-body');
      const chev = $id('fs-chevron');
      const open = body.style.display !== 'none';
      body.style.display = open ? 'none' : 'flex';
      chev.classList.toggle('open', !open);
    };
    $id('fs-export-btn').onclick = exportJSON;
    $id('fs-clear-btn').onclick  = () => { S.metaLog = []; renderMeta(); };
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  THEME
  // ─────────────────────────────────────────────────────────────────────────
  function toggleTheme() {
    S.theme = S.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('fs_theme', S.theme);
    host.classList.toggle('light', S.theme === 'light');
    applyThemeIcons();
    updatePlatformBadge();
  }
  function applyThemeIcons() {
    const moon = $id('fs-icon-moon'), sun = $id('fs-icon-sun');
    if (!moon) return;
    moon.style.display = S.theme === 'dark'  ? 'block' : 'none';
    sun.style.display  = S.theme === 'light' ? 'block' : 'none';
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  DRAG
  // ─────────────────────────────────────────────────────────────────────────
  function makeDraggable() {
    const hdr = $id('fs-header');
    let dragging = false, sx, sy, sr, sb;
    const coords = () => { const st = window.getComputedStyle(host); return { r: parseFloat(st.right)||20, b: parseFloat(st.bottom)||20 }; };
    const onMove = (cx, cy) => {
      if (!dragging) return;
      const dx = cx-sx, dy = cy-sy;
      host.style.right  = Math.max(0, Math.min(window.innerWidth  - 310, sr - dx)) + 'px';
      host.style.bottom = Math.max(0, Math.min(window.innerHeight - 60,  sb - dy)) + 'px';
    };
    hdr.addEventListener('mousedown', e => { if (e.target.closest('.fs-ico-btn')) return; dragging=true; sx=e.clientX; sy=e.clientY; const c=coords(); sr=c.r; sb=c.b; e.preventDefault(); });
    document.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
    document.addEventListener('mouseup',   () => { dragging = false; });
    hdr.addEventListener('touchstart', e => { if (e.target.closest('.fs-ico-btn')) return; dragging=true; sx=e.touches[0].clientX; sy=e.touches[0].clientY; const c=coords(); sr=c.r; sb=c.b; }, { passive: true });
    document.addEventListener('touchmove', e => onMove(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    document.addEventListener('touchend', () => { dragging = false; });
  }

  function toggleMinimize() {
    S.minimized = !S.minimized;
    $id('fs-panel').classList.toggle('hidden', S.minimized);
    $id('fs-pill').style.display = S.minimized ? 'flex' : 'none';
    renderPill();
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  RENDER
  // ─────────────────────────────────────────────────────────────────────────
  function renderAll() { renderStatus(); renderControls(); renderPill(); }

  function updatePlatformBadge() {
    const el = $id('fs-plat'); if (!el) return;
    const pl = getPlatform();
    el.textContent   = platformLabel(pl);
    el.style.color   = platformColor(pl);
    el.style.borderColor = platformColor(pl);
  }

  function renderStatus() {
    const dot  = $id('fs-dot');
    const lbl  = $id('fs-status-lbl');
    const sub  = $id('fs-status-sub');
    if (!dot) return;

    const st = S.running ? (S.paused ? 'paused' : 'running') : 'idle';
    dot.className = `fs-dot ${st !== 'idle' ? st : ''}`;
    lbl.className = `fs-status-lbl ${st !== 'idle' ? st : ''}`;
    lbl.textContent = S.running ? (S.paused ? 'PAUSED' : (S.useVideoEnd ? 'WATCHING' : 'RUNNING')) : 'IDLE';

    if (sub) {
      sub.textContent = S.running
        ? (S.paused ? 'tap resume to continue' : (S.useVideoEnd ? 'waiting for video to end' : 'counting down to next…'))
        : 'ready to start';
    }

    const ringWrap = $id('fs-ring-wrap');
    const watchBadge = $id('fs-watch-badge');
    if (ringWrap)   ringWrap.classList.toggle('hidden',   !S.running || S.paused || S.useVideoEnd);
    if (watchBadge) watchBadge.classList.toggle('hidden', !S.running || S.paused || !S.useVideoEnd);

    updatePlatformBadge();
  }

  function renderCountdown() {
    const numEl = $id('fs-ring-num');
    const arc   = $id('fs-ring-arc');
    const prog  = $id('fs-prog');
    const wrap  = $id('fs-ring-wrap');
    if (!numEl) return;

    if (S.running && !S.paused && !S.useVideoEnd) {
      wrap?.classList.remove('hidden');
      numEl.textContent = String(S.countdown).padStart(2, '0');

      const circ = 128.8;
      const pct  = S.delay > 0 ? (S.delay - S.countdown) / S.delay : 0;
      if (arc) {
        arc.style.strokeDashoffset = (circ * (1 - pct)).toFixed(2);
        arc.classList.toggle('paused', S.paused);
      }
      wrap?.classList.toggle('paused', S.paused);

      if (prog) { prog.style.width = (pct * 100) + '%'; }
    } else {
      wrap?.classList.add('hidden');
      if (prog) { prog.style.width = '0%'; prog.classList.toggle('paused', S.paused); }
    }

    renderPill();
  }

  function renderControls() {
    const startBtn  = $id('fs-start');
    const pauseBtn  = $id('fs-pause');
    const stopBtn   = $id('fs-stop');
    const skipBtn   = $id('fs-skip');
    const pauseIco  = $id('fs-ico-pause');
    const resumeIco = $id('fs-ico-resume');
    const pauseLbl  = $id('fs-pause-lbl');
    if (!startBtn) return;

    startBtn.disabled = S.running;
    pauseBtn.disabled = !S.running;
    stopBtn.disabled  = !S.running;
    skipBtn.disabled  = !S.running;

    if (S.paused) {
      pauseIco.style.display  = 'none';
      resumeIco.style.display = 'block';
      pauseLbl.textContent = 'RESUME';
    } else {
      pauseIco.style.display  = 'block';
      resumeIco.style.display = 'none';
      pauseLbl.textContent = 'PAUSE';
    }
  }

  function renderPill() {
    const dot  = $id('fs-pill-dot');
    const lbl  = $id('fs-pill-lbl');
    const cd   = $id('fs-pill-cd');
    const cdv  = $id('fs-pill-cd-val');
    if (!dot) return;

    const st = S.running ? (S.paused ? 'paused' : 'running') : '';
    dot.className = `fs-pill-dot ${st}`;
    lbl.className = `fs-pill-lbl ${st}`;
    lbl.textContent = S.running ? (S.paused ? 'PAUSED' : 'RUNNING') : 'IDLE';

    if (!S.useVideoEnd && S.running && !S.paused && S.countdown > 0) {
      cd.style.display = 'inline'; cdv.textContent = S.countdown;
    } else {
      cd.style.display = 'none';
    }
  }

  function renderMeta() {
    const badge   = $id('fs-meta-badge');
    const current = $id('fs-meta-current');
    const logWrap = $id('fs-log-wrap');
    const logList = $id('fs-log-list');
    if (!badge || !current) return;

    badge.textContent = S.metaLog.length;

    if (!S.metaLog.length) {
      current.className = 'fs-meta-card empty';
      current.innerHTML = `<div class="fs-meta-plat-stripe"></div><div class="fs-meta-card-inner"><span class="fs-meta-empty" style="font-size:9px;color:var(--fs-text-tertiary);text-align:center;padding:14px">No video captured yet.<br>Press START to begin.</span></div>`;
      if (logWrap) logWrap.style.display = 'none';
      return;
    }

    current.className = 'fs-meta-card';
    current.innerHTML = metaCardHTML(S.metaLog[0]);

    if (S.metaLog.length > 1) {
      logWrap.style.display = 'block';
      logList.innerHTML = S.metaLog.slice(1).map(m => `
        <div class="fs-log-item">
          <div class="fs-log-item-top">
            <span class="fs-log-creator">${esc(m.creator || m.platform)}</span>
            <span class="fs-log-ts">${m.ts}</span>
          </div>
          ${m.title ? `<div class="fs-log-caption">${esc(m.title.slice(0, 65))}</div>` : ''}
        </div>`).join('');
    } else {
      if (logWrap) logWrap.style.display = 'none';
    }
  }

  function metaCardHTML(m) {
    const row = (k, v, hi) => v
      ? `<div class="fs-meta-row"><span class="fs-meta-key">${k}</span><span class="fs-meta-val${hi?' hi':''}">${esc(v)}</span></div>`
      : '';
    const pc = platformColor(m.platform);
    return `
      <div class="fs-meta-plat-stripe" style="background:linear-gradient(90deg,${pc},${pc}88)"></div>
      <div class="fs-meta-card-inner">
        <div class="fs-meta-ts">LATEST · ${m.ts} · ${m.platform.toUpperCase()}</div>
        ${row('CREATOR', m.creator, true)}
        ${row('TITLE',   m.title)}
        ${row('LIKES',   m.likes)}
        ${row('COMMENTS',m.comments)}
        ${row('DURATION',m.duration)}
      </div>`;
  }

  function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  function updateFooter() {
    const sc = $id('fs-scroll-count');
    const sd = $id('fs-session-dur');
    if (sc) sc.textContent = `${S.scrollCount} scroll${S.scrollCount !== 1 ? 's' : ''}`;
    if (sd) sd.textContent = fmtSecs(S.sessionSecs);
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(S.metaLog, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `feedscroller-${Date.now()}.json` });
    a.click(); URL.revokeObjectURL(a.href);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SPA URL WATCHER
  // ═══════════════════════════════════════════════════════════════════════════
  let _lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== _lastUrl) {
      _lastUrl = location.href;
      setTimeout(() => {
        S.platform = getPlatform();
        updatePlatformBadge();
        if (S.running && S.extractMeta) {
          S.metaLog.unshift(getMeta());
          if (S.metaLog.length > 50) S.metaLog.length = 50;
          renderMeta();
        }
      }, 1400);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ═══════════════════════════════════════════════════════════════════════════
  //  MESSAGES
  // ═══════════════════════════════════════════════════════════════════════════
  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    switch (msg.type) {
      case 'PING': sendResponse({ pong: true, version: 4 }); break;
      case 'TOGGLE_PANEL':
        if (host.style.display === 'none') {
          host.style.display = 'block'; S.minimized = false;
          $id('fs-panel').classList.remove('hidden'); $id('fs-pill').style.display = 'none';
        } else toggleMinimize();
        sendResponse({ ok: true });
        break;
      case 'GET_STATUS':
        sendResponse({ running: S.running, paused: S.paused, scrollCount: S.scrollCount, platform: getPlatform(), delay: S.delay });
        break;
      default: sendResponse({ error: 'unknown' });
    }
    return true;
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  GLOBAL GUARD
  // ═══════════════════════════════════════════════════════════════════════════
  window.__feedScrollerV4 = {
    togglePanel: () => {
      if (!host) return;
      if (host.style.display === 'none') {
        host.style.display = 'block'; S.minimized = false;
        $id('fs-panel')?.classList.remove('hidden'); $id('fs-pill').style.display = 'none';
      } else toggleMinimize();
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════════════════════════════════════
  buildPanel();
  setTimeout(() => { S.platform = getPlatform(); updatePlatformBadge(); }, 1200);
  console.log('[FeedScroller v4] 🎬 Ready on', location.hostname);

})();