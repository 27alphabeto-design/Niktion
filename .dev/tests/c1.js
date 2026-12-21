(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  document.querySelector('.ni[data-t=all]').click(); await w(200); document.querySelector('#items .it').click(); await w(300);
  document.querySelector('#tbMagic').click(); await w(300);
  R.panel = !document.querySelector('#magicPanel').hidden; R.count = document.querySelectorAll('.mgk').length; R.off = document.querySelectorAll('.mgk.off').length;
  document.querySelector('[data-mgk=sum]').click(); await w(400);
  R.res = !!document.querySelector('.mpout'); document.querySelector('[data-mres=insert]').click(); await w(300);
  R.inserted = document.querySelector('#ed').innerHTML.includes('Riassunto');
  document.querySelector('#toast button')?.click(); await w(300); R.undone = !document.querySelector('#ed').innerHTML.includes('Riassunto');
  document.querySelector('#tbMagic').click(); await w(300); document.querySelector('[data-mgk=mmap]').click(); await w(300); R.mmap = !!document.querySelector('.mpout ul.mmap');
  document.querySelector('[data-mback]').click(); await w(200); document.querySelector('[data-mgk=exam]').click(); await w(300); R.exam = document.querySelectorAll('.qacard').length;
  return JSON.stringify(R); })()
