(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.querySelector('.ni[data-t=today]').click(); await w(200); document.querySelector('[data-mood="5"]').click();
  const ed = document.querySelector('#ed'); ed.focus(); document.execCommand('insertText', false, 'Oggi grande sessione di foto al mercato con Giulia.'); await w(100);
  document.querySelector('.ni[data-t=ask]').click(); await w(250);
  document.querySelector('[data-dask="Riassumi la mia settimana"]').click(); await w(900);
  R.answer = document.querySelector('.msg.bot')?.textContent.slice(0, 120);
  R.cite = !!document.querySelector('.cite2');
  document.querySelector('.cite2')?.click(); await w(400);
  R.opened = document.querySelector('#edTitle').value;
  return JSON.stringify(R); })()
