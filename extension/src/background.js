importScripts('shared/defaults.js');

const { DEFAULT_SETTINGS, sanitizeSettings } = self.ShortFlowDefaults;

async function updateBadge(settings) {
  const safe = sanitizeSettings(settings);
  if (safe.enabled) {
    await chrome.action.setBadgeText({ text: 'ON' });
    await chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
  } else {
    await chrome.action.setBadgeText({ text: 'OFF' });
    await chrome.action.setBadgeBackgroundColor({ color: '#64748b' });
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const merged = sanitizeSettings({ ...DEFAULT_SETTINGS, ...stored });
  await chrome.storage.sync.set(merged);
  await updateBadge(merged);
});

chrome.runtime.onStartup.addListener(async () => {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  await updateBadge(stored);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'sync') return;
  if ('enabled' in changes) {
    chrome.storage.sync.get(DEFAULT_SETTINGS).then(updateBadge);
  }
});
