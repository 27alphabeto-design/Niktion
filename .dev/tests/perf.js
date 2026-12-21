(async () => { const w = t => new Promise(r => setTimeout(r, t));
  document.querySelector('.ni[data-t=all]').click(); await w(200);
  const q = document.querySelector('#q'); let t = performance.now(); q.value = 'mercato'; q.dispatchEvent(new Event('input')); const s1 = performance.now() - t;
  t = performance.now(); q.value = 'tipo:diario dopo:2026-01 sabato'; q.dispatchEvent(new Event('input')); const s2 = performance.now() - t;
  q.value = ''; q.dispatchEvent(new Event('input'));
  t = performance.now(); document.querySelector('.ni[data-t=home]').click(); const h = performance.now() - t;
  t = performance.now(); document.querySelector('.ni[data-t=writing]').click(); const wr = performance.now() - t;
  return JSON.stringify({ notes: document.querySelectorAll('.ni').length, search: s1.toFixed(1), filter: s2.toFixed(1), home: h.toFixed(1), writing: wr.toFixed(1) }); })()
