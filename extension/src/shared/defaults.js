(function (root) {
  'use strict';

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    enableYouTube: true,
    enableTikTok: true,
    mode: 'loop', // 'loop' | 'timer'
    loopCount: 1, // 1..5
    skipSeconds: 15, // 5..120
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
      mode,
      loopCount: clampNumber(src.loopCount, 1, 5, DEFAULT_SETTINGS.loopCount),
      skipSeconds: clampNumber(src.skipSeconds, 5, 120, DEFAULT_SETTINGS.skipSeconds),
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
   * Returns { completedDelta, shouldTrigger } for a given playback sample.
   */
  function evaluatePlaybackProgress({
    mode,
    loopCount,
    skipSeconds,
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

    // Loop mode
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

    let completedDelta = 0;

    if (endedEvent) {
      completedDelta = 1;
    } else {
      const wrappedAround =
        lastTime >= duration - 0.8 &&
        currentTime < Math.min(1.5, duration * 0.4) &&
        lastTime - currentTime > 1.0;

      // For the final required loop, trigger right before the tail replays
      // so the viewer doesn't hear a split-second restart of the clip.
      const isFinalLoop = completedLoops + 1 >= loopCount;
      const reachedTailOnFinalLoop =
        isFinalLoop &&
        currentTime >= 1.0 &&
        duration - currentTime <= 0.25 &&
        lastTime < duration - 0.25;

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

  const exported = {
    DEFAULT_SETTINGS,
    sanitizeSettings,
    evaluatePlaybackProgress,
    formatRemainingTime
  };

  root.ShortFlowDefaults = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
