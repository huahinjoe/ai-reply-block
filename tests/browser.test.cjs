const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { chromium } = require('playwright');

test('unpacked extension downloads the list and filters X-style rows', async t => {
  const dir = path.resolve(__dirname, '../extension');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir]
  });
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const popup = await context.newPage();
  await popup.goto(new URL('popup.html', worker.url()).href);
  await popup.waitForFunction(() => document.querySelector('#status').textContent !== 'Loading list…',
    undefined, { timeout: 25000 });
  assert.equal(await popup.locator('#status').innerText(), 'Filtering on X', 'Live feed must be available');
  const { handle, id, alarm } = await worker.evaluate(async () => {
    const { list } = await chrome.storage.local.get('list');
    // Keep the control users independent of future changes to the live list.
    await chrome.storage.local.set({ list: { handles: [list.handles[0]], ids: [list.ids[0]] } });
    return { handle: list.handles[0], id: list.ids[0], alarm: await chrome.alarms.get('refresh-accounts') };
  });
  assert.equal(alarm.periodInMinutes, 1440);

  const header = user => `<div data-testid="User-Name"><a href="/${user}">@${user}</a></div>`;
  const post = (key, user, body = '') => `
    <div data-testid="cellInnerDiv"><article id="${key}" data-testid="tweet">
      ${header(user)}${body}<div>Example</div>
    </article></div>`;
  const html = `<!doctype html>
    ${post('listed', handle.toUpperCase())}
    <article data-testid="tweet" id="avatarOnly"><div data-testid="Tweet-User-Avatar"><a href="/${handle}">Photo</a></div></article>
    ${post('mention', 'alice', '<a href="/' + handle + '">@' + handle + '</a>')}
    ${post('prefix', handle.slice(0, 12) + '_xx')}
    ${post('original', 'alice', '<div id="quote" role="link"><div data-testid="User-Name"><span>@' + handle + '</span></div></div>')}
    ${post('repost', 'alice', '<a href="/' + handle + '"><span data-testid="socialContext">Reposted</span></a>')}
    <div data-testid="UserCell" id="suggestion"><div data-testid="UserAvatar-Container-${handle}"></div>Follow</div>
    <div data-testid="UserCell" id="renamed"><button data-testid="${id}-follow">Follow</button></div>
    <div data-testid="typeaheadResult" id="result"><a href="https://x.com/${handle}">Profile</a></div>
    <div data-testid="notification" id="notice"><a href="/i/user/${id}">Followed you</a></div>
    <div data-testid="UserCell" id="other"><a href="/alice">Alice</a><a href="/${handle}">Mention</a></div>`;
  const page = await context.newPage();
  await page.route('https://x.com/**', route => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('https://x.com/home');
  const hidden = async key => {
    const item = page.locator('#' + key);
    await item.waitFor({ state: 'attached' });
    await item.waitFor({ state: 'hidden' });
  };
  const visible = key => page.locator('#' + key).waitFor({ state: 'visible' });
  for (const key of ['listed','avatarOnly','quote','repost','suggestion','renamed','result','notice']) await hidden(key);
  for (const key of ['mention','prefix','original','other']) await visible(key);

  await page.evaluate(markup => {
    document.body.style.minHeight = '200vh';
    window.addEventListener('scroll', () => document.body.insertAdjacentHTML('beforeend', markup), { once: true });
    window.scrollTo(0, document.body.scrollHeight);
  }, post('new', handle));
  await hidden('new');
  await page.locator('#new a').evaluate(a => a.href = '/alice');
  await visible('new');
  await page.locator('#new a').evaluate((a, user) => a.href = '/' + user, handle);
  await hidden('new');

  await popup.locator('#toggle').click();
  await visible('listed');
  await visible('quote');
  await page.reload();
  await visible('listed');
  await popup.locator('#toggle').click();
  await hidden('listed');
  await worker.evaluate(() => chrome.storage.local.set({ list: { handles: ['alice'], ids: [] } }));
  await visible('listed');
  await hidden('mention');
});
