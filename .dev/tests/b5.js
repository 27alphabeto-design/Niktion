(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.querySelector('#newNote').click(); await w(200);
  const ed = document.querySelector('#ed'); ed.focus(); ed.innerHTML = '<p><br></p>';
  const put = t => { const p = ed.querySelector('p:last-of-type') || ed; const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('insertText', false, t); };
  put('/check'); await w(150); R.menu = document.querySelectorAll('#ac button').length; R.first = document.querySelector('#ac button b')?.textContent;
  ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await w(150);
  R.todo = !!ed.querySelector('ul.todo li');
  document.execCommand('insertText', false, 'Comprare il pane');
  const li = ed.querySelector('ul.todo li'); const rc = li.getBoundingClientRect(); li.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: rc.left + 8, clientY: rc.top + 8 })); R.done = li.classList.contains('done');
  for (const c of ['/tab', '/riq', '/cit', '/div', '/cod', '/sez']) { const p = ed.lastElementChild; const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); ed.focus(); document.execCommand('insertText', false, c); await w(80); ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await w(80); }
  R.blocks = ['table.tbl', 'aside.callout', 'blockquote', 'hr', 'pre.code', 'details.tgl'].map(x => !!ed.querySelector(x)).join(',');
  R.saved = !!document.querySelector('#ed').innerHTML.includes('callout');
  return JSON.stringify(R); })()
