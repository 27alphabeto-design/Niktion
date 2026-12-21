(async () => { const w = t => new Promise(r => setTimeout(r, t));
  document.querySelector('#newNote').click(); await w(200);
  const ed = document.querySelector('#ed'); ed.focus(); ed.innerHTML = '<p><br></p>';
  const p = ed.querySelector('p'); const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('insertText', false, '/check'); await w(100);
  ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await w(100); document.execCommand('insertText', false, 'Pane');
  const li = ed.querySelector('ul.todo li'); return ed.innerHTML + ' | ' + getComputedStyle(li).textAlign + ' ' + getComputedStyle(li.parentElement).textAlign; })()
