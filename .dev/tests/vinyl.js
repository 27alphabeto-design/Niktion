(async () => { const w = t => new Promise(r => setTimeout(r, t)); const $ = s => document.querySelector(s), R = {};
  if (window.innerWidth <= 760) { document.body.dataset.view = 'side'; await w(100); }
  $('#openVinyl').click(); await w(300); R.open = !$('#vinyl').hidden; R.help = !!$('.vhelp');
  $('#vnQ').value = 'https://youtu.be/dQw4w9WgXcQ'; $('#vnForm').requestSubmit(); await w(900);
  R.playing = $('#vnNow').hidden === false && !$('#vplayer').hidden && $('#vplayer').classList.contains('music');
  $('#vnNow [data-vadd]').click(); await w(300); $('[data-sh=__new]').click(); await w(300); $('#dlgInput').value = 'Sera'; $('.dbtns .ok').click(); await w(400);
  $('[data-vtab=lib]').click(); await w(200); R.cards = document.querySelectorAll('.vcard').length; $('[data-vopen]').click(); await w(200); R.tracks = document.querySelectorAll('.vtr').length;
  $('#vnClose').click(); await w(300); R.chip = !$('#vinylChip').hidden; $('#vpMin').click(); await w(200); R.stillVisible = !$('#vplayer').classList.contains('min');
  $('#vpClose').click(); await w(300); R.chipGone = $('#vinylChip').hidden;
  return JSON.stringify(R); })()
