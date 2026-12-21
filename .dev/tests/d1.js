(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.querySelector('.ni[data-t=all]').click(); await w(200); document.querySelector('#items .it').click(); await w(300);
  const ed = document.querySelector('#ed'); const p = ed.lastElementChild; const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); ed.focus();
  document.execCommand('insertText', false, ' /vid'); await w(150); R.menu = document.querySelector('#ac button b')?.textContent;
  ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await w(250);
  document.querySelector('#dlgInput').value = 'https://youtu.be/dQw4w9WgXcQ'; document.querySelector('.dbtns .ok').click(); await w(800);
  R.fig = !!ed.querySelector('figure.yt[data-yt="dQw4w9WgXcQ"]');
  ed.querySelector('figure.yt').click(); await w(800); R.player = !document.querySelector('#vplayer').hidden; R.iframe = !!document.querySelector('#vpBody iframe, #vpBody #ytFrame');
  document.querySelector('#vpSplit').click(); await w(200); R.split = document.querySelector('#main').classList.contains('splitmode');
  document.querySelector('#vpClose').click(); await w(300);
  document.querySelector('.ni[data-t=media]').click(); await w(300); document.querySelector('[data-mtab=vid]').click(); await w(200); R.gal = document.querySelectorAll('[data-mvid]').length;
  return JSON.stringify(R); })()
