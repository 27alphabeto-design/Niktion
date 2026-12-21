(async () => { const w = t => new Promise(r => setTimeout(r, t)); const $ = s => document.querySelector(s), R = {};
  const ok = async v => { await w(250); if (v != null) $('#dlgInput').value = v; $('.dbtns .ok').click(); await w(300); };
  const sh = async id => { await w(250); $(`[data-sh="${id}"]`).click(); await w(300); };
  $('.ni[data-t=all]').click(); await w(200); $('#items .it').click(); await w(400);
  const ed = $('#ed'); const p = ed.lastElementChild; const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); ed.focus();
  document.execCommand('insertText', false, ' /datab'); await w(200); ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await w(300);
  await sh('read'); await ok('Libri');
  ed.querySelector('[data-dbeadd]').click(); await w(300); const i = $('#rowBody input'); i.value = 'Il nome della rosa'; i.dispatchEvent(new Event('input', { bubbles: true })); $('#rowDone').click(); await w(400);
  ed.querySelector('figure.dbe th').click(); await sh('__add'); await ok('Correlati'); await sh('rel'); const dbid = document.querySelector('#shItems [data-sh]').dataset.sh; await sh(dbid);
  const ths = [...ed.querySelectorAll('figure.dbe th')].map(t => t.textContent); R.props = ths.join(',');
  const idx = ths.indexOf('Correlati'); ed.querySelectorAll('figure.dbe tbody tr[data-row] td')[idx].click(); await w(300);
  const rowId = document.querySelector('#shItems [data-sh]:not([data-sh=__new])').dataset.sh; await sh(rowId); R.tick = document.querySelector('#shItems [data-sh]').textContent; $('#sheet').click(); await w(500);
  R.chip = ed.querySelector('figure.dbe .relc')?.textContent;
  return JSON.stringify(R); })()
