(async () => { const w = t => new Promise(r => setTimeout(r, t)); const $ = s => document.querySelector(s), R = {};
  const ok = async () => { await w(250); $('.dbtns .ok').click(); await w(300); };
  const sh = async id => { await w(250); $(`[data-sh="${id}"]`).click(); await w(300); };
  R.quoteFolder = [...document.querySelectorAll('.ni[data-t=folder] .nm')].map(x => x.textContent).includes('Frasi del giorno');
  R.hq1 = $('.hero .hq')?.textContent;
  // nota vuota dal calendario
  $('.ni[data-t=journal]').click(); await w(300); const before = document.querySelectorAll('.ni[data-t=journal] .ct')[0].textContent;
  const day = [...document.querySelectorAll('[data-day]')].find(b => b.dataset.day < new Date().toISOString().slice(0, 10) && !b.classList.contains('has')) || document.querySelectorAll('[data-day]')[2];
  day.click(); await w(400); R.opened = !!$('#ed'); $('.ni[data-t=home]').click(); await w(300);
  R.journalCount = before + '→' + $('.ni[data-t=journal] .ct').textContent;
  $('.ni[data-t=today]').click(); await w(400); { const e2 = $('#ed'); e2.focus(); document.execCommand('insertText', false, 'Oggi bella giornata'); await w(500); } $('.ni[data-t=home]').click(); await w(300); R.written = $('.ni[data-t=journal] .ct').textContent;
  // tutte le note senza diario
  $('.ni[data-t=all]').click(); await w(300); R.allHasDiary = [...document.querySelectorAll('#items .it h3')].some(h => /^(Lunedì|Martedì|Mercoledì|Giovedì|Venerdì|Sabato|Domenica) \d/.test(h.textContent));
  // diario: selezione multipla
  $('.ni[data-t=journal]').click(); await w(300); $('[data-js=on]').click(); await w(200); const picks = document.querySelectorAll('[data-jp]').length;
  document.querySelector('[data-jp]').click(); await w(150); $('[data-js=del]').click(); await ok(); R.diaryDel = picks + '→' + document.querySelectorAll('.ni[data-t=journal] .ct')[0].textContent;
  // database nella nota
  $('.ni[data-t=all]').click(); await w(200); $('#items .it').click(); await w(400);
  const ed = $('#ed'); const p = ed.lastElementChild; const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); ed.focus();
  document.execCommand('insertText', false, ' /datab'); await w(200); R.slash = $('#ac button b')?.textContent; ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await w(300);
  if (!$('#sheet').hidden && $('[data-sh=__new]')) await sh('__new'); await sh('colla'); $('#dlgInput').value = 'Shooting test'; await ok();
  R.embed = !!ed.querySelector('figure.dbe .dbeh'); R.saved = /<figure class="dbe"[^>]*><\/figure>/.test(ed.innerHTML) === false;
  ed.querySelector('[data-dbeadd]').click(); await w(300); document.querySelector('#rowBody input').value = 'Concerto'; document.querySelector('#rowBody input').dispatchEvent(new Event('input', { bubbles: true })); $('#rowDone').click(); await w(400);
  const luogoTd = [...ed.querySelectorAll('figure.dbe th')].findIndex(t => t.textContent === 'Luogo'); ed.querySelectorAll('figure.dbe tbody tr[data-row] td')[luogoTd].click(); await w(300);
  R.single = document.querySelectorAll('#rowBody .srow').length + ' ' + $('#rowT').textContent; const li = $('#rowBody input'); li.value = 'Piazza del Campo, Siena'; li.dispatchEvent(new Event('input', { bubbles: true })); R.maps = $('[data-plc]').href.includes('Piazza'); $('#rowDone').click(); await w(400);
  R.cellLink = !!ed.querySelector('figure.dbe a.plc');
  // @d
  { const q = ed.querySelector(':scope > p:last-of-type') || ed.lastElementChild; const rr = document.createRange(); rr.selectNodeContents(q); rr.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(rr); ed.focus(); }
  document.execCommand('insertText', false, ' @d'); await w(200); R.atd = [...document.querySelectorAll('#ac button small')].map(x => x.textContent).filter(t => t.startsWith('Database')).length;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  // concentrazione nella Home si aggiorna
  $('.ni[data-t=focus]').click(); await w(200); $('[data-ft=go]').click(); await w(300); $('.ni[data-t=home]').click(); await w(300); const t1 = $('[data-w=focus] .wbig')?.textContent; await w(2100); R.focusLive = t1 + '→' + $('[data-w=focus] .wbig')?.textContent;
  await w(8500); R.hq2changed = $('.hero .hq')?.textContent !== R.hq1;
  return JSON.stringify(R); })()
