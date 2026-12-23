(async () => { const w = t => new Promise(r => setTimeout(r, t)); const $ = s => document.querySelector(s), R = {};
  $('.ni[data-t=all]').click(); await w(200); $('#items .it').click(); await w(400);
  $('#edMore').click(); await w(300); R.menu = !!$('[data-sh=read]'); $('[data-sh=read]').click(); await w(500);
  R.bar = !$('#rdBar').hidden; R.now = $('#rdBar .rdnow small')?.textContent; R.text = $('#rdBar .rdnow p')?.textContent.slice(0, 40);
  $('[data-rd=fwd]').click(); await w(200); R.after = $('#rdBar .rdnow small')?.textContent;
  $('[data-rd=opts]').click(); await w(400); R.opts = !!$('.rdopts [data-rdrate]'); R.install = $('.rdopts .nvrow, .rdopts .mnote')?.textContent.slice(0, 60);
  const r = $('[data-rdrate]'); r.value = '1.5'; r.dispatchEvent(new Event('input', { bubbles: true })); await w(100); R.rate = $('.rdopts output').textContent;
  $('[data-rdpre="1"]').click(); await w(200); R.rate2 = $('.rdopts output').textContent;
  $('[data-rd=x]').click(); await w(200); R.closed = $('#rdBar').hidden;
  // libro
  document.querySelector('.ni[data-t=book]')?.click(); await w(400);
  return JSON.stringify(R); })()
