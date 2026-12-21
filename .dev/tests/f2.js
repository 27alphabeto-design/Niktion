(async () => { const w = t => new Promise(r => setTimeout(r, t));
  document.querySelector('.ni[data-t=all]').click(); await w(200); const ids=[...document.querySelectorAll('#items .it')].map(b=>b.dataset.note);
  document.querySelector('#items .it').click(); await w(300); const ed=document.querySelector('#ed'); const p=ed.lastElementChild; const r=document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); ed.focus();
  document.execCommand('insertText', false, ' #'); await w(200); ed.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); await w(300);
  document.querySelector('.ni[data-t=graph]').click(); await w(400); const g=document.querySelectorAll('.gn').length+'/'+document.querySelectorAll('.graph line').length;
  document.querySelector('.gn')?.dispatchEvent(new MouseEvent('click',{bubbles:true})); await w(300); return g+' open:'+!document.querySelector('#editor').hidden; })()
