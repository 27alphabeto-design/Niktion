(async () => { const w = t => new Promise(r => setTimeout(r, t)); document.querySelector('.ni[data-t=today]').click(); await w(300);
  return JSON.stringify({ photoBtn: !!document.querySelector('[data-photo=set]'), mic: !!document.querySelector('#tbMic') }); })()
