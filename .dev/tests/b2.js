(() => { document.querySelector('.ni[data-t=today]').click();
  document.querySelector('[data-mood="4"]').click(); document.querySelector('.hab[data-hab]:not(.add)').click();
  document.querySelector('.ni[data-t=stats]').click();
  return JSON.stringify({ bars: document.querySelectorAll('.mb').length, avg: document.querySelector('.stcard b').textContent, habOn: document.querySelectorAll('.hbar span[style*="width:1"]').length }); })()
