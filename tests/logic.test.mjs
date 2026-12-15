import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  DEFAULT_SETTINGS,
  sanitizeSettings,
  evaluatePlaybackProgress,
  formatRemainingTime
} = require('../extension/src/shared/defaults.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('sanitizeSettings clamps out-of-range values safely', () => {
  const s = sanitizeSettings({
    enabled: 'yes',
    mode: 'invalid',
    loopCount: 99,
    skipSeconds: 1,
    limitMinutes: -10,
    limitEndTime: -5
  });
  assert.equal(s.enabled, DEFAULT_SETTINGS.enabled);
  assert.equal(s.mode, 'loop');
  assert.equal(s.loopCount, 5);
  assert.equal(s.skipSeconds, 5);
  assert.equal(s.limitMinutes, 0);
  assert.equal(s.limitEndTime, 0);
});

test('loop mode triggers right before tail on 1-play mode', () => {
  const res = evaluatePlaybackProgress({
    mode: 'loop',
    loopCount: 1,
    skipSeconds: 15,
    currentTime: 14.82,
    lastTime: 14.6,
    duration: 15.0,
    completedLoops: 0,
    activeWatchMs: 14800,
    endedEvent: false
  });
  assert.equal(res.completedDelta, 1);
  assert.equal(res.shouldTrigger, true);
});

test('loop mode counts wrap-around on multi-loop mode before triggering', () => {
  const firstWrap = evaluatePlaybackProgress({
    mode: 'loop',
    loopCount: 2,
    skipSeconds: 15,
    currentTime: 0.2,
    lastTime: 14.7,
    duration: 15.0,
    completedLoops: 0,
    activeWatchMs: 15000,
    endedEvent: false
  });
  assert.equal(firstWrap.completedDelta, 1);
  assert.equal(firstWrap.shouldTrigger, false);

  const secondTail = evaluatePlaybackProgress({
    mode: 'loop',
    loopCount: 2,
    skipSeconds: 15,
    currentTime: 14.85,
    lastTime: 14.6,
    duration: 15.0,
    completedLoops: 1,
    activeWatchMs: 29800,
    endedEvent: false
  });
  assert.equal(secondTail.completedDelta, 1);
  assert.equal(secondTail.shouldTrigger, true);
});

test('timer mode triggers only after configured activeWatchMs', () => {
  const before = evaluatePlaybackProgress({
    mode: 'timer',
    loopCount: 1,
    skipSeconds: 10,
    currentTime: 9.5,
    lastTime: 9.3,
    duration: 30,
    completedLoops: 0,
    activeWatchMs: 9800,
    endedEvent: false
  });
  assert.equal(before.shouldTrigger, false);

  const after = evaluatePlaybackProgress({
    mode: 'timer',
    loopCount: 1,
    skipSeconds: 10,
    currentTime: 10.1,
    lastTime: 9.9,
    duration: 30,
    completedLoops: 0,
    activeWatchMs: 10050,
    endedEvent: false
  });
  assert.equal(after.shouldTrigger, true);
});

test('formatRemainingTime formats mm:ss accurately', () => {
  assert.equal(formatRemainingTime(0), '00:00');
  assert.equal(formatRemainingTime(61000), '01:01');
  assert.equal(formatRemainingTime(15 * 60 * 1000), '15:00');
});

test('manifest.json and locales have matching keys and existing icon files', () => {
  const extDir = path.resolve(import.meta.dirname, '../extension');
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);

  for (const iconPath of Object.values(manifest.icons)) {
    assert.ok(fs.existsSync(path.join(extDir, iconPath)), `Missing icon: ${iconPath}`);
  }

  const en = JSON.parse(fs.readFileSync(path.join(extDir, '_locales/en/messages.json'), 'utf8'));
  const ja = JSON.parse(fs.readFileSync(path.join(extDir, '_locales/ja/messages.json'), 'utf8'));
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ja).sort());

  // Verify every data-i18n attribute in popup.html exists in locales
  const html = fs.readFileSync(path.join(extDir, 'src/popup.html'), 'utf8');
  const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
  for (const k of keys) {
    assert.ok(en[k], `Missing en locale key: ${k}`);
    assert.ok(ja[k], `Missing ja locale key: ${k}`);
  }
});

console.log(`\nAll ${passed} tests passed!`);
