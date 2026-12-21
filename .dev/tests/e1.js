(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.querySelector('.ni[data-t=focus]').click(); await w(300); R.pane = !!document.querySelector('#ftRing');
  document.querySelector('[data-ftp="15|3"]').click(); await w(150); document.querySelector('[data-ft=go]').click(); await w(1300);
  R.chip = !document.querySelector('#focusChip').hidden; R.time = document.querySelector('#ftTime').textContent;
  document.querySelector('[data-amb=pioggia]').click(); await w(400); R.amb = document.querySelector('[data-amb=pioggia]').classList.contains('on');
  document.querySelector('[data-amb=""]').click(); await w(150); document.querySelector('[data-ft=go]').click(); await w(150);
  document.querySelector('.ni[data-t=home]').click(); await w(300); R.widget = !!document.querySelector('[data-w=focus]');
  return JSON.stringify(R); })()
