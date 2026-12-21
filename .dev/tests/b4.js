(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.querySelector('.ni[data-t=all]').click(); await w(150); if (!document.querySelector('#edTags').offsetParent) { document.querySelector('#items .it').click(); await w(200); }
  const ti = document.querySelector('#tagIn'); ti.value = 'Studio'; ti.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await w(150);
  R.tagNav = !!document.querySelector('.ni[data-t=tag]');
  document.querySelector('[data-kid="__new"]').click(); await w(250);
  R.crumb = !document.querySelector('#edCrumb').hidden;
  document.querySelector('#edMore').click(); await w(250); document.querySelector('[data-sh=pin]').click(); await w(300);
  document.querySelector('.ni[data-t=all]').click(); await w(150);
  R.pinFirst = !!document.querySelector('#items .it .lki.pin');
  return JSON.stringify(R); })()
