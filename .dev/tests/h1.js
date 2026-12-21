(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {};
  R.home = !document.querySelector('#pane').hidden && !!document.querySelector('.hero h1'); R.widgets = document.querySelectorAll('.wg').length;
  const ta = document.querySelector('[data-hcap] textarea'); ta.value = 'Mostra fotografica al porto'; ta.closest('form').requestSubmit(); await w(200);
  R.inbox = !!document.querySelector('.ni') && document.body.innerHTML.includes('Idee rapide');
  document.querySelector('[data-hedit]').click(); await w(200); document.querySelector('.wg [data-hw=hide]').click(); await w(200);
  R.after = document.querySelectorAll('.wg').length; R.hidden = document.querySelectorAll('[data-hshow]').length;
  document.querySelector('[data-hcfg]').click(); await w(250); document.querySelector('[data-sh=new]').click(); await w(300); document.querySelector('#dlgInput').value = 'Studio'; document.querySelector('.dbtns .ok').click(); await w(300);
  R.cfg = document.querySelector('[data-hcfg]').textContent;
  return JSON.stringify(R); })()
