(() => {
  const post = '[data-testid="tweet"]';
  const row = [post, '[data-testid="UserCell"]', '[data-testid="typeaheadResult"]',
    '[data-testid="notification"]'].join(',');
  const marker = 'data-reply-filter';
  const avatar = '[data-testid^="UserAvatar-Container-"]';
  const name = '[data-testid="User-Name"]';
  const quoteContainer = '[data-testid="quoteTweet"], div[role="link"]';
  let handles = new Set();
  let ids = new Set();
  let enabled = true;

  function listedLink(link) {
    if (!link || !/^(?:(?:www|mobile)\.)?(?:x|twitter)\.com$/i.test(link.hostname)) return false;
    const profile = link.pathname.match(/^\/([a-z0-9_]{1,15})(?:\/status\/\d+)?\/?$/i);
    if (profile) return handles.has(profile[1].toLowerCase());
    const user = link.pathname.match(/^\/i\/user\/(\d+)\/?$/);
    return !!user && ids.has(user[1]);
  }

  function listedAvatar(element) {
    const handle = element?.dataset.testid.slice('UserAvatar-Container-'.length);
    return !!handle && handles.has(handle.toLowerCase());
  }

  function listedName(header) {
    const link = header.querySelector('a[href]');
    if (link) return listedLink(link);
    // Quoted posts often render handles as plain text.
    return [...header.querySelectorAll('span')].some(span => {
      const match = span.textContent.trim().match(/^@([a-z0-9_]{1,15})$/i);
      return match && handles.has(match[1].toLowerCase());
    });
  }

  function listedPost(tweet) {
    // Match author headers only. Mentions and reply targets belong to the body.
    const hiddenQuotes = new Set();
    let author;
    for (const header of tweet.querySelectorAll(name)) {
      if (header.closest(post) !== tweet) continue;
      const quote = header.closest(quoteContainer);
      if (quote && tweet.contains(quote) && quote !== tweet) {
        if (listedName(header)) hiddenQuotes.add(quote);
      } else {
        author ??= header;
      }
    }
    for (const previous of tweet.querySelectorAll('[' + marker + '="quote"]')) {
      if (previous.closest(post) === tweet && !hiddenQuotes.has(previous)) previous.removeAttribute(marker);
    }
    for (const quote of hiddenQuotes) quote.setAttribute(marker, 'quote');

    const repost = tweet.querySelector('[data-testid="socialContext"]');
    if (listedLink(repost?.closest('a[href]') || repost?.querySelector('a[href]'))) return true;
    if (author) return listedName(author);
    const photo = tweet.querySelector(avatar) || tweet.querySelector('[data-testid="Tweet-User-Avatar"]');
    if (!photo || photo.closest(post) !== tweet || photo.closest(quoteContainer)) return false;
    return listedAvatar(photo) || listedLink(photo.querySelector('a[href]'));
  }

  function listedAccount(card) {
    const button = card.querySelector('[data-testid$="-follow"], [data-testid$="-unfollow"]');
    const id = button?.dataset.testid.split('-')[0];
    if (ids.has(id)) return true;
    const photo = card.querySelector(avatar);
    if (photo) return listedAvatar(photo);
    const header = card.querySelector(name);
    if (header) return listedName(header);
    return listedLink(card.matches('a[href]') ? card : card.querySelector('a[href]'));
  }

  function filter(card) {
    if (!card.isConnected) return;
    const hide = card.matches(post) ? listedPost(card) : listedAccount(card);
    if (hide) card.setAttribute(marker, 'row');
    else card.removeAttribute(marker);
  }

  // X recycles timeline nodes. Re-evaluate the affected rows in both directions.
  const observer = new MutationObserver(records => {
    const changed = new Set();
    for (const record of records) {
      const target = record.target.nodeType === Node.ELEMENT_NODE
        ? record.target : record.target.parentElement;
      const owner = target?.closest(row);
      if (owner) changed.add(owner);
      if (record.attributeName === 'data-testid' && target.hasAttribute(marker) && !target.matches(row)) {
        target.removeAttribute(marker);
      }
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches(row)) changed.add(node);
        node.querySelectorAll(row).forEach(card => changed.add(card));
      }
    }
    changed.forEach(filter);
  });

  function apply() {
    observer.disconnect();
    document.querySelectorAll('[' + marker + ']').forEach(node => node.removeAttribute(marker));
    if (!enabled || !handles.size) return;
    observer.observe(document, {
      subtree: true, childList: true, characterData: true,
      attributeFilter: ['href', 'data-testid', 'role']
    });
    document.querySelectorAll(row).forEach(filter);
  }

  function setList(list) {
    handles = new Set(list?.handles);
    ids = new Set(list?.ids);
  }

  chrome.storage.local.onChanged.addListener(changes => {
    if (!changes.list && !changes.enabled) return;
    if (changes.list) setList(changes.list.newValue);
    if (changes.enabled) enabled = changes.enabled.newValue !== false;
    apply();
  });
  chrome.storage.local.get(['list', 'enabled']).then(state => {
    setList(state.list);
    enabled = state.enabled !== false;
    apply();
  });
})();
