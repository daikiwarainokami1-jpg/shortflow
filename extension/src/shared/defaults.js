(function (root) {
  'use strict';

  const PLAYBACK_RATES = Object.freeze([0.75, 1, 1.25, 1.5, 1.75, 2]);

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    enableYouTube: true,
    enableTikTok: true,
    enableReels: true,
    mode: 'loop', // 'loop' | 'timer'
    loopCount: 1, // 1..5
    skipSeconds: 15, // 5..120
    playbackRate: 1, // 0.75..2.0
    pauseOnComments: true,
    showHud: true,
    limitMinutes: 0, // 0 = off
    limitEndTime: 0 // Unix timestamp (ms), 0 = inactive
  });

  function clampNumber(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
  }

  function sanitizePlaybackRate(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return DEFAULT_SETTINGS.playbackRate;
    const clamped = Math.min(2.5, Math.max(0.5, Math.round(num * 100) / 100));
    return clamped;
  }

  function sanitizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const mode = src.mode === 'timer' ? 'timer' : 'loop';
    const limitMinutes = clampNumber(src.limitMinutes, 0, 240, DEFAULT_SETTINGS.limitMinutes);
    const rawEnd = Number(src.limitEndTime);
    const limitEndTime = Number.isFinite(rawEnd) && rawEnd > 0 ? rawEnd : 0;

    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.enabled,
      enableYouTube:
        typeof src.enableYouTube === 'boolean' ? src.enableYouTube : DEFAULT_SETTINGS.enableYouTube,
      enableTikTok:
        typeof src.enableTikTok === 'boolean' ? src.enableTikTok : DEFAULT_SETTINGS.enableTikTok,
      enableReels:
        typeof src.enableReels === 'boolean' ? src.enableReels : DEFAULT_SETTINGS.enableReels,
      mode,
      loopCount: clampNumber(src.loopCount, 1, 5, DEFAULT_SETTINGS.loopCount),
      skipSeconds: clampNumber(src.skipSeconds, 5, 120, DEFAULT_SETTINGS.skipSeconds),
      playbackRate: sanitizePlaybackRate(src.playbackRate),
      pauseOnComments:
        typeof src.pauseOnComments === 'boolean'
          ? src.pauseOnComments
          : DEFAULT_SETTINGS.pauseOnComments,
      showHud: typeof src.showHud === 'boolean' ? src.showHud : DEFAULT_SETTINGS.showHud,
      limitMinutes,
      limitEndTime
    };
  }

  /**
   * Pure decision helper for loop / end detection.
   * Scales tail margin by playbackRate so fast speeds (e.g. 2x) never miss a clip end.
   */
  function evaluatePlaybackProgress({
    mode,
    loopCount,
    skipSeconds,
    playbackRate = 1,
    currentTime,
    lastTime,
    duration,
    completedLoops,
    activeWatchMs,
    endedEvent
  }) {
    if (mode === 'timer') {
      const targetMs = Math.max(5, skipSeconds) * 1000;
      return {
        completedDelta: 0,
        shouldTrigger: activeWatchMs >= targetMs
      };
    }

    const validDuration = Number.isFinite(duration) && duration >= 1.5;
    if (!validDuration) {
      if (endedEvent) {
        const nextLoops = completedLoops + 1;
        return {
          completedDelta: 1,
          shouldTrigger: nextLoops >= loopCount
        };
      }
      return { completedDelta: 0, shouldTrigger: false };
    }

    const rate = sanitizePlaybackRate(playbackRate);
    const tailMargin = Math.min(0.65, Math.max(0.25, 0.25 * rate));
    const wrapTailMargin = Math.min(1.4, Math.max(0.8, 0.7 * rate));

    let completedDelta = 0;

    if (endedEvent) {
      completedDelta = 1;
    } else {
      const wrappedAround =
        lastTime >= duration - wrapTailMargin &&
        currentTime < Math.min(1.5 * rate, duration * 0.45) &&
        lastTime - currentTime > 1.0;

      const isFinalLoop = completedLoops + 1 >= loopCount;
      const reachedTailOnFinalLoop =
        isFinalLoop &&
        currentTime >= 1.0 &&
        duration - currentTime <= tailMargin &&
        lastTime < duration - tailMargin;

      if (wrappedAround || reachedTailOnFinalLoop) {
        completedDelta = 1;
      }
    }

    return {
      completedDelta,
      shouldTrigger: completedLoops + completedDelta >= loopCount
    };
  }

  function formatRemainingTime(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function formatPlaybackRate(rate) {
    const safe = sanitizePlaybackRate(rate);
    return `${safe}x`;
  }

  const exported = {
    PLAYBACK_RATES,
    DEFAULT_SETTINGS,
    sanitizeSettings,
    sanitizePlaybackRate,
    evaluatePlaybackProgress,
    formatRemainingTime,
    formatPlaybackRate
  };

  root.ShortFlowDefaults = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
