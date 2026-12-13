# Reply Filter

A Chrome extension that hides posts, replies, reposts and account suggestions on X using [Blocked for AI Reply](https://blockedforaireply.com/). It includes **all** review categories, including unreviewed accounts. Inclusion reflects the list maintainers’ judgment.

## Install

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Select **Load unpacked** and choose the [extension](./extension) folder containing `manifest.json`. If you downloaded the ZIP, extract it first and select the extracted folder containing the manifest.
3. Reload any open X tabs. Use the toolbar popup to check the list size and last successful update, or switch filtering off and on.

Keep the selected folder in place. After editing the extension, click **Reload** on its Chrome extensions card and refresh X.

## Behavior and privacy

- The extension hides matching content in your browser. Your X account, follows, mutes and blocks stay unchanged.
- It handles dynamically loaded posts, account rows, and recognizable search and notification cards. A quoted post can be hidden separately. Mentioning a listed account in a post does not hide the author.
- It matches exact, case-insensitive handles and checks numeric X IDs when available on account cards. Handle changes and changes to X’s page structure can cause missed or incorrect matches. Direct profiles and messages remain accessible.
- The extension downloads the [JSON feed](https://blockedforaireply.com/api/accounts.json) on installation and every 24 hours, catching up when Chrome starts. A successful refresh replaces the list, so removed accounts can reappear. A failed refresh preserves the last good list. The popup offers **Retry** after a failure.
- Chrome stores handles, IDs, update status and the switch setting locally. Filtering sends no browsing activity or X credentials to the list provider. Pausing restores hidden rows and leaves the daily update schedule in place.

## Tests

The extension runs directly from the folder without a build step. For development, run `npm test` with Node.js 22 to check scheduling, cache replacement and error handling. To test the unpacked extension in a temporary Chromium profile, run the following commands.

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

The browser test downloads the live feed and serves a local X-style page to Chromium. It does not use a personal Chrome profile or require an X login.
