(() => { document.querySelector('.ni[data-t=today]').click(); const t = document.querySelector('#edTitle').value;
  document.querySelector('.ni[data-t=journal]').click();
  return JSON.stringify({ title: t, cal: !!document.querySelector('.cal'), cells: document.querySelectorAll('.cd').length, todayHas: !!document.querySelector('.cd.td.has') }); })()
