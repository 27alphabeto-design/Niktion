(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.querySelector('.ni[data-t=all]').click(); await w(200); const n0 = document.querySelectorAll('#items .it').length;
  document.querySelector('#items .it').click(); await w(300);
  document.querySelector('#edMore').click(); await w(250); document.querySelector('[data-sh=arch]').click(); await w(300);
  R.archived = n0 - document.querySelectorAll('#items .it').length; R.navArch = !!document.querySelector('.ni[data-t=archive]');
  const q = document.querySelector('#q'); q.value = 'tipo:archivio'; q.dispatchEvent(new Event('input')); await w(200); R.filter = document.querySelector('.qf')?.textContent;
  q.value = ''; q.dispatchEvent(new Event('input')); await w(100);
  document.querySelector('.ni[data-t=archive]').click(); await w(200); document.querySelector('#items .it').click(); await w(300);
  document.querySelector('#edMore').click(); await w(250); document.querySelector('[data-sh=dup]').click(); await w(300); R.dup = document.querySelector('#edTitle').value;
  document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'ƒ', metaKey: true, altKey: true, bubbles: true })); await w(200); R.zen = document.body.classList.contains('zen');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await w(200); R.zenOff = !document.body.classList.contains('zen');
  document.querySelector('.ni[data-t=writing]').click(); await w(300); R.heat = document.querySelectorAll('.heat i').length;
  document.querySelector('.ni[data-t=graph]').click(); await w(400); R.graph = document.querySelectorAll('.gn').length + '/' + document.querySelectorAll('.graph line').length;
  return JSON.stringify(R); })()
