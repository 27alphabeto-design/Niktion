(async () => { document.querySelector('.ni[data-t=today]').click(); document.querySelector('[data-mood="4"]').click(); document.querySelector('.ni[data-t=stats]').click();
 await new Promise(r=>setTimeout(r,1200)); return [...document.querySelectorAll('.mb span')].map(x=>Math.round(x.getBoundingClientRect().height)).join(','); })()
