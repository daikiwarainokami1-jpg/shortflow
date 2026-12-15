(function () {
  'use strict';

  const {
    DEFAULT_SETTINGS,
    sanitizeSettings,
    evaluatePlaybackProgress,
    formatRemainingTime,
    formatPlaybackRate
  } = globalThis.ShortFlowDefaults;

  const POLL_INTERVAL_MS = 200;
  const SCROLL_COOLDOWN_MS = 1800;

  let settings = { ...DEFAULT_SETTINGS };
  let activeVideo = null;
  let activeVideoKey = '';
  let lastTime = 0;
  let completedLoops = 0;
  let activeWatchMs = 0;
  let lastTickAt = Date.now();
  let lastScrollAt = 0;
  let hasScrolledCurrentVideo = false;
  let lastUrl = location.href;
  let hudEl = null;
  let toastTimeout = null;
  let pointerOverComments = false;

  function t(key, fallback) {
    try {
      const msg = chrome.i18n.getMessage(key);
      return msg || fallback;
    } catch {
      return fallback;
    }
  }

  function getPlatform() {
    const host = location.hostname;
    if (host.includes('youtube.com')) return 'youtube';
    if (host.includes('tiktok.com')) return 'tiktok';
    if (host.includes('instagram.com')) return 'instagram';
    return null;
  }

  function isSupportedPage(platform) {
    if (platform === 'youtube') {
      return location.pathname.startsWith('/shorts/');
    }
    if (platform === 'instagram') {
      return (
        location.pathname.startsWith('/reels') ||
        location.pathname.startsWith('/reel/')
      );
    }
    if (platform === 'tiktok') {
      return Boolean(findActiveVideo('tiktok'));
    }
    return false;
  }

  function isPlatformEnabled(platform) {
    if (!settings.enabled) return false;
    if (platform === 'youtube') return settings.enableYouTube;
    if (platform === 'tiktok') return settings.enableTikTok;
    if (platform === 'instagram') return settings.enableReels;
    return false;
  }

  function getVisibleArea(el) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 120) return 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const xOverlap = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
    const yOverlap = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
    return xOverlap * yOverlap;
  }

  function findActiveVideo(platform) {
    if (platform === 'youtube') {
      const direct = document.querySelector(
        'ytd-reel-video-renderer[is-active] video.html5-main-video, ytd-reel-video-renderer[is-active] video'
      );
      if (direct && getVisibleArea(direct) > 0) {
        return direct;
      }
    }

    const videos = Array.from(document.querySelectorAll('video'));
    let best = null;
    let bestScore = 0;
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;

    for (const v of videos) {
      const area = getVisibleArea(v);
      if (area <= 0) continue;
      const rect = v.getBoundingClientRect();
      const vx = rect.left + rect.width / 2;
      const vy = rect.top + rect.height / 2;
      const dist = Math.hypot(vx - centerX, vy - centerY);
      const playingBonus = !v.paused && v.readyState >= 2 ? 1.35 : 1.0;
      const score = (area * playingBonus) / (1 + dist * 0.002);
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  function isTextInputFocused() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  function isCommentPanelBusy(platform) {
    if (!settings.pauseOnComments) return false;

    if (platform === 'youtube') {
      const expandedPanel = document.querySelector(
        'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]'
      );
      if (expandedPanel) return true;
      const commentBtn = document.querySelector('#comments-button button[aria-expanded="true"]');
      if (commentBtn) return true;
    }

    if (platform === 'tiktok' || platform === 'instagram') {
      if (pointerOverComments) return true;
    }

    return false;
  }

  function applyPlaybackRate(video, enabledForSite) {
    if (!video) return;
    const targetRate = enabledForSite ? settings.playbackRate : 1;
    if (Math.abs((video.playbackRate || 1) - targetRate) > 0.01) {
      try {
        video.playbackRate = targetRate;
      } catch {
        // Ignore if browser rejects playbackRate before metadata loads
      }
    }
  }

  function resetVideoTracking(video) {
    activeVideo = video;
    activeVideoKey = video ? `${location.href}|${video.currentSrc || video.src || ''}` : '';
    lastTime = video ? video.currentTime || 0 : 0;
    completedLoops = 0;
    activeWatchMs = 0;
    hasScrolledCurrentVideo = false;
  }

  function attachVideoListeners(video) {
    if (!video || video.dataset.sfBound === '1') return;
    video.dataset.sfBound = '1';

    video.addEventListener('ended', () => {
      if (video !== activeVideo) return;
      const platform = getPlatform();
      if (!platform || !isPlatformEnabled(platform)) return;
      if (isTextInputFocused() || isCommentPanelBusy(platform)) return;
      handleEvaluation(platform, true);
    });

    video.addEventListener('play', () => {
      if (video !== activeVideo) return;
      const platform = getPlatform();
      if (!platform) return;
      applyPlaybackRate(video, isPlatformEnabled(platform));
    });
  }

  function dispatchArrowDown(target) {
    const eventInit = {
      key: 'ArrowDown',
      code: 'ArrowDown',
      keyCode: 40,
      which: 40,
      bubbles: true,
      cancelable: true
    };
    const el = target || document.activeElement || document.body;
    el.dispatchEvent(new KeyboardEvent('keydown', eventInit));
    el.dispatchEvent(new KeyboardEvent('keyup', eventInit));
  }

  function findScrollableAncestor(el) {
    let cur = el ? el.parentElement : null;
    while (cur && cur !== document.body) {
      const style = getComputedStyle(cur);
      const overflowY = style.overflowY;
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        cur.scrollHeight > cur.clientHeight + 80
      ) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function scrollToNextVideoFallback(beforeVideo) {
    const videos = Array.from(document.querySelectorAll('video'));
    const idx = videos.indexOf(beforeVideo);
    if (idx >= 0 && videos[idx + 1]) {
      videos[idx + 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const scroller = findScrollableAncestor(beforeVideo);
    if (scroller) {
      scroller.scrollBy({ top: scroller.clientHeight * 0.9, behavior: 'smooth' });
    } else {
      window.scrollBy({ top: window.innerHeight * 0.85, behavior: 'smooth' });
    }
  }

  function scrollToNext(platform) {
    const now = Date.now();
    if (now - lastScrollAt < SCROLL_COOLDOWN_MS) return;
    lastScrollAt = now;
    hasScrolledCurrentVideo = true;

    if (platform === 'youtube') {
      const nextBtn =
        document.querySelector('#navigation-button-down button') ||
        document.querySelector('button[aria-label="Next video"]') ||
        document.querySelector('button[aria-label="次の動画"]');

      if (nextBtn && !nextBtn.disabled) {
        nextBtn.click();
        return;
      }

      const activeRenderer = document.querySelector('ytd-reel-video-renderer[is-active]');
      if (activeRenderer && activeRenderer.nextElementSibling) {
        activeRenderer.nextElementSibling.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      dispatchArrowDown(document.body);
      return;
    }

    if (platform === 'tiktok') {
      const nextBtn =
        document.querySelector('button[data-e2e="arrow-right"]') ||
        document.querySelector('button[aria-label*="next video" i]') ||
        document.querySelector('button[aria-label*="次の動画"]');

      if (nextBtn && !nextBtn.disabled) {
        nextBtn.click();
        return;
      }

      const beforeVideo = activeVideo;
      dispatchArrowDown(document.body);

      setTimeout(() => {
        if (activeVideo && activeVideo === beforeVideo) {
          scrollToNextVideoFallback(beforeVideo);
        }
      }, 350);
      return;
    }

    if (platform === 'instagram') {
      const nextBtn =
        document.querySelector('button[aria-label*="Next" i]') ||
        document.querySelector('button[aria-label*="次"]');

      const beforeVideo = activeVideo;

      // In Reels feed, vertical scroll or ArrowDown advances to the next Reel;
      // check next video element first so carousel arrows inside a single post aren't clicked by mistake.
      const videos = Array.from(document.querySelectorAll('video'));
      const idx = videos.indexOf(beforeVideo);
      if (idx >= 0 && videos[idx + 1]) {
        videos[idx + 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      dispatchArrowDown(document.body);

      setTimeout(() => {
        if (activeVideo && activeVideo === beforeVideo) {
          if (nextBtn && !nextBtn.disabled) {
            nextBtn.click();
          } else {
            scrollToNextVideoFallback(beforeVideo);
          }
        }
      }, 350);
    }
  }

  function handleEvaluation(platform, endedEvent) {
    if (!activeVideo || hasScrolledCurrentVideo) return;

    const result = evaluatePlaybackProgress({
      mode: settings.mode,
      loopCount: settings.loopCount,
      skipSeconds: settings.skipSeconds,
      playbackRate: settings.playbackRate,
      currentTime: activeVideo.currentTime || 0,
      lastTime,
      duration: activeVideo.duration,
      completedLoops,
      activeWatchMs,
      endedEvent
    });

    if (result.completedDelta > 0) {
      completedLoops += result.completedDelta;
    }

    if (result.shouldTrigger) {
      scrollToNext(platform);
    }
  }

  function showToast(message) {
    let toast = document.getElementById('sf-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'sf-toast';
      document.documentElement.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('sf-visible');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toast.classList.remove('sf-visible');
    }, 3200);
  }

  async function toggleEnabled() {
    const nextEnabled = !settings.enabled;
    const patch = { enabled: nextEnabled };
    if (nextEnabled && settings.limitMinutes > 0 && settings.limitEndTime <= Date.now()) {
      patch.limitEndTime = Date.now() + settings.limitMinutes * 60 * 1000;
    }
    if (!nextEnabled) {
      patch.limitEndTime = 0;
    }
    await chrome.storage.sync.set(patch);
    showToast(
      nextEnabled
        ? t('toastEnabled', 'ShortFlow: Auto-scroll ON')
        : t('toastDisabled', 'ShortFlow: Auto-scroll OFF')
    );
  }

  function ensureHud() {
    if (hudEl && document.contains(hudEl)) return hudEl;
    hudEl = document.createElement('button');
    hudEl.id = 'sf-hud';
    hudEl.type = 'button';
    hudEl.title = t('hudTooltip', 'Click to toggle ShortFlow Auto-scroll (Alt+S)');
    hudEl.innerHTML =
      '<span class="sf-dot"></span>' +
      '<span class="sf-label">ShortFlow</span>' +
      '<span class="sf-speed"></span>' +
      '<span class="sf-timer"></span>';
    hudEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleEnabled();
    });
    document.documentElement.appendChild(hudEl);
    return hudEl;
  }

  function updateHud(platform, supported) {
    if (!supported || !settings.showHud) {
      if (hudEl) hudEl.style.display = 'none';
      return;
    }

    const el = ensureHud();
    el.style.display = 'inline-flex';
    const active = isPlatformEnabled(platform);
    const pausedByUser = active && (isTextInputFocused() || isCommentPanelBusy(platform));

    el.classList.toggle('sf-on', active);
    el.classList.toggle('sf-off', !active);
    el.classList.toggle('sf-paused', pausedByUser);

    const labelEl = el.querySelector('.sf-label');
    if (labelEl) {
      if (!active) {
        labelEl.textContent = t('hudOff', 'Auto: OFF');
      } else if (pausedByUser) {
        labelEl.textContent = t('hudPaused', 'Auto: Paused');
      } else {
        labelEl.textContent = t('hudOn', 'Auto: ON');
      }
    }

    const speedEl = el.querySelector('.sf-speed');
    if (speedEl) {
      if (active && Math.abs(settings.playbackRate - 1) > 0.01) {
        speedEl.textContent = formatPlaybackRate(settings.playbackRate);
        speedEl.style.display = 'inline';
      } else {
        speedEl.textContent = '';
        speedEl.style.display = 'none';
      }
    }

    const timerEl = el.querySelector('.sf-timer');
    if (timerEl) {
      if (active && settings.limitEndTime > Date.now()) {
        timerEl.textContent = formatRemainingTime(settings.limitEndTime - Date.now());
        timerEl.style.display = 'inline';
      } else {
        timerEl.textContent = '';
        timerEl.style.display = 'none';
      }
    }
  }

  async function checkWatchLimit(now) {
    if (!settings.enabled || !settings.limitEndTime) return false;
    if (now >= settings.limitEndTime) {
      settings.enabled = false;
      settings.limitEndTime = 0;
      await chrome.storage.sync.set({ enabled: false, limitEndTime: 0 });
      if (activeVideo && !activeVideo.paused) {
        activeVideo.pause();
      }
      showToast(t('toastLimitReached', 'ShortFlow: Watch time limit reached. Auto-scroll paused.'));
      return true;
    }
    return false;
  }

  async function tick() {
    const now = Date.now();
    const dt = Math.min(1000, Math.max(0, now - lastTickAt));
    lastTickAt = now;

    const platform = getPlatform();
    if (!platform) return;

    const supported = isSupportedPage(platform);
    updateHud(platform, supported);

    if (!supported) {
      if (activeVideo) {
        applyPlaybackRate(activeVideo, false);
        resetVideoTracking(null);
      }
      return;
    }

    if (await checkWatchLimit(now)) {
      applyPlaybackRate(activeVideo, false);
      updateHud(platform, supported);
      return;
    }

    if (location.href !== lastUrl) {
      lastUrl = location.href;
      resetVideoTracking(null);
    }

    const candidate = findActiveVideo(platform);
    const candidateKey = candidate
      ? `${location.href}|${candidate.currentSrc || candidate.src || ''}`
      : '';

    if (candidate !== activeVideo || candidateKey !== activeVideoKey) {
      resetVideoTracking(candidate);
      attachVideoListeners(candidate);
    }

    const enabledForSite = isPlatformEnabled(platform);
    applyPlaybackRate(activeVideo, enabledForSite);

    if (!activeVideo || !enabledForSite) {
      return;
    }

    if (activeVideo.paused || isTextInputFocused() || isCommentPanelBusy(platform)) {
      lastTime = activeVideo.currentTime || lastTime;
      return;
    }

    activeWatchMs += dt;
    handleEvaluation(platform, false);
    lastTime = activeVideo.currentTime || 0;
  }

  // Track whether cursor is inside TikTok or Instagram comments area
  document.addEventListener(
    'mousemove',
    (e) => {
      const platform = getPlatform();
      if (platform !== 'tiktok' && platform !== 'instagram') {
        pointerOverComments = false;
        return;
      }
      const target = e.target;
      if (!(target instanceof Element)) {
        pointerOverComments = false;
        return;
      }
      if (platform === 'tiktok') {
        pointerOverComments = Boolean(
          target.closest(
            '[data-e2e="comment-list"], [class*="DivCommentListContainer"], [class*="CommentContainer"]'
          )
        );
      } else {
        pointerOverComments = Boolean(
          target.closest(
            '[role="dialog"] ul, [aria-label*="Comments" i], [aria-label*="コメント"]'
          )
        );
      }
    },
    { passive: true }
  );

  // Keyboard shortcut: Alt + S to toggle Auto-Scroll
  document.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 's') {
      const platform = getPlatform();
      if (!platform || !isSupportedPage(platform)) return;
      if (isTextInputFocused()) return;
      e.preventDefault();
      toggleEnabled();
    }
  });

  chrome.storage.sync.get(DEFAULT_SETTINGS).then((stored) => {
    settings = sanitizeSettings({ ...DEFAULT_SETTINGS, ...stored });
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync') return;
    const next = { ...settings };
    for (const [k, v] of Object.entries(changes)) {
      next[k] = v.newValue;
    }
    settings = sanitizeSettings(next);
    if (activeVideo) {
      const platform = getPlatform();
      applyPlaybackRate(activeVideo, Boolean(platform && isPlatformEnabled(platform)));
    }
  });

  setInterval(tick, POLL_INTERVAL_MS);
})();
