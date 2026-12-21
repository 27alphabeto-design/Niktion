(async () => { const w = t => new Promise(r => setTimeout(r, t)); const R = {}; const ok = () => document.querySelector('.dbtns .ok').click();
  document.querySelector('.ni[data-t=reminders]').click(); await w(250);
  document.querySelector('#paneTools [data-rem=new]').click(); await w(250);
  document.querySelector('#dlgInput').value = 'Chiamare la fotografa'; ok(); await w(300);
  const d = new Date(Date.now() - 60000), p = n => String(n).padStart(2, '0'); document.querySelector('#dlgInput').value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; R.type = document.querySelector('#dlgInput').type; ok(); await w(300);
  document.querySelector('[data-sh=weekly]').click(); await w(400);
  R.items = document.querySelectorAll('.rem').length;
  R.ics = (() => { try { return document.querySelector('[data-rem=icsall]') ? 'ok' : 'no'; } catch (e) { return e.message; } })();
  document.querySelector('.rck').click(); await w(300);
  R.after = document.querySelector('.rem .rtx small')?.textContent;
  return JSON.stringify(R); })()
