(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  const btn = document.querySelector('#openCmd'); btn.focus(); btn.click(); await w(200); R.cmdFocus = document.activeElement?.id;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.querySelector('#ckQ').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await w(250); R.back = document.activeElement?.id;
  document.querySelector('.ni[data-t=all]').click(); await w(200); document.querySelector('#items .it').click(); await w(300);
  document.querySelector('#edMore').click(); await w(250); R.sheetFocus = document.querySelector('#sheet').contains(document.activeElement);
  document.querySelector('#sheet').click(); await w(300);
  document.documentElement.classList.add('rm'); R.rm = getComputedStyle(document.querySelector('#ed')).transitionDuration;
  return JSON.stringify(R); })()
