(function () {
  'use strict';

  const { DEFAULT_SETTINGS, sanitizeSettings, formatRemainingTime } = globalThis.ShortFlowDefaults;

  const els = {
    enabled: document.getElementById('enabled'),
    settingsBody: document.getElementById('settingsBody'),
    enableYouTube: document.getElementById('enableYouTube'),
    enableTikTok: document.getElementById('enableTikTok'),
    enableReels: document.getElementById('enableReels'),
    speedButtons: Array.from(document.querySelectorAll('.speed-btn')),
    modeLoop: document.getElementById('modeLoop'),
    modeTimer: document.getElementById('modeTimer'),
    loopRow: document.getElementById('loopRow'),
    timerRow: document.getElementById('timerRow'),
    loopCount: document.getElementById('loopCount'),
    skipSeconds: document.getElementById('skipSeconds'),
    pauseOnComments: document.getElementById('pauseOnComments'),
    showHud: document.getElementById('showHud'),
    limitMinutes: document.getElementById('limitMinutes'),
    timerStatus: document.getElementById('timerStatus'),
    remainingValue: document.getElementById('remainingValue')
  };

  let currentSettings = { ...DEFAULT_SETTINGS };

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      const translated = chrome.i18n.getMessage(key);
      if (translated) {
        node.textContent = translated;
      }
    });
  }

  function renderTimer() {
    const remaining = currentSettings.limitEndTime - Date.now();
    if (currentSettings.enabled && currentSettings.limitEndTime > 0 && remaining > 0) {
      els.timerStatus.classList.remove('hidden');
      els.remainingValue.textContent = formatRemainingTime(remaining);
    } else {
      els.timerStatus.classList.add('hidden');
    }
  }

  function render(settings) {
    currentSettings = sanitizeSettings(settings);

    els.enabled.checked = currentSettings.enabled;
    els.settingsBody.classList.toggle('is-disabled', !currentSettings.enabled);
    els.enableYouTube.checked = currentSettings.enableYouTube;
    els.enableTikTok.checked = currentSettings.enableTikTok;
    els.enableReels.checked = currentSettings.enableReels;

    els.speedButtons.forEach((btn) => {
      const rate = Number(btn.dataset.rate);
      const isActive = Math.abs(rate - currentSettings.playbackRate) < 0.01;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });

    els.modeLoop.checked = currentSettings.mode === 'loop';
    els.modeTimer.checked = currentSettings.mode === 'timer';
    els.loopRow.classList.toggle('hidden', currentSettings.mode !== 'loop');
    els.timerRow.classList.toggle('hidden', currentSettings.mode !== 'timer');

    els.loopCount.value = String(currentSettings.loopCount);
    els.skipSeconds.value = String(currentSettings.skipSeconds);
    els.pauseOnComments.checked = currentSettings.pauseOnComments;
    els.showHud.checked = currentSettings.showHud;
    els.limitMinutes.value = String(currentSettings.limitMinutes);

    renderTimer();
  }

  async function savePatch(patch) {
    const next = sanitizeSettings({ ...currentSettings, ...patch });
    currentSettings = next;
    await chrome.storage.sync.set(next);
    render(next);
  }

  function bindEvents() {
    els.enabled.addEventListener('change', () => {
      const enabled = els.enabled.checked;
      const patch = { enabled };
      if (enabled && currentSettings.limitMinutes > 0 && currentSettings.limitEndTime <= Date.now()) {
        patch.limitEndTime = Date.now() + currentSettings.limitMinutes * 60 * 1000;
      }
      if (!enabled) {
        patch.limitEndTime = 0;
      }
      savePatch(patch);
    });

    els.enableYouTube.addEventListener('change', () => {
      savePatch({ enableYouTube: els.enableYouTube.checked });
    });

    els.enableTikTok.addEventListener('change', () => {
      savePatch({ enableTikTok: els.enableTikTok.checked });
    });

    els.enableReels.addEventListener('change', () => {
      savePatch({ enableReels: els.enableReels.checked });
    });

    els.speedButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        savePatch({ playbackRate: Number(btn.dataset.rate) });
      });
    });

    els.modeLoop.addEventListener('change', () => {
      if (els.modeLoop.checked) savePatch({ mode: 'loop' });
    });

    els.modeTimer.addEventListener('change', () => {
      if (els.modeTimer.checked) savePatch({ mode: 'timer' });
    });

    els.loopCount.addEventListener('change', () => {
      savePatch({ loopCount: Number(els.loopCount.value) });
    });

    els.skipSeconds.addEventListener('change', () => {
      savePatch({ skipSeconds: Number(els.skipSeconds.value) });
    });

    els.pauseOnComments.addEventListener('change', () => {
      savePatch({ pauseOnComments: els.pauseOnComments.checked });
    });

    els.showHud.addEventListener('change', () => {
      savePatch({ showHud: els.showHud.checked });
    });

    els.limitMinutes.addEventListener('change', () => {
      const mins = Number(els.limitMinutes.value);
      const limitEndTime =
        mins > 0 && currentSettings.enabled ? Date.now() + mins * 60 * 1000 : 0;
      savePatch({ limitMinutes: mins, limitEndTime });
    });
  }

  applyI18n();
  bindEvents();

  chrome.storage.sync.get(DEFAULT_SETTINGS).then(render);

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync') return;
    chrome.storage.sync.get(DEFAULT_SETTINGS).then(render);
  });

  setInterval(renderTimer, 1000);
})();
