const toggle = document.querySelector('#toggle');
const statusText = document.querySelector('#status');
const updated = document.querySelector('#updated');
const error = document.querySelector('#error');
const retry = document.querySelector('#retry');

async function render() {
  const { list, enabled = true, updatedAt, failed } = await chrome.storage.local.get(null);
  toggle.disabled = false;
  toggle.setAttribute('aria-checked', String(enabled));
  statusText.classList.toggle('active', enabled && !!list);
  statusText.textContent = !enabled ? 'Paused' : list ? 'Filtering on X' :
    failed ? 'List unavailable' : 'Loading list…';
  document.querySelector('#count').textContent = list ? list.handles.length.toLocaleString() : '—';
  updated.textContent = 'Pending';
  if (updatedAt) {
    const date = new Date(updatedAt);
    updated.dateTime = date.toISOString();
    updated.textContent = date.toLocaleString(undefined, {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
    });
  }
  error.hidden = !failed;
  error.querySelector('span').textContent = list ?
    'Update failed. Using the saved list.' : 'Couldn’t download the list.';
}

toggle.addEventListener('click', () => {
  chrome.storage.local.set({ enabled: toggle.getAttribute('aria-checked') !== 'true' });
});
retry.addEventListener('click', async () => {
  retry.disabled = true;
  retry.textContent = 'Retrying…';
  try {
    await chrome.runtime.sendMessage('retry');
  } finally {
    retry.disabled = false;
    retry.textContent = 'Retry';
  }
});
chrome.storage.local.onChanged.addListener(render);
render();
