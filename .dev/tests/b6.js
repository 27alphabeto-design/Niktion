(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {}; const ok = () => document.querySelector('.dbtns .ok').click();
  document.querySelector('#addDb').click(); await w(250); document.querySelector('[data-sh=colla]').click(); await w(350); ok(); await w(400);
  R.db = !!document.querySelector('.dbt');
  document.querySelector('#paneTools [data-dba=new]').click(); await w(250);
  const t = document.querySelector('#rowBody input'); t.value = 'Shooting concerto'; t.dispatchEvent(new Event('input', { bubbles: true }));
  const num = document.querySelector('#rowBody input[type=number]'); num.value = '150'; num.dispatchEvent(new Event('input', { bubbles: true }));
  const sel = [...document.querySelectorAll('#rowBody select')][1]; sel.value = 'Confermata'; sel.dispatchEvent(new Event('input', { bubbles: true }));
  const dt = document.querySelector('#rowBody input[type=date]'); dt.value = new Date().toISOString().slice(0, 10); dt.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#rowDone').click(); await w(300);
  R.rows = document.querySelectorAll('.dbt tbody tr[data-row]').length; R.total = document.querySelector('.dbt tfoot b')?.textContent;
  for (const v of ['kanban', 'calendar', 'gallery']) { document.querySelector(`[data-dbv=${v}]`).click(); await w(200); R[v] = document.querySelectorAll(v === 'kanban' ? '.kcard' : v === 'calendar' ? '.dchip' : '.gcard:not(.gadd)').length; }
  document.querySelector('[data-dbv=kanban]').click(); await w(200);
  return JSON.stringify(R); })()
