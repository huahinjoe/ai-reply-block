const FEED_URL = 'https://blockedforaireply.com/api/accounts.json';
const ALARM = 'refresh-accounts';
const DAY = 24 * 60 * 60 * 1000;

function parseList({ accounts, total }) {
  if (!Array.isArray(accounts) || !accounts.length ||
      (total !== undefined && accounts.length !== total)) {
    throw new Error('Empty or incomplete account list');
  }

  const handles = new Set();
  const ids = new Set();
  for (const { username, id } of accounts) {
    if (typeof username !== 'string' || !/^[a-z0-9_]{1,15}$/i.test(username)) {
      throw new Error('Invalid account handle');
    }
    handles.add(username.toLowerCase());
    // X IDs can exceed Number.MAX_SAFE_INTEGER.
    if (typeof id === 'string' && /^\d+$/.test(id)) ids.add(id);
  }
  return { handles: [...handles], ids: [...ids] };
}

async function refresh(retry) {
  const { lastAttempt = 0, failed } = await chrome.storage.local.get(['lastAttempt', 'failed']);
  const now = Date.now();
  const due = lastAttempt + DAY;
  if (now < due && !(retry && failed)) {
    // Restore the schedule after a browser restart without downloading again.
    await chrome.alarms.create(ALARM, { when: due, periodInMinutes: 1440 });
    return;
  }

  await chrome.alarms.create(ALARM, { when: now + DAY, periodInMinutes: 1440 });
  try {
    const response = await fetch(FEED_URL, {
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const list = parseList(await response.json());
    await chrome.storage.local.set({ list, updatedAt: now, lastAttempt: now, failed: false });
  } catch (error) {
    console.warn('Using the last saved account list.', error);
    await chrome.storage.local.set({ lastAttempt: now, failed: true });
  }
}

// Installation, startup and the daily alarm can coincide.
let inFlight;
function checkList(retry = false) {
  inFlight ??= refresh(retry).finally(() => { inFlight = undefined; });
  return inFlight;
}

chrome.runtime.onInstalled.addListener(() => checkList());
chrome.runtime.onStartup.addListener(() => checkList());
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === ALARM) return checkList();
});
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message === 'retry') {
    checkList(true).then(() => respond());
    return true;
  }
});
