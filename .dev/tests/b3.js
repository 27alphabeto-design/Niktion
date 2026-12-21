(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.querySelector('#newNote').click(); await w(200);
  R.strip = !document.querySelector('#tplStrip').hidden;
  document.querySelector('[data-tpl="t-sera"]').click(); await w(200);
  R.applied = document.querySelector('#ed').innerHTML.includes('Com’è andata');
  document.querySelector('#edDel').click(); await w(250); document.querySelector('.dbtns .ok').click(); await w(400);
  document.querySelector('.ni[data-t=trash]').click(); await w(200);
  R.inTrash = document.querySelectorAll('.trit').length;
  document.querySelector('[data-tr=r0]').click(); await w(300);
  R.trashAfter = (document.querySelectorAll('.trit').length);
  document.querySelector('.ni[data-t=all]').click(); await w(200);
  document.querySelector('#edMore').click(); await w(250); R.sheet = document.querySelectorAll('#shItems button').length; document.querySelector('.shcancel').click();
  return JSON.stringify(R); })()
