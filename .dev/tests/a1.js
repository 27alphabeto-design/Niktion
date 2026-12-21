(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })); await w(200);
  R.open = !document.querySelector('#cmdk').hidden; R.items = document.querySelectorAll('#ckList button').length;
  const q = document.querySelector('#ckQ'); q.value = 'mercato'; q.dispatchEvent(new Event('input')); await w(100);
  R.found = document.querySelector('#ckList button b')?.textContent;
  q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await w(300);
  R.opened = document.querySelector('#edTitle').value;
  document.querySelector('#openSet').click(); await w(300); R.cats = document.querySelectorAll('[data-scat]').length;
  document.querySelector('[data-sprof=vetro]').click(); document.querySelector('[data-sprev=magic]').click(); document.querySelector('[data-theme-set=dark]').click(); await w(300);
  R.theme = document.documentElement.dataset.theme;
  return JSON.stringify(R); })()
