/* ===== Niktion — logica dell'app =====
   Dati: { folders:[{id,name}], books:[{id,title,chapters:[noteId]}],
           notes:[{id,title,html,folderId,files:[{id,name,type,size,data}],created,updated}],
           contacts:[{id,first,last,stage,phone,email,web,html,files,created,updated}] }
   Collegamenti nel testo: <a data-ln="idNota"> (#) e <a data-lc="idContatto"> (@).
   Salvataggio: IndexedDB del dispositivo (resta anche offline). */
{
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const strip = h => { const d = document.createElement('div'); d.innerHTML = h || ''; d.querySelectorAll('h1,h2,p,div,li,br').forEach(e => e.append(' ')); return d.textContent.replace(/\s+/g, ' ').trim(); };

/* ---------- suoni (sintetizzati, nessun file da scaricare) ---------- */
/* Identità sonora: ogni suono appartiene a una categoria con il suo volume; tre profili timbrici. */
const SND_CAT = { open: 'ui', tap: 'ui', move: 'ui', close: 'ui', mode: 'ui', start: 'ui', create: 'create', link: 'create', save: 'create', done: 'done', del: 'alert', err: 'alert', remind: 'alert', magic: 'magic' };
const SND_PROF = { legno: { wave: 'triangle', mul: .75, bell: 0, knock: 1, short: .8 }, vetro: { wave: 'sine', mul: 1.7, bell: .55, short: 2.2, soft: .9 }, minimal: { wave: 'sine', mul: 1.15, bell: 0, short: .35, soft: .55 } };
const Snd = {
  ctx: null, master: null, on: true, vol: .8, prof: 'legno', cat: { ui: 1, create: 1, done: 1, alert: 1, magic: 1 }, last: {},
  init() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); } catch (e) { return null; } }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.master.gain.value = this.vol; return this.ctx;
  },
  tone(f, dur, o = {}) {
    const c = this.init(); if (!c) return; const P = SND_PROF[this.prof] || SND_PROF.legno;
    f *= P.mul; dur *= P.short || 1; const vol = (o.vol || .05) * (o.cv ?? 1) * (P.soft || 1);
    const t = c.currentTime + (o.delay || 0), g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + .012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(this.master);
    const mk = (fr, gv) => { const osc = c.createOscillator(), og = c.createGain(); osc.type = o.type || P.wave; osc.frequency.setValueAtTime(fr, t); if (o.slide) osc.frequency.exponentialRampToValueAtTime(fr * o.slide, t + dur); og.gain.value = gv; osc.connect(og).connect(g); osc.start(t); osc.stop(t + dur + .03); };
    mk(f, 1); if (P.bell) { mk(f * 2.76, P.bell); mk(f * 5.4, P.bell * .35); }
    if (P.knock) { const n = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * .03, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); n.buffer = b; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(2400, f * 1.6); bp.Q.value = 3; const kg = c.createGain(); kg.gain.value = vol * 6; n.connect(bp).connect(kg).connect(this.master); n.start(t); }
  },
  play(n, force) {
    if (!this.on && !force) return; const cv = this.cat[SND_CAT[n] || 'ui'] ?? 1; if (!cv) return;
    const now = performance.now(); if (this.last[n] && now - this.last[n] < 45) return; this.last[n] = now;
    const T = (f, d, o = {}) => this.tone(f, d, { ...o, cv });
    ({
      open: () => T(1180, .05, { vol: .03 }),
      tap: () => T(980, .035, { vol: .022 }),
      close: () => T(900, .06, { vol: .025, slide: .8 }),
      move: () => T(820, .06, { vol: .035, slide: 1.2 }),
      mode: () => { T(440, .18, { vol: .035, type: 'sine' }); T(660, .22, { vol: .03, type: 'sine', delay: .09 }); },
      start: () => [392, 523, 659].forEach((f, i) => T(f, .5, { vol: .03, type: 'sine', delay: i * .12 })),
      create: () => { T(660, .1, { vol: .05 }); T(990, .14, { vol: .045, delay: .065 }); },
      save: () => T(1320, .05, { vol: .018, type: 'sine' }),
      del: () => T(540, .24, { vol: .055, slide: .42 }),
      link: () => { T(1480, .045, { vol: .035 }); T(1980, .06, { vol: .028, delay: .04 }); },
      done: () => [523, 659, 784].forEach((f, i) => T(f, .28, { vol: .045, delay: i * .08 })),
      err: () => T(196, .2, { vol: .05 }),
      remind: () => [880, 660, 880].forEach((f, i) => T(f, .2, { vol: .05, type: 'sine', delay: i * .16 })),
      magic: () => [784, 988, 1175, 1568].forEach((f, i) => T(f, .32, { vol: .028, type: 'sine', delay: i * .055 })),
    })[n]?.();
  },
};
try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
let toastT;
function toast(t, act) { const el = $('#toast'); el.textContent = t; if (act) { const b = document.createElement('button'); b.textContent = act.l; b.onclick = () => { el.hidden = true; act.run(); }; el.append(b); } el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, act ? 6000 : 2200); }

/* ---------- note segrete: cifratura AES-256-GCM, chiave da PBKDF2-SHA256 ----------
   La password non viene mai salvata. Su disco restano solo: sale, numero di iterazioni,
   un piccolo testo di controllo cifrato e, per ogni nota segreta, il contenuto cifrato. */
const TE = new TextEncoder(), TD = new TextDecoder();
const toB64 = buf => { const u = new Uint8Array(buf); let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(t); };
const fromB64 = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
const Vault = {
  key: null, plain: new Map(), timer: null, pending: new Map(),
  get open() { return !!this.key; },
  async derive(pw, salt, iter) {
    const base = await crypto.subtle.importKey('raw', TE.encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },
  async seal(obj, key = this.key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, TE.encode(JSON.stringify(obj)));
    return { iv: toB64(iv), ct: toB64(ct) };
  },
  async unseal(box, key = this.key) { return JSON.parse(TD.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.ct)))); },
  async create(pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 600000, key = await this.derive(pw, salt, iter);
    S.vault = { v: 1, salt: toB64(salt), iter, check: await this.seal({ ok: 'niktion' }, key) };
    this.key = key; this.poke(); save();
  },
  async test(pw) {
    const v = S.vault, key = await this.derive(pw, fromB64(v.salt), v.iter);
    try { return (await this.unseal(v.check, key)).ok === 'niktion' ? key : null; } catch (e) { return null; }
  },
  async unlock(pw) {
    const key = await this.test(pw); if (!key) return false;
    this.key = key; this.plain.clear();
    for (const n of S.notes.filter(n => n.secret && n.enc)) { try { this.plain.set(n.id, { ...(await this.unseal(n.enc)), id: n.id, _secret: true }); } catch (e) {} }
    this.poke(); return true;
  },
  queue(id) { clearTimeout(this.pending.get(id)); this.pending.set(id, setTimeout(() => this.persist(id), 400)); },
  async persist(id) {
    clearTimeout(this.pending.get(id)); this.pending.delete(id);
    const p = this.plain.get(id), n = note(id); if (!p || !n || !this.key) return;
    n.enc = await this.seal({ title: p.title || '', html: p.html || '', files: p.files || [] }); save();
  },
  async lock() {
    if (!this.key) return;
    await Promise.all([...this.pending.keys()].map(id => this.persist(id)));
    this.key = null; this.plain.clear(); clearTimeout(this.timer);
    if (note(ui.noteId)?.secret) { ed.innerHTML = ''; $('#edTitle').value = ''; $('#editor').dataset.id = ''; closeAc(); }
    render();
  },
  poke() { clearTimeout(this.timer); if (this.key) this.timer = setTimeout(() => { this.lock(); toast('Note segrete bloccate'); }, 5 * 60e3); },
};
const view = n => !n ? n : n.secret ? (Vault.plain.get(n.id) || null) : n;
const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>';

/* I 5 caratteri disponibili (non di più, per restare leggeri) */
const FONTS = [
  ['Inter', 'Moderno'],
  ['Lora', 'Classico'],
  ['Playfair Display', 'Elegante'],
  ['JetBrains Mono', 'Macchina'],
  ['Caveat', 'A mano'],
];
const COLORS = ['#2B1E15', '#8B5A36', '#C9A35A', '#A63A2B', '#2F6B4F', '#2D4F86'];

/* ---------- archivio (IndexedDB con ripiego in memoria) ---------- */
const DB = {
  db: null,
  open() { return new Promise(res => { try { const r = indexedDB.open('quaderno', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { this.db = r.result; res(); }; r.onerror = () => res(); } catch (e) { res(); } }); },
  get(k) { return new Promise(res => { if (!this.db) return res(null); try { const t = this.db.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => res(t.result); t.onerror = () => res(null); } catch (e) { res(null); } }); },
  put(k, v) { if (!this.db) return false; try { this.db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); return true; } catch (e) { return false; } },
};
let S, saveT;
const save = () => { status('Salvataggio…'); $('#status').classList.remove('saved'); clearTimeout(saveT); saveT = setTimeout(() => { const ok = DB.put('state', S); status(ok ? 'Salvato' : 'Non salvato su questo dispositivo'); if (ok) $('#status').classList.add('saved'); window.nkSaved?.(); }, 350); };
const status = t => { $('#status').textContent = t; };

/* ---------- note di esempio ---------- */
function sampleContacts() {
  const now = Date.now();
  return [
    { id: uid(), first: 'Giulia', last: 'Rossi', stage: '', phone: '+39 333 123 4567', email: 'giulia@esempio.it', web: 'www.esempio.it', html: '<p>Fotografa. Conosciuta al mercato del sabato, interessata a una mostra insieme.</p>', files: [], created: now, updated: now },
    { id: uid(), first: 'Marco', last: 'Bianchi', stage: 'DJ Moka', phone: '+39 347 765 4321', email: 'moka@esempio.it', web: '', html: '<p>Suona vinili anni ’70. Disponibile nei weekend.</p>', files: [], created: now, updated: now },
  ];
}
const lnk = (kind, id, label) => `<a class="lk${kind === 'c' ? ' men' : ''}" data-l${kind}="${id}" contenteditable="false">${esc(label)}</a>`;
function sample() {
  const f1 = uid(), f2 = uid(), f3 = uid(), now = Date.now(), h = 3600e3;
  const people = sampleContacts();
  const n = (title, html, folderId, ago) => ({ id: uid(), title, html, folderId, files: [], created: now - ago, updated: now - ago });
  const a = n('Prologo', '<h1>Prima di partire</h1><p>Ogni viaggio comincia da una pagina bianca. Qui annoto <b>perché</b> ho deciso di scrivere.</p><p style="text-align:center"><span style="font-family: Caveat; color: rgb(139, 90, 54); font-size: 1.4em;">“Le idee migliori arrivano camminando.”</span></p>', f3, 1 * h);
  const b = n('Il mercato del sabato', '<h2>Colori e voci</h2><p>Banchi di frutta, odore di pane e caffè. Da sviluppare in un capitolo più lungo.</p>', f3, 5 * h);
  b.html += `<p>Ho incontrato ${lnk('c', people[0].id, '@Giulia Rossi')} e ${lnk('c', people[1].id, '@DJ Moka')}: segue il ${lnk('n', a.id, '#Prologo')}.</p>`;
  const c = n('Epilogo', '<p>Chiudere il cerchio: tornare al punto di partenza con occhi nuovi.</p>', f3, 26 * h);
  const d = n('Lista della spesa', '<ul><li>Pane</li><li>Caffè</li><li>Pomodori</li></ul>', f1, 2 * h);
  const e = n('Riunione di lunedì', '<h1>Punti da discutere</h1><p>Calendario del mese, nuove proposte, budget.</p><p style="text-align:right"><i>Scadenza: venerdì</i></p>', f2, 30 * h);
  return {
    folders: [{ id: f1, name: 'Personale' }, { id: f2, name: 'Lavoro' }, { id: f3, name: 'Idee' }],
    books: [{ id: uid(), title: 'Il mio libro', chapters: [a.id, b.id, c.id] }],
    notes: [a, d, b, e, c], contacts: people, sample: true,
  };
}

/* ---------- stato dell'interfaccia ---------- */
const ui = { sel: { type: 'all' }, noteId: null, contactId: null, q: '' };
const note = id => S.notes.find(n => n.id === id);
const book = id => S.books.find(b => b.id === id);
const folder = id => S.folders.find(f => f.id === id);
const contact = id => S.contacts.find(c => c.id === id);
const isC = d => d && 'first' in d;
const cName = c => [c.first, c.last].join(' ').trim() || c.stage || 'Senza nome';
const cTag = c => c.stage || [c.first, c.last].join(' ').trim() || 'Senza nome';
const initials = c => (c.first || c.last ? (c.first || '').slice(0, 1) + (c.last || '').slice(0, 1) : (c.stage || '?').slice(0, 2)).toUpperCase();
const cur = () => ui.sel.type === 'contacts' ? contact(ui.contactId) : view(note(ui.noteId));
const webUrl = w => !w ? '' : /^https?:\/\//i.test(w) ? w : 'https://' + w;
const sortC = () => [...S.contacts].sort((a, b) => (a.last || a.stage || a.first).localeCompare(b.last || b.stage || b.first, 'it'));
const ORDER = { side: 0, list: 1, main: 2 };
const go = v => {
  const prev = document.body.dataset.view; document.body.dataset.view = v;
  if (prev === v || window.innerWidth > 760) return;
  const el = $('#' + v); el.classList.remove('nv-in', 'nv-out'); void el.offsetWidth;
  el.classList.add(ORDER[v] > ORDER[prev] ? 'nv-in' : 'nv-out');
};
const fmtDate = t => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); };
const size = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';

/* ---------- colonna 1: navigazione ---------- */
const SV = {
  book: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11"/></svg>',
  clip: '<svg viewBox="0 0 24 24"><path d="M20 11.5l-7.8 7.8a5 5 0 01-7-7L13 4.5a3.3 3.3 0 014.7 4.7l-7.8 7.8a1.7 1.7 0 01-2.4-2.4l7.1-7.1"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
};
const IC = {
  person: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/></svg>',
  all: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11"/></svg>',
};
const NAVX = { diary: () => '', end: () => '' };
function renderNav() {
  const on = (t, id) => ui.sel.type === t && (id == null || ui.sel.id === id) ? ' on' : '';
  const item = (t, id, icon, name, ct) => `<div class="ni${on(t, id)}" role="button" tabindex="0" data-t="${t}" data-id="${id || ''}">${icon}<span class="nm">${esc(name)}</span><span class="ct">${ct}</span>${id ? `<button class="ed" data-edit="${t}" data-id="${id}" aria-label="Modifica ${esc(name)}">${SV.more}</button>` : ''}</div>`;
  $('#nav').innerHTML =
    `<div class="grp">${item('home', null, ICX.home, 'Home', '')}</div><div class="nh">Diario</div><div class="grp">${item('today', null, ICX.sun, 'Oggi', '')}${item('journal', null, ICX.cal, 'Diario', S.notes.filter(n => n.day).length)}${NAVX.diary(item)}</div>` +
    `<div class="grp gap">${item('all', null, IC.all, 'Tutte le note', S.notes.filter(n => !n.day && !n.archived).length)}${item('media', null, ICX.media, 'Multimedia', '')}</div>` +
    `<div class="nh">Rubrica</div><div class="grp">${item('contacts', null, IC.person, 'Contatti', S.contacts.length)}</div>` +
    `<div class="nh">Cartelle<button id="addFolder" aria-label="Nuova cartella" title="Nuova cartella">${SV.plus}</button></div>` +
    (S.folders.length ? `<div class="grp">${S.folders.map(f => item('folder', f.id, IC.folder, f.name, S.notes.filter(n => n.folderId === f.id).length)).join('')}</div>` : '<p class="sidehint">Nessuna cartella</p>') +
    (allTags().length ? `<div class="nh">Tag</div><div class="grp">${allTags().map(([t, c]) => item('tag', esc(t), ICX.tag, t, c)).join('')}</div>` : '') +
    `<div class="nh">Database<button id="addDb" aria-label="Nuovo database" title="Nuovo database">${SV.plus}</button></div>` +
    ((S.dbs || []).length ? `<div class="grp">${S.dbs.map(d => item('db', d.id, ICX.db, d.name, d.rows.length)).join('')}</div>` : '<p class="sidehint">Tabelle per progetti, letture, spese…</p>') +
    `<div class="nh">Libri<button id="addBook" aria-label="Nuovo libro" title="Nuovo libro">${SV.plus}</button></div>` +
    (S.books.length ? `<div class="grp">${S.books.map(b => item('book', b.id, IC.book, b.title, b.chapters.length)).join('')}</div>` : '<p class="sidehint">Un libro unisce più note in un unico testo a capitoli.</p>') + NAVX.end(item);
  renderNav.item = item;
}
$('#nav').addEventListener('click', async e => {
  if (e.target.closest('#addFolder')) return newFolder();
  if (e.target.closest('#addBook')) return newBook();
  if (e.target.closest('#addDb')) return addDb();
  const ed = e.target.closest('[data-edit]');
  if (ed) { e.stopPropagation(); return ed.dataset.edit === 'folder' ? editFolder(ed.dataset.id) : ed.dataset.edit === 'tag' ? editTag(ed.dataset.id) : ed.dataset.edit === 'db' ? editDb(ed.dataset.id) : editBook(ed.dataset.id); }
  const it = e.target.closest('.ni'); if (!it) return;
  if (it.dataset.t === 'today') { openDay(dkey()); Snd.play('open'); return; }
  ui.sel = { type: it.dataset.t, id: it.dataset.id || null };
  ui.noteId = null; ui.q = ''; $('#q').value = ''; ui.bookTab = 'read';
  if (window.innerWidth > 760) {
    if (ui.sel.type === 'contacts') ui.contactId = sortC()[0]?.id || null;
    else if (PANES[ui.sel.type]) ui.noteId = PANES[ui.sel.type].first?.() || null;
    else if (ui.sel.type !== 'book') { const first = visibleNotes()[0]; ui.noteId = first ? first.id : null; }
  }
  Snd.play('tap'); render(); go(PANES[ui.sel.type]?.direct && window.innerWidth <= 760 ? 'main' : 'list');
});
$('#nav').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('ni')) e.target.click(); });

async function newFolder() {
  const name = await dialog({ title: 'Nuova cartella', input: '', ph: 'Nome della cartella', ok: 'Crea' });
  if (!name) return; const f = { id: uid(), name: name.trim() }; S.folders.push(f);
  ui.sel = { type: 'folder', id: f.id }; ui.noteId = null; Snd.play('create'); save(); render(); go('list');
}
async function editFolder(id) {
  const f = folder(id); const r = await dialog({ title: 'Cartella', input: f.name, ok: 'Salva', del: 'Elimina cartella' });
  if (r === '__del') {
    if (await dialog({ title: 'Eliminare la cartella?', text: 'Le note restano, solo senza cartella.', ok: 'Elimina', danger: true }) !== '__ok') return;
    Snd.play('del'); S.folders = S.folders.filter(x => x.id !== id); S.notes.forEach(n => { if (n.folderId === id) n.folderId = null; });
    if (ui.sel.id === id) ui.sel = { type: 'all' };
  } else if (r) f.name = r.trim(); else return;
  save(); render();
}
async function newBook() {
  const t = await dialog({ title: 'Nuovo libro', text: 'Un libro raccoglie più note: ognuna diventa un capitolo.', input: '', ph: 'Titolo del libro', ok: 'Crea' });
  if (!t) return; const b = { id: uid(), title: t.trim(), chapters: [], magic: [] }; S.books.push(b);
  ui.sel = { type: 'book', id: b.id }; ui.noteId = null; ui.bookTab = 'read'; Snd.play('create'); save(); render(); go('list');
  await pickMagic(b); render();
}
async function editBook(id) {
  const b = book(id); const r = await dialog({ title: 'Libro', input: b.title, ok: 'Salva', del: 'Elimina libro' });
  if (r === '__del') {
    if (await dialog({ title: 'Eliminare il libro?', text: 'Le note restano al loro posto: si toglie solo il raccoglitore.', ok: 'Elimina', danger: true }) !== '__ok') return;
    Snd.play('del'); S.books = S.books.filter(x => x.id !== id); if (ui.sel.id === id) ui.sel = { type: 'all' };
  } else if (r) b.title = r.trim(); else return;
  save(); render();
}

/* ---------- colonna 2: elenco o ricerca ---------- */
function visibleNotes() {
  let list = ui.sel.type === 'archive' ? S.notes.filter(n => n.archived) : S.notes.filter(n => !n.archived && !(n.day && ui.sel.type === 'all'));
  if (ui.sel.type === 'folder') list = list.filter(n => n.folderId === ui.sel.id);
  if (ui.sel.type === 'tag') list = list.filter(n => (n.tags || []).includes(ui.sel.id));
  return [...list].sort((a, b) => (!!b.pinned - !!a.pinned) || b.updated - a.updated);
}
function hl(text, q) {
  if (!q) return esc(text);
  const i = text.toLowerCase().indexOf(q); if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}
function snippet(n, q) {
  const t = strip(n.html);
  if (!q) return esc(t.slice(0, 140)) || '<i>Nessun testo</i>';
  const i = t.toLowerCase().indexOf(q);
  if (i < 0) { const f = n.files.find(f => f.name.toLowerCase().includes(q)); return f ? hl(f.name, q) : esc(t.slice(0, 140)); }
  const s = Math.max(0, i - 40); return (s ? '…' : '') + hl(t.slice(s, i + 100), q);
}
function noteItem(n, q) {
  const f = folder(n.folderId), bks = S.books.filter(b => b.chapters.includes(n.id)), v = view(n);
  const title = n.secret ? (v ? v.title || 'Senza titolo' : 'Nota segreta') : n.title || 'Senza titolo';
  const sn = n.secret ? (v ? esc(strip(v.html).slice(0, 140)) || '<i>Nessun testo</i>' : 'Contenuto cifrato') : snippet(n, q);
  return `<button class="it${n.id === ui.noteId ? ' on' : ''}${n.secret ? ' sec' : ''}" data-note="${n.id}">
    <h3>${n.pinned ? `<span class="lki pin">${ICX.pin}</span>` : ''}${n.secret ? `<span class="lki">${LOCK}</span>` : ''}${hl(title, n.secret ? '' : q)}</h3><div class="sn">${sn}</div>
    <div class="dt"><span>${fmtDate(n.updated)}</span>${f ? `<span class="tag">${SV.folder}${esc(f.name)}</span>` : ''}${bks.map(b => `<span class="tag">${SV.book}${esc(b.title)}</span>`).join('')}${n.files.length ? `<span class="tag">${SV.clip}${n.files.length}</span>` : ''}${n.parent && note(n.parent) ? `<span class="tag">↳ ${esc(titleOf(note(n.parent)))}</span>` : ''}${(n.tags || []).slice(0, 3).map(t => `<span class="tag">${ICX.tag}${esc(t)}</span>`).join('')}</div></button>`;
}
function contactItem(c, q) {
  const sub = [c.stage && (c.first || c.last) ? c.stage : '', c.email || c.phone].filter(Boolean).join(' · ');
  return `<button class="it ci${ui.sel.type === 'contacts' && c.id === ui.contactId ? ' on' : ''}" data-contact="${c.id}"><span class="avatar">${esc(initials(c))}</span><span class="cinfo"><h3>${hl(cName(c), q)}</h3><div class="sn">${hl(sub, q) || '<i>Nessun dettaglio</i>'}</div></span></button>`;
}
/* animazioni dell'elenco: entrata a cascata quando cambia la vista, "pop" per gli elementi nuovi */
const seen = new Set(); let lastCtx = '';
function animateList(q) {
  const ctx = ui.sel.type + (ui.sel.id || '') + q;
  const all = ctx !== lastCtx; lastCtx = ctx; let k = 0;
  document.querySelectorAll('#items .it, #items .ch, #items .readbtn').forEach(el => {
    const id = el.dataset.note || el.dataset.contact || el.dataset.book || (el.querySelector('[data-open]')?.dataset.open) || el.id;
    if (all || !seen.has(id)) { el.classList.add('pop'); el.style.animationDelay = Math.min(k++, 10) * 28 + 'ms'; }
    seen.add(id);
  });
  if (ui.moved != null) { const m = document.querySelectorAll('#items .ch')[ui.moved]; if (m) { m.classList.remove('pop'); m.style.animationDelay = '0ms'; m.classList.add('moved'); } ui.moved = null; }
}
function renderList() {
  const q = ui.q.trim().toLowerCase();
  const head = ui.sel.type === 'archive' ? 'Archivio' : ui.sel.type === 'tag' ? ui.sel.id : ui.sel.type === 'contacts' ? 'Contatti' : ui.sel.type === 'all' ? 'Tutte le note' : ui.sel.type === 'folder' ? folder(ui.sel.id)?.name : book(ui.sel.id)?.title;
  $('#ltitle').textContent = q ? 'Risultati' : head || 'Note';
  $('#newNote').title = $('#newNote').ariaLabel = $('#newNote2').ariaLabel = ui.sel.type === 'book' ? 'Nuovo capitolo' : ui.sel.type === 'contacts' ? 'Nuovo contatto' : 'Nuova nota';
  $('#q').placeholder = ui.sel.type === 'contacts' ? 'Cerca contatti e note' : 'Cerca in note e contatti';
  let h = '';
  const P = !q && PANES[ui.sel.type];
  $('#newNote').hidden = $('#newNote2').hidden = !!P?.hideNew;
  if (P) { $('#ltitle').textContent = P.title(); $('#newNote').title = $('#newNote').ariaLabel = P.newLabel || 'Nuova nota'; $('#items').innerHTML = P.list ? P.list() : ''; $('#lockNow').hidden = !Vault.open; $('#lcount').textContent = P.count?.() || ''; P.after?.(); return; }
  if (q) {
    const F = parseQ(q), tq = F.text;
    const hits = S.notes.filter(n => !n.secret && F.ok(n) && (!tq || (n.title + ' ' + (n.tags || []).join(' ') + ' ' + strip(n.html) + ' ' + n.files.map(f => f.name).join(' ')).toLowerCase().includes(tq))).sort((a, b) => b.updated - a.updated);
    if (F.n) { $('#items').innerHTML = `<p class="qf">${F.labels.map(l => `<span class="tag">${esc(l)}</span>`).join('')} · ${hits.length} ${hits.length === 1 ? 'nota' : 'note'}</p>` + (hits.map(n => noteItem(n, tq)).join('') || '<p class="hint">Nessuna nota con questi filtri.</p>'); $('#lcount').textContent = ''; animateList(q); return; }
    const bh = S.books.filter(b => b.title.toLowerCase().includes(q));
    const ch = sortC().filter(c => [c.first, c.last, c.stage, c.email, c.phone, c.web, strip(c.html)].join(' ').toLowerCase().includes(q));
    h = ch.map(c => contactItem(c, q)).join('') + bh.map(b => `<button class="it" data-book="${b.id}"><h3>${hl(b.title, q)}</h3><div class="sn">Libro · ${b.chapters.length} capitoli</div></button>`).join('') +
      (hits.map(n => noteItem(n, q)).join('') || (bh.length || ch.length ? '' : `<p class="hint">Nessun risultato per “${esc(ui.q)}”</p>`));
  } else if (ui.sel.type === 'contacts') {
    h = sortC().map(c => contactItem(c, '')).join('') || '<p class="hint">Nessun contatto. Premi il tasto in alto per aggiungerne uno.</p>';
  } else if (ui.sel.type === 'book') {
    const b = book(ui.sel.id);
    h = `<button class="readbtn" id="readBook">${SV.book}Leggi il libro</button>` +
      (b.chapters.length ? '<div class="chs">' + b.chapters.map((id, i) => {
        const n = note(id), v = view(n); return `<div class="ch" draggable="true" data-i="${i}">
        <span class="grip" aria-hidden="true"><svg viewBox="0 0 16 16"><circle cx="5" cy="3" r="1.5"/><circle cx="11" cy="3" r="1.5"/><circle cx="5" cy="8" r="1.5"/><circle cx="11" cy="8" r="1.5"/><circle cx="5" cy="13" r="1.5"/><circle cx="11" cy="13" r="1.5"/></svg></span>
        <span class="chn">${i + 1}</span>
        <button class="cht" data-open="${id}">${n?.secret ? `<span class="lki">${LOCK}</span>` : ''}${esc(n?.secret ? (v ? v.title || 'Senza titolo' : 'Capitolo segreto') : n?.title || 'Senza titolo')}</button>
        <button class="mv" data-mv="-1" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Sposta su">${SV.up}</button>
        <button class="mv" data-mv="1" data-i="${i}" ${i < b.chapters.length - 1 ? '' : 'disabled'} aria-label="Sposta giù">${SV.down}</button>
        <button class="mv x" data-rm="${i}" aria-label="Togli dal libro" title="Togli dal libro">${SV.x}</button></div>`;
      }).join('') + '</div><p class="hint">Trascina o usa le frecce per cambiare l\'ordine dei capitoli.</p>' : '<p class="hint">Il libro è vuoto. Aggiungi un capitolo con +, oppure da una nota scegli “Aggiungi a libro”.</p>');
  } else {
    const list = visibleNotes();
    h = list.map(n => noteItem(n, '')).join('') || '<p class="hint">Nessuna nota qui. Premi + per crearne una.</p>';
    if (S.sample) h += '<p class="sample">Note di esempio: puoi modificarle o eliminarle.</p>';
  }
  $('#items').innerHTML = h;
  $('#lockNow').hidden = !Vault.open;
  animateList(q);
  const cnt = q ? null : ui.sel.type === 'book' ? book(ui.sel.id).chapters.length : ui.sel.type === 'contacts' ? S.contacts.length : visibleNotes().length;
  $('#lcount').textContent = cnt == null ? '' : ui.sel.type === 'book' ? `${cnt} ${cnt === 1 ? 'capitolo' : 'capitoli'}` : ui.sel.type === 'contacts' ? `${cnt} ${cnt === 1 ? 'contatto' : 'contatti'}` : `${cnt} ${cnt === 1 ? 'nota' : 'note'}`;
}
$('#q').addEventListener('input', e => { ui.q = e.target.value; renderList(); });
$('#items').addEventListener('click', e => {
  const t = e.target;
  const cb = t.closest('[data-contact]'); if (cb) { openContact(cb.dataset.contact); return; }
  const nb = t.closest('[data-note]'); if (nb) { if (ui.q && ui.sel.type === 'contacts') ui.sel = { type: 'all' }; openNote(nb.dataset.note); return; }
  const bb = t.closest('[data-book]'); if (bb) { ui.sel = { type: 'book', id: bb.dataset.book }; ui.q = ''; $('#q').value = ''; ui.noteId = null; render(); return; }
  if (t.closest('#readBook')) { ui.noteId = null; renderMain(); go('main'); return; }
  const op = t.closest('[data-open]'); if (op) { ui.noteId = null; renderMain(); go('main'); setTimeout(() => document.getElementById('c-' + op.dataset.open)?.scrollIntoView({ behavior: 'smooth' }), 30); return; }
  const mv = t.closest('[data-mv]'); if (mv) { const i = +mv.dataset.i; moveChapter(i, i + +mv.dataset.mv); return; }
  const rm = t.closest('[data-rm]'); if (rm) { book(ui.sel.id).chapters.splice(+rm.dataset.rm, 1); save(); render(); }
});
function moveChapter(from, to) {
  const ch = book(ui.sel.id).chapters; if (to < 0 || to >= ch.length || from === to) return;
  ch.splice(to, 0, ch.splice(from, 1)[0]); ui.moved = to; Snd.play('move'); save(); renderList(); renderMain(); renderNav();
}
/* trascinamento (Mac) */
let dragI = null;
$('#items').addEventListener('dragstart', e => { const c = e.target.closest('.ch'); if (!c) return; dragI = +c.dataset.i; c.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', ''); } catch (x) {} });
$('#items').addEventListener('dragover', e => { const c = e.target.closest('.ch'); if (!c || dragI == null) return; e.preventDefault(); document.querySelectorAll('.ch.over').forEach(x => x.classList.remove('over')); c.classList.add('over'); });
$('#items').addEventListener('drop', e => { const c = e.target.closest('.ch'); if (!c || dragI == null) return; e.preventDefault(); const to = +c.dataset.i; const f = dragI; dragI = null; moveChapter(f, to); });
$('#items').addEventListener('dragend', () => { dragI = null; renderList(); });

/* nuova nota */
$('#newNote').addEventListener('click', () => {
  if (!ui.q && PANES[ui.sel.type]?.onNew) return PANES[ui.sel.type].onNew();
  if (ui.sel.type === 'contacts') {
    const c = { id: uid(), first: '', last: '', stage: '', phone: '', email: '', web: '', html: '', files: [], created: Date.now(), updated: Date.now() };
    S.contacts.push(c); ui.q = ''; $('#q').value = ''; save(); openContact(c.id, true); Snd.play('create'); setTimeout(() => $('#cFirst').focus(), 60); return;
  }
  const n = { id: uid(), title: '', html: '', folderId: ui.sel.type === 'folder' ? ui.sel.id : null, files: [], created: Date.now(), updated: Date.now() };
  if (ui.sel.type === 'tag') n.tags = [ui.sel.id];
  S.notes.unshift(n);
  if (ui.sel.type === 'book') book(ui.sel.id).chapters.push(n.id);
  ui.q = ''; $('#q').value = ''; save(); openNote(n.id, true); Snd.play('create'); setTimeout(() => $('#edTitle').focus(), 50);
});
$('#newNote2').addEventListener('click', () => $('#newNote').click());
function openNote(id, quiet) { if (ui.sel.type === 'contacts') ui.sel = { type: 'all' }; if (!quiet && ui.noteId !== id) Snd.play('open'); ui.noteId = id; render(); go('main'); }
function openContact(id, quiet) { if (!quiet && ui.contactId !== id) Snd.play('open'); ui.sel = { type: 'contacts', id: null }; ui.contactId = id; ui.noteId = null; render(); go('main'); }

/* ---------- colonna 3 ---------- */
let lastMain = '';
function renderMain() {
  const PM = PANES[ui.sel.type];
  if (PM?.main && !ui.noteId) {
    ['#lockv', '#empty', '#reader', '#editor'].forEach(x => $(x).hidden = true); $('#pane').hidden = false; $('#paneTitle').textContent = PM.title(); $('#paneTools').innerHTML = '';
    $('#paneBack span').textContent = PM.direct ? 'Menu' : 'Indietro'; PM.main($('#paneBody'));
    const key = 'p' + ui.sel.type + (ui.sel.id || ''); if (key !== lastMain) { lastMain = key; const el = $('#paneBody'); el.scrollTop = 0; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
    return;
  }
  $('#pane').hidden = true;
  const showBook = ui.sel.type === 'book' && !ui.noteId;
  const sn = ui.sel.type !== 'contacts' && ui.noteId && note(ui.noteId);
  const locked = !showBook && !!sn && sn.secret && !Vault.plain.has(sn.id);
  const n = !showBook && !locked && cur();
  $('#lockv').hidden = !locked;
  if (locked) { $('#lkErr').textContent = ''; $('#lkPw').value = ''; $('#lkPk').hidden = !S.vault?.pk; }
  $('#empty').hidden = showBook || !!n || locked;
  $('#reader').hidden = !showBook;
  $('#editor').hidden = showBook || !n;
  $('#empty p').textContent = ui.sel.type === 'contacts' ? 'Nessun contatto selezionato' : 'Nessuna nota selezionata';
  if (showBook) renderBook();
  else if (n) fillEditor(n);
  /* zoom morbido quando si apre un contenuto diverso */
  const key = showBook ? 'b' + ui.sel.id : locked ? 'l' + sn.id : n ? n.id : 'e' + ui.sel.type;
  if (key !== lastMain) { lastMain = key; const el = showBook ? $('#reader') : locked ? $('#lockv') : n ? $('#editor') : $('#empty'); el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
}

/* --- lettura libro: un file unico, ogni nota è un capitolo --- */
function renderBook() {
  const b = book(ui.sel.id); if (!b) return;
  b.magic ||= []; if (ui.bookTab !== 'read' && !b.magic.includes(ui.bookTab)) ui.bookTab = 'read';
  renderTabs(b);
  if (ui.bookTab !== 'read') { readObs?.disconnect(); MAGIC_RENDER[ui.bookTab](b); return; }
  renderBookRead(b);
  trackReading(b);
}
function renderBookRead(b) {
  const chs = b.chapters.map(note).filter(Boolean).map(n => n.secret ? (view(n) || { id: n.id, title: 'Capitolo segreto', html: '<p class="lockedp">Questo capitolo è cifrato. Aprilo e inserisci la password per leggerlo.</p>', files: [] }) : n);
  $('#book').innerHTML = `<div class="cover"><small>Libro · ${chs.length} capitoli</small><h1>${esc(b.title)}</h1><div class="cvb"><button id="bkRename">Rinomina</button><button id="bkMagic">${b.magic.length ? 'Magie · ' + b.magic.length : 'Aggiungi magie'}</button></div>${b.magic.length ? `<p class="cvm">${b.magic.map(id => esc(magia(id).name)).join(' · ')}</p>` : ''}</div>` +
    (chs.length ? `<nav class="toc"><h3>Indice</h3><ol>${chs.map(n => `<li><button data-jump="${n.id}">${esc(n.title || 'Senza titolo')}</button></li>`).join('')}</ol></nav>` +
      chs.map((n, i) => `<article class="chapter pop" style="animation-delay:${Math.min(i, 6) * 60 + 120}ms" id="c-${n.id}"><div class="lbl">Capitolo ${i + 1}</div><h2 class="ct">${esc(n.title || 'Senza titolo')}</h2><div class="cbody">${n.html}</div>${filesHTML(n, false)}<button class="edit" data-editch="${n.id}">✎ Modifica capitolo</button></article>`).join('')
      : '<p class="hint">Ancora nessun capitolo. Premi “+ Capitolo”.</p>');
  refreshLinks($('#book'));
}
$('#book').addEventListener('click', e => {
  const j = e.target.closest('[data-jump]'); if (j) document.getElementById('c-' + j.dataset.jump)?.scrollIntoView({ behavior: 'smooth' });
  const ed = e.target.closest('[data-editch]'); if (ed) openNote(ed.dataset.editch);
  if (e.target.closest('#bkRename')) editBook(ui.sel.id);
  if (e.target.closest('#bkMagic')) { const b = book(ui.sel.id); pickMagic(b).then(() => renderBook()); }
  const l = e.target.closest('[data-ln],[data-lc]'); if (l) { e.preventDefault(); follow(l); }
});
$('#bkAdd').addEventListener('click', async () => {
  const b = book(ui.sel.id);
  const opts = [['__new', '+ Nuova nota vuota'], ['__doc', '+ Importa Word o PDF…'], ...S.notes.filter(n => !b.chapters.includes(n.id)).map(n => [n.id, n.title || 'Senza titolo'])];
  const r = await dialog({ title: 'Aggiungi capitolo', text: 'Scegli una nota esistente o creane una nuova.', select: opts, ok: 'Aggiungi' });
  if (!r) return;
  if (r === '__new') { $('#newNote').click(); return; }
  if (r === '__doc') { $('#docIn').click(); return; }
  b.chapters.push(r); Snd.play('create'); save(); render();
});
$('#bkCopy').addEventListener('click', async () => {
  const how = await sheet('Esporta il libro', [{ id: 'pdf', label: 'PDF (stampa o salva)' }, { id: 'md', label: 'Markdown (.md)' }, { id: 'copy', label: 'Copia il testo' }]); if (!how) return;
  if (how !== 'copy') return exportBook(book(ui.sel.id), how);
  const b = book(ui.sel.id);
  const txt = b.title + '\n\n' + b.chapters.map(note).filter(Boolean).map(n => n.secret ? (view(n) || { title: 'Capitolo segreto', html: '' }) : n).map((n, i) => `Capitolo ${i + 1} — ${n.title || 'Senza titolo'}\n\n${strip(n.html)}`).join('\n\n');
  try { await navigator.clipboard.writeText(txt); $('#bkCopy').textContent = 'Copiato ✓'; } catch (e) { $('#bkCopy').textContent = 'Copia non riuscita'; }
  setTimeout(() => $('#bkCopy').textContent = 'Esporta', 1800);
});

/* --- editor --- */
const ed = $('#ed');
function fillEditor(n) {
  const c = isC(n);
  if ($('#editor').dataset.id !== n.id) {
    snapFlush(); snapStart(n);
    ed.innerHTML = n.html; normalizeTop(); bh.hidden = true; bhBlock = null; $('#editor').dataset.id = n.id; status(''); $('.paper').scrollTop = 0; closeAc();
    if (c) ['first', 'last', 'stage', 'phone', 'email', 'web', 'birthday'].forEach(k => { $('#c' + k[0].toUpperCase() + k.slice(1)).value = n[k] || ''; });
    else $('#edTitle').value = n.title;
  }
  refreshLinks(ed); renderEmbeds(ed);
  ['#edTitle', '#edBooks', '#edFolder', '#edBook', '#edLock', '#edMore'].forEach(x => $(x).hidden = c); if (c) $('#dayBar').hidden = $('#tplStrip').hidden = $('#edCrumb').hidden = $('#edTags').hidden = true; if (c) $('#edKids').innerHTML = '';
  $('#cHead').hidden = !c;
  ed.dataset.ph = c ? 'Scrivi qui tutto quello che sai su questa persona… # collega una nota, @ un altro contatto' : 'Inizia a scrivere… / per i blocchi, # per collegare una nota, @ per un contatto';
  $('#edFiles').innerHTML = filesHTML(n, true);
  renderBacklinks(n);
  if (c) { fillContactHead(n); $('#edBack span').textContent = 'Contatti'; $('#edBack').style.display = ''; return; }
  const meta = note(n.id) || n;
  $('#edLock').classList.toggle('on', !!meta.secret); $('#edLock').title = $('#edLock').ariaLabel = meta.secret ? 'Rendi nota normale' : 'Rendi nota segreta';
  $('#edFolder').innerHTML = `<option value="">Nessuna cartella</option>` + S.folders.map(f => `<option value="${f.id}"${f.id === meta.folderId ? ' selected' : ''}>${esc(f.name)}</option>`).join('');
  const inB = S.books.filter(b => b.chapters.includes(n.id));
  $('#edBook').innerHTML = `<option value="">Aggiungi a libro…</option>` + S.books.filter(b => !inB.includes(b)).map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('');
  $('#edBooks').innerHTML = inB.map(b => `<span>${SV.book}${esc(b.title)} · cap. ${b.chapters.indexOf(n.id) + 1}<button data-unbook="${b.id}" aria-label="Togli da ${esc(b.title)}">✕</button></span>`).join('');
  $('#edFiles').innerHTML = filesHTML(n, true);
  const anc = ancestors(meta); $('#edCrumb').hidden = !anc.length; $('#edCrumb').innerHTML = anc.map(a => `<button data-crumb="${a.id}">${esc(titleOf(a))}</button>`).join('<span>›</span>');
  $('#edTags').hidden = false; $('#edTags').innerHTML = tagsHTML(meta);
  const ks = kids(meta.id); $('#edKids').innerHTML = (ks.length ? `<h3>Sotto-pagine</h3>` + ks.map(k => `<button data-kid="${k.id}">${SV.doc}${esc(titleOf(k))}</button>`).join('') : '') + `<button class="addkid" data-kid="__new">${SV.plus}Nuova sotto-pagina</button>`;
  $('#tplStrip').hidden = !!strip(n.html) || /<img|<audio/.test(n.html || ''); if (!$('#tplStrip').hidden) $('#tplStrip').innerHTML = '<span>Parti da un modello</span>' + allTpl().slice(0, 4).map(t => `<button class="pill" data-tpl="${t.id}">${esc(t.name)}</button>`).join('') + '<button class="pill" data-tpl="__more">Altri…</button>';
  $('#dayBar').hidden = !meta.day; if (meta.day) $('#dayBar').innerHTML = dayBarHTML(meta.day);
  $('#edBack span').textContent = ui.sel.type === 'db' ? (curDb()?.name || 'Database') : ui.sel.type === 'book' ? 'Libro' : ui.sel.type === 'journal' ? 'Diario' : 'Note';
  $('#edBack').style.display = ui.sel.type === 'book' || PANES[ui.sel.type]?.main ? 'inline-flex' : '';
}
function filesHTML(n, edit) {
  return n.files.map(f => `<div class="file"><span class="fi">${esc((f.name.split('.').pop() || 'file').slice(0, 4).toUpperCase())}</span><a href="#" data-fopen="${n.id}|${f.id}">${esc(f.name)}</a><small>${size(f.size)}</small>${edit ? `<button data-fdel="${f.id}" aria-label="Rimuovi file">×</button>` : ''}</div>`).join('');
}
const touch = () => { const n = cur(); if (!n) return; n.updated = Date.now(); snapTick(n); if (n._secret) { note(n.id).updated = n.updated; Vault.queue(n.id); Vault.poke(); } if (S.sample) S.sample = false; save(); renderList(); };
const cleanHTML = h => h.replace(/(<figure class="dbe"[^>]*>)[\s\S]*?(<\/figure>)/g, '$1$2').replace(/ class="pop"/g, '').replace(/(class="[^"]*?)\s+pop(?=[\s"])/g, '$1');
ed.addEventListener('input', () => { const n = cur(); if (!n) return; n.html = cleanHTML(ed.innerHTML); touch(); checkTrigger(); if (!$('#tplStrip').hidden && strip(n.html)) $('#tplStrip').hidden = true; });

/* --- scheda contatto --- */
function fillContactHead(c) {
  const av = $('#cAv'); av.textContent = initials(c);
  $('#cName').textContent = cName(c);
  $('#cSub').textContent = c.stage && (c.first || c.last) ? c.stage : '';
  const set = (id, href) => { const a = $(id); if (href) a.setAttribute('href', href); else a.removeAttribute('href'); a.classList.toggle('off', !href); };
  set('#qaTel', c.phone && 'tel:' + c.phone.replace(/[^+\d]/g, ''));
  set('#qaMail', c.email && 'mailto:' + c.email);
  set('#qaWeb', webUrl(c.web));
}
['first', 'last', 'stage', 'phone', 'email', 'web', 'birthday'].forEach(k => $('#c' + k[0].toUpperCase() + k.slice(1)).addEventListener('input', e => {
  const c = cur(); if (!isC(c)) return; c[k] = e.target.value; touch(); fillContactHead(c); renderNav();
}));

/* --- "Collegata da": chi cita questa nota o questo contatto --- */
function renderBacklinks(d) {
  const attr = isC(d) ? `data-lc="${d.id}"` : `data-ln="${d.id}"`;
  const from = [...S.notes, ...S.contacts].filter(x => x.id !== d.id && (x.html || '').includes(attr));
  $('#edLinks').innerHTML = from.length ? `<h3>${isC(d) ? 'Menzionato in' : 'Collegata da'}</h3>` + from.map(x => isC(x)
    ? `<button data-lc="${x.id}"><span class="avatar sm">${esc(initials(x))}</span>${esc(cName(x))}</button>`
    : `<button data-ln="${x.id}">${SV.doc}${esc(x.title || 'Senza titolo')}</button>`).join('') : '';
}
$('#edLinks').addEventListener('click', e => { const l = e.target.closest('[data-ln],[data-lc]'); if (l) follow(l); });

/* --- collegamenti # e @ --- */
function refreshLinks(root) {
  root.querySelectorAll('[data-ln]').forEach(a => { const n = note(a.dataset.ln); a.classList.toggle('broken', !n); if (n) a.textContent = '#' + (n.secret ? (view(n)?.title || 'Nota segreta') : n.title || 'Senza titolo'); });
  root.querySelectorAll('[data-lc]:not(button)').forEach(a => { const c = contact(a.dataset.lc); a.classList.toggle('broken', !c); if (c) a.textContent = '@' + cTag(c); });
}
function follow(a) {
  if (a.dataset.ln) { if (!note(a.dataset.ln)) return; const n = note(a.dataset.ln);
    if (ui.sel.type === 'folder' && n.folderId !== ui.sel.id || ui.sel.type === 'book' && !book(ui.sel.id).chapters.includes(n.id)) ui.sel = { type: 'all' };
    ui.q = ''; $('#q').value = ''; openNote(n.id); }
  else if (contact(a.dataset.lc)) { ui.q = ''; $('#q').value = ''; openContact(a.dataset.lc); }
}
ed.addEventListener('click', e => { const a = e.target.closest('[data-ln],[data-lc]'); if (a) { e.preventDefault(); follow(a); } });

let ac = null;
const acBox = $('#ac');
function checkTrigger() {
  const sel = getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return closeAc();
  const r = sel.getRangeAt(0), node = r.startContainer;
  if (node.nodeType !== 3 || !ed.contains(node)) return closeAc();
  const before = node.data.slice(0, r.startOffset);
  const m = before.match(/(^|[\s\u00a0(])([#@])([^\s\u00a0#@]{0,40})$/) || before.match(/(^|[\s\u00a0])(\/)([\p{L}]{0,20})$/u);
  if (!m) return closeAc();
  ac = { kind: m[2], q: m[3], node, start: r.startOffset - m[3].length - 1, end: r.startOffset, i: 0, items: [] };
  renderAc(r);
}
function renderAc(r) {
  const q = ac.q.toLowerCase(), d = cur();
  if (ac.kind === '/') {
    const rank = b => { const l = b.label.toLowerCase(); return !q ? 0 : l.startsWith(q) ? 0 : l.split(/\s+/).some(w => w.startsWith(q)) ? 1 : l.includes(q) ? 2 : 3; };
    ac.items = BLOCKS.filter(b => !q || (b.label + ' ' + b.k).toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b)).map(b => ({ id: b.id, label: b.label, sub: b.sub, icon: b.icon }));
    if (!ac.items.length) return closeAc();
  } else if (ac.kind === '#') {
    ac.items = S.notes.filter(n => !n.secret && n.id !== d?.id && (n.title || 'senza titolo').toLowerCase().includes(q)).slice(0, 6)
      .map(n => ({ id: n.id, label: n.title || 'Senza titolo', sub: folder(n.folderId)?.name || 'Nota', icon: SV.doc }));
    if (ac.q) ac.items.push({ create: true, label: `Crea la nota “${ac.q}”`, icon: SV.plus });
  } else {
    ac.items = sortC().filter(c => c.id !== d?.id && [c.first, c.last, c.stage].join(' ').toLowerCase().includes(q)).slice(0, 6)
      .map(c => ({ id: c.id, label: cName(c), sub: c.stage && (c.first || c.last) ? c.stage : c.email || 'Contatto', av: initials(c) }));
    const dbs = (S.dbs || []).filter(x => q === 'd' || (q && x.name.toLowerCase().includes(q))).map(x => ({ db: true, id: x.id, label: x.name, sub: `Database · ${x.rows.length} ${x.rows.length === 1 ? 'riga' : 'righe'}`, icon: ICX.db }));
    ac.items = q === 'd' ? [...dbs, ...ac.items] : [...ac.items, ...dbs];
    if (ac.q) ac.items.push({ create: true, label: `Nuovo contatto “${ac.q}”`, icon: SV.plus });
  }
  if (!ac.items.length) { acBox.innerHTML = `<p>${ac.kind === '#' ? 'Scrivi il titolo di una nota' : 'Scrivi il nome di un contatto'}</p>`; }
  else acBox.innerHTML = `<p>${ac.kind === '/' ? 'Inserisci un blocco' : ac.kind === '#' ? 'Collega una nota' : 'Menziona un contatto'}</p>` + ac.items.map((it, i) =>
    `<button role="option" data-i="${i}" class="${i === ac.i ? 'on' : ''}${it.create ? ' cr' : ''}">${it.av ? `<span class="avatar sm">${esc(it.av)}</span>` : it.icon || ''}<span><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span></button>`).join('');
  const wasHidden = acBox.hidden; acBox.hidden = false;
  if (r) {
    let rect = r.getClientRects()[0]; if (!rect) { const t = document.createRange(); t.setStart(ac.node, ac.start); t.setEnd(ac.node, ac.end); rect = t.getBoundingClientRect(); }
    const w = acBox.offsetWidth, h = acBox.offsetHeight;
    let top = rect.bottom + 8; if (top + h > innerHeight - 12) top = Math.max(12, rect.top - h - 8);
    acBox.style.top = top + 'px'; acBox.style.left = Math.max(10, Math.min(rect.left - 12, innerWidth - w - 10)) + 'px';
  }
  if (wasHidden) { acBox.classList.remove('pop'); void acBox.offsetWidth; acBox.classList.add('pop'); }
}
function closeAc() { ac = null; acBox.hidden = true; }
function pickAc(i) {
  const it = ac?.items[i]; if (!it) return;
  const { kind, node, start, end, q } = ac;
  if (kind === '/') { ed.focus(); const rr = document.createRange(); rr.setStart(node, start); rr.setEnd(node, end); rr.deleteContents(); const sl = getSelection(); sl.removeAllRanges(); rr.collapse(true); sl.addRange(rr); closeAc(); BLOCK_CMD[it.id](); Snd.play('link'); return; }
  let id = it.id;
  if (it.db) { ed.focus(); const r0 = document.createRange(); r0.setStart(node, start); r0.setEnd(node, end); const s0 = getSelection(); s0.removeAllRanges(); s0.addRange(r0); document.execCommand('insertHTML', false, dbLink(id) + '\u00a0'); closeAc(); Snd.play('link'); const n0 = cur(); n0.html = cleanHTML(ed.innerHTML); touch(); return; }
  if (it.create) {
    if (kind === '#') { const n = { id: uid(), title: q, html: '', folderId: null, files: [], created: Date.now(), updated: Date.now() }; S.notes.unshift(n); id = n.id; }
    else { const [first, ...rest] = q.split(/[._-]/); const c = { id: uid(), first: first, last: rest.join(' '), stage: '', phone: '', email: '', web: '', html: '', files: [], created: Date.now(), updated: Date.now() }; S.contacts.push(c); id = c.id; }
  }
  const label = kind === '#' ? '#' + (note(id).title || 'Senza titolo') : '@' + cTag(contact(id));
  ed.focus(); const r = document.createRange(); r.setStart(node, start); r.setEnd(node, end);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  document.execCommand('insertHTML', false, lnk(kind === '#' ? 'n' : 'c', id, label) + '\u00a0');
  closeAc(); Snd.play('link'); const n = cur(); n.html = cleanHTML(ed.innerHTML); touch(); renderNav(); renderBacklinks(n);
  const just = ed.querySelector(`[data-l${kind === '#' ? 'n' : 'c'}="${id}"]:not(.pop)`); if (just) just.classList.add('pop');
}
acBox.addEventListener('mousedown', e => e.preventDefault());
acBox.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pickAc(+b.dataset.i); });
ed.addEventListener('keydown', e => {
  if (!ac || acBox.hidden || !ac.items.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ac.i = (ac.i + (e.key === 'ArrowDown' ? 1 : -1) + ac.items.length) % ac.items.length; renderAc(); }
  else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickAc(ac.i); }
  else if (e.key === 'Escape') { e.preventDefault(); closeAc(); }
});
ed.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== ed) closeAc(); }, 120));
$('.paper').addEventListener('scroll', closeAc);
$('#edTitle').addEventListener('input', e => { const n = cur(); if (isC(n)) return; if (!n) return; n.title = e.target.value; touch(); });
$('#edTitle').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ed.focus(); } });
$('#edFolder').addEventListener('change', e => { note(ui.noteId).folderId = e.target.value || null; touch(); renderNav(); });
$('#edBook').addEventListener('change', e => { if (!e.target.value) return; book(e.target.value).chapters.push(ui.noteId); touch(); renderNav(); fillEditor(note(ui.noteId)); });
$('#edBooks').addEventListener('click', e => { const b = e.target.closest('[data-unbook]'); if (!b) return; const bk = book(b.dataset.unbook); bk.chapters = bk.chapters.filter(id => id !== ui.noteId); touch(); renderNav(); fillEditor(note(ui.noteId)); });
$('#edBack').addEventListener('click', () => {
  if (PANES[ui.sel.type]?.main && !isC(cur())) { ui.noteId = null; render(); go('main'); return; } if (ui.sel.type === 'book' && !isC(cur())) { ui.noteId = null; render(); go('main'); } else go('list'); });
$('#edDel').addEventListener('click', async () => {
  if (isC(cur())) {
    if (await dialog({ title: 'Eliminare il contatto?', text: 'Andrà in Eliminati: potrai recuperarlo per 30 giorni.', ok: 'Elimina', danger: true }) !== '__ok') return;
    toTrash('contact', contact(ui.contactId)); Snd.play('del'); S.contacts = S.contacts.filter(c => c.id !== ui.contactId); ui.contactId = null; $('#editor').dataset.id = ''; save(); render(); go('list'); return;
  }
  if (await dialog({ title: 'Eliminare la nota?', text: 'Andrà in Eliminati: potrai recuperarla per 30 giorni.', ok: 'Elimina', danger: true }) !== '__ok') return;
  { const dn = note(ui.noteId); if (dn?.secret && Vault.plain.has(dn.id)) await Vault.persist(dn.id); snap = null; toTrash('note', dn); kids(dn.id).forEach(k => { if (dn.parent) k.parent = dn.parent; else delete k.parent; }); }
  Snd.play('del'); Vault.plain.delete(ui.noteId); S.notes = S.notes.filter(n => n.id !== ui.noteId); S.books.forEach(b => b.chapters = b.chapters.filter(id => id !== ui.noteId));
  ui.noteId = null; $('#editor').dataset.id = ''; save(); render(); go(ui.sel.type === 'book' ? 'main' : 'list');
});
/* incolla come testo semplice */
ed.addEventListener('paste', e => { const t = e.clipboardData?.getData('text/plain'); if (t == null || e.clipboardData.files.length) return; e.preventDefault(); document.execCommand('insertText', false, t); });

/* barra di formattazione */
let range = null;
document.addEventListener('selectionchange', () => {
  const s = getSelection(); if (!s.rangeCount || !ed.contains(s.anchorNode)) return;
  range = s.getRangeAt(0).cloneRange(); syncToolbar();
});
const restore = () => { ed.focus(); if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); } };
const exec = (c, v) => { restore(); try { document.execCommand('styleWithCSS', false, true); } catch (e) {} document.execCommand(c, false, v); ed.dispatchEvent(new Event('input')); syncToolbar(); };
function syncToolbar() {
  ['bold', 'italic', 'underline', 'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'insertUnorderedList'].forEach(c => { const b = document.querySelector(`[data-cmd=${c}]`); try { b.classList.toggle('on', document.queryCommandState(c)); } catch (e) {} });
  let blk = 'p'; let el = range?.startContainer; while (el && el !== ed) { if (/^H[12]$/.test(el.nodeName)) { blk = el.nodeName.toLowerCase(); break; } el = el.parentNode; }
  $('#tbBlock').value = blk;
  let fn = ''; try { fn = document.queryCommandValue('fontName').replace(/["']/g, '').split(',')[0].trim(); } catch (e) {}
  $('#tbFont').value = FONTS.some(f => f[0] === fn) ? fn : (blk === 'h1' ? 'Playfair Display' : blk === 'h2' ? 'Lora' : 'Inter');
  /* colore attuale: anello sul campione e cerchio pieno nel selettore */
  let col = ''; try { col = toHex(document.queryCommandValue('foreColor')); } catch (e) {}
  if (!col && range) { const el = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer; if (el) col = toHex(getComputedStyle(el).color); }
  document.querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.dataset.color.toLowerCase() === col));
  $('#tbColorWrap').style.setProperty('--cur', col || 'transparent');
  $('#tbColorWrap').title = 'Colore attuale ' + (col || '') + ' · scegli un altro colore';
  if (col) $('#tbColor').value = col;
}
function toHex(v) {
  if (!v) return ''; if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  const m = String(v).match(/\d+(\.\d+)?/g); if (!m || m.length < 3) return '';
  return '#' + m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, '0')).join('');
}
$('#tbFont').innerHTML = FONTS.map(([f, l]) => `<option value="${f}" style="font-family:'${f}'">${f} · ${l}</option>`).join('');
$('#swatches').innerHTML = COLORS.map(c => `<button class="sw" data-color="${c}" style="--c:${c}" title="Colore ${c}" aria-label="Colore ${c}"></button>`).join('');
$('#tb').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
$('#tb').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cmd) exec(b.dataset.cmd); else if (b.dataset.color) { exec('foreColor', b.dataset.color); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
});
$('#tbBlock').addEventListener('change', e => exec('formatBlock', '<' + e.target.value + '>'));
$('#tbFont').addEventListener('change', e => exec('fontName', e.target.value));
$('#tbColor').addEventListener('input', e => exec('foreColor', e.target.value));

/* file e immagini */
const readFile = f => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(f); });
$('#tbFile').addEventListener('change', async e => {
  const n = cur(); if (!n) return;
  for (const f of e.target.files) {
    if (f.size > 25e6) { await dialog({ title: 'File troppo grande', text: `“${f.name}” supera 25 MB.`, ok: 'Ok', noCancel: true }); continue; }
    const data = await readFile(f); if (!data) continue;
    if (f.type.startsWith('image/') && f.size < 25e6 && !/gif|svg/.test(f.type)) exec('insertHTML', `<img src="${f.size > 400e3 ? await resizeImage(f).catch(() => data) : data}" alt="${esc(f.name)}">`);
    else n.files.push({ id: uid(), name: f.name, type: f.type, size: f.size, data });
  }
  e.target.value = ''; n.html = cleanHTML(ed.innerHTML); touch(); fillEditor(n);
});
document.addEventListener('click', e => {
  const a = e.target.closest('[data-fopen]'); if (a) {
    e.preventDefault(); const [nid, fid] = a.dataset.fopen.split('|'); const f = (Vault.plain.get(nid) || note(nid) || contact(nid))?.files.find(x => x.id === fid); if (!f) return;
    if (/pdf/.test(f.type) || /\.pdf$/i.test(f.name)) { openPDF(f); return; }
    if (/^image\//.test(f.type)) { lightbox([{ src: f.data, n: null }], 0); return; }
    if (/^audio\//.test(f.type)) { vpClose(true); vpOpen('audio', f.name); $('#vpBody').innerHTML = `<div class="vpaudio"><audio controls autoplay src="${f.data}"></audio></div>`; $('#vplayer').classList.add('small'); return; }
    fetch(f.data).then(r => r.blob()).then(bl => { const u = URL.createObjectURL(bl); const l = document.createElement('a'); l.href = u; l.target = '_blank'; l.rel = 'noopener'; l.click(); }).catch(() => {});
  }
  const d = e.target.closest('[data-fdel]'); if (d) { const n = cur(); n.files = n.files.filter(f => f.id !== d.dataset.fdel); touch(); fillEditor(n); }
});

/* ---------- finestra di dialogo (sostituisce prompt/confirm) ---------- */
let dlgSeq = 0;
function dialog(o) {
  const my = ++dlgSeq;
  return new Promise(res => {
    const box = $('#dlg'); $('#dlgTitle').textContent = o.title; $('#dlgText').textContent = o.text || '';
    const inp = $('#dlgInput'), sel = $('#dlgSelect');
    inp.hidden = o.input == null; inp.value = o.input || ''; inp.placeholder = o.ph || ''; inp.type = o.password ? 'password' : (o.type || 'text'); inp.autocomplete = 'off';
    sel.hidden = !o.select; if (o.select) sel.innerHTML = o.select.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
    $('#dlgBtns').innerHTML = (o.del ? `<button type="button" class="del" data-r="del">${esc(o.del)}</button>` : '') + (o.noCancel ? '' : '<button type="button" data-r="no">Annulla</button>') + `<button type="submit" class="ok${o.danger ? ' red' : ''}">${esc(o.ok || 'Ok')}</button>`;
    box.classList.remove('closing'); box.hidden = false; setTimeout(() => (o.input != null ? inp : o.select ? sel : $('.dbtns .ok')).focus(), 30);
    const done = v => { box.classList.add('closing'); setTimeout(() => { if (dlgSeq !== my) return; box.hidden = true; box.classList.remove('closing'); inp.value = ''; inp.type = 'text'; }, 190); $('#dlgForm').onsubmit = null; $('#dlgBtns').onclick = null; res(v); };
    $('#dlgForm').onsubmit = ev => { ev.preventDefault(); done(o.input != null ? (inp.value.trim() || null) : o.select ? sel.value : '__ok'); };
    $('#dlgBtns').onclick = ev => { const r = ev.target.dataset.r; if (r === 'no') done(null); if (r === 'del') done('__del'); };
    box.onclick = ev => { if (ev.target === box) done(null); };
    box.onkeydown = ev => { if (ev.key === 'Escape') done(null); };
  });
}

/* ---------- navigazione su iPhone ---------- */
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });

/* ---------- azioni sulle note segrete ---------- */
async function askNewPassword(title) {
  for (;;) {
    const a = await dialog({ title, text: 'Almeno 8 caratteri. Non viene salvata da nessuna parte: se la dimentichi, le note segrete non si possono più aprire.', input: '', password: true, ph: 'Nuova password', ok: 'Avanti' });
    if (!a) return null;
    if (a.length < 8) { Snd.play('err'); await dialog({ title: 'Password troppo corta', text: 'Usa almeno 8 caratteri, meglio una frase.', ok: 'Ok', noCancel: true }); continue; }
    const b = await dialog({ title: 'Ripeti la password', input: '', password: true, ph: 'Ripeti', ok: 'Conferma' });
    if (b == null) return null;
    if (a !== b) { Snd.play('err'); await dialog({ title: 'Le password non coincidono', text: 'Riprova.', ok: 'Ok', noCancel: true }); continue; }
    return a;
  }
}
async function ensureVault() {
  if (Vault.open) return true;
  if (!S.vault) { const pw = await askNewPassword('Scegli la password delle note segrete'); if (!pw) return false; toast('Creo la chiave…'); await Vault.create(pw); Snd.play('done'); return true; }
  if (S.vault.pk && await unlockPk()) return true;
  const pw = await dialog({ title: 'Sblocca le note segrete', input: '', password: true, ph: 'Password', ok: 'Sblocca' });
  if (!pw) return false;
  if (await Vault.unlock(pw)) { Snd.play('link'); render(); return true; }
  Snd.play('err'); toast('Password errata'); return false;
}
async function newSecret() {
  if (!(await ensureVault())) return;
  const now = Date.now(), n = { id: uid(), title: '', html: '', files: [], folderId: ui.sel.type === 'folder' ? ui.sel.id : null, secret: true, enc: null, created: now, updated: now };
  S.notes.unshift(n); Vault.plain.set(n.id, { id: n.id, title: '', html: '', files: [], _secret: true });
  if (ui.sel.type === 'book') book(ui.sel.id).chapters.push(n.id);
  if (ui.sel.type === 'contacts') ui.sel = { type: 'all' };
  await Vault.persist(n.id); ui.q = ''; $('#q').value = ''; openNote(n.id, true); Snd.play('create'); setTimeout(() => $('#edTitle').focus(), 50);
}
$('#newSecret').addEventListener('click', newSecret);
$('#newSecret2').addEventListener('click', newSecret);
$('#lockNow').addEventListener('click', () => { Snd.play('tap'); Vault.lock(); });
$('#edLock').addEventListener('click', async () => {
  const n = note(ui.noteId); if (!n) return;
  if (!n.secret) {
    if (!(await ensureVault())) return;
    Vault.plain.set(n.id, { id: n.id, title: n.title, html: n.html, files: n.files, _secret: true });
    n.title = ''; n.html = ''; n.files = []; n.secret = true; await Vault.persist(n.id);
    Snd.play('link'); toast('Nota cifrata'); render();
  } else {
    if (await dialog({ title: 'Rendere la nota normale?', text: 'Il contenuto non sarà più cifrato e chiunque apra l’app potrà leggerlo.', ok: 'Rendi normale', danger: true }) !== '__ok') return;
    const p = Vault.plain.get(n.id); Object.assign(n, { title: p.title, html: p.html, files: p.files }); delete n.enc; n.secret = false; Vault.plain.delete(n.id);
    save(); Snd.play('tap'); render();
  }
});
async function tryUnlock(e) {
  e?.preventDefault(); const pw = $('#lkPw').value; $('#lkPw').value = ''; if (!pw) return;
  $('#lkGo').disabled = true; $('#lkGo').textContent = 'Sblocco…';
  const ok = S.vault ? await Vault.unlock(pw) : false;
  $('#lkGo').disabled = false; $('#lkGo').textContent = 'Sblocca';
  if (ok) { Snd.play('link'); lastMain = ''; render(); }
  else { Snd.play('err'); $('#lkErr').textContent = 'Password errata'; const b = $('#lockv .lkbox'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); $('#lkPw').focus(); }
}
$('#lkForm').addEventListener('submit', tryUnlock);
document.addEventListener('visibilitychange', () => { if (document.hidden) Vault.lock(); });
document.addEventListener('pointerdown', () => Vault.open && Vault.poke(), true);
document.addEventListener('keydown', () => Vault.open && Vault.poke(), true);

/* ---------- impostazioni: aspetto, suoni, backup ---------- */
const prefs = () => (S.prefs ||= { theme: 'auto', sound: true, lastBackup: null });
function applyPrefs() {
  const p = prefs(), root = document.documentElement;
  if (p.theme === 'auto') { if (root.dataset.nkTheme) { delete root.dataset.theme; delete root.dataset.nkTheme; } root.style.colorScheme = 'light dark'; }
  else { root.dataset.theme = p.theme; root.dataset.nkTheme = '1'; root.style.colorScheme = p.theme; }
  { let m = document.querySelector('meta[name=color-scheme]'); if (!m) { m = document.createElement('meta'); m.name = 'color-scheme'; document.head.append(m); } m.content = p.theme === 'auto' ? 'light dark' : p.theme; }
  void document.body?.offsetHeight;
  Snd.on = p.sound !== false; Snd.vol = p.sndVol ?? .8; Snd.prof = p.sndProf || 'legno'; Snd.cat = { ui: 1, create: 1, done: 1, alert: 1, magic: 1, ...(p.sndCat || {}) }; if (Snd.master) Snd.master.gain.value = Snd.vol;
  fillSoundPrefs?.();
  document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-checked', b.dataset.themeSet === p.theme));
  $('#setSound').checked = Snd.on;
  $('#secInfo').textContent = !S.vault ? 'Nessuna password impostata. Crea una nota segreta per sceglierla.' : Vault.open ? 'Sbloccate. Si bloccano da sole quando esci dall’app o dopo 5 minuti.' : 'Bloccate.';
  $('#secLock').hidden = !Vault.open; $('#secPw').hidden = $('#secPk').hidden = !S.vault; $('#secPk').textContent = S.vault?.pk ? 'Disattiva Face ID / Touch ID' : 'Sblocco con Face ID o Touch ID';
  $('#bkInfo').textContent = p.lastBackup ? 'Ultimo backup: ' + new Date(p.lastBackup).toLocaleString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Nessun backup ancora. Salva il file su iCloud Drive o in un posto sicuro.';
}
const setBox = $('#set');
function openSettings() { applyPrefs(); fillAiPrefs(); setBox.classList.remove('closing'); setBox.hidden = false; Snd.play('tap'); setTimeout(() => $('#setClose').focus(), 40); }
function closeSettings() { setBox.classList.add('closing'); setTimeout(() => { setBox.hidden = true; setBox.classList.remove('closing'); }, 190); }
$('#openSet').addEventListener('click', openSettings);
$('#setClose').addEventListener('click', closeSettings);
setBox.addEventListener('click', e => { if (e.target === setBox) closeSettings(); });
setBox.addEventListener('keydown', e => { if (e.key === 'Escape') closeSettings(); });
document.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => setTheme(b.dataset.themeSet, b)));
$('#setSound').addEventListener('change', e => { prefs().sound = e.target.checked; applyPrefs(); Snd.play('tap'); save(); });

$('#secLock').addEventListener('click', () => { Vault.lock(); applyPrefs(); Snd.play('tap'); });
$('#secPw').addEventListener('click', async () => {
  closeSettings(); if (!(await ensureVault())) return;
  const pw = await askNewPassword('Nuova password'); if (!pw) return;
  toast('Cifro di nuovo le note…');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 600000, key = await Vault.derive(pw, salt, iter);
  for (const n of S.notes.filter(n => n.secret)) { const p = Vault.plain.get(n.id); if (p) n.enc = await Vault.seal({ title: p.title, html: p.html, files: p.files }, key); }
  S.vault = { v: 1, salt: toB64(salt), iter, check: await Vault.seal({ ok: 'niktion' }, key) };
  Vault.key = key; save(); Snd.play('done'); toast('Password cambiata. Se usavi Face ID, riattivalo nelle Impostazioni');
});
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
$('#bkExport').addEventListener('click', async () => {
  const name = `Niktion-backup-${today()}.json`;
  const file = new File([JSON.stringify({ app: 'Niktion', format: 1, exported: new Date().toISOString(), data: { ...S, prefs: { ...S.prefs, aiKey: undefined, aiModels: undefined, ytKey: undefined, sync: undefined } } })], name, { type: 'application/json' });
  let ok = false;
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Backup Niktion' }); ok = true; } }
  catch (e) { if (e.name === 'AbortError') return; }
  if (!ok) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  prefs().lastBackup = Date.now(); save(); applyPrefs(); Snd.play('done'); toast('Backup esportato');
});
$('#bkImport').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let b; try { b = JSON.parse(await f.text()); } catch (x) { b = null; }
  const d = b?.data;
  if (!d || !Array.isArray(d.notes)) { Snd.play('err'); await dialog({ title: 'File non valido', text: 'Questo file non è un backup di Niktion.', ok: 'Ok', noCancel: true }); return; }
  const when = b.exported ? new Date(b.exported).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : 'data sconosciuta';
  const r = await dialog({ title: 'Importare il backup?', text: `Backup del ${when}: ${d.notes.length} note, ${(d.contacts || []).length} contatti, ${(d.books || []).length} libri. “Unisci” aggiunge le cose mancanti e tiene la versione più recente di ogni nota.`, ok: 'Unisci', del: 'Sostituisci tutto' });
  if (r === '__del') {
    if (await dialog({ title: 'Sostituire tutto?', text: 'Le note attuali di questo dispositivo verranno sostituite dal backup.', ok: 'Sostituisci', danger: true }) !== '__ok') return;
    Vault.key = null; Vault.plain.clear();
    S = { folders: [], books: [], notes: [], contacts: [], ...d, prefs: S.prefs };
  } else if (r === '__ok') {
    const merge = (key, byDate) => { S[key] ||= []; (d[key] || []).forEach(x => { const i = S[key].findIndex(y => y.id === x.id); if (i < 0) S[key].push(x); else if (byDate && (x.updated || 0) > (S[key][i].updated || 0)) S[key][i] = x; }); };
    let skipped = 0;
    if (d.vault && !S.vault) S.vault = d.vault;
    else if (d.vault && S.vault && d.vault.salt !== S.vault.salt) { const n0 = d.notes.length; d.notes = d.notes.filter(n => !n.secret); skipped = n0 - d.notes.length; }
    merge('notes', true); merge('contacts', true); merge('folders'); merge('books');
    if (skipped) setTimeout(() => toast(`${skipped} note segrete saltate: usano un’altra password`), 2400);
    if (Vault.open) for (const n of S.notes.filter(n => n.secret && !Vault.plain.has(n.id))) { try { Vault.plain.set(n.id, { ...(await Vault.unseal(n.enc)), id: n.id, _secret: true }); } catch (x) {} }
  } else return;
  S.sample = false; ui.sel = { type: 'all' }; ui.noteId = null; ui.contactId = null; $('#editor').dataset.id = '';
  save(); closeSettings(); render(); Snd.play('done'); toast('Backup importato');
});

/* tocco sull'animazione di apertura per saltarla */
$('#splash').addEventListener('click', () => $('#splash').classList.add('skip'));
$('#splash').addEventListener('animationend', e => { if (e.animationName === 'spOut') $('#splash').remove(); });

/* =====================================================================
   MAGIE DEI LIBRI: flash card, quiz, assistente AI, ascolta, segnalibro
   ===================================================================== */
/* =====================================================================
   SEZIONI SPECIALI (PANES) + DIARIO
   PANES[type] = { title(), list()?, after()?, main(el)?, direct?, first()?, onNew()?, newLabel? }
   ===================================================================== */
const PANES = {};
const dkey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const kdate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const dayTitle = k => cap(kdate(k).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
const ICX = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
};
ui.calMonth = dkey().slice(0, 7);
function dayNote(k, create) {
  let n = S.notes.find(x => x.day === k);
  if (!n && create) { const t = Date.now(); n = { id: uid(), title: dayTitle(k), html: '', folderId: null, files: [], day: k, created: t, updated: t }; S.notes.unshift(n); S.sample = false; save(); Snd.play('create'); }
  return n;
}
function openDay(k) { ui.sel = { type: 'journal', id: null }; ui.calMonth = k.slice(0, 7); ui.q = ''; $('#q').value = ''; const n = dayNote(k, true); openNote(n.id, true); }
function calHTML() {
  const [y, m] = ui.calMonth.split('-').map(Number), first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, n = new Date(y, m, 0).getDate(), t = dkey(), cd = note(ui.noteId)?.day;
  let c = '<span></span>'.repeat(off);
  for (let d = 1; d <= n; d++) {
    const k = `${ui.calMonth}-${String(d).padStart(2, '0')}`, has = S.notes.some(x => x.day === k), info = (S.days || {})[k] || {}, mood = info.mood;
    c += `<button class="cd${has ? ' has' : ''}${k === t ? ' td' : ''}${k === cd ? ' sel' : ''}${info.thumb ? ' ph' : ''}" data-day="${k}"${mood || info.thumb ? ` style="${mood ? `--m:${MOODS[mood - 1].c};` : ''}${info.thumb ? `background-image:url(${info.thumb})` : ''}"` : ''} aria-label="${d}${has ? ', scritto' : ''}${mood ? ', umore ' + MOODS[mood - 1].l : ''}"><span>${d}</span>${mood ? '<i class="md"></i>' : has ? '<i></i>' : ''}</button>`;
  }
  return `<div class="cal"><div class="calh"><button class="mv" data-cal="-1" aria-label="Mese precedente">${ICX.left}</button><b>${cap(first.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }))}</b><button class="mv" data-cal="1" aria-label="Mese successivo">${ICX.right}</button></div>
    <div class="calw">${['L', 'M', 'M', 'G', 'V', 'S', 'D'].map(x => `<span>${x}</span>`).join('')}</div><div class="calg">${c}</div>
    ${ui.calMonth !== t.slice(0, 7) ? '<button class="pill caltd" data-cal="0">Torna a oggi</button>' : ''}</div>`;
}
PANES.journal = {
  title: () => 'Diario', newLabel: 'Pagina di oggi', onNew: () => openDay(dkey()),
  first: () => dayNote(dkey())?.id || null,
  count: () => { const n = S.notes.filter(x => x.day).length; return `${n} ${n === 1 ? 'pagina' : 'pagine'}`; },
  list() {
    const t = dkey(), ago = S.notes.filter(n => n.day && n.day.slice(5) === t.slice(5) && n.day < t).sort((a, b) => b.day.localeCompare(a.day));
    const month = S.notes.filter(n => n.day && n.day.startsWith(ui.calMonth)).sort((a, b) => b.day.localeCompare(a.day));
    return calHTML() +
      `<h3 class="lsec">Un anno fa oggi</h3>` + (ago.length ? ago.map(n => noteItem(n, '').replace('<h3>', `<h3><span class="yr">${t.slice(0, 4) - n.day.slice(0, 4) === 1 ? '1 anno fa' : (t.slice(0, 4) - n.day.slice(0, 4)) + ' anni fa'}</span> `)).join('') : '<p class="hint left">Nessun ricordo per questa data, per ora. Tra un anno qui ritroverai la pagina di oggi.</p>') +
      `<h3 class="lsec">${cap(kdate(ui.calMonth + '-01').toLocaleDateString('it-IT', { month: 'long' }))}</h3>` + (month.map(n => noteItem(n, '')).join('') || '<p class="hint left">Nessuna pagina in questo mese.</p>') + '<button class="pill trbtn" data-exp="diary">Esporta il diario</button>';
  },
};
$('#items').addEventListener('click', e => {
  const d = e.target.closest('[data-day]'); if (d) { openDay(d.dataset.day); Snd.play('open'); return; }
  const c = e.target.closest('[data-cal]'); if (!c) return;
  const v = +c.dataset.cal; if (!v) ui.calMonth = dkey().slice(0, 7); else { const [y, m] = ui.calMonth.split('-').map(Number), x = new Date(y, m - 1 + v, 1); ui.calMonth = dkey(x).slice(0, 7); }
  Snd.play('move'); renderList(); $('#items .cal')?.classList.add(v < 0 ? 'in-l' : 'in-r');
});
$('#paneBack').addEventListener('click', () => go(PANES[ui.sel.type]?.direct ? 'side' : 'list'));

/* ---------- UMORE E ABITUDINI ---------- */
const MOODS = [{ l: 'Pessimo', c: '#7D6B91' }, { l: 'Giù', c: '#5B8DB8' }, { l: 'Così così', c: '#9A9590' }, { l: 'Bene', c: '#C9A35A' }, { l: 'Ottimo', c: '#D9773B' }];
const face = i => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="${MOODS[i].c}"/><circle cx="8.5" cy="10" r="1.3" fill="#fff"/><circle cx="15.5" cy="10" r="1.3" fill="#fff"/><path d="M7.5 ${16 - (i - 2) * 0.2}Q12 ${16 + (i - 2) * 2.2} 16.5 ${16 - (i - 2) * 0.2}" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`;
ICX.chart = '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>';
const dayInfo = (k, mk) => { S.days ||= {}; return S.days[k] || (mk ? (S.days[k] = {}) : {}); };
function dayBarHTML(k) {
  const d = dayInfo(k), hb = d.habits || {};
  return `<div class="dbrow"><span class="dbl">Umore</span><div class="moods">${MOODS.map((m, i) => `<button class="mood${d.mood === i + 1 ? ' on' : ''}" data-mood="${i + 1}" aria-pressed="${d.mood === i + 1}" title="${m.l}" aria-label="Umore: ${m.l}">${face(i)}</button>`).join('')}</div>${d.mood ? `<span class="mlbl">${MOODS[d.mood - 1].l}</span>` : ''}</div>
    ${photoRow(k)}
    <div class="dbrow"><span class="dbl">Abitudini</span><div class="habs">${(S.habits || []).map(h => `<button class="hab${hb[h.id] ? ' on' : ''}" data-hab="${h.id}" aria-pressed="${!!hb[h.id]}">${hb[h.id] ? '✓ ' : ''}${esc(h.name)}</button>`).join('')}<button class="hab add" data-hab="__manage" aria-label="Gestisci abitudini">${SV.plus}</button></div></div>`;
}
$('#dayBar').addEventListener('click', e => {
  const k = note(ui.noteId)?.day; if (!k) return;
  const m = e.target.closest('[data-mood]'), h = e.target.closest('[data-hab]'), d = dayInfo(k, true);
  if (m) { const v = +m.dataset.mood; d.mood = d.mood === v ? undefined : v; Snd.play(d.mood ? 'link' : 'tap'); }
  else if (h) { if (h.dataset.hab === '__manage') { ui.sel = { type: 'stats', id: null }; ui.noteId = null; render(); go('main'); return; }
    d.habits ||= {}; d.habits[h.dataset.hab] = !d.habits[h.dataset.hab]; if (!d.habits[h.dataset.hab]) delete d.habits[h.dataset.hab]; Snd.play(d.habits[h.dataset.hab] ? 'done' : 'tap'); }
  else return;
  save(); $('#dayBar').innerHTML = dayBarHTML(k); $('#dayBar').querySelector(m ? '.mood.on' : `[data-hab="${h?.dataset.hab}"]`)?.classList.add('pop'); renderList();
});
const lastDays = n => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return dkey(d); });
function streak(hid) { let s = 0; const d = new Date(); if (!dayInfo(dkey(d)).habits?.[hid]) d.setDate(d.getDate() - 1); while (dayInfo(dkey(d)).habits?.[hid]) { s++; d.setDate(d.getDate() - 1); } return s; }
function moodInsights(days) {
  const out = [];
  (S.habits || []).forEach(h => {
    const w = [], wo = []; days.forEach(k => { const d = dayInfo(k); if (!d.mood) return; (d.habits?.[h.id] ? w : wo).push(d.mood); });
    if (w.length >= 3 && wo.length >= 3) { const a = w.reduce((x, y) => x + y) / w.length, b = wo.reduce((x, y) => x + y) / wo.length; out.push({ h, a, b, diff: a - b }); }
  });
  return out.sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff)).slice(0, 4);
}
ui.statRange = 7;
PANES.stats = {
  title: () => 'Umore e abitudini', direct: true, newLabel: 'Nuova abitudine', onNew: () => addHabit(),
  list() {
    const t = dayInfo(dkey());
    return `<div class="todaycard"><small>Oggi</small><div class="moods">${MOODS.map((m, i) => `<button class="mood${t.mood === i + 1 ? ' on' : ''}" data-smood="${i + 1}" aria-label="Umore di oggi: ${m.l}">${face(i)}</button>`).join('')}</div></div>
      <h3 class="lsec">Serie in corso</h3>` + ((S.habits || []).map(h => `<div class="it hrow"><h3>${esc(h.name)}</h3><div class="sn">${streak(h.id)} giorni di fila</div></div>`).join('') || '<p class="hint left">Nessuna abitudine. Aggiungine una con il tasto in alto.</p>');
  },
  main(el) {
    const N = ui.statRange, days = lastDays(N), prev = lastDays(N * 2).slice(0, N);
    const avg = ks => { const v = ks.map(k => dayInfo(k).mood).filter(Boolean); return v.length ? v.reduce((a, b) => a + b) / v.length : null; };
    const a = avg(days), pa = avg(prev), ins = moodInsights(lastDays(90));
    el.innerHTML = `<div class="mhead"><div><small>Statistiche</small><h2>Umore e abitudini</h2></div><div class="seg2" role="radiogroup">${[[7, 'Settimana'], [30, 'Mese']].map(([v, l]) => `<button data-range="${v}" aria-checked="${N === v}" role="radio">${l}</button>`).join('')}</div></div>
      <div class="stgrid"><div class="stcard"><small>Umore medio</small><b>${a ? a.toFixed(1).replace('.', ',') : '–'}</b><span>${a ? MOODS[Math.round(a) - 1].l : 'Nessun dato'}${a && pa ? ` · ${a >= pa ? '▲' : '▼'} ${Math.abs(a - pa).toFixed(1).replace('.', ',')} rispetto a prima` : ''}</span></div>
      <div class="stcard"><small>Giorni scritti</small><b>${days.filter(k => S.notes.some(n => n.day === k)).length}<i>/${N}</i></b><span>pagine di diario</span></div></div>
      <h3 class="mlab">Umore giorno per giorno</h3>
      <div class="mbars${N > 7 ? ' month' : ''}">${days.map((k, i) => { const m = dayInfo(k).mood, d = kdate(k); return `<div class="mb" title="${dayTitle(k)}${m ? ': ' + MOODS[m - 1].l : ''}"><span style="height:${m ? m * 20 : 4}%;${m ? `background:${MOODS[m - 1].c}` : ''};animation-delay:${i * 18}ms"></span><small>${N > 7 ? (d.getDate() % 5 === 1 || N <= 7 ? d.getDate() : '') : 'LMMGVSD'[(d.getDay() + 6) % 7]}</small></div>`; }).join('')}</div>
      <h3 class="mlab">Abitudini</h3>
      <div class="chs">${(S.habits || []).map(h => { const c = days.filter(k => dayInfo(k).habits?.[h.id]).length; return `<div class="ch hb"><span class="cht">${esc(h.name)}<small>${c} su ${N} giorni · serie ${streak(h.id)}</small></span><div class="hbar"><span style="width:${c / N * 100}%"></span></div><button class="mv" data-hedit="${h.id}" aria-label="Modifica ${esc(h.name)}">${SV.more}</button></div>`; }).join('') || '<p class="hint left">Nessuna abitudine.</p>'}</div>
      <button class="pill" data-hadd style="margin-top:10px">+ Aggiungi abitudine</button>
      <h3 class="mlab">Cosa noto</h3>
      ${ins.length ? `<div class="insights">${ins.map(x => `<p>Nei giorni con <b>${esc(x.h.name)}</b> il tuo umore medio è <b>${x.a.toFixed(1).replace('.', ',')}</b>, contro <b>${x.b.toFixed(1).replace('.', ',')}</b> nei giorni senza.</p>`).join('')}</div>` : '<p class="mnote">Segna umore e abitudini per qualche giorno: qui troverai i legami tra le due cose.</p>'}`;
  },
};
async function addHabit() { const n = await dialog({ title: 'Nuova abitudine', input: '', ph: 'Es. Sport, Lettura, Acqua', ok: 'Aggiungi' }); if (!n) return; (S.habits ||= []).push({ id: uid(), name: n.trim() }); Snd.play('create'); save(); render(); }
$('#paneBody').addEventListener('click', async e => {
  if (ui.sel.type !== 'stats') return;
  const r = e.target.closest('[data-range]'); if (r) { ui.statRange = +r.dataset.range; Snd.play('tap'); renderMain(); return; }
  if (e.target.closest('[data-hadd]')) return addHabit();
  const he = e.target.closest('[data-hedit]'); if (!he) return; const h = S.habits.find(x => x.id === he.dataset.hedit);
  const v = await dialog({ title: 'Abitudine', input: h.name, ok: 'Salva', del: 'Elimina abitudine' });
  if (v === '__del') { if (await dialog({ title: 'Eliminare l’abitudine?', text: 'Si cancella anche lo storico delle spunte.', ok: 'Elimina', danger: true }) !== '__ok') return; S.habits = S.habits.filter(x => x !== h); Object.values(S.days || {}).forEach(d => delete d.habits?.[h.id]); Snd.play('del'); }
  else if (v) h.name = v.trim(); else return;
  save(); render();
});
$('#items').addEventListener('click', e => { const m = e.target.closest('[data-smood]'); if (!m) return; const d = dayInfo(dkey(), true), v = +m.dataset.smood; d.mood = d.mood === v ? undefined : v; Snd.play('link'); save(); render(); });
NAVX.diary = item => item('focus', null, ICX.focus, 'Concentrazione', FT.run ? ftFmt(FT.left) : '') + item('stats', null, ICX.chart, 'Umore e abitudini', '') + item('ask', null, ICX.spark, 'Chiedi al diario', '') + item('reminders', null, ICX.bell, 'Promemoria', rems().filter(r => !r.done && atDate(r.at) <= new Date()).length || '');

/* ---------- FOGLIO AZIONI ---------- */
let shSeq = 0;
function sheet(title, items) {
  const my = ++shSeq;
  return new Promise(res => {
    const box = $('#sheet'); $('#shTitle').textContent = title || ''; $('#shTitle').hidden = !title;
    items = items.filter(Boolean); $('#shItems').innerHTML = items.map(it => it.sep ? '<hr>' : `<button data-sh="${esc(it.id)}" class="${it.danger ? 'red' : ''}"${it.off ? ' disabled' : ''}>${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</button>`).join('');
    box.classList.remove('closing'); box.hidden = false; Snd.play('tap');
    const done = v => { box.classList.add('closing'); setTimeout(() => { if (shSeq !== my) return; box.hidden = true; box.classList.remove('closing'); }, 200); box.onclick = null; res(v); };
    box.onclick = e => { const b = e.target.closest('[data-sh]'); if (b) done(b.dataset.sh || null); else if (e.target === box) done(null); };
  });
}

/* ---------- MODELLI ---------- */
const DEFAULT_TPL = [
  { id: 't-sera', name: 'Diario della sera', html: '<h2>Com’è andata oggi</h2><p><br></p><h2>Una cosa bella</h2><p><br></p><h2>Cosa ho imparato</h2><p><br></p><h2>Domani voglio…</h2><p><br></p>' },
  { id: 't-grat', name: 'Gratitudine', html: '<h2>Oggi sono grata per</h2><ol><li><br></li><li><br></li><li><br></li></ol><h2>Una persona da ringraziare</h2><p><br></p>' },
  { id: 't-riun', name: 'Riunione', title: 'Riunione', html: '<p><b>Data:</b> </p><p><b>Partecipanti:</b> </p><h2>Punti</h2><ul><li><br></li></ul><h2>Decisioni</h2><ul><li><br></li></ul><h2>Prossimi passi</h2><ul><li><br></li></ul>' },
  { id: 't-idea', name: 'Idea per un progetto', html: '<h2>L’idea in una frase</h2><p><br></p><h2>Per chi è</h2><p><br></p><h2>Cosa serve</h2><ul><li><br></li></ul><h2>Primo passo</h2><p><br></p>' },
  { id: 't-rec', name: 'Recensione libro o film', html: '<p><b>Autore o regia:</b> </p><p><b>Voto:</b> /10</p><h2>Di cosa parla</h2><p><br></p><h2>Cosa mi è rimasto</h2><p><br></p><h2>Frase preferita</h2><blockquote><br></blockquote>' },
  { id: 't-colla', name: 'Collaborazione foto e video', html: '<p><b>Cliente o artista:</b> </p><p><b>Data e luogo:</b> </p><h2>Brief</h2><p><br></p><h2>Attrezzatura</h2><ul><li><br></li></ul><h2>Consegna</h2><p><br></p>' },
];
const allTpl = () => [...DEFAULT_TPL, ...(S.templates || [])];
function applyTpl(t) {
  const n = cur(); if (!n || isC(n)) return;
  const empty = !strip(n.html);
  n.html = empty ? t.html : n.html + t.html; if (!n.title && t.title) { n.title = t.title; $('#edTitle').value = t.title; }
  ed.innerHTML = n.html; touch(); fillEditor(n); Snd.play('create');
  const first = ed.querySelector(empty ? 'p,li' : ':scope > :last-child'); if (first) { const r = document.createRange(); r.selectNodeContents(first); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); ed.focus(); }
}
$('#tplStrip').addEventListener('click', async e => { const b = e.target.closest('[data-tpl]'); if (!b) return; if (b.dataset.tpl === '__more') return pickTpl(); applyTpl(allTpl().find(t => t.id === b.dataset.tpl)); });
async function pickTpl() {
  const mine = S.templates || [];
  const r = await sheet('Applica un modello', [...allTpl().map(t => ({ id: t.id, label: t.name, sub: mine.includes(t) ? 'Tuo modello' : '' })), ...(mine.length ? [{ sep: 1 }, { id: '__del', label: 'Elimina un mio modello…', danger: 1 }] : [])]);
  if (r === '__del') { const d = await sheet('Quale modello eliminare?', mine.map(t => ({ id: t.id, label: t.name, danger: 1 }))); if (d) { S.templates = mine.filter(t => t.id !== d); save(); Snd.play('del'); toast('Modello eliminato'); } return; }
  if (r) applyTpl(allTpl().find(t => t.id === r));
}
async function saveTpl() {
  const n = cur(); if (!n || !strip(n.html)) { toast('La nota è vuota'); return; }
  const name = await dialog({ title: 'Salva come modello', input: n.title || '', ph: 'Nome del modello', ok: 'Salva' }); if (!name) return;
  (S.templates ||= []).push({ id: uid(), name: name.trim(), title: n.day ? '' : n.title, html: n.html }); save(); Snd.play('done'); toast('Modello salvato');
}

/* ---------- VERSIONI ---------- */
let snap = null;
function pushVer(n, b) { if (!n || (b.html || '').length > 300000) return; (n.hist ||= []).push({ t: b.t, title: b.title, html: b.html }); if (n.hist.length > 20) n.hist.splice(0, n.hist.length - 20); }
function snapFlush() { if (!snap) return; const n = note(snap.id); if (n && !n.secret && (n.html !== snap.html || n.title !== snap.title)) { pushVer(n, snap); save(); } snap = null; }
function snapStart(n) { snap = n && !isC(n) && !n._secret && note(n.id) && !note(n.id).secret ? { id: n.id, title: n.title, html: n.html, t: Date.now() } : null; }
function snapTick(n) { if (snap && snap.id === n.id && Date.now() - snap.t > 5 * 60e3) { pushVer(note(n.id), snap); snap = { id: n.id, title: n.title, html: n.html, t: Date.now() }; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { const n = note(snap?.id); snapFlush(); if (n) snapStart(n); } });
async function showVersions() {
  const n = note(ui.noteId); if (!n) return;
  if (n.secret) { toast('Le note segrete non salvano versioni'); return; }
  snapFlush(); snapStart(n);
  const h = (n.hist || []).slice().reverse();
  if (!h.length) { await dialog({ title: 'Nessuna versione', text: 'Niktion salva una versione quando lasci una nota dopo averla modificata, e ogni 5 minuti mentre scrivi.', ok: 'Ok', noCancel: true }); return; }
  const r = await sheet('Versioni precedenti', h.map((v, i) => ({ id: String(i), label: new Date(v.t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), sub: (v.title ? v.title + ' · ' : '') + (strip(v.html).slice(0, 60) || 'vuota') })));
  if (r == null) return; const v = h[+r];
  if (await dialog({ title: 'Ripristinare questa versione?', text: 'Il testo attuale viene salvato a sua volta tra le versioni, quindi non perdi niente.', ok: 'Ripristina' }) !== '__ok') return;
  pushVer(n, { t: Date.now(), title: n.title, html: n.html }); n.title = v.title; n.html = v.html; n.updated = Date.now();
  $('#editor').dataset.id = ''; save(); render(); Snd.play('done'); toast('Versione ripristinata');
}

/* ---------- MENU ⋯ DELL'EDITOR ---------- */
const MORE = [
  n => ({ id: 'tpl', label: 'Applica un modello…' }),
  n => ({ id: 'savetpl', label: 'Salva come modello' }),
  n => ({ id: 'ver', label: 'Versioni precedenti', sub: n.secret ? 'Non disponibili per le note segrete' : `${(n.hist || []).length} salvate` }),
];
const MORE_ACT = { tpl: pickTpl, savetpl: saveTpl, ver: showVersions };
$('#edMore').addEventListener('click', async () => {
  const n = note(ui.noteId); if (!n) return;
  const r = await sheet(n.title || 'Nota', MORE.map(f => f(n)).filter(Boolean)); if (r) MORE_ACT[r]?.(n);
});

/* ---------- ELIMINATI (cestino 30 giorni) ---------- */
ICX.trash = '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13"/></svg>';
const DAY = 864e5;
function toTrash(kind, item) { (S.trash ||= []).unshift({ kind, item, at: Date.now(), books: kind === 'note' ? S.books.filter(b => b.chapters.includes(item.id)).map(b => [b.id, b.chapters.indexOf(item.id)]) : [] }); }
function trashLabel(x) { return x.kind === 'contact' ? cName(x.item) : x.item.secret ? 'Nota segreta' : x.item.title || 'Senza titolo'; }
PANES.trash = {
  title: () => 'Eliminati', hideNew: true,
  count: () => { const n = (S.trash || []).length; return n ? `${n} ${n === 1 ? 'elemento' : 'elementi'}` : ''; },
  list() {
    const t = S.trash || [];
    return (t.length ? `<button class="pill trbtn" data-tr="empty">Svuota il cestino</button>` : '') + (t.map((x, i) => {
      const left = Math.max(1, 30 - Math.floor((Date.now() - x.at) / DAY));
      return `<div class="it trit"><h3>${x.kind === 'contact' ? '<span class="lki">' + IC.person + '</span>' : x.item.secret ? `<span class="lki">${LOCK}</span>` : ''}${esc(trashLabel(x))}</h3><div class="sn">${x.kind === 'contact' ? 'Contatto' : 'Nota'} · eliminata ${fmtDate(x.at)} · resta ${left} ${left === 1 ? 'giorno' : 'giorni'}</div>
        <div class="trb"><button class="pill solid" data-tr="r${i}">Ripristina</button><button class="pill" data-tr="d${i}">Elimina per sempre</button></div></div>`;
    }).join('') || '<p class="hint">Il cestino è vuoto. Le note e i contatti eliminati restano qui per 30 giorni.</p>');
  },
};
$('#items').addEventListener('click', async e => {
  const b = e.target.closest('[data-tr]'); if (!b) return; const a = b.dataset.tr, t = S.trash || [];
  if (a === 'empty') { if (await dialog({ title: 'Svuotare il cestino?', text: `${t.length} elementi verranno eliminati per sempre. Non si può annullare.`, ok: 'Svuota', danger: true }) !== '__ok') return; S.trash = []; Snd.play('del'); }
  else { const i = +a.slice(1), x = t[i]; if (!x) return;
    if (a[0] === 'd') { if (await dialog({ title: 'Eliminare per sempre?', text: `“${trashLabel(x)}” non si potrà più recuperare.`, ok: 'Elimina', danger: true }) !== '__ok') return; Snd.play('del'); }
    else { if (x.kind === 'contact') S.contacts.push(x.item); else { S.notes.unshift(x.item); x.books.forEach(([bid, idx]) => { const bk = book(bid); if (bk && !bk.chapters.includes(x.item.id)) bk.chapters.splice(Math.min(idx, bk.chapters.length), 0, x.item.id); }); if (x.item.secret && Vault.open) { try { Vault.plain.set(x.item.id, { ...(await Vault.unseal(x.item.enc)), id: x.item.id, _secret: true }); } catch (_) {} } }
      Snd.play('done'); toast('Ripristinato'); }
    t.splice(i, 1); }
  save(); render();
});
NAVX.end = item => `<div class="grp gap">${item('trash', null, ICX.trash, 'Eliminati', (S.trash || []).length || '')}</div>`;

/* ---------- TAG, FISSATE, SOTTO-PAGINE ---------- */
ICX.tag = '<svg viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>';
ICX.pin = '<svg viewBox="0 0 24 24"><path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8"/></svg>';
const allTags = () => { const m = {}; S.notes.forEach(n => (n.tags || []).forEach(t => m[t] = (m[t] || 0) + 1)); return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0], 'it')); };
const normTag = t => t.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLowerCase().slice(0, 40);
function tagsHTML(n) { return (n.tags || []).map(t => `<span class="tg">${ICX.tag}${esc(t)}<button data-untag="${esc(t)}" aria-label="Togli il tag ${esc(t)}">✕</button></span>`).join('') + `<input id="tagIn" class="tagin" placeholder="+ tag" aria-label="Aggiungi un tag" autocomplete="off" list="tagList"><datalist id="tagList">${allTags().map(([t]) => `<option value="${esc(t)}">`).join('')}</datalist>`; }
function addTag(v) { const n = note(ui.noteId), t = normTag(v); if (!n || !t) return; n.tags ||= []; if (!n.tags.includes(t)) n.tags.push(t); Snd.play('link'); n.updated = Date.now(); save(); $('#edTags').innerHTML = tagsHTML(n); renderNav(); renderList(); $('#tagIn').focus(); }
$('#edTags').addEventListener('keydown', e => { if (e.target.id === 'tagIn' && (e.key === 'Enter' || e.key === ',')) { e.preventDefault(); addTag(e.target.value); } });
$('#edTags').addEventListener('change', e => { if (e.target.id === 'tagIn' && e.target.value.trim()) addTag(e.target.value); });
$('#edTags').addEventListener('click', e => { const b = e.target.closest('[data-untag]'); if (!b) return; const n = note(ui.noteId); n.tags = (n.tags || []).filter(t => t !== b.dataset.untag); Snd.play('tap'); save(); $('#edTags').innerHTML = tagsHTML(n); renderNav(); renderList(); });
async function editTag(t) {
  const r = await dialog({ title: 'Tag', input: t, ok: 'Rinomina', del: 'Elimina tag' });
  if (r === '__del') { if (await dialog({ title: 'Eliminare il tag?', text: 'Le note restano: si toglie solo l’etichetta.', ok: 'Elimina', danger: true }) !== '__ok') return; S.notes.forEach(n => n.tags = (n.tags || []).filter(x => x !== t)); if (ui.sel.id === t) ui.sel = { type: 'all' }; Snd.play('del'); }
  else if (r) { const nt = normTag(r); S.notes.forEach(n => { if ((n.tags || []).includes(t)) n.tags = [...new Set(n.tags.map(x => x === t ? nt : x))]; }); if (ui.sel.id === t) ui.sel.id = nt; }
  else return;
  save(); render();
}
const ancestors = n => { const a = []; let p = n && note(n.parent); while (p && a.length < 20 && !a.includes(p)) { a.unshift(p); p = note(p.parent); } return a; };
const kids = id => S.notes.filter(n => n.parent === id);
const titleOf = n => n.secret ? (view(n)?.title || 'Nota segreta') : n.title || 'Senza titolo';
function newSub(parent) { const t = Date.now(), n = { id: uid(), title: '', html: '', folderId: parent.folderId || null, parent: parent.id, files: [], created: t, updated: t }; S.notes.unshift(n); save(); openNote(n.id, true); Snd.play('create'); setTimeout(() => $('#edTitle').focus(), 50); }
async function moveUnder(n) {
  const bad = new Set([n.id]); let grow = true; while (grow) { grow = false; S.notes.forEach(x => { if (x.parent && bad.has(x.parent) && !bad.has(x.id)) { bad.add(x.id); grow = true; } }); }
  const opts = S.notes.filter(x => !bad.has(x.id) && !x.day).slice(0, 40);
  const r = await sheet('Sposta dentro…', [{ id: '__root', label: 'Nessuna pagina (in primo piano)' }, { sep: 1 }, ...opts.map(x => ({ id: x.id, label: titleOf(x) }))]);
  if (!r) return; if (r === '__root') delete n.parent; else n.parent = r; save(); render(); Snd.play('move');
}
$('#edCrumb').addEventListener('click', e => { const b = e.target.closest('[data-crumb]'); if (b) openNote(b.dataset.crumb); });
$('#edKids').addEventListener('click', e => { const b = e.target.closest('[data-kid]'); if (!b) return; if (b.dataset.kid === '__new') newSub(note(ui.noteId)); else openNote(b.dataset.kid); });
MORE.unshift(n => ({ id: 'pin', label: n.pinned ? 'Togli dalle fissate' : 'Fissa in alto' }));
MORE.push(n => ({ sep: 1 }), n => ({ id: 'sub', label: 'Nuova sotto-pagina' }), n => ({ id: 'move', label: n.parent ? 'Sposta in un’altra pagina…' : 'Sposta dentro una pagina…' }));
Object.assign(MORE_ACT, { pin: n => { n.pinned = !n.pinned; save(); render(); Snd.play(n.pinned ? 'link' : 'tap'); toast(n.pinned ? 'Fissata in alto' : 'Tolta dalle fissate'); }, sub: newSub, move: moveUnder });
$('#shItems').addEventListener('click', () => {}, true);

/* ---------- EDITOR A BLOCCHI ---------- */
const bi = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
const BLOCKS = [
  { id: 'p', label: 'Testo', k: 'paragrafo corpo', icon: bi('<path d="M5 6h14M5 12h14M5 18h9"/>') },
  { id: 'h1', label: 'Titolo', k: 'intestazione heading', icon: bi('<path d="M5 5v14M13 5v14M5 12h8M17 9l2-1v11"/>') },
  { id: 'h2', label: 'Sottotitolo', k: 'sottointestazione', icon: bi('<path d="M4 6v12M11 6v12M4 12h7M15 10a2.5 2.5 0 015 .5c0 2-5 3.5-5 7.5h5"/>') },
  { id: 'todo', label: 'Checklist', sub: 'Elenco da spuntare', k: 'cose da fare todo spunta', icon: bi('<rect x="3" y="4" width="6" height="6" rx="1.5"/><path d="M4.5 7l1.2 1.2L8 5.8M12 7h9M3 15h6v6H3zM12 18h9"/>') },
  { id: 'ul', label: 'Elenco puntato', k: 'lista', icon: bi('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>') },
  { id: 'ol', label: 'Elenco numerato', k: 'lista numeri', icon: bi('<path d="M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M3.5 14.5a1.5 1.5 0 013 0c0 1.2-3 2-3 3.5h3"/>') },
  { id: 'toggle', label: 'Sezione a scomparsa', sub: 'Si apre e si chiude', k: 'toggle comprimi', icon: bi('<path d="M8 7l5 5-5 5"/><path d="M15 12h5"/>') },
  { id: 'callout', label: 'Riquadro', sub: 'Per evidenziare un concetto', k: 'callout nota box evidenzia', icon: bi('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 10h8M8 14h5"/>') },
  { id: 'quote', label: 'Citazione', k: 'quote', icon: bi('<path d="M6 7v10M10 9h9M10 13h9M10 17h6"/>') },
  { id: 'hr', label: 'Divisore', k: 'linea separatore', icon: bi('<path d="M3 12h18"/>') },
  { id: 'table', label: 'Tabella', sub: 'Tab per passare alla cella dopo', k: 'griglia', icon: bi('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>') },
  { id: 'code', label: 'Codice', k: 'code programma', icon: bi('<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 6l-2 12"/>') },
  { id: 'img', label: 'Immagine o file', k: 'foto allegato', icon: bi('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 8"/>') },
  { id: 'page', label: 'Sotto-pagina', sub: 'Crea una pagina dentro questa', k: 'pagina nuova', icon: SV.doc },
  { id: 'date', label: 'Data di oggi', k: 'giorno', icon: ICX.cal },
];
document.execCommand('defaultParagraphSeparator', false, 'p');
const topBlock = n => { while (n && n.parentNode !== ed) n = n.parentNode; return n; };
function caretIn(t, end) { const r = document.createRange(); r.selectNodeContents(t); r.collapse(!end); const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed.focus(); }
const P_ = () => Object.assign(document.createElement('p'), { innerHTML: '<br>' });
function placeBlock(html, focus) {
  const t = document.createElement('template'); t.innerHTML = html; const el = t.content.firstElementChild;
  const s = getSelection(); let tb = s.rangeCount && ed.contains(s.anchorNode) ? topBlock(s.getRangeAt(0).startContainer) : null;
  if (tb && tb.nodeType === 3) { const p = document.createElement('p'); tb.replaceWith(p); p.append(tb); tb = p; }
  if (tb && !tb.textContent.trim() && !tb.querySelector('img,audio,hr,table,a')) tb.replaceWith(el); else if (tb) tb.after(el); else ed.append(el);
  if (!el.nextElementSibling) el.after(P_());
  caretIn((focus && el.querySelector(focus)) || el); el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 500);
  ed.dispatchEvent(new Event('input'));
}
const fb = tag => () => exec('formatBlock', `<${tag}>`);
const BLOCK_CMD = {
  p: fb('p'), h1: fb('h1'), h2: fb('h2'),
  ul: () => exec('insertUnorderedList'), ol: () => exec('insertOrderedList'),
  todo: () => placeBlock('<ul class="todo"><li><br></li></ul>', 'li'),
  toggle: () => placeBlock('<details class="tgl" open><summary>Titolo della sezione</summary><p><br></p></details>', 'summary'),
  callout: () => placeBlock('<aside class="callout"><p><br></p></aside>', 'p'),
  quote: () => placeBlock('<blockquote><p><br></p></blockquote>', 'p'),
  hr: () => { placeBlock('<hr>'); const h = [...ed.querySelectorAll('hr')].find(x => x.classList.contains('pop')); if (h?.nextElementSibling) caretIn(h.nextElementSibling); },
  table: () => placeBlock(`<table class="tbl"><thead><tr><th>Colonna 1</th><th>Colonna 2</th><th>Colonna 3</th></tr></thead><tbody>${'<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(2)}</tbody></table>`, 'td'),
  code: () => placeBlock('<pre class="code"><code><br></code></pre>', 'code'),
  img: () => $('#tbFile').click(),
  page: () => { const parent = note(ui.noteId); if (!parent) return; const t = Date.now(), n = { id: uid(), title: 'Nuova pagina', html: '', folderId: parent.folderId || null, parent: parent.id, files: [], created: t, updated: t }; S.notes.unshift(n);
    exec('insertHTML', lnk('n', n.id, '#Nuova pagina') + '\u00a0'); fillEditor(cur()); toast('Sotto-pagina creata: toccala per aprirla'); },
  date: () => exec('insertText', cap(new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + ' '),
};
/* checklist: tocco sulla casella */
ed.addEventListener('click', e => {
  const li = e.target.closest('ul.todo > li'); if (!li || e.clientX - li.getBoundingClientRect().left > 28) return;
  e.preventDefault(); li.classList.toggle('done'); Snd.play(li.classList.contains('done') ? 'done' : 'tap'); ed.dispatchEvent(new Event('input'));
});
ed.addEventListener('input', e => {
  if (e.inputType !== 'insertParagraph') return; const s = getSelection(); const li = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement)?.closest('ul.todo > li');
  if (li && !li.textContent.trim()) li.classList.remove('done');
});
ed.addEventListener('keydown', e => {
  if (ac && !acBox.hidden) return;
  const s = getSelection(); if (!s.rangeCount) return; const at = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
  const cell = at?.closest('td,th'), pre = at?.closest('pre.code'), sum = at?.closest('summary');
  if (e.key === 'Tab' && cell) { e.preventDefault(); const cells = [...cell.closest('table').querySelectorAll('th,td')]; let i = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
    if (i >= cells.length) { const tr = cell.closest('table').querySelector('tbody tr:last-child'), nr = tr.cloneNode(true); nr.querySelectorAll('td').forEach(td => td.innerHTML = '<br>'); tr.after(nr); ed.dispatchEvent(new Event('input')); caretIn(nr.firstElementChild); return; }
    if (i >= 0) caretIn(cells[i]); return; }
  if (e.key === 'Tab' && pre) { e.preventDefault(); exec('insertText', '  '); return; }
  if (e.key === 'Enter' && sum) { e.preventDefault(); const d = sum.parentElement; d.open = true; let p = sum.nextElementSibling; if (!p) { p = P_(); d.append(p); } caretIn(p); return; }
  if (e.key === 'Enter' && !e.shiftKey) { const box = at?.closest('aside.callout, blockquote, details.tgl'); const blk = at?.closest('p');
    if (box && blk && blk.parentElement === box && !blk.textContent.trim() && !blk.nextElementSibling && blk.previousElementSibling) { e.preventDefault(); blk.remove(); const p = P_(); box.after(p); caretIn(p); ed.dispatchEvent(new Event('input')); } }
});
/* normalizza le note vecchie: testo libero in cima diventa paragrafo */
function normalizeTop() {
  let run = [];
  const flush = before => { if (!run.length) return; if (run.every(n => n.nodeType === 3 && !n.data.trim())) { run = []; return; } const p = document.createElement('p'); ed.insertBefore(p, before); run.forEach(n => p.append(n)); run = []; };
  [...ed.childNodes].forEach(n => { const inline = n.nodeType === 3 || (n.nodeType === 1 && /^(SPAN|B|I|U|STRONG|EM|A|FONT|BR|IMG|MARK|SMALL|SUB|SUP)$/.test(n.tagName) && !n.classList.contains('lk')) || (n.nodeType === 1 && n.classList.contains('lk'));
    if (inline) run.push(n); else flush(n); });
  flush(null);
}
/* maniglia per trascinare i blocchi */
const bh = document.createElement('button'); bh.className = 'bhandle'; bh.type = 'button'; bh.setAttribute('aria-label', 'Sposta o modifica il blocco'); bh.innerHTML = '<svg viewBox="0 0 16 16"><circle cx="5" cy="3" r="1.4"/><circle cx="11" cy="3" r="1.4"/><circle cx="5" cy="8" r="1.4"/><circle cx="11" cy="8" r="1.4"/><circle cx="5" cy="13" r="1.4"/><circle cx="11" cy="13" r="1.4"/></svg>'; bh.hidden = true;
const dropLine = document.createElement('div'); dropLine.className = 'dropline'; dropLine.hidden = true;
$('.paper').append(bh, dropLine);
let bhBlock = null;
function showHandle(b) { if (!b || b.nodeType !== 1 || b.parentNode !== ed) { return; } bhBlock = b; bh.hidden = false; bh.style.top = (b.offsetTop + Math.min(6, b.offsetHeight / 2 - 12)) + 'px'; bh.style.left = (ed.offsetLeft - 34) + 'px'; }
ed.addEventListener('mousemove', e => { const b = topBlock(e.target); if (b && b !== bhBlock) showHandle(b); });
document.addEventListener('selectionchange', () => { if (matchMedia('(hover: none)').matches) { const s = getSelection(); if (s.anchorNode && ed.contains(s.anchorNode)) showHandle(topBlock(s.anchorNode)); } });
let drag = null;
bh.addEventListener('pointerdown', e => { if (!bhBlock) return; e.preventDefault(); bh.setPointerCapture(e.pointerId); drag = { b: bhBlock, y: e.clientY, moved: false, target: null, after: false }; });
bh.addEventListener('pointermove', e => {
  if (!drag) return; if (!drag.moved && Math.abs(e.clientY - drag.y) < 5) return; drag.moved = true; drag.b.classList.add('dragging');
  const blocks = [...ed.children].filter(x => x !== drag.b); let t = blocks[blocks.length - 1], after = true;
  for (const x of blocks) { const r = x.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { t = x; after = false; break; } }
  drag.target = t; drag.after = after; if (!t) return; dropLine.hidden = false; dropLine.style.top = (after ? t.offsetTop + t.offsetHeight + 2 : t.offsetTop - 3) + 'px'; dropLine.style.left = ed.offsetLeft + 'px'; dropLine.style.width = ed.offsetWidth + 'px';
  const pp = $('.paper').getBoundingClientRect(); if (e.clientY < pp.top + 60) $('.paper').scrollTop -= 12; else if (e.clientY > pp.bottom - 60) $('.paper').scrollTop += 12;
});
bh.addEventListener('pointerup', async () => {
  const d = drag; drag = null; dropLine.hidden = true; if (!d) return; d.b.classList.remove('dragging');
  if (d.moved && d.target) { d.after ? d.target.after(d.b) : d.target.before(d.b); Snd.play('move'); ed.dispatchEvent(new Event('input')); showHandle(d.b); d.b.classList.add('pop'); return; }
  const b = d.b, r = await sheet('Blocco', [{ id: 'up', label: 'Sposta su', off: !b.previousElementSibling }, { id: 'down', label: 'Sposta giù', off: !b.nextElementSibling }, { id: 'dup', label: 'Duplica' }, { sep: 1 }, { id: 'p', label: 'Trasforma in testo' }, { id: 'h1', label: 'Trasforma in titolo' }, { id: 'h2', label: 'Trasforma in sottotitolo' }, { sep: 1 }, { id: 'del', label: 'Elimina blocco', danger: 1 }]);
  if (!r) return;
  if (r === 'up') b.previousElementSibling?.before(b); else if (r === 'down') b.nextElementSibling?.after(b); else if (r === 'dup') b.after(b.cloneNode(true));
  else if (r === 'del') { b.remove(); bh.hidden = true; Snd.play('del'); }
  else { const n = document.createElement(r); n.innerHTML = b.innerHTML.replace(/<\/?(h1|h2|p)>/g, ''); b.replaceWith(n); }
  if (r !== 'del') Snd.play('move'); ed.dispatchEvent(new Event('input'));
});

/* ---------- DATABASE ---------- */
ICX.db = '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11"/></svg>';
const SCOL = ['#8E8E93', '#C9A35A', '#5B8DB8', '#2F8F4E', '#D9773B', '#7D6B91', '#A63A2B'];
const st = (...v) => v.map((x, i) => ({ v: x, c: SCOL[(i + 1) % SCOL.length] }));
const DB_TPL = [
  { id: 'empty', name: 'Vuoto', props: [['Nome', 'title'], ['Note', 'text']] },
  { id: 'proj', name: 'Progetti', props: [['Nome', 'title'], ['Stato', 'status', st('Da fare', 'In corso', 'Fatto')], ['Scadenza', 'date'], ['Priorità', 'status', st('Bassa', 'Media', 'Alta')], ['Tag', 'tags']] },
  { id: 'colla', name: 'Collaborazioni', props: [['Nome', 'title'], ['Contatto', 'contact'], ['Data', 'date'], ['Stato', 'status', st('Proposta', 'Confermata', 'Consegnata', 'Pagata')], ['Compenso', 'number', null, '€'], ['Luogo', 'place']] },
  { id: 'read', name: 'Letture', props: [['Titolo', 'title'], ['Autore', 'text'], ['Stato', 'status', st('Da leggere', 'In lettura', 'Letto')], ['Voto', 'number', null, '/10'], ['Finito il', 'date']] },
  { id: 'habit', name: 'Abitudini', props: [['Abitudine', 'title'], ['Frequenza', 'status', st('Ogni giorno', 'Più volte a settimana', 'Settimanale')], ['Iniziata', 'date'], ['Attiva', 'check']] },
  { id: 'spese', name: 'Spese', props: [['Voce', 'title'], ['Importo', 'number', null, '€'], ['Data', 'date'], ['Categoria', 'status', st('Casa', 'Cibo', 'Trasporti', 'Svago', 'Lavoro', 'Altro')], ['Pagato', 'check']] },
];
const PTYPES = [['text', 'Testo'], ['date', 'Data'], ['status', 'Stato'], ['tags', 'Tag'], ['number', 'Numero'], ['contact', 'Contatto'], ['check', 'Casella'], ['place', 'Luogo (con Mappe)'], ['rel', 'Collegamento a un altro database']];
const dbOf = id => (S.dbs || []).find(d => d.id === id);
const curDb = () => dbOf(ui.sel.id);
const titleProp = d => d.props.find(p => p.type === 'title');
const rowTitle = (d, r) => r.c[titleProp(d).id] || 'Senza titolo';
function fmtVal(p, v) {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
  if (p.type === 'date') return kdate(v).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
  if (p.type === 'number') return (+v).toLocaleString('it-IT') + (p.unit ? (p.unit === '€' ? ' €' : p.unit) : '');
  if (p.type === 'check') return v ? '✓' : '';
  if (p.type === 'contact') return contact(v) ? cName(contact(v)) : '';
  if (p.type === 'tags') return v.join(', ');
  if (p.type === 'rel') return (v || []).map(id => relRow(p, id)?.t).filter(Boolean).join(', ');
  return String(v);
}
function cellHTML(p, v) {
  if (p.type === 'status' && v) { const o = (p.opts || []).find(x => x.v === v); return `<span class="stp" style="--c:${o?.c || '#8E8E93'}">${esc(v)}</span>`; }
  if (p.type === 'tags' && v?.length) return v.map(t => `<span class="tgp">${esc(t)}</span>`).join(' ');
  if (p.type === 'contact' && contact(v)) return `<span class="ctp"><span class="avatar sm">${esc(initials(contact(v)))}</span>${esc(cName(contact(v)))}</span>`;
  if (p.type === 'check') return v ? '<span class="ckp">✓</span>' : '<span class="ckp off"></span>';
  if (p.type === 'place' && v) return `<a class="plc" href="${mapsUrl(v)}" target="_blank" rel="noopener" title="Apri in Mappe">${ICX.pinmap}${esc(v)}</a>`;
  if (p.type === 'rel') return relChips(p, v, true);
  return esc(fmtVal(p, v));
}
async function addDb() {
  const t = await sheet('Nuovo database', DB_TPL.map(x => ({ id: x.id, label: x.name, sub: x.props.slice(1).map(p => p[0]).join(' · ') })));
  if (!t) return; const tp = DB_TPL.find(x => x.id === t);
  const name = await dialog({ title: 'Nome del database', input: tp.id === 'empty' ? '' : tp.name, ph: 'Es. Progetti', ok: 'Crea' }); if (!name) return;
  const d = { id: uid(), name: name.trim(), view: 'table', created: Date.now(), props: tp.props.map(([n, type, opts, unit]) => ({ id: uid(), name: n, type, ...(opts ? { opts: opts.map(o => ({ ...o })) } : {}), ...(unit ? { unit } : {}) })), rows: [] };
  (S.dbs ||= []).push(d); ui.sel = { type: 'db', id: d.id }; ui.noteId = null; Snd.play('create'); save(); render(); go(window.innerWidth <= 760 ? 'main' : 'list');
}
async function editDb(id) {
  const d = dbOf(id), r = await dialog({ title: 'Database', input: d.name, ok: 'Salva', del: 'Elimina database' });
  if (r === '__del') { if (await dialog({ title: 'Eliminare il database?', text: `${d.rows.length} righe verranno eliminate. Le pagine collegate restano tra le note.`, ok: 'Elimina', danger: true }) !== '__ok') return; S.dbs = S.dbs.filter(x => x !== d); if (ui.sel.id === id) ui.sel = { type: 'all' }; Snd.play('del'); }
  else if (r) d.name = r.trim(); else return;
  save(); render();
}
function newRow(d, preset = {}) { const r = { id: uid(), c: { ...preset }, created: Date.now() }; d.rows.push(r); save(); Snd.play('create'); openRow(d, r, true); }
ui.dbMonth = dkey().slice(0, 7);
const VIEWS = [['table', 'Tabella'], ['kanban', 'Kanban'], ['calendar', 'Calendario'], ['gallery', 'Galleria']];
PANES.db = {
  title: () => curDb()?.name || 'Database', direct: true, newLabel: 'Nuova riga', onNew: () => newRow(curDb()),
  count: () => { const n = curDb()?.rows.length || 0; return `${n} ${n === 1 ? 'riga' : 'righe'}`; },
  list() { const d = curDb(); if (!d) return ''; return d.rows.map(r => `<button class="it" data-row="${r.id}"><h3>${esc(rowTitle(d, r))}</h3><div class="sn">${d.props.filter(p => p.type !== 'title' && fmtVal(p, r.c[p.id])).slice(0, 3).map(p => esc(fmtVal(p, r.c[p.id]))).join(' · ') || '&nbsp;'}</div></button>`).join('') || '<p class="hint">Nessuna riga. Premi il tasto in alto per aggiungerne una.</p>'; },
  main(el) {
    const d = curDb(); if (!d) return;
    $('#paneTools').innerHTML = `<button class="pill" data-dba="props">Proprietà</button><button class="pill solid" data-dba="new">+ Riga</button>`;
    el.innerHTML = `<div class="mhead"><div><small>Database</small><h2>${esc(d.name)}</h2></div><div class="seg2" role="radiogroup">${VIEWS.map(([v, l]) => `<button data-dbv="${v}" role="radio" aria-checked="${d.view === v}">${l}</button>`).join('')}</div></div><div class="dbview v-${d.view}">${DBV[d.view](d)}</div>`;
  },
};
const statusProp = d => d.props.find(p => p.type === 'status');
const dateProp = d => d.props.find(p => p.type === 'date');
const DBV = {
  table(d) {
    const nums = d.props.filter(p => p.type === 'number');
    return `<div class="dbscroll"><table class="dbt"><thead><tr>${d.props.map(p => `<th data-prop="${p.id}">${esc(p.name)}</th>`).join('')}</tr></thead><tbody>` +
      d.rows.map(r => `<tr data-row="${r.id}">${d.props.map(p => `<td class="t-${p.type}" data-pid="${p.id}">${cellHTML(p, r.c[p.id]) || (p.type === 'title' ? '<i>Senza titolo</i>' : '')}</td>`).join('')}</tr>`).join('') +
      `<tr class="addr"><td colspan="${d.props.length}"><button data-dba="new">${SV.plus}Nuova riga</button></td></tr></tbody>` +
      (nums.length && d.rows.length ? `<tfoot><tr>${d.props.map(p => p.type === 'number' ? `<td>Totale <b>${fmtVal(p, d.rows.reduce((a, r) => a + (+r.c[p.id] || 0), 0))}</b></td>` : '<td></td>').join('')}</tr></tfoot>` : '') + '</table></div>';
  },
  kanban(d) {
    const sp = statusProp(d); if (!sp) return '<div class="mempty">Per la vista Kanban serve una proprietà di tipo Stato. Aggiungila da “Proprietà”.</div>';
    const cols = [...(sp.opts || []).map(o => [o.v, o.c]), ['', '#8E8E93']];
    return `<div class="kan">${cols.map(([v, c]) => { const rs = d.rows.filter(r => (r.c[sp.id] || '') === v); if (!v && !rs.length) return '';
      return `<div class="kcol" data-kcol="${esc(v)}"><div class="kh"><span class="stp" style="--c:${c}">${esc(v || 'Senza stato')}</span><small>${rs.length}</small></div>${rs.map(r => `<div class="kcard" draggable="true" data-row="${r.id}"><b>${esc(rowTitle(d, r))}</b>${d.props.filter(p => p !== sp && p.type !== 'title' && fmtVal(p, r.c[p.id])).slice(0, 2).map(p => `<small>${cellHTML(p, r.c[p.id])}</small>`).join('')}</div>`).join('')}<button class="kadd" data-kadd="${esc(v)}">${SV.plus}Aggiungi</button></div>`; }).join('')}</div>`;
  },
  calendar(d) {
    const dp = dateProp(d); if (!dp) return '<div class="mempty">Per il calendario serve una proprietà di tipo Data. Aggiungila da “Proprietà”.</div>';
    const [y, m] = ui.dbMonth.split('-').map(Number), first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, n = new Date(y, m, 0).getDate(), t = dkey();
    let c = '<div class="dcd off"></div>'.repeat(off);
    for (let i = 1; i <= n; i++) { const k = `${ui.dbMonth}-${String(i).padStart(2, '0')}`; c += `<div class="dcd${k === t ? ' td' : ''}" data-dday="${k}"><span>${i}</span>${d.rows.filter(r => r.c[dp.id] === k).map(r => `<button class="dchip" data-row="${r.id}">${esc(rowTitle(d, r))}</button>`).join('')}</div>`; }
    return `<div class="calh"><button class="mv" data-dbm="-1" aria-label="Mese precedente">${ICX.left}</button><b>${cap(first.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }))}</b><button class="mv" data-dbm="1" aria-label="Mese successivo">${ICX.right}</button></div><div class="calw">${['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map(x => `<span>${x}</span>`).join('')}</div><div class="dcal">${c}</div>`;
  },
  gallery(d) {
    const sp = statusProp(d);
    return `<div class="gal">${d.rows.map(r => { const img = r.noteId && note(r.noteId) && !note(r.noteId).secret ? (note(r.noteId).html.match(/<img[^>]+src="([^"]+)"/) || [])[1] : null; const o = sp && (sp.opts || []).find(x => x.v === r.c[sp.id]);
      return `<button class="gcard" data-row="${r.id}"><span class="gcov" style="${img ? `background-image:url('${img.replace(/'/g, '%27')}')` : `background:${o?.c || 'var(--tint-fill)'}`}"></span><b>${esc(rowTitle(d, r))}</b>${d.props.filter(p => p.type !== 'title' && fmtVal(p, r.c[p.id])).slice(0, 3).map(p => `<small>${cellHTML(p, r.c[p.id])}</small>`).join('')}</button>`; }).join('')}<button class="gcard gadd" data-dba="new">${SV.plus}<b>Nuova riga</b></button></div>`;
  },
};
/* scheda di una riga */
let rowCtx = null;
function openRow(d, r, focusTitle, only) {
  rowCtx = { d, r, only }; const box = $('#rowdlg'); const op = only && d.props.find(x => x.id === only); $('#rowT').textContent = op ? op.name : rowTitle(d, r); $('#rowDel').hidden = !!op;
  $('#rowBody').innerHTML = (op ? `<p class="rowsub">${esc(rowTitle(d, r))}</p>` : '') + `<div class="cgrp rowf">${(op ? [op] : d.props).map(p => { const v = r.c[p.id], id = `rf_${p.id}`;
    const f = p.type === 'title' || p.type === 'text' ? `<input id="${id}" data-rp="${p.id}" value="${esc(v || '')}" placeholder="${p.type === 'title' ? 'Titolo' : '—'}" autocomplete="off">`
      : p.type === 'date' ? `<input id="${id}" type="date" data-rp="${p.id}" value="${esc(v || '')}">`
      : p.type === 'number' ? `<input id="${id}" type="number" inputmode="decimal" step="any" data-rp="${p.id}" value="${v ?? ''}" placeholder="0">`
      : p.type === 'status' ? `<select id="${id}" data-rp="${p.id}"><option value="">—</option>${(p.opts || []).map(o => `<option${o.v === v ? ' selected' : ''}>${esc(o.v)}</option>`).join('')}</select>`
      : p.type === 'contact' ? `<select id="${id}" data-rp="${p.id}"><option value="">—</option>${sortC().map(c => `<option value="${c.id}"${c.id === v ? ' selected' : ''}>${esc(cName(c))}</option>`).join('')}</select>`
      : p.type === 'tags' ? `<input id="${id}" data-rp="${p.id}" value="${esc((v || []).join(', '))}" placeholder="separati da virgola" autocomplete="off">`
      : p.type === 'place' ? `<span class="plf"><input id="${id}" data-rp="${p.id}" value="${esc(v || '')}" placeholder="Via, città o nome del posto" autocomplete="off"><a class="pill plc${v ? '' : ' off'}" data-plc="${p.id}" href="${mapsUrl(v || '')}" target="_blank" rel="noopener">Mappe</a></span>`
      : p.type === 'rel' ? `<span class="relf">${relChips(p, v)}<button class="pill" data-relpick="${p.id}">Scegli…</button></span>`
      : `<input id="${id}" type="checkbox" class="switch" data-rp="${p.id}"${v ? ' checked' : ''}>`;
    return `<label class="srow" for="${id}"><span>${esc(p.name)}</span>${f}</label>`; }).join('')}</div>
    ${op ? '' : `<button class="pill solid rowpage" data-rowpage>${r.noteId && note(r.noteId) ? 'Apri la pagina della riga' : 'Crea una pagina per questa riga'}</button>`}`;
  box.classList.remove('closing'); box.hidden = false; if (focusTitle || op) setTimeout(() => { const f = $('#rowBody input:not([type=checkbox]),#rowBody select'); f?.focus(); f?.select?.(); }, 80);
}
function closeRow() { const box = $('#rowdlg'); box.classList.add('closing'); setTimeout(() => { box.hidden = true; box.classList.remove('closing'); }, 190); rowCtx = null; render(); }
$('#rowBody').addEventListener('keydown', e => { if (e.key === 'Enter' && rowCtx?.only && e.target.tagName === 'INPUT') { e.preventDefault(); closeRow(); } });
$('#rowBody').addEventListener('input', e => {
  const k = e.target.dataset.rp; if (!k || !rowCtx) return; const { d, r } = rowCtx, p = d.props.find(x => x.id === k);
  let v = p.type === 'check' ? e.target.checked : e.target.value;
  if (p.type === 'number') v = v === '' ? null : +v; if (p.type === 'tags') v = v.split(',').map(x => x.trim()).filter(Boolean);
  if (v === '' || v == null || v === false) delete r.c[k]; else r.c[k] = v;
  if (p.type === 'place') { const a = $(`[data-plc="${k}"]`); if (a) { a.href = mapsUrl(v || ''); a.classList.toggle('off', !v); } }
  if (p.type === 'title' && !rowCtx.only) { $('#rowT').textContent = rowTitle(d, r); if (r.noteId && note(r.noteId)) note(r.noteId).title = v || ''; }
  save();
});
$('#rowBody').addEventListener('change', e => { if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') Snd.play('tap'); });
$('#rowBody').addEventListener('click', e => {
  const rp = e.target.closest('[data-relpick]'); if (rp && rowCtx) { pickRel(rowCtx.d, rowCtx.r, rowCtx.d.props.find(x => x.id === rp.dataset.relpick)); return; }
  const rg = e.target.closest('[data-relgo]'); if (rg) { const [db, row] = rg.dataset.relgo.split('|'); closeRow(); goRow(db, row); return; }
  if (!e.target.closest('[data-rowpage]') || !rowCtx) return; const { d, r } = rowCtx;
  if (!r.noteId || !note(r.noteId)) { const t = Date.now(), n = { id: uid(), title: rowTitle(d, r), html: '', folderId: null, files: [], created: t, updated: t }; S.notes.unshift(n); r.noteId = n.id; save(); }
  const id = r.noteId; closeRow(); ui.noteId = id; render(); go('main'); Snd.play('open');
});
$('#rowDone').addEventListener('click', closeRow);
$('#rowdlg').addEventListener('click', e => { if (e.target.id === 'rowdlg') closeRow(); });
$('#rowDel').addEventListener('click', async () => { if (!rowCtx) return; const { d, r } = rowCtx; if (await dialog({ title: 'Eliminare la riga?', text: 'La pagina collegata, se c’è, resta tra le note.', ok: 'Elimina', danger: true }) !== '__ok') return; d.rows = d.rows.filter(x => x !== r); save(); Snd.play('del'); closeRow(); });
/* azioni nella vista */
async function editProps(d) {
  const r = await sheet('Proprietà', [...d.props.map(p => ({ id: p.id, label: p.name, sub: PTYPES.find(t => t[0] === p.type)?.[1] || 'Titolo' })), { sep: 1 }, { id: '__add', label: '+ Aggiungi proprietà' }]);
  if (!r) return;
  if (r === '__add') { const n = await dialog({ title: 'Nuova proprietà', input: '', ph: 'Nome', ok: 'Avanti' }); if (!n) return; const t = await sheet('Tipo di “' + n + '”', PTYPES.map(([id, l]) => ({ id, label: l }))); if (!t) return;
    let rel = null; if (t === 'rel') { rel = await sheet('Collega a quale database?', (S.dbs || []).map(x => ({ id: x.id, label: x.name + (x === d ? ' (questo)' : ''), sub: `${x.rows.length} righe` }))); if (!rel) return; }
    d.props.push({ id: uid(), name: n.trim(), type: t, ...(t === 'status' ? { opts: st('Da fare', 'In corso', 'Fatto') } : {}), ...(rel ? { rel } : {}) }); save(); renderMain(); Snd.play('create'); return; }
  const p = d.props.find(x => x.id === r);
  const a = await sheet(p.name, [{ id: 'ren', label: 'Rinomina' }, ...(p.type === 'status' ? [{ id: 'opts', label: 'Modifica le opzioni' }] : []), ...(p.type === 'number' ? [{ id: 'unit', label: 'Unità (es. €)' }] : []), ...(p.type !== 'title' ? [{ id: 'del', label: 'Elimina proprietà', danger: 1 }] : [])]);
  if (a === 'ren') { const n = await dialog({ title: 'Rinomina', input: p.name, ok: 'Salva' }); if (n) p.name = n.trim(); }
  else if (a === 'opts') { const n = await dialog({ title: 'Opzioni di “' + p.name + '”', text: 'Separale con una virgola, nell’ordine che preferisci.', input: (p.opts || []).map(o => o.v).join(', '), ok: 'Salva' }); if (n) p.opts = n.split(',').map(x => x.trim()).filter(Boolean).map((v, i) => ({ v, c: (p.opts || []).find(o => o.v === v)?.c || SCOL[(i + 1) % SCOL.length] })); }
  else if (a === 'unit') { const n = await dialog({ title: 'Unità', input: p.unit || '', ph: '€, km, /10…', ok: 'Salva' }); if (n != null) p.unit = n.trim(); }
  else if (a === 'del') { if (await dialog({ title: 'Eliminare “' + p.name + '”?', text: 'Si perdono i valori in tutte le righe.', ok: 'Elimina', danger: true }) !== '__ok') return; d.props = d.props.filter(x => x !== p); d.rows.forEach(r => delete r.c[p.id]); Snd.play('del'); }
  else return;
  save(); renderMain();
}
document.addEventListener('click', e => {
  if (ui.sel.type !== 'db') return; const d = curDb(); if (!d) return;
  if (e.target.closest('#rowdlg,#sheet,#dlg')) return;
  const a = e.target.closest('[data-dba]'); if (a) { if (a.dataset.dba === 'new') newRow(d, ui.dbNewPreset || {}); else editProps(d); return; }
  const v = e.target.closest('[data-dbv]'); if (v) { d.view = v.dataset.dbv; save(); Snd.play('tap'); renderMain(); return; }
  const m = e.target.closest('[data-dbm]'); if (m) { const [y, mo] = ui.dbMonth.split('-').map(Number); ui.dbMonth = dkey(new Date(y, mo - 1 + +m.dataset.dbm, 1)).slice(0, 7); Snd.play('move'); renderMain(); return; }
  const ka = e.target.closest('[data-kadd]'); if (ka) { const sp = statusProp(d); newRow(d, ka.dataset.kadd ? { [sp.id]: ka.dataset.kadd } : {}); return; }
  const th = e.target.closest('th[data-prop]'); if (th) { editProps(d); return; }
  if (e.target.closest('a.plc,[data-relgo]')) return;
  const r = e.target.closest('[data-row]'); if (r && (e.target.closest('#paneBody') || e.target.closest('#items'))) { const row = d.rows.find(x => x.id === r.dataset.row); if (row) { const td = e.target.closest('td[data-pid]'); cellOrRow(d, row, td?.dataset.pid); } return; }
  const dd = e.target.closest('[data-dday]'); if (dd && e.target.closest('#paneBody')) newRow(d, { [dateProp(d).id]: dd.dataset.dday });
});
/* kanban: trascina le carte tra le colonne */
let kDrag = null;
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.kcard'); if (!c) return; kDrag = c.dataset.row; c.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', ''); } catch (_) {} });
document.addEventListener('dragover', e => { const col = e.target.closest?.('.kcol'); if (!col || !kDrag) return; e.preventDefault(); document.querySelectorAll('.kcol.over').forEach(x => x.classList.remove('over')); col.classList.add('over'); });
document.addEventListener('drop', e => { const col = e.target.closest?.('.kcol'); if (!col || !kDrag) return; e.preventDefault(); const d = curDb(), sp = statusProp(d), r = d.rows.find(x => x.id === kDrag); kDrag = null; if (!r) return; if (col.dataset.kcol) r.c[sp.id] = col.dataset.kcol; else delete r.c[sp.id]; save(); Snd.play('move'); renderMain(); renderList(); });
document.addEventListener('dragend', () => { kDrag = null; document.querySelectorAll('.kcol.over,.kcard.drag').forEach(x => x.classList.remove('over', 'drag')); });

/* ---------- FILE DA SALVARE O CONDIVIDERE ---------- */
async function saveFile(name, data, type) {
  const file = new File([data], name, { type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}

/* ---------- PROMEMORIA ---------- */
ICX.bell = '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0"/></svg>';
const REP = [['none', 'Una volta'], ['daily', 'Ogni giorno'], ['weekly', 'Ogni settimana'], ['monthly', 'Ogni mese'], ['yearly', 'Ogni anno']];
const rems = () => (S.reminders ||= []);
const atDate = at => { const [d, t] = at.split('T'), [y, m, dd] = d.split('-').map(Number), [h, mi] = (t || '09:00').split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
const toAt = d => dkey(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
function nextAt(r) { const d = atDate(r.at); ({ daily: () => d.setDate(d.getDate() + 1), weekly: () => d.setDate(d.getDate() + 7), monthly: () => d.setMonth(d.getMonth() + 1), yearly: () => d.setFullYear(d.getFullYear() + 1) })[r.repeat]?.(); return toAt(d); }
const whenLabel = at => { const d = atDate(at), t = dkey(), k = dkey(d), tm = new Date(); tm.setDate(tm.getDate() + 1);
  return (k === t ? 'Oggi' : k === dkey(tm) ? 'Domani' : cap(d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }))) + ', ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); };
function birthdays() {
  const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return S.contacts.filter(c => c.birthday).map(c => { const [y, m, d] = c.birthday.split('-').map(Number); let nx = new Date(t0.getFullYear(), m - 1, d); if (nx < t0) nx.setFullYear(nx.getFullYear() + 1);
    return { c, nx, age: y > 1900 ? nx.getFullYear() - y : null, days: Math.round((nx - t0) / DAY) }; }).sort((a, b) => a.nx - b.nx);
}
async function newReminder(n) {
  const title = await dialog({ title: 'Nuovo promemoria', input: n ? (titleOf(n) || '') : '', ph: 'Cosa devo ricordarti?', ok: 'Avanti' }); if (!title) return;
  const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0);
  const at = await dialog({ title: 'Quando?', input: toAt(d), type: 'datetime-local', ok: 'Avanti' }); if (!at) return;
  const rep = await sheet('Ripeti', REP.map(([id, label]) => ({ id, label }))); if (!rep) return;
  rems().push({ id: uid(), title: title.trim(), at, repeat: rep, noteId: n?.id || null, done: false }); save(); Snd.play('create'); toast('Promemoria impostato: ' + whenLabel(at)); render();
}
function remIcs(list, bdays) {
  const e = t => String(t).replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const RR = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' };
  const ev = list.map(r => ['BEGIN:VEVENT', `UID:${r.id}@niktion`, `DTSTAMP:${stamp}`, `DTSTART:${r.at.replace(/[-:]/g, '')}00`, 'DURATION:PT15M', `SUMMARY:${e(r.title)}`, ...(RR[r.repeat] ? [`RRULE:FREQ=${RR[r.repeat]}`] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e(r.title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']);
  const bd = (bdays || []).map(b => ['BEGIN:VEVENT', `UID:bday-${b.c.id}@niktion`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${b.c.birthday.replace(/-/g, '')}`, 'RRULE:FREQ=YEARLY', `SUMMARY:${e('Compleanno di ' + cName(b.c))}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e('Compleanno di ' + cName(b.c))}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT']);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Niktion//IT', 'CALSCALE:GREGORIAN', ...ev.flat(), ...bd.flat(), 'END:VCALENDAR'].join('\r\n');
}
function remItem(r) {
  const late = !r.done && atDate(r.at) < new Date();
  return `<div class="rem${r.done ? ' done' : ''}${late ? ' late' : ''}"><button class="rck" data-rem="done" data-id="${r.id}" aria-label="${r.done ? 'Segna da fare' : 'Segna come fatto'}"></button>
    <div class="rtx"><b>${esc(r.title)}</b><small>${whenLabel(r.at)}${r.repeat !== 'none' ? ' · ' + REP.find(x => x[0] === r.repeat)[1].toLowerCase() : ''}${late ? ' · scaduto' : ''}</small></div>
    ${r.noteId && note(r.noteId) ? `<button class="mv" data-rem="open" data-id="${r.id}" aria-label="Apri la nota">${SV.doc}</button>` : ''}
    <button class="mv" data-rem="ics" data-id="${r.id}" aria-label="Aggiungi al Calendario">${ICX.cal}</button><button class="mv x" data-rem="del" data-id="${r.id}" aria-label="Elimina">${SV.x}</button></div>`;
}
PANES.reminders = {
  title: () => 'Promemoria', direct: true, newLabel: 'Nuovo promemoria', onNew: () => newReminder(),
  count: () => { const n = rems().filter(r => !r.done).length; return n ? `${n} da fare` : ''; },
  list() { const open = rems().filter(r => !r.done).sort((a, b) => a.at.localeCompare(b.at)); return open.map(r => `<div class="it"><h3>${esc(r.title)}</h3><div class="sn">${whenLabel(r.at)}</div></div>`).join('') || '<p class="hint">Nessun promemoria in programma.</p>'; },
  main(el) {
    const all = rems().slice().sort((a, b) => a.at.localeCompare(b.at)), now = new Date(), t = dkey();
    const late = all.filter(r => !r.done && atDate(r.at) < now), today = all.filter(r => !r.done && atDate(r.at) >= now && r.at.startsWith(t)), next = all.filter(r => !r.done && atDate(r.at) >= now && !r.at.startsWith(t)), done = all.filter(r => r.done).slice(-10).reverse();
    const bd = birthdays();
    $('#paneTools').innerHTML = `<button class="pill" data-rem="icsall">Esporta in Calendario</button><button class="pill solid" data-rem="new">+ Nuovo</button>`;
    const sec = (l, a) => a.length ? `<h3 class="mlab">${l}</h3><div class="rems">${a.map(remItem).join('')}</div>` : '';
    el.innerHTML = `<div class="mhead"><div><small>Promemoria</small><h2>Da ricordare</h2></div></div>
      ${'Notification' in window && Notification.permission === 'default' ? '<div class="aistat"><span>Ricevi un avviso quando arriva l’ora, mentre Niktion è aperta.</span><button class="pill solid" data-rem="perm">Attiva</button></div>' : ''}
      ${sec('Scaduti', late)}${sec('Oggi', today)}${sec('Prossimi', next)}
      ${!late.length && !today.length && !next.length ? '<div class="mempty">Nessun promemoria in programma. Creane uno qui o dal menu ⋯ di una nota.</div>' : ''}
      ${bd.length ? `<h3 class="mlab">Compleanni</h3><div class="rems">${bd.slice(0, 12).map(b => `<div class="rem bd"><span class="avatar sm">${esc(initials(b.c))}</span><div class="rtx"><b>${esc(cName(b.c))}</b><small>${b.days === 0 ? 'Oggi!' : b.days === 1 ? 'Domani' : cap(b.nx.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long' }))}${b.age ? ' · compie ' + b.age + ' anni' : ''}</small></div></div>`).join('')}</div>` : '<p class="mnote">Aggiungi il compleanno nelle schede dei contatti: comparirà qui e potrai esportarlo nel Calendario.</p>'}
      ${sec('Completati di recente', done)}
      <p class="mnote">Gli avvisi arrivano mentre l’app è aperta. Per essere avvisata anche ad app chiusa, usa “Esporta in Calendario”: il file .ics si apre con Calendario o Promemoria di Apple.</p>`;
  },
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-rem]'); if (!b || ui.sel.type !== 'reminders') return; const a = b.dataset.rem, r = rems().find(x => x.id === b.dataset.id);
  if (a === 'new') return newReminder();
  if (a === 'perm') { try { await Notification.requestPermission(); } catch (_) {} renderMain(); return; }
  if (a === 'icsall') { await saveFile('Niktion-promemoria.ics', remIcs(rems().filter(x => !x.done), birthdays()), 'text/calendar'); Snd.play('done'); return; }
  if (!r) return;
  if (a === 'done') { if (!r.done && r.repeat !== 'none') { r.at = nextAt(r); r.notified = false; toast('Fatto. Prossimo: ' + whenLabel(r.at)); } else r.done = !r.done; Snd.play(r.done || r.repeat !== 'none' ? 'done' : 'tap'); }
  else if (a === 'del') { S.reminders = rems().filter(x => x !== r); Snd.play('del'); }
  else if (a === 'open') { ui.sel = { type: 'all' }; openNote(r.noteId); return; }
  else if (a === 'ics') { await saveFile(r.title.replace(/[^\p{L}\d ]/gu, '').slice(0, 40) + '.ics', remIcs([r]), 'text/calendar'); Snd.play('done'); return; }
  save(); render();
});
function checkReminders() {
  if (!S) return; const now = new Date(); let fired = 0;
  rems().forEach(r => { if (r.done || r.notified || atDate(r.at) > now) return; r.notified = true; fired++;
    toast('Promemoria: ' + r.title); Snd.play('done');
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Niktion', { body: r.title, icon: 'icon-192.png', tag: r.id }); } catch (_) {} });
  if (fired) { save(); if (ui.sel.type === 'reminders') renderMain(); renderNav(); }
  const late = rems().filter(r => !r.done && atDate(r.at) <= now).length;
  try { late ? navigator.setAppBadge?.(late) : navigator.clearAppBadge?.(); } catch (_) {}
}
setInterval(checkReminders, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminders(); });
MORE.push(n => ({ id: 'rem', label: 'Aggiungi un promemoria…' }));
MORE_ACT.rem = n => newReminder(n);

/* ---------- IMMAGINI LEGGERE ---------- */
function resizeImage(file, max = 1600, q = 0.82) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', q)); };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Immagine non leggibile')); }; im.src = u; });
}

/* ---------- MEMO VOCALI ---------- */
const REC = { mr: null, chunks: [], t0: 0, timer: null, cancel: false, stream: null };
$('#tbMic').addEventListener('mousedown', e => e.preventDefault());
$('#tbMic').addEventListener('click', async () => {
  if (REC.mr) return; if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('Questo browser non può registrare audio'); return; }
  try { REC.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { Snd.play('err'); toast(e.name === 'NotAllowedError' ? 'Permesso microfono negato: abilitalo nelle impostazioni del browser' : 'Microfono non disponibile qui'); return; }
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  REC.mr = new MediaRecorder(REC.stream, type ? { mimeType: type, audioBitsPerSecond: 64000 } : {}); REC.chunks = []; REC.cancel = false; REC.t0 = Date.now();
  REC.mr.ondataavailable = e => e.data.size && REC.chunks.push(e.data);
  REC.mr.onstop = async () => {
    REC.stream.getTracks().forEach(t => t.stop()); clearInterval(REC.timer); $('#recBar').hidden = true; const secs = Math.round((Date.now() - REC.t0) / 1000); REC.mr = null;
    if (REC.cancel || !REC.chunks.length) return;
    const blob = new Blob(REC.chunks, { type: REC.chunks[0].type || type || 'audio/mp4' });
    const url = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    const len = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    restore(); placeBlock(`<figure class="memo" contenteditable="false"><audio controls preload="metadata" src="${url}"></audio><figcaption>Memo vocale · ${len} · ${new Date().toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</figcaption></figure>`);
    Snd.play('done');
  };
  REC.mr.start(1000); $('#recBar').hidden = false; Snd.play('tap');
  REC.timer = setInterval(() => { const s = Math.round((Date.now() - REC.t0) / 1000); $('#recTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 600) REC.mr?.stop(); }, 500);
});
$('#recStop').addEventListener('click', () => REC.mr?.stop());
$('#recCancel').addEventListener('click', () => { REC.cancel = true; REC.mr?.stop(); Snd.play('tap'); });

/* ---------- FOTO DEL GIORNO ---------- */
function photoRow(k) { const d = dayInfo(k); return `<div class="dbrow"><span class="dbl">Foto</span>${d.photo ? `<img class="dphoto" src="${d.photo}" alt="Foto del giorno"><div class="dpb"><button class="pill" data-photo="set">Cambia</button><button class="pill" data-photo="del">Togli</button></div>` : '<button class="pill" data-photo="set">+ Foto del giorno</button>'}</div>`; }
$('#dayBar').addEventListener('click', async e => {
  const b = e.target.closest('[data-photo]'); if (!b) return; const k = note(ui.noteId)?.day; if (!k) return;
  if (b.dataset.photo === 'set') { $('#photoIn').click(); return; }
  if (await dialog({ title: 'Togliere la foto del giorno?', ok: 'Togli', danger: true }) !== '__ok') return;
  const d = dayInfo(k, true); delete d.photo; delete d.thumb; save(); Snd.play('del'); $('#dayBar').innerHTML = dayBarHTML(k); renderList();
});
$('#photoIn').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; const k = note(ui.noteId)?.day; if (!f || !k) return;
  try { const d = dayInfo(k, true); d.photo = await resizeImage(f, 1600, 0.82); d.thumb = await resizeImage(f, 120, 0.7); save(); Snd.play('done'); $('#dayBar').innerHTML = dayBarHTML(k); $('#dayBar .dphoto')?.classList.add('pop'); renderList(); }
  catch (x) { Snd.play('err'); toast(x.message); }
});

/* ---------- AI SU TUTTO IL DIARIO ---------- */
ICX.spark = '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
let DSRC = [];
const STOP = new Set('della delle dello degli nella nelle nello negli sono anche come cosa questo questa quello quella perché però quando dove molto tutto tutti tutte ancora sempre oggi ieri domani alla alle allo agli dalla dalle sulla sulle stato stata essere avere fatto fare dopo prima mentre senza oppure siamo hanno aveva erano ogni altro altra altri altre cosi così solo più meno fino verso tra fra sui sul nel nei per con che non una uno gli del dei dal dai sua suo suoi sue mio mia miei mie tuo tua'.split(' '));
function diaryContext() {
  DSRC = []; let out = '';
  const add = (src, head, body) => { DSRC.push(src); out += `\n\n[${DSRC.length}] ${head}\n${body}`; };
  S.notes.filter(n => n.day && !n.secret).sort((a, b) => a.day.localeCompare(b.day)).forEach(n => { const d = dayInfo(n.day); add({ id: n.id, label: kdate(n.day).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) }, `Diario ${dayTitle(n.day)}${d.mood ? ' · umore: ' + MOODS[d.mood - 1].l : ''}${d.habits ? ' · abitudini fatte: ' + (S.habits || []).filter(h => d.habits[h.id]).map(h => h.name).join(', ') : ''}`, blocks(n.html).join('\n')); });
  S.notes.filter(n => !n.day && !n.secret).sort((a, b) => b.updated - a.updated).slice(0, 150).forEach(n => add({ id: n.id, label: (n.title || 'Nota').slice(0, 24) }, `Nota «${n.title || 'Senza titolo'}»${(n.tags || []).length ? ' · tag: ' + n.tags.join(', ') : ''} · modificata ${new Date(n.updated).toLocaleDateString('it-IT')}`, blocks(n.html).join('\n')));
  S.contacts.forEach(c => add({ cid: c.id, label: cName(c).slice(0, 24) }, `Contatto ${cName(c)}${c.stage && (c.first || c.last) ? ' (nome d’arte ' + c.stage + ')' : ''}${c.birthday ? ' · compleanno ' + c.birthday : ''} · citato in ${S.notes.filter(n => (n.html || '').includes(`data-lc="${c.id}"`)).length} note`, strip(c.html)));
  const ins = moodInsights(lastDays(120)).map(x => `Con ${x.h.name}: umore medio ${x.a.toFixed(1)}, senza: ${x.b.toFixed(1)}`).join('; ');
  return { text: out.slice(0, 900000), stats: ins };
}
function md2(t) { return md(t).replace(/<button class="cite" data-ch="(\d+)" data-q="([^"]*)">Cap\. \d+ ›<\/button>/g, (m, n, q) => `<button class="cite cite2" data-src="${n}" data-q="${q}">${esc(DSRC[n - 1]?.label || 'fonte')} ›</button>`); }
async function geminiDiary(hist) {
  const p = prefs(); if (!p.aiModel) { p.aiModel = (await aiModels(p.aiKey))[0]; save(); }
  const ctx = diaryContext();
  const sys = `Sei l'assistente personale dell'app Niktion. Rispondi in italiano, con calore ma in modo conciso, basandoti SOLO sui contenuti qui sotto (diario, note, contatti). Oggi è ${dayTitle(dkey())}.
Quando ti riferisci a un contenuto aggiungi [[N|frase]] dove N è il numero tra parentesi quadre della fonte e "frase" sono da 3 a 10 parole copiate esattamente da quella fonte (per i contatti puoi usare solo [[N]]).
Per settimana e mese considera le date del diario. Non inventare. Per elenchi usa righe che iniziano con "- ". Puoi usare **grassetto**.
Legami tra umore e abitudini calcolati dall'app: ${ctx.stats || 'non ancora abbastanza dati'}.
\nCONTENUTI:${ctx.text || '\n(ancora vuoto)'}`;
  const r = await fetch(`${AI_URL}/${encodeURIComponent(p.aiModel)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': p.aiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: hist.map(m => ({ role: m.me ? 'user' : 'model', parts: [{ text: m.t }] })), generationConfig: { temperature: 0.4 } }) });
  if (!r.ok) throw new Error(aiErr(r.status, (await r.json().catch(() => ({})))?.error?.message));
  const j = await r.json(); return (j.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('').trim() || 'Non ho ricevuto una risposta.';
}
function localDiary(q) {
  diaryContext(); const ql = q.toLowerCase(), idx = id => DSRC.findIndex(s => s.id === id) + 1;
  const first = n => (blocks(n.html).join(' ').match(/[^.!?…]+[.!?…]?/) || [''])[0].trim().slice(0, 140);
  const ref = n => { const i = idx(n.id), f = first(n); return i ? ` [[${i}|${f.split(/\s+/).slice(0, 6).join(' ')}]]` : ''; };
  if (/umore|abitudin|legam/.test(ql)) { const ins = moodInsights(lastDays(120)); return ins.length ? '**Cosa emerge dai tuoi dati:**\n' + ins.map(x => `- Nei giorni con **${x.h.name}** l’umore medio è ${x.a.toFixed(1).replace('.', ',')}, contro ${x.b.toFixed(1).replace('.', ',')} senza.`).join('\n') : 'Servono almeno qualche giorno con umore e abitudini segnati (3 con e 3 senza ogni abitudine) per vedere dei legami.'; }
  const cm = S.contacts.find(c => ql.includes(cName(c).toLowerCase()) || (c.stage && ql.includes(c.stage.toLowerCase())) || (c.first && ql.includes(c.first.toLowerCase())));
  if (cm) { const ns = S.notes.filter(n => !n.secret && (n.html || '').includes(`data-lc="${cm.id}"`)); return `**${cName(cm)}**${cm.stage && (cm.first || cm.last) ? ` (${cm.stage})` : ''}\n${[cm.email && '- Email: ' + cm.email, cm.phone && '- Telefono: ' + cm.phone, cm.birthday && '- Compleanno: ' + kdate(cm.birthday).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }), strip(cm.html) && '- Appunti: ' + strip(cm.html).slice(0, 200)].filter(Boolean).join('\n')}\n${ns.length ? `\n**Citato in ${ns.length} note:**\n` + ns.slice(0, 8).map(n => `- ${n.title || 'Senza titolo'}: ${first(n)}${ref(n)}`).join('\n') : '\nNon è ancora citato in nessuna nota.'}`; }
  const N = /mese/.test(ql) ? 30 : /settiman|ultimi giorni/.test(ql) ? 7 : 0;
  if (N || /riassun|riepilog|com.è andat/.test(ql)) { const ds = lastDays(N || 7), notes = S.notes.filter(n => n.day && ds.includes(n.day) && !n.secret).sort((a, b) => a.day.localeCompare(b.day));
    const moods = ds.map(k => dayInfo(k).mood).filter(Boolean), avg = moods.length ? moods.reduce((a, b) => a + b) / moods.length : null;
    const hab = (S.habits || []).map(h => `${h.name} ${ds.filter(k => dayInfo(k).habits?.[h.id]).length}/${ds.length}`).join(', ');
    const words = {}; notes.forEach(n => (strip(n.html).toLowerCase().match(/[\p{L}]{4,}/gu) || []).forEach(w => { if (!STOP.has(w)) words[w] = (words[w] || 0) + 1; }));
    const top = Object.entries(words).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
    return `**${N === 30 ? 'Il tuo mese' : 'La tua settimana'}**\n- Pagine scritte: ${notes.length} su ${ds.length} giorni\n- Umore medio: ${avg ? avg.toFixed(1).replace('.', ',') + ' (' + MOODS[Math.round(avg) - 1].l + ')' : 'non segnato'}\n- Abitudini: ${hab || 'nessuna'}${top.length ? '\n- Parole che tornano: ' + top.join(', ') : ''}${notes.length ? '\n\n**Giorno per giorno:**\n' + notes.map(n => `- ${kdate(n.day).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' })}: ${first(n) || '(senza testo)'}${ref(n)}`).join('\n') : ''}`; }
  const qw = (ql.match(/[\p{L}\d]{4,}/gu) || []).filter(w => !STOP.has(w)); const hits = [];
  S.notes.filter(n => !n.secret).forEach(n => blocks(n.html).forEach(b => { const sc = qw.filter(w => b.toLowerCase().includes(w)).length; if (sc) hits.push({ n, b, sc }); }));
  hits.sort((a, b) => b.sc - a.sc);
  return hits.length ? '**Ho trovato:**\n' + hits.slice(0, 6).map(h => `- ${h.n.title || 'Senza titolo'}: ${h.b.slice(0, 160)} [[${idx(h.n.id)}|${h.b.split(/\s+/).slice(0, 6).join(' ')}]]`).join('\n') : 'Non ho trovato niente con queste parole nel diario e nelle note.';
}
PANES.ask = {
  title: () => 'Chiedi al diario', direct: true, hideNew: true,
  list: () => '<p class="hint left">Fai domande su diario, note e contatti: riassunti della settimana, legami tra umore e abitudini, sintesi su una persona. Le note segrete non vengono mai lette.</p>',
  main(el) {
    const p = prefs(), chat = AI.chats.__diary ||= []; diaryContext();
    $('#paneTools').innerHTML = chat.length ? '<button class="pill" data-dask="clear">Nuova chat</button>' : '';
    el.innerHTML = `<div class="mhead"><div><small>Assistente</small><h2>Chiedi al diario</h2></div></div>
      <div class="aistat ${p.aiKey ? 'on' : ''}">${p.aiKey ? `<span class="dot"></span>Gemini · ${esc(p.aiModel || 'automatico')}` : `<span>Modalità base senza AI: riepiloghi, statistiche e ricerca calcolati sul dispositivo. Collega Gemini per risposte scritte, è gratis.</span><button class="pill solid" data-ai2="key">Collega</button>`}</div>
      <div class="ailog" id="aiLog">${chat.length ? chat.map(m => `<div class="msg ${m.me ? 'me' : 'bot'}${m.err ? ' err' : ''}">${m.me ? esc(m.t) : md2(m.t)}${m.local ? '<small>Risposta senza AI</small>' : ''}</div>`).join('') :
        `<div class="aiempty"><p>Cosa vuoi sapere?</p><div class="chips2">${['Riassumi la mia settimana', 'Com’è andato il mese?', 'Che legame c’è tra umore e abitudini?', 'Cosa so di…'].map(c => `<button class="pill" data-dask="${c}">${c}</button>`).join('')}</div></div>`}
        ${AI.busy ? '<div class="msg bot typing"><span></span><span></span><span></span></div>' : ''}</div>
      <form class="aiform" id="dForm"><textarea id="dQ" rows="1" placeholder="Scrivi una domanda…" aria-label="Domanda per il diario"></textarea><button class="round" aria-label="Invia" ${AI.busy ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></form>
      <p class="mnote">${p.aiKey ? 'Le note segrete non vengono mai inviate. Con il piano gratuito Google può usare i testi inviati per migliorare i suoi servizi.' : 'Tutto resta sul dispositivo.'}</p>`;
    const log = $('#aiLog'); log.scrollTop = log.scrollHeight;
  },
};
async function askDiary(q) {
  if (!q.trim() || AI.busy) return; const chat = AI.chats.__diary ||= []; chat.push({ me: true, t: q.trim() }); AI.busy = true; Snd.play('tap'); renderMain();
  try { if (prefs().aiKey) chat.push({ t: await geminiDiary(chat.filter(m => !m.err && !m.local)) }); else { await new Promise(r => setTimeout(r, 400)); chat.push({ t: localDiary(q), local: true }); } Snd.play('link'); }
  catch (e) { chat.push({ t: e.message || 'Errore di rete.', err: true }); Snd.play('err'); }
  AI.busy = false; if (ui.sel.type === 'ask') renderMain();
}
$('#paneBody').addEventListener('submit', e => { if (e.target.id !== 'dForm') return; e.preventDefault(); const q = $('#dQ').value; $('#dQ').value = ''; askDiary(q); });
$('#paneBody').addEventListener('keydown', e => { if (e.target.id === 'dQ' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#dForm').requestSubmit(); } });
$('#paneBody').addEventListener('click', async e => {
  if (ui.sel.type !== 'ask') return;
  if (e.target.closest('[data-ai2=key]')) { openSettings(); setTimeout(() => { $('#aiKey').scrollIntoView({ block: 'center' }); $('#aiKey').focus(); }, 250); return; }
  const b = e.target.closest('[data-dask]'); if (!b) return; const t = b.dataset.dask;
  if (t === 'clear') { AI.chats.__diary = []; Snd.play('tap'); renderMain(); return; }
  if (t.endsWith('…')) { const c = await sheet('Di chi vuoi una sintesi?', sortC().map(c => ({ id: c.id, label: cName(c) }))); if (c) askDiary('Fammi una sintesi su ' + cName(contact(c))); return; }
  askDiary(t);
});
document.addEventListener('click', e => {
  const c = e.target.closest('.cite2'); if (!c) return; e.stopImmediatePropagation(); const s = DSRC[+c.dataset.src - 1]; if (!s) return;
  if (s.cid) { openContact(s.cid); return; }
  ui.sel = { type: note(s.id)?.day ? 'journal' : 'all', id: null }; openNote(s.id); Snd.play('link');
  if (c.dataset.q) setTimeout(() => { const m = highlight(ed, c.dataset.q); if (m && m.tagName === 'MARK') { m.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => { m.replaceWith(...m.childNodes); }, 3000); } }, 120);
}, true);
$('#qaAsk').addEventListener('click', () => { const c = cur(); if (!isC(c)) return; ui.sel = { type: 'ask', id: null }; ui.noteId = null; render(); go('main'); askDiary('Fammi una sintesi su ' + cName(c)); });

/* ---------- FACE ID / TOUCH ID (passkey con estensione PRF) ----------
   La chiave delle note segrete viene avvolta con un segreto che solo la passkey del dispositivo
   può ricreare. La password resta sempre valida come riserva. */
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
Object.assign(Vault, {
  async rawKey(pw) { const v = S.vault, base = await crypto.subtle.importKey('raw', TE.encode(pw), 'PBKDF2', false, ['deriveBits']); return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: fromB64(v.salt), iterations: v.iter, hash: 'SHA-256' }, base, 256)); },
  async useKey(key) {
    try { if ((await this.unseal(S.vault.check, key)).ok !== 'niktion') return false; } catch (e) { return false; }
    this.key = key; this.plain.clear();
    for (const n of S.notes.filter(n => n.secret && n.enc)) { try { this.plain.set(n.id, { ...(await this.unseal(n.enc)), id: n.id, _secret: true }); } catch (e) {} }
    this.poke(); return true;
  },
});
const pkOk = () => !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
async function prfGet(pk) {
  const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: fromB64(pk.id) }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: fromB64(pk.salt) } } } } });
  const out = a.getClientExtensionResults().prf?.results?.first; if (!out) throw new Error('prf');
  return crypto.subtle.importKey('raw', out, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function enablePk() {
  if (!pkOk()) { await dialog({ title: 'Non disponibile qui', text: 'Lo sblocco con Face ID o Touch ID funziona nell’app installata (Safari su iPhone o Mac aggiornati).', ok: 'Ok', noCancel: true }); return; }
  const pw = await dialog({ title: 'Conferma la password', text: 'Serve una volta per collegare Face ID o Touch ID alle note segrete.', input: '', password: true, ph: 'Password delle note segrete', ok: 'Avanti' }); if (!pw) return;
  toast('Verifico…'); const raw = await Vault.rawKey(pw), key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  try { if ((await Vault.unseal(S.vault.check, key)).ok !== 'niktion') throw 0; } catch (e) { Snd.play('err'); toast('Password errata'); return; }
  try {
    const salt = rnd(32), cred = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Niktion' }, user: { id: rnd(16), name: 'Note segrete', displayName: 'Niktion · note segrete' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' }, timeout: 60000, extensions: { prf: { eval: { first: salt } } } } });
    const ext = cred.getClientExtensionResults(); if (ext.prf && ext.prf.enabled === false) throw new Error('prf');
    const pk = { id: toB64(cred.rawId), salt: toB64(salt) };
    let out = ext.prf?.results?.first, wk = out ? await crypto.subtle.importKey('raw', out, 'AES-GCM', false, ['encrypt', 'decrypt']) : await prfGet(pk);
    const iv = rnd(12); pk.iv = toB64(iv); pk.ct = toB64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wk, raw));
    S.vault.pk = pk; save(); await Vault.useKey(key); Snd.play('done'); toast('Face ID / Touch ID attivo per le note segrete'); applyPrefs(); render();
  } catch (e) { Snd.play('err'); await dialog({ title: 'Attivazione non riuscita', text: e.name === 'NotAllowedError' ? 'Operazione annullata o non consentita.' : 'Questo dispositivo o browser non supporta lo sblocco con passkey per le web app. Continua a usare la password: funziona sempre.', ok: 'Ok', noCancel: true }); }
}
async function unlockPk() {
  const pk = S.vault?.pk; if (!pk || !pkOk()) return false;
  try { const wk = await prfGet(pk), raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(pk.iv) }, wk, fromB64(pk.ct));
    const ok = await Vault.useKey(await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])); if (ok) { Snd.play('link'); lastMain = ''; render(); } return ok;
  } catch (e) { if (e.name !== 'NotAllowedError') toast('Face ID non riuscito: usa la password'); return false; }
}
$('#lkPk').addEventListener('click', unlockPk);
$('#secPk').addEventListener('click', async () => {
  closeSettings();
  if (S.vault?.pk) { if (await dialog({ title: 'Disattivare Face ID / Touch ID?', text: 'Le note segrete si apriranno solo con la password.', ok: 'Disattiva', danger: true }) !== '__ok') return; delete S.vault.pk; save(); Snd.play('tap'); toast('Sblocco biometrico disattivato'); return; }
  enablePk();
});

/* ---------- ESPORTAZIONE PDF E MARKDOWN ---------- */
function htmlToMd(html) {
  const d = document.createElement('div'); d.innerHTML = html || '';
  const inl = n => [...n.childNodes].map(c => { if (c.nodeType === 3) return c.data.replace(/\s+/g, ' '); if (c.nodeType !== 1) return ''; const t = c.tagName, x = inl(c);
    if (/^(B|STRONG)$/.test(t)) return x.trim() ? `**${x.trim()}**` : ''; if (/^(I|EM)$/.test(t)) return x.trim() ? `*${x.trim()}*` : ''; if (t === 'BR') return '  \n'; if (t === 'IMG') return '[immagine]'; if (t === 'CODE') return '`' + x + '`'; return x; }).join('');
  const blk = (n, pre = '') => [...n.childNodes].map(c => {
    if (c.nodeType === 3) return c.data.trim() ? pre + c.data.trim() + '\n\n' : ''; if (c.nodeType !== 1) return ''; const t = c.tagName;
    if (t === 'H1') return `## ${inl(c).trim()}\n\n`; if (t === 'H2') return `### ${inl(c).trim()}\n\n`; if (t === 'H3') return `#### ${inl(c).trim()}\n\n`;
    if (t === 'P' || t === 'DIV') return inl(c).trim() ? pre + inl(c).trim() + '\n\n' : '';
    if (t === 'UL' || t === 'OL') return [...c.children].map((li, i) => pre + (c.classList.contains('todo') ? `- [${li.classList.contains('done') ? 'x' : ' '}] ` : t === 'OL' ? `${i + 1}. ` : '- ') + inl(li).trim()).join('\n') + '\n\n';
    if (t === 'BLOCKQUOTE' || t === 'ASIDE') return blk(c, pre + '> ').replace(/\n\n$/, '\n') + '\n';
    if (t === 'PRE') return '```\n' + c.textContent.replace(/\n$/, '') + '\n```\n\n';
    if (t === 'HR') return '---\n\n';
    if (t === 'DETAILS') return `**${inl(c.querySelector('summary') || c).trim()}**\n\n` + blk(Object.assign(c.cloneNode(true), {}).querySelector ? (() => { const k = c.cloneNode(true); k.querySelector('summary')?.remove(); return k; })() : c);
    if (t === 'TABLE') { const rows = [...c.querySelectorAll('tr')].map(r => [...r.children].map(x => inl(x).trim().replace(/\|/g, '\\|') || ' ')); if (!rows.length) return ''; return [`| ${rows[0].join(' | ')} |`, `|${rows[0].map(() => ' --- ').join('|')}|`, ...rows.slice(1).map(r => `| ${r.join(' | ')} |`)].join('\n') + '\n\n'; }
    if (t === 'FIGURE') return c.querySelector('audio') ? `[memo vocale: ${c.textContent.trim()}]\n\n` : '[immagine]\n\n';
    if (t === 'IMG') return '[immagine]\n\n';
    return blk(c, pre);
  }).join('');
  return blk(d).replace(/\n{3,}/g, '\n\n').trim();
}
const fname = t => (t || 'Niktion').replace(/[^\p{L}\d \-_.]/gu, '').trim().slice(0, 60) || 'Niktion';
function printDoc(title, body) {
  const pa = $('#printArea'); pa.innerHTML = `<h1 class="ptit">${esc(title)}</h1>${body}<p class="pfoot">Esportato da Niktion · ${new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}</p>`;
  document.body.classList.add('printing'); const end = () => { document.body.classList.remove('printing'); pa.innerHTML = ''; removeEventListener('afterprint', end); };
  addEventListener('afterprint', end);
  try { window.print(); } catch (e) { end(); toast('La stampa non è disponibile qui: funziona nell’app installata'); }
  setTimeout(() => { if (document.body.classList.contains('printing') && !matchMedia('print').matches) end(); }, 60000);
}
const noteBody = n => { const v = view(n); return v ? v : null; };
async function exportNote(n, how) {
  const v = noteBody(n); if (!v) { toast('Sblocca la nota per esportarla'); return; }
  if (n.secret && await dialog({ title: 'Esportare una nota segreta?', text: 'Il file esportato non sarà cifrato.', ok: 'Esporta' }) !== '__ok') return;
  if (how === 'md') { await saveFile(fname(v.title) + '.md', `# ${v.title || 'Senza titolo'}\n\n${htmlToMd(v.html)}\n`, 'text/markdown'); Snd.play('done'); }
  else printDoc(v.title || 'Senza titolo', `<div class="cbody">${v.html}</div>`);
}
async function exportBook(b, how) {
  const ch = chapterViews(b);
  if (how === 'md') { await saveFile(fname(b.title) + '.md', `# ${b.title}\n\n` + ch.map(x => `## Capitolo ${x.k + 1}: ${x.v ? x.v.title || 'Senza titolo' : 'Capitolo segreto'}\n\n${x.v ? htmlToMd(x.v.html) : '_(contenuto cifrato)_'}`).join('\n\n') + '\n', 'text/markdown'); Snd.play('done'); return; }
  printDoc(b.title, `<nav class="ptoc"><h2>Indice</h2><ol>${ch.map(x => `<li>${esc(x.v ? x.v.title || 'Senza titolo' : 'Capitolo segreto')}</li>`).join('')}</ol></nav>` + ch.map(x => `<section class="pch"><p class="plbl">Capitolo ${x.k + 1}</p><h2>${esc(x.v ? x.v.title || 'Senza titolo' : 'Capitolo segreto')}</h2><div class="cbody">${x.v ? x.v.html : '<p><i>Contenuto cifrato.</i></p>'}</div></section>`).join(''));
}
async function exportDiary() {
  const range = await sheet('Esporta il diario', [{ id: '30', label: 'Ultimi 30 giorni' }, { id: '365', label: 'Ultimo anno' }, { id: 'all', label: 'Tutto il diario' }]); if (!range) return;
  const how = await sheet('Formato', [{ id: 'pdf', label: 'PDF (stampa o salva)' }, { id: 'md', label: 'Markdown (.md)' }]); if (!how) return;
  const from = range === 'all' ? '0' : lastDays(+range)[0];
  const ds = S.notes.filter(n => n.day && n.day >= from).sort((a, b) => a.day.localeCompare(b.day));
  if (!ds.length) { toast('Nessuna pagina in questo periodo'); return; }
  const meta = n => { const d = dayInfo(n.day), h = (S.habits || []).filter(x => d.habits?.[x.id]).map(x => x.name); return [d.mood && 'Umore: ' + MOODS[d.mood - 1].l, h.length && 'Abitudini: ' + h.join(', ')].filter(Boolean).join(' · '); };
  if (how === 'md') { await saveFile(`Diario Niktion ${dkey()}.md`, '# Diario\n\n' + ds.map(n => { const v = view(n); return `## ${dayTitle(n.day)}\n\n${meta(n) ? '_' + meta(n) + '_\n\n' : ''}${v ? htmlToMd(v.html) : '_(pagina cifrata)_'}`; }).join('\n\n') + '\n', 'text/markdown'); Snd.play('done'); return; }
  printDoc('Diario', ds.map(n => { const v = view(n), d = dayInfo(n.day); return `<section class="pch"><h2>${dayTitle(n.day)}</h2>${meta(n) ? `<p class="plbl">${esc(meta(n))}</p>` : ''}${d.photo ? `<p><img src="${d.photo}" alt=""></p>` : ''}<div class="cbody">${v ? v.html : '<p><i>Pagina cifrata.</i></p>'}</div></section>`; }).join(''));
}
MORE.push(n => ({ sep: 1 }), n => ({ id: 'exp', label: 'Esporta…', sub: 'PDF o Markdown' }));
MORE_ACT.exp = async n => { const how = await sheet('Esporta la nota', [{ id: 'pdf', label: 'PDF (stampa o salva)' }, { id: 'md', label: 'Markdown (.md)' }]); if (how) exportNote(n, how); };
$('#items').addEventListener('click', e => { if (e.target.closest('[data-exp=diary]')) exportDiary(); });

/* ---------- SISTEMA DI MOVIMENTO ---------- */
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('rm');
function withVT(fn, origin) {
  if (!document.startViewTransition || reduced()) return fn();
  const r = origin?.getBoundingClientRect?.(), de = document.documentElement;
  de.style.setProperty('--vtx', r ? r.left + r.width / 2 + 'px' : '50%'); de.style.setProperty('--vty', r ? r.top + r.height / 2 + 'px' : '50%');
  if (withVT.busy) return fn();
  withVT.busy = true; de.classList.add('vt-theme'); let ran = false; const once = () => { if (!ran) { ran = true; fn(); } };
  let t; try { t = document.startViewTransition(once); } catch (e) { withVT.busy = false; de.classList.remove('vt-theme'); return once(); }
  const end = () => { withVT.busy = false; de.classList.remove('vt-theme'); };
  t.finished.then(end, end); setTimeout(() => { once(); end(); }, 900);
}

/* ---------- PREFERENZE AUDIO ---------- */
const SND_CATS = [['ui', 'Interfaccia', 'open'], ['create', 'Creazione', 'create'], ['done', 'Completamento', 'done'], ['alert', 'Avvisi ed errori', 'remind'], ['magic', 'Magie', 'magic']];
function fillSoundPrefs() {
  const p = prefs(); if (!$('#sndVol')) return;
  $('#sndVol').value = p.sndVol ?? .8; document.querySelectorAll('[data-sprof]').forEach(b => b.setAttribute('aria-checked', b.dataset.sprof === (p.sndProf || 'legno')));
  $('#sndCats').innerHTML = SND_CATS.map(([k, l, n]) => `<div class="srow"><span>${l}</span><input type="range" min="0" max="1" step="0.1" data-scat="${k}" value="${(p.sndCat || {})[k] ?? 1}" aria-label="Volume ${l}"><button class="prev" data-sprev="${n}" aria-label="Ascolta ${l}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button></div>`).join('');
}
$('#set').addEventListener('input', e => {
  const p = prefs();
  if (e.target.id === 'sndVol') { p.sndVol = +e.target.value; applyPrefs(); save(); }
  if (e.target.dataset.scat) { (p.sndCat ||= {})[e.target.dataset.scat] = +e.target.value; Snd.cat[e.target.dataset.scat] = +e.target.value; save(); }
});
$('#set').addEventListener('click', e => {
  const pr = e.target.closest('[data-sprof]'); if (pr) { prefs().sndProf = pr.dataset.sprof; applyPrefs(); save(); Snd.last = {}; ['tap', 'create', 'done'].forEach((n, i) => setTimeout(() => Snd.play(n, true), i * 260)); }
  const pv = e.target.closest('[data-sprev]'); if (pv) Snd.play(pv.dataset.sprev, true);
});

/* ---------- PALETTE COMANDI (⌘K) ---------- */
const CMDS = [
  { id: 'note', l: 'Nuova nota', k: 'crea scrivi', run: () => { ui.sel = { type: 'all' }; render(); $('#newNote').click(); } },
  { id: 'today', l: 'Pagina di oggi', k: 'diario giorno', run: () => openDay(dkey()) },
  { id: 'secret', l: 'Nuova nota segreta', k: 'cifrata privata', run: () => newSecret() },
  { id: 'book', l: 'Nuovo libro', k: 'capitoli', run: () => newBook() },
  { id: 'contact', l: 'Nuovo contatto', k: 'persona rubrica', run: () => { ui.sel = { type: 'contacts' }; render(); $('#newNote').click(); } },
  { id: 'db', l: 'Nuovo database', k: 'tabella progetto kanban', run: () => addDb() },
  { id: 'rem', l: 'Nuovo promemoria', k: 'ricorda avviso', run: () => newReminder() },
  { id: 'memo', l: 'Registra un memo vocale', k: 'audio voce microfono', run: () => { openDay(dkey()); setTimeout(() => $('#tbMic').click(), 300); } },
  { id: 'journal', l: 'Apri il diario', k: 'calendario', run: () => navTo('journal') },
  { id: 'stats', l: 'Umore e abitudini', k: 'statistiche grafici', run: () => navTo('stats') },
  { id: 'ask', l: 'Chiedi al diario', k: 'ai assistente', run: () => navTo('ask') },
  { id: 'remlist', l: 'Promemoria', k: 'scadenze compleanni', run: () => navTo('reminders') },
  { id: 'set', l: 'Impostazioni', k: 'preferenze suoni backup', run: () => openSettings() },
  { id: 'light', l: 'Modalità giorno', k: 'tema chiaro', run: () => setTheme('light') },
  { id: 'dark', l: 'Modalità notte', k: 'tema scuro', run: () => setTheme('dark') },
  { id: 'auto', l: 'Aspetto automatico', k: 'tema sistema', run: () => setTheme('auto') },
  { id: 'backup', l: 'Esporta backup', k: 'salva copia', run: () => $('#bkExport').click() },
  { id: 'lock', l: 'Blocca le note segrete', k: 'chiudi', run: () => Vault.lock() },
];
function navTo(type, id = null) { ui.sel = { type, id }; ui.noteId = null; ui.q = ''; $('#q').value = ''; render(); go(PANES[type]?.direct && window.innerWidth <= 760 ? 'main' : 'list'); }
function setTheme(t) { prefs().theme = t; applyPrefs(); save(); Snd.play('mode'); }
let CK = { items: [], i: 0 };
function ckSearch(q) {
  const ql = q.trim().toLowerCase(), out = [];
  const cmd = CMDS.filter(c => !ql || (c.l + ' ' + c.k).toLowerCase().includes(ql)).slice(0, ql ? 6 : 8).map(c => ({ g: 'Azioni', l: c.l, run: c.run, ic: SV.plus }));
  out.push(...cmd);
  if (ql) {
    S.notes.filter(n => !n.secret && !n.archived && ((n.title || '') + ' ' + (n.tags || []).join(' ') + ' ' + strip(n.html)).toLowerCase().includes(ql)).slice(0, 8)
      .forEach(n => out.push({ g: n.day ? 'Diario' : 'Note', l: n.title || 'Senza titolo', sub: (() => { const t = strip(n.html), i = t.toLowerCase().indexOf(ql); return i < 0 ? t.slice(0, 70) : (i > 20 ? '…' : '') + t.slice(Math.max(0, i - 20), i + 60); })(), run: () => { ui.sel = { type: n.day ? 'journal' : 'all' }; openNote(n.id); }, ic: SV.doc }));
    S.contacts.filter(c => [cName(c), c.stage, c.email].join(' ').toLowerCase().includes(ql)).slice(0, 5).forEach(c => out.push({ g: 'Persone', l: cName(c), sub: c.email || c.phone || '', run: () => openContact(c.id), ic: IC.person }));
    S.books.filter(b => b.title.toLowerCase().includes(ql)).slice(0, 4).forEach(b => out.push({ g: 'Libri', l: b.title, run: () => { ui.bookTab = 'read'; navTo('book', b.id); }, ic: IC.book }));
    (S.dbs || []).forEach(d => { if (d.name.toLowerCase().includes(ql)) out.push({ g: 'Database', l: d.name, run: () => navTo('db', d.id), ic: ICX.db });
      d.rows.filter(r => Object.values(r.c).join(' ').toLowerCase().includes(ql)).slice(0, 3).forEach(r => out.push({ g: 'Database', l: rowTitle(d, r), sub: d.name, run: () => { navTo('db', d.id); setTimeout(() => openRow(d, r), 120); }, ic: ICX.db })); });
    allTags().filter(([t]) => t.includes(ql)).slice(0, 4).forEach(([t, c]) => out.push({ g: 'Tag', l: t, sub: c + ' note', run: () => navTo('tag', t), ic: ICX.tag }));
  } else {
    S.notes.filter(n => !n.secret && !n.archived).sort((a, b) => b.updated - a.updated).slice(0, 5).forEach(n => out.push({ g: 'Recenti', l: n.title || 'Senza titolo', run: () => { ui.sel = { type: n.day ? 'journal' : 'all' }; openNote(n.id); }, ic: SV.doc }));
  }
  return out;
}
function ckRender() {
  let g = ''; $('#ckList').innerHTML = CK.items.map((it, i) => `${it.g !== g ? `<p>${g = it.g}</p>` : ''}<button role="option" data-ck="${i}" class="${i === CK.i ? 'on' : ''}" aria-selected="${i === CK.i}"><span class="ckic">${it.ic || ''}</span><span><b>${esc(it.l)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span></button>`).join('') || '<p class="ckempty">Nessun risultato</p>';
  $('#ckList .on')?.scrollIntoView({ block: 'nearest' });
}
function openCmd() { const b = $('#cmdk'); b.classList.remove('closing'); b.hidden = false; $('#ckQ').value = ''; CK.items = ckSearch(''); CK.i = 0; ckRender(); setTimeout(() => $('#ckQ').focus(), 30); Snd.play('open'); }
function closeCmd() { const b = $('#cmdk'); b.classList.add('closing'); setTimeout(() => { b.hidden = true; b.classList.remove('closing'); }, 180); }
function ckRun(i) { const it = CK.items[i]; if (!it) return; closeCmd(); setTimeout(() => it.run(), 60); }
$('#ckQ').addEventListener('input', e => { CK.items = ckSearch(e.target.value); CK.i = 0; ckRender(); });
$('#ckQ').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); CK.i = (CK.i + (e.key === 'ArrowDown' ? 1 : -1) + CK.items.length) % Math.max(1, CK.items.length); ckRender(); }
  else if (e.key === 'Enter') { e.preventDefault(); ckRun(CK.i); } else if (e.key === 'Escape') closeCmd();
});
$('#ckList').addEventListener('click', e => { const b = e.target.closest('[data-ck]'); if (b) ckRun(+b.dataset.ck); });
$('#cmdk').addEventListener('click', e => { if (e.target.id === 'cmdk') closeCmd(); });
$('#openCmd').addEventListener('click', openCmd);
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#cmdk').hidden ? openCmd() : closeCmd(); } });

/* =====================================================================
   HOME — centro di controllo con widget personalizzabili
   prefs.home = { active, configs: { nome: { layout: 'grid'|'col', items: [{ id, size: 's'|'l', hidden, c }] } } }
   ===================================================================== */
ICX.home = '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/></svg>';
const WCOL = ['#4E2E1E', '#C9A35A', '#8B5A36', '#5B8DB8', '#2F8F4E', '#A63A2B'];
const PHRASES = ['Una pagina al giorno diventa un libro in un anno.', 'Scrivi prima di dimenticare: rileggerai con gratitudine.', 'Le idee piccole crescono quando le annoti.', 'Scegli una cosa sola per oggi e falla bene.', 'Ciò che scrivi resta, ciò che pensi soltanto vola via.', 'Ogni progetto grande comincia con un appunto disordinato.', 'Guarda di nuovo le cose di sempre: lì si nascondono le foto migliori.', 'Riposare fa parte del lavoro.'];
const PROMPTS = ['Cosa ti ha sorpreso oggi?', 'Descrivi un luogo in cui ti senti bene, con tre dettagli.', 'Che cosa vuoi imparare questo mese, e perché?', 'Scrivi due righe alla te di un anno fa.', 'Cosa ti ha fatto sorridere questa settimana?', 'Quale progetto ti entusiasma di più adesso?', 'Racconta una foto che hai scattato di recente.', 'Di cosa sei grata in questo momento?', 'Qual è la prossima piccola azione per il tuo obiettivo più grande?', 'Che cosa ti ha insegnato una persona incontrata di recente?'];
const dayOfYear = (d = new Date()) => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / DAY);
const seeded = (n, salt = 0) => (dayOfYear() * 31 + salt * 17 + new Date().getFullYear()) % Math.max(1, n);
const WDEF = [['quick', 'l'], ['capture', 'l'], ['today', 's'], ['agenda', 's'], ['todo', 's'], ['recent', 's'], ['pinned', 's'], ['reading', 's'], ['projects', 's'], ['idea', 's'], ['rediscover', 's'], ['prompt', 's'], ['money', 's'], ['weather', 's']];
function homeCfg() {
  const p = prefs(); p.home ||= { active: 'Personale', configs: {} };
  let c = p.home.configs[p.home.active]; if (!c) c = p.home.configs[p.home.active] = { layout: 'grid', items: WDEF.map(([id, size]) => ({ id, size, hidden: id === 'weather' || id === 'money' })) };
  WDEF.forEach(([id, size]) => { if (!c.items.some(x => x.id === id)) c.items.push({ id, size, hidden: true }); });
  return c;
}
const W = {};
const wb = (t, ic) => ({ t, ic });
W.quick = { ...wb('Accesso rapido', SV.plus), body: () => `<div class="qgrid">${[['note', 'Nota', SV.doc], ['today', 'Oggi', ICX.sun], ['book', 'Libro', IC.book], ['contact', 'Contatto', IC.person], ['project', 'Progetto', ICX.db], ['memo', 'Memo vocale', '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>'], ['photo', 'Foto del giorno', '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/></svg>'], ['rem', 'Promemoria', ICX.bell], ['search', 'Cerca', '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>']].map(([k, l, i]) => `<button class="qa2" data-hq="${k}">${i}<span>${l}</span></button>`).join('')}</div>` };
W.capture = { ...wb('Cattura un’idea', ICX.spark), body: () => `<form class="capf" data-hcap><textarea rows="2" placeholder="Scrivi un’idea al volo… Invio per salvarla" aria-label="Nuova idea"></textarea><button class="pill solid">Salva</button></form><p class="wnote">Finisce nella nota “Idee rapide”, con data e ora.</p>` };
W.today = { ...wb('Oggi', ICX.sun), body: () => { const k = dkey(), d = dayInfo(k), hb = d.habits || {};
  return `<div class="moods hm">${MOODS.map((m, i) => `<button class="mood${d.mood === i + 1 ? ' on' : ''}" data-hmood="${i + 1}" aria-label="Umore: ${m.l}">${face(i)}</button>`).join('')}</div><div class="habs">${(S.habits || []).map(h => `<button class="hab${hb[h.id] ? ' on' : ''}" data-hhab="${h.id}">${hb[h.id] ? '✓ ' : ''}${esc(h.name)}</button>`).join('')}</div><button class="wlink" data-hq="today">${S.notes.some(n => n.day === k) ? 'Continua la pagina di oggi ›' : 'Scrivi la pagina di oggi ›'}</button>`; } };
W.agenda = { ...wb('Prossimi impegni', ICX.bell), body: () => { const now = new Date(), r = rems().filter(x => !x.done).sort((a, b) => a.at.localeCompare(b.at)).slice(0, 4), bd = birthdays().filter(b => b.days <= 14).slice(0, 3);
  return (r.map(x => `<button class="wrow" data-hgo="reminders"><b class="${atDate(x.at) < now ? 'late' : ''}">${esc(x.title)}</b><small>${whenLabel(x.at)}</small></button>`).join('') + bd.map(b => `<button class="wrow" data-hcontact="${b.c.id}"><b>Compleanno di ${esc(cName(b.c))}</b><small>${b.days === 0 ? 'oggi' : b.days === 1 ? 'domani' : 'tra ' + b.days + ' giorni'}</small></button>`).join('')) || '<p class="wnote">Niente in programma. Buon lavoro!</p>'; } };
W.todo = { ...wb('Da completare', '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>'), body: () => { const it = [];
  S.notes.filter(n => !n.secret && !n.archived && (n.html || '').includes('todo')).forEach(n => { const d = document.createElement('div'); d.innerHTML = n.html; [...d.querySelectorAll('ul.todo > li')].forEach((li, i) => { if (!li.classList.contains('done') && li.textContent.trim()) it.push({ n, i, t: li.textContent.trim() }); }); });
  return it.slice(0, 7).map(x => `<div class="wtodo"><button class="rck" data-htodo="${x.n.id}|${x.i}" aria-label="Completa: ${esc(x.t)}"></button><button class="wrow" data-hnote="${x.n.id}"><b>${esc(x.t)}</b><small>${esc(x.n.title || 'Senza titolo')}</small></button></div>`).join('') || '<p class="wnote">Nessuna checklist aperta. Scrivi “/check” in una nota per crearne una.</p>'; } };
const noteRows = ns => ns.map(n => `<button class="wrow" data-hnote="${n.id}"><b>${n.pinned ? '<span class="lki pin">' + ICX.pin + '</span>' : ''}${esc(titleOf(n))}</b><small>${fmtDate(n.updated)}${n.day ? ' · diario' : ''}</small></button>`).join('');
W.recent = { ...wb('Attività recenti', SV.doc), body: () => noteRows(S.notes.filter(n => !n.archived).sort((a, b) => b.updated - a.updated).slice(0, 5)) || '<p class="wnote">Ancora nessuna nota.</p>' };
W.pinned = { ...wb('Note fissate', ICX.pin), body: () => noteRows(S.notes.filter(n => n.pinned && !n.archived).slice(0, 6)) || '<p class="wnote">Fissa una nota dal menu ⋯ per ritrovarla qui.</p>' };
W.reading = { ...wb('Libri in lettura', IC.book), body: () => S.books.slice(0, 4).map(b => { const tot = b.chapters.length, r = Object.keys(b.read || {}).filter(id => b.chapters.includes(id)).length, pc = tot ? Math.round(r / tot * 100) : 0;
  return `<button class="wrow" data-hbook="${b.id}"><b>${esc(b.title)}</b><small>${tot} capitoli${(b.magic || []).includes('progress') ? ' · ' + pc + '% letto' : ''}</small><span class="wbar"><span style="width:${pc}%"></span></span></button>`; }).join('') || '<p class="wnote">Crea un libro per raccogliere le note in capitoli.</p>' };
W.projects = { ...wb('Progetti attivi', ICX.db), body: () => { const out = [];
  (S.dbs || []).forEach(d => { const sp = statusProp(d); if (!sp) return; d.rows.forEach(r => { const v = r.c[sp.id] || ''; if (/corso|confermat|lettura|propost|da fare/i.test(v)) out.push({ d, r, v, o: (sp.opts || []).find(o => o.v === v) }); }); });
  return out.slice(0, 6).map(x => `<button class="wrow" data-hrow="${x.d.id}|${x.r.id}"><b>${esc(rowTitle(x.d, x.r))}</b><small><span class="stp" style="--c:${x.o?.c || '#8E8E93'}">${esc(x.v)}</span> ${esc(x.d.name)}</small></button>`).join('') || '<p class="wnote">Nessun progetto in corso. Crea un database Progetti dal menu Accesso rapido.</p>'; } };
const sentences = () => { const out = []; S.notes.filter(n => !n.secret && !n.archived).forEach(n => blocks(n.html).forEach(b => (b.match(/[^.!?…]{30,200}[.!?…]/g) || []).forEach(t => out.push({ n, t: t.trim() })))); return out; };
let ideaSalt = 0;
W.idea = { ...wb('Idea casuale', ICX.spark), body: () => { const ss = sentences(); if (!ss.length) return '<p class="wnote">Scrivi qualche nota: qui ritroverai frasi e collegamenti dai tuoi pensieri.</p>';
  const a = ss[seeded(ss.length, ideaSalt)], words = (a.t.toLowerCase().match(/[\p{L}]{5,}/gu) || []).filter(w => !STOP.has(w));
  const b = ss.find(x => x.n.id !== a.n.id && words.some(w => x.t.toLowerCase().includes(w)));
  const w = b && words.find(w => b.t.toLowerCase().includes(w));
  return `<blockquote class="wq">${esc(a.t)}</blockquote><button class="wlink" data-hnote="${a.n.id}">da “${esc(titleOf(a.n))}” ›</button>${b ? `<p class="wnote">Si collega a <button class="wlink inl" data-hnote="${b.n.id}">“${esc(titleOf(b.n))}”</button>: entrambe parlano di <b>${esc(w)}</b>.</p>` : ''}<button class="pill" data-hidea>Un’altra</button>`; } };
W.rediscover = { ...wb('Da riscoprire', '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg>'), body: () => { const old = S.notes.filter(n => !n.secret && !n.archived && !n.day && Date.now() - n.updated > 30 * DAY && strip(n.html)); if (!old.length) return '<p class="wnote">Tra un mese qui riaffioreranno le note che non apri da tempo.</p>';
  const n = old[seeded(old.length, 3)]; return `<button class="wrow" data-hnote="${n.id}"><b>${esc(titleOf(n))}</b><small>non la apri da ${Math.round((Date.now() - n.updated) / DAY)} giorni</small></button><p class="wq sm">${esc(strip(n.html).slice(0, 140))}…</p>`; } };
W.prompt = { ...wb('Spunto di scrittura', '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>'), body: () => { const q = PROMPTS[seeded(PROMPTS.length, 5)]; return `<p class="wq">${q}</p><button class="pill solid" data-hprompt="${esc(q)}">Scrivi nel diario</button>`; } };
W.money = { ...wb('Spese del mese', '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/></svg>'), body: () => {
  const d = (S.dbs || []).find(x => /spes/i.test(x.name) && x.props.some(p => p.type === 'number') && x.props.some(p => p.type === 'date')); if (!d) return '<p class="wnote">Crea un database “Spese” per vedere qui il totale del mese.</p><button class="pill" data-hq="spese">Crea database Spese</button>';
  const np = d.props.find(p => p.type === 'number'), dp = d.props.find(p => p.type === 'date'), sp = statusProp(d), m = dkey().slice(0, 7), rows = d.rows.filter(r => (r.c[dp.id] || '').startsWith(m)), tot = rows.reduce((a, r) => a + (+r.c[np.id] || 0), 0);
  const by = {}; if (sp) rows.forEach(r => by[r.c[sp.id] || 'Altro'] = (by[r.c[sp.id] || 'Altro'] || 0) + (+r.c[np.id] || 0)); const mx = Math.max(1, ...Object.values(by));
  return `<b class="wbig">${fmtVal(np, tot) || '0 €'}</b><small class="wnote">${rows.length} voci in ${cap(new Date().toLocaleDateString('it-IT', { month: 'long' }))}</small>${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `<div class="mrow"><span>${esc(k)}</span><span class="wbar"><span style="width:${v / mx * 100}%"></span></span><small>${fmtVal(np, v)}</small></div>`).join('')}<button class="wlink" data-hgo="db|${d.id}">Apri ${esc(d.name)} ›</button>`; } };
const WMO = c => c === 0 ? ['Sereno', 'sun'] : c <= 2 ? ['Poco nuvoloso', 'part'] : c === 3 ? ['Coperto', 'cloud'] : c <= 48 ? ['Nebbia', 'cloud'] : c <= 67 || (c >= 80 && c <= 82) ? ['Pioggia', 'rain'] : c <= 77 || c === 85 || c === 86 ? ['Neve', 'snow'] : ['Temporale', 'storm'];
const WIC = { sun: ICX.sun, part: '<svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="3"/><path d="M8 3v1M2 9h1M3.8 4.8l.7.7M7 19h10a4 4 0 000-8 5 5 0 00-9.6 1.5A3.3 3.3 0 007 19z"/></svg>', cloud: '<svg viewBox="0 0 24 24"><path d="M6 19h11a4.5 4.5 0 000-9 6 6 0 00-11.5 2A3.5 3.5 0 006 19z"/></svg>', rain: '<svg viewBox="0 0 24 24"><path d="M6 15h11a4.5 4.5 0 000-9 6 6 0 00-11.5 2A3.5 3.5 0 006 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/></svg>', snow: '<svg viewBox="0 0 24 24"><path d="M12 3v18M4 7.5l16 9M4 16.5l16-9"/></svg>', storm: '<svg viewBox="0 0 24 24"><path d="M6 14h11a4.5 4.5 0 000-9 6 6 0 00-11.5 2A3.5 3.5 0 006 14zM12 14l-2 4h4l-2 4"/></svg>' };
W.weather = { ...wb('Meteo', WIC.part), body: () => { const w = prefs().weather;
  if (!w?.on) return '<p class="wnote">Facoltativo: usa la tua posizione e il servizio gratuito Open-Meteo. Nessun dato personale viene salvato altrove.</p><button class="pill solid" data-hweather>Attiva il meteo</button>';
  if (Date.now() - (w.t || 0) > 3600e3) refreshWeather();
  if (w.temp == null) return '<p class="wnote">Carico il meteo…</p>';
  const [l, i] = WMO(w.code); return `<div class="wth"><span class="wthi">${WIC[i]}</span><b class="wbig">${Math.round(w.temp)}°</b><span>${l}${w.max != null ? `<small>max ${Math.round(w.max)}° · min ${Math.round(w.min)}°</small>` : ''}</span></div><small class="wnote">Aggiornato alle ${new Date(w.t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}${navigator.onLine ? '' : ' · offline'}</small>`; } };
let wBusy = false;
async function refreshWeather(ask) {
  const w = prefs().weather ||= {}; if (wBusy || !navigator.onLine) return; wBusy = true;
  try {
    if (ask || w.lat == null) { const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 10000, maximumAge: 3600e3 })); w.lat = +pos.coords.latitude.toFixed(2); w.lon = +pos.coords.longitude.toFixed(2); }
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto`);
    const j = await r.json(); Object.assign(w, { on: true, t: Date.now(), temp: j.current.temperature_2m, code: j.current.weather_code, max: j.daily?.temperature_2m_max?.[0], min: j.daily?.temperature_2m_min?.[0] }); save();
  } catch (e) { if (ask) toast(e.code === 1 ? 'Posizione non consentita' : 'Meteo non disponibile ora'); }
  wBusy = false; if (ui.sel.type === 'home') renderMain();
}
ui.homeEdit = false;
PANES.home = {
  title: () => 'Home', direct: true, hideNew: true, list: () => '',
  main(el) {
    const cfg = homeCfg(), now = new Date(), h = now.getHours(), p = prefs();
    const greet = greeting(h);
    const qs = sentences().filter(x => /blockquote|callout/.test(x.n.html)), quote = (() => { const q = []; S.notes.filter(n => !n.secret).forEach(n => { const d = document.createElement('div'); d.innerHTML = n.html; d.querySelectorAll('blockquote,aside.callout').forEach(b => { const t = b.textContent.trim(); if (t.length > 15 && t.length < 220) q.push(t); }); }); return q.length ? q[seeded(q.length, 7)] : PHRASES[seeded(PHRASES.length, 1)]; })();
    const streak = (() => { let n = 0; const d = new Date(); if (!S.notes.some(x => x.day === dkey(d))) d.setDate(d.getDate() - 1); while (S.notes.some(x => x.day === dkey(d))) { n++; d.setDate(d.getDate() - 1); } return n; })();
    const yl = new Date(now.getFullYear(), 11, 31).getDate() === 31 ? dayOfYear(new Date(now.getFullYear(), 11, 31)) : 365;
    $('#paneTools').innerHTML = `<button class="pill${ui.homeEdit ? ' solid' : ''}" data-hedit>${ui.homeEdit ? 'Fine' : 'Personalizza'}</button>`;
    const items = cfg.items.filter(x => !x.hidden);
    el.innerHTML = `<div class="hero"><small>${cap(now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</small><h1><span class="hg">${greet}</span>${p.name ? ', ' + esc(p.name) : ''}</h1>
        <p class="hq">${esc(heroQuote())}</p><div class="hmeta"><span>Giorno ${dayOfYear()} di ${yl}</span><span class="wbar"><span style="width:${dayOfYear() / yl * 100}%"></span></span>${streak ? `<span>${streak} ${streak === 1 ? 'giorno' : 'giorni'} di diario di fila</span>` : ''}</div></div>
      ${ui.homeEdit ? `<div class="hedit"><div class="seg2" role="radiogroup">${[['grid', 'Griglia'], ['col', 'Colonna']].map(([v, l]) => `<button data-hlayout="${v}" role="radio" aria-checked="${cfg.layout === v}">${l}</button>`).join('')}</div><button class="pill" data-hcfg>Configurazione: ${esc(p.home.active)}</button><button class="pill" data-hquote>Frasi: ${esc(folder(prefs().quoteFolder)?.name || 'predefinite')}</button><button class="pill" data-hname>${p.name ? 'Cambia nome' : 'Come ti chiami?'}</button></div>` : ''}
      <div class="wgrid ${cfg.layout}${ui.homeEdit ? ' editing' : ''}">${items.map((x, i) => { const w = W[x.id]; if (!w) return ''; return `<section class="wg s-${x.size}" data-w="${x.id}" style="--wc:${WCOL[x.c || 0]};animation-delay:${Math.min(i, 10) * 35}ms" ${ui.homeEdit ? 'draggable="true"' : ''}>
        <header><span class="wgi">${w.ic}</span><h3>${w.t}</h3>${ui.homeEdit ? `<span class="wgc"><button data-hw="up" aria-label="Sposta su">${SV.up}</button><button data-hw="down" aria-label="Sposta giù">${SV.down}</button><button data-hw="size" aria-label="Cambia dimensione">${x.size === 'l' ? '◱' : '◰'}</button><button data-hw="color" aria-label="Cambia colore"><i style="background:var(--wc)"></i></button><button data-hw="hide" aria-label="Nascondi">${SV.x}</button></span>` : ''}</header>
        <div class="wgb">${w.body()}</div></section>`; }).join('')}</div>
      ${ui.homeEdit ? `<h3 class="mlab">Widget nascosti</h3><div class="hhid">${cfg.items.filter(x => x.hidden).map(x => `<button class="pill" data-hshow="${x.id}">+ ${W[x.id].t}</button>`).join('') || '<p class="mnote">Tutti i widget sono visibili.</p>'}</div>` : ''}`;
  },
};
function cfgMove(id, d) { const it = homeCfg().items, i = it.findIndex(x => x.id === id); let j = i; do { j += d; } while (j >= 0 && j < it.length && it[j].hidden); if (j < 0 || j >= it.length) return; [it[i], it[j]] = [it[j], it[i]]; save(); Snd.play('move'); renderMain(); }
async function quickCapture(t) {
  t = t.trim(); if (!t) return; let n = S.notes.find(x => x.inbox && !x.archived);
  if (!n) { const now = Date.now(); n = { id: uid(), title: 'Idee rapide', html: '', folderId: null, files: [], tags: ['idee'], inbox: true, created: now, updated: now }; S.notes.unshift(n); }
  n.html = `<p><b>${new Date().toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b> — ${esc(t)}</p>` + n.html; n.updated = Date.now(); save(); Snd.play('save'); toast('Idea salvata'); renderNav();
}
$('#paneBody').addEventListener('submit', e => { const f = e.target.closest('[data-hcap]'); if (!f) return; e.preventDefault(); const ta = f.querySelector('textarea'); quickCapture(ta.value); ta.value = ''; });
$('#paneBody').addEventListener('keydown', e => { if (e.target.closest('[data-hcap]') && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.closest('form').requestSubmit(); } });
$('#pane').addEventListener('click', async e => {
  if (ui.sel.type !== 'home') return; const t = e.target, cfg = homeCfg(), q = s => t.closest(s);
  let b;
  if ((b = q('[data-hq]'))) ({ note: () => CMDS[0].run(), today: () => openDay(dkey()), book: () => newBook(), contact: () => CMDS[4].run(), memo: () => CMDS[7].run(), rem: () => newReminder(), search: () => openCmd(),
    photo: () => { openDay(dkey()); setTimeout(() => $('#photoIn').click(), 250); },
    project: () => { const d = (S.dbs || []).find(x => /progett/i.test(x.name)); if (d) { navTo('db', d.id); setTimeout(() => newRow(d), 150); } else addDb(); },
    spese: () => addDb() })[b.dataset.hq]?.();
  else if ((b = q('[data-hnote]'))) { const n = note(b.dataset.hnote); if (n) { ui.sel = { type: n.day ? 'journal' : 'all' }; openNote(n.id); } }
  else if ((b = q('[data-hbook]'))) { ui.bookTab = 'read'; navTo('book', b.dataset.hbook); go('main'); }
  else if ((b = q('[data-hrow]'))) { const [di, ri] = b.dataset.hrow.split('|'), d = dbOf(di); navTo('db', di); setTimeout(() => openRow(d, d.rows.find(r => r.id === ri)), 150); }
  else if ((b = q('[data-hgo]'))) { const [ty, id] = b.dataset.hgo.split('|'); navTo(ty, id || null); }
  else if ((b = q('[data-hcontact]'))) openContact(b.dataset.hcontact);
  else if ((b = q('[data-hmood]'))) { const d = dayInfo(dkey(), true), v = +b.dataset.hmood; d.mood = d.mood === v ? undefined : v; save(); Snd.play('link'); renderMain(); }
  else if ((b = q('[data-hhab]'))) { const d = dayInfo(dkey(), true); d.habits ||= {}; d.habits[b.dataset.hhab] = !d.habits[b.dataset.hhab]; if (!d.habits[b.dataset.hhab]) delete d.habits[b.dataset.hhab]; save(); Snd.play(d.habits[b.dataset.hhab] ? 'done' : 'tap'); renderMain(); }
  else if ((b = q('[data-htodo]'))) { const [id, i] = b.dataset.htodo.split('|'), n = note(id), d = document.createElement('div'); d.innerHTML = n.html; const li = d.querySelectorAll('ul.todo > li')[+i]; if (li) { li.classList.add('done'); pushVer(n, { t: Date.now(), title: n.title, html: n.html }); n.html = d.innerHTML; n.updated = Date.now(); save(); Snd.play('done'); b.classList.add('pop'); setTimeout(renderMain, 350); } }
  else if (q('[data-hidea]')) { ideaSalt++; Snd.play('magic'); renderMain(); }
  else if ((b = q('[data-hprompt]'))) { const n = dayNote(dkey(), true); n.html += `<h2>${esc(b.dataset.hprompt)}</h2><p><br></p>`; n.updated = Date.now(); save(); openDay(dkey()); }
  else if (q('[data-hweather]')) { (prefs().weather ||= {}).on = true; save(); refreshWeather(true); renderMain(); }
  else if (q('[data-hedit]')) { ui.homeEdit = !ui.homeEdit; Snd.play(ui.homeEdit ? 'open' : 'close'); renderMain(); }
  else if ((b = q('[data-hlayout]'))) { cfg.layout = b.dataset.hlayout; save(); Snd.play('tap'); renderMain(); }
  else if (q('[data-hname]')) { const n = await dialog({ title: 'Come ti chiami?', text: 'Serve solo per il saluto nella Home.', input: prefs().name || '', ph: 'Il tuo nome', ok: 'Salva' }); if (n != null) { prefs().name = n.trim(); save(); renderMain(); } }
  else if (q('[data-hcfg]')) {
    const p = prefs(), names = Object.keys(p.home.configs);
    const r = await sheet('Configurazioni della Home', [...names.map(n => ({ id: 'go:' + n, label: n, sub: n === p.home.active ? 'In uso' : '' })), { sep: 1 }, { id: 'new', label: '+ Nuova configurazione' }, ...(names.length > 1 ? [{ id: 'del', label: 'Elimina “' + p.home.active + '”', danger: 1 }] : [])]);
    if (!r) return;
    if (r.startsWith('go:')) p.home.active = r.slice(3);
    else if (r === 'new') { const n = await dialog({ title: 'Nuova configurazione', text: 'Parte da una copia di quella attuale. Es. Studio, Lavoro, Weekend.', input: '', ph: 'Nome', ok: 'Crea' }); if (!n) return; p.home.configs[n.trim()] = JSON.parse(JSON.stringify(cfg)); p.home.active = n.trim(); }
    else if (r === 'del') { delete p.home.configs[p.home.active]; p.home.active = Object.keys(p.home.configs)[0]; }
    save(); Snd.play('mode'); renderMain();
  }
  else if ((b = q('[data-hshow]'))) { cfg.items.find(x => x.id === b.dataset.hshow).hidden = false; save(); Snd.play('create'); renderMain(); }
  else if ((b = q('[data-hw]'))) { const id = b.closest('[data-w]').dataset.w, it = cfg.items.find(x => x.id === id), a = b.dataset.hw;
    if (a === 'up' || a === 'down') return cfgMove(id, a === 'up' ? -1 : 1);
    if (a === 'size') it.size = it.size === 'l' ? 's' : 'l'; if (a === 'color') it.c = ((it.c || 0) + 1) % WCOL.length; if (a === 'hide') it.hidden = true;
    save(); Snd.play(a === 'hide' ? 'close' : 'tap'); renderMain(); }
});
let hDrag = null;
$('#paneBody').addEventListener('dragstart', e => { const w = e.target.closest?.('.wgrid.editing .wg'); if (!w) return; hDrag = w.dataset.w; w.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', ''); } catch (_) {} });
$('#paneBody').addEventListener('dragover', e => { const w = e.target.closest?.('.wg'); if (!w || !hDrag) return; e.preventDefault(); document.querySelectorAll('.wg.over').forEach(x => x.classList.remove('over')); w.classList.add('over'); });
$('#paneBody').addEventListener('drop', e => { const w = e.target.closest?.('.wg'); if (!w || !hDrag) return; e.preventDefault(); const it = homeCfg().items, a = it.findIndex(x => x.id === hDrag), b = it.findIndex(x => x.id === w.dataset.w); const [m] = it.splice(a, 1); it.splice(b, 0, m); hDrag = null; save(); Snd.play('move'); renderMain(); });
$('#paneBody').addEventListener('dragend', () => { hDrag = null; document.querySelectorAll('.wg.drag,.wg.over').forEach(x => x.classList.remove('drag', 'over')); });

/* =====================================================================
   MAGIE — motore di azioni contestuali
   Ogni magia: { id, cat, n (nome), d (descrizione), ic, when(ctx), local?(ctx) → risultato, ai?(ctx) → prompt, out }
   Risultato: { html } da inserire, oppure { run } per azioni dirette. AI solo con chiave e mai sulle note segrete.
   ===================================================================== */
const MCAT = { note: 'Note', studio: 'Studio', diario: 'Diario', contatti: 'Contatti', creative: 'Creatività', smart: 'Intelligenti' };
const MI = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
const MIC = { sum: MI('<path d="M4 6h16M4 12h10M4 18h6"/>'), exp: MI('<path d="M4 6h16M4 12h16M4 18h16M18 15l3 3-3 3"/>'), pen: MI('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), chk: MI('<path d="M5 12l4 4 10-10"/>'), q: MI('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17h.01"/>'), key: MI('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>'), link: MI('<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>'), map: MI('<circle cx="12" cy="12" r="3"/><circle cx="4" cy="5" r="2"/><circle cx="20" cy="5" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="19" r="2"/><path d="M6 6l4 4M18 6l-4 4M6 18l4-4M18 18l-4-4"/>'), card: MI('<rect x="3" y="6" width="13" height="15" rx="2"/><path d="M8 3h11a2 2 0 012 2v12"/>'), cal: ICX.cal, bulb: MI('<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>'), user: IC.person, star: ICX.spark, warn: MI('<path d="M12 3l10 18H2zM12 10v5M12 18h.01"/>'), tag: ICX.tag };
const textOf = ctx => ctx.sel || blocks(ctx.html).join('\n');
const sectionsOf = html => { const d = document.createElement('div'); d.innerHTML = html || ''; const out = []; let cur = null;
  [...d.children].forEach(el => { if (/^H[12]$/.test(el.tagName)) { cur = { t: el.textContent.trim(), html: '' }; out.push(cur); } else if (cur) cur.html += el.outerHTML; });
  return out.filter(x => x.t); };
const termsOf = (t, n = 10) => { const f = {}; (t.toLowerCase().match(/[\p{L}]{5,}/gu) || []).forEach(w => { if (!STOP.has(w)) f[w] = (f[w] || 0) + 1; }); return Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]); };
const boldOf = html => { const d = document.createElement('div'); d.innerHTML = html || ''; return [...new Set([...d.querySelectorAll('b,strong')].map(b => b.textContent.trim()).filter(x => x.length > 2 && x.length < 60 && !/:$/.test(x)))]; };
const sentOf = t => (t.match(/[^.!?…\n]+[.!?…]?/g) || []).map(x => x.trim()).filter(x => x.length > 12);
function mdx(t) {
  const lines = t.replace(/\r/g, '').split('\n'); let h = '', stack = [];
  const close = to => { while (stack.length > to) h += stack.pop(); };
  const inl = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*(?!\s)(.+?)\*(?=\W|$)/g, '$1<i>$2</i>');
  lines.forEach(l => {
    const m = l.match(/^(\s*)(?:[-*•]|\d+[.)])\s+(\[( |x)\]\s+)?(.*)$/i);
    if (m) { const lvl = Math.floor(m[1].replace(/\t/g, '  ').length / 2) + 1, todo = !!m[2];
      while (stack.length < lvl) { h += todo ? '<ul class="todo">' : '<ul>'; stack.push('</ul>'); } close(lvl);
      h += `<li${todo && m[3].toLowerCase() === 'x' ? ' class="done"' : ''}>${inl(m[4])}</li>`; return; }
    close(0);
    const hd = l.match(/^(#{1,4})\s+(.*)/); if (hd) { h += `<h${hd[1].length <= 2 ? 1 : 2}>${inl(hd[2])}</h${hd[1].length <= 2 ? 1 : 2}>`; return; }
    if (/^>\s?/.test(l)) { h += `<blockquote><p>${inl(l.replace(/^>\s?/, ''))}</p></blockquote>`; return; }
    if (l.trim()) h += `<p>${inl(l)}</p>`;
  });
  close(0); return h;
}
async function aiGen(sys, user, temp = .6) {
  const p = prefs(); if (!p.aiModel) { p.aiModel = (await aiModels(p.aiKey))[0]; save(); }
  const r = await fetch(`${AI_URL}/${encodeURIComponent(p.aiModel)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': p.aiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: 'Sei una magia dell’app di appunti Niktion. Rispondi sempre in italiano, solo con il risultato richiesto, senza preamboli né conclusioni. Usa Markdown semplice: ## per i titoli, "- " per gli elenchi (rientro di 2 spazi per i sottolivelli), "- [ ] " per le cose da fare, **grassetto**. ' + sys }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: temp } }) });
  if (!r.ok) throw new Error(aiErr(r.status, (await r.json().catch(() => ({})))?.error?.message));
  const j = await r.json(); return (j.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('').trim();
}
const fmtD = d => cap(d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }));
const MAGIC = [
  /* NOTE */
  { id: 'sum', cat: 'note', n: 'Riassumi', d: 'Le idee principali in poche righe', ic: MIC.sum, ai: c => ['Riassumi il testo in 3-6 punti essenziali.', textOf(c)],
    local: c => { const ss = sentOf(textOf(c)), tf = termsOf(textOf(c), 30); const sc = ss.map((x, i) => ({ x, i, s: tf.filter(w => x.toLowerCase().includes(w)).length / Math.sqrt(x.length / 40 + 1) })); return { html: '<h2>Riassunto</h2><ul>' + sc.sort((a, b) => b.s - a.s).slice(0, 5).sort((a, b) => a.i - b.i).map(y => `<li>${esc(y.x)}</li>`).join('') + '</ul>' }; } },
  { id: 'expand', cat: 'note', n: 'Espandi un concetto', d: 'Sviluppa il testo selezionato con dettagli ed esempi', ic: MIC.exp, ai: c => ['Espandi il concetto con spiegazioni, esempi concreti e possibili sviluppi, mantenendo lo stile dell’autrice.', textOf(c)] },
  { id: 'rewrite', cat: 'note', n: 'Riscrivi', d: 'Più chiaro e scorrevole, stesso significato', ic: MIC.pen, replace: 1, ai: c => ['Riscrivi il testo in modo più chiaro e scorrevole, senza cambiarne il significato.', textOf(c)] },
  { id: 'fix', cat: 'note', n: 'Correggi', d: 'Ortografia, accenti, spazi e punteggiatura', ic: MIC.chk, replace: 1, ai: c => ['Correggi solo ortografia, grammatica e punteggiatura. Non cambiare lo stile. Restituisci solo il testo corretto.', textOf(c)],
    local: c => { const t = textOf(c).replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/([,.;:!?])(?=[\p{L}])/gu, '$1 ').replace(/\bperchè\b/g, 'perché').replace(/\bpoichè\b/g, 'poiché').replace(/\bè'/g, 'è').replace(/\bpò\b/g, 'po’').replace(/\bqual'è\b/gi, 'qual è').replace(/(^|[.!?]\s+)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
      return { html: t.split('\n').filter(Boolean).map(x => `<p>${esc(x)}</p>`).join(''), note: 'Correzione automatica di base. Con l’AI la correzione è completa.' }; } },
  { id: 'tone', cat: 'note', n: 'Cambia tono', d: 'Formale, amichevole, professionale, poetico…', ic: MIC.pen, replace: 1, opts: ['Formale', 'Amichevole', 'Professionale', 'Entusiasta', 'Poetico', 'Sintetico'], ai: (c, o) => [`Riscrivi il testo con un tono ${o.toLowerCase()}.`, textOf(c)] },
  { id: 'outline', cat: 'note', n: 'Trasforma in schema', d: 'Una struttura a punti, con sottolivelli', ic: MIC.sum, ai: c => ['Trasforma il testo in uno schema gerarchico a punti, con sottolivelli.', textOf(c)],
    local: c => { const sec = sectionsOf(c.html); return { html: sec.length ? '<ul>' + sec.map(x => `<li><b>${esc(x.t)}</b><ul>${sentOf(blocks(x.html).join(' ')).slice(0, 3).map(y => `<li>${esc(y)}</li>`).join('')}</ul></li>`).join('') + '</ul>' : '<ul>' + sentOf(textOf(c)).slice(0, 12).map(y => `<li>${esc(y)}</li>`).join('') + '</ul>' }; } },
  { id: 'check', cat: 'note', n: 'Trasforma in checklist', d: 'Ogni frase o riga diventa una cosa da fare', ic: MIC.chk, local: c => ({ html: '<ul class="todo">' + (c.sel ? c.sel.split(/\n|(?<=[.;])\s+/) : blocks(c.html)).map(x => x.trim().replace(/[.;]$/, '')).filter(Boolean).slice(0, 40).map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' }) },
  { id: 'quest', cat: 'note', n: 'Genera domande', d: 'Domande per riflettere o ripassare', ic: MIC.q, ai: c => ['Scrivi 6-8 domande utili per ripassare e approfondire il testo, dalla più semplice alla più complessa.', textOf(c)],
    local: c => { const qs = [...sectionsOf(c.html).map(x => `Che cosa sai di “${x.t}”?`), ...boldOf(c.html).map(b => `Che cosa significa “${b}”?`), ...termsOf(textOf(c), 4).map(w => `Che ruolo ha “${w}” in questo argomento?`)]; return { html: '<h2>Domande</h2><ol>' + qs.slice(0, 8).map(q => `<li>${esc(q)}</li>`).join('') + '</ol>' }; } },
  { id: 'keys', cat: 'note', n: 'Estrai concetti chiave', d: 'Le parole e i concetti più importanti', ic: MIC.key, ai: c => ['Estrai 5-10 concetti chiave, ognuno con una spiegazione di una riga.', textOf(c)],
    local: c => { const b = boldOf(c.html), t = termsOf(textOf(c), 10); return { html: '<h2>Concetti chiave</h2><ul>' + [...b, ...t.filter(x => !b.some(y => y.toLowerCase().includes(x)))].slice(0, 10).map(x => `<li><b>${esc(x)}</b></li>`).join('') + '</ul>' }; } },
  { id: 'links', cat: 'note', n: 'Collega ad altre note', d: 'Trova note simili e aggiunge i collegamenti', ic: MIC.link, local: c => { const tf = termsOf(textOf(c), 15);
      const sim = S.notes.filter(n => n.id !== c.id && !n.secret && !n.archived).map(n => { const t = (n.title + ' ' + strip(n.html)).toLowerCase(); return { n, s: tf.filter(w => t.includes(w)).length, w: tf.filter(w => t.includes(w)).slice(0, 3) }; }).filter(x => x.s >= 2).sort((a, b) => b.s - a.s).slice(0, 6);
      return sim.length ? { html: '<h2>Note collegate</h2><ul>' + sim.map(x => `<li>${lnk('n', x.n.id, '#' + titleOf(x.n))} — in comune: ${esc(x.w.join(', '))}</li>`).join('') + '</ul>' } : { msg: 'Non ho trovato note abbastanza simili, per ora.' }; } },
  { id: 'contra', cat: 'note', n: 'Trova contraddizioni', d: 'Punti incoerenti o affermazioni in conflitto', ic: MIC.warn, ai: c => ['Individua contraddizioni, incoerenze o affermazioni in conflitto nel testo. Per ognuna cita le due parti e spiega in una riga. Se non ce ne sono, dillo.', textOf(c)] },
  { id: 'mmap', cat: 'note', n: 'Mappa concettuale', d: 'Il contenuto come albero di idee collegate', ic: MIC.map, ai: c => ['Crea una mappa concettuale come elenco annidato: il primo punto è il tema centrale, poi rami e sotto-rami (massimo 3 livelli, parole brevi).', textOf(c)],
    local: c => { const sec = sectionsOf(c.html); const kids = sec.length ? sec.map(x => `<li>${esc(x.t)}<ul>${termsOf(blocks(x.html).join(' '), 3).map(w => `<li>${esc(w)}</li>`).join('')}</ul></li>`) : termsOf(textOf(c), 6).map(w => `<li>${esc(w)}</li>`);
      return { html: `<ul class="mmap"><li><b>${esc(c.title || 'Tema')}</b><ul>${kids.join('')}</ul></li></ul>` }; }, post: h => h.replace(/^<ul>/, '<ul class="mmap">') },
  { id: 'cards', cat: 'note', n: 'Trasforma in flash card', d: 'Ogni sezione diventa una carta in un nuovo libro', ic: MIC.card, local: c => ({ run: () => { const sec = sectionsOf(c.html); if (sec.length < 2) { toast('Servono almeno due titoli o sottotitoli nella nota'); return; }
      const now = Date.now(), ids = sec.map(x => { const n = { id: uid(), title: x.t, html: x.html || '<p><br></p>', folderId: null, files: [], parent: c.id, created: now, updated: now }; S.notes.unshift(n); return n.id; });
      const b = { id: uid(), title: 'Flash card · ' + (c.title || 'Nota'), chapters: ids, magic: ['flash', 'quiz', 'progress'] }; S.books.push(b); save(); Snd.play('magic'); ui.bookTab = 'flash'; navTo('book', b.id); go('main'); toast(`${ids.length} carte create`); } }) },
  /* STUDIO */
  { id: 'simple', cat: 'studio', n: 'Spiegazione semplice', d: 'Come se lo spiegassi a un amico', ic: MIC.bulb, ai: c => ['Spiega il contenuto in modo semplicissimo, con un’analogia della vita quotidiana e senza gergo.', textOf(c)] },
  { id: 'deep', cat: 'studio', n: 'Spiegazione approfondita', d: 'Dettagli, cause, conseguenze ed esempi', ic: MIC.exp, ai: c => ['Spiega il contenuto in modo approfondito: definizioni, cause, conseguenze, esempi ed errori comuni.', textOf(c)] },
  { id: 'tutor', cat: 'studio', n: 'Tutor personale', d: 'Lezione guidata con domanda finale', ic: MIC.user, ai: c => ['Agisci come un tutor paziente: spiega il contenuto in 3 passaggi progressivi e chiudi con una domanda di verifica.', textOf(c)] },
  { id: 'exam', cat: 'studio', n: 'Interrogazione simulata', d: 'Domande una alla volta, con la risposta da scoprire', ic: MIC.q, quiz: 1, ai: c => ['Prepara 6 domande da interrogazione sul testo. Formato: per ogni domanda una riga "D: domanda" e la riga successiva "R: risposta attesa breve".', textOf(c)],
    local: c => { const sec = sectionsOf(c.html); const qa = sec.length ? sec.map(x => ({ q: `Parlami di “${x.t}”.`, a: blocks(x.html).join(' ').slice(0, 400) })) : boldOf(c.html).map(b => ({ q: `Che cos’è “${b}”?`, a: (sentOf(textOf(c)).find(s => s.includes(b)) || '') })); return { qa: qa.filter(x => x.a).slice(0, 8) }; } },
  { id: 'gloss', cat: 'studio', n: 'Glossario automatico', d: 'I termini con la loro definizione', ic: MIC.tag, ai: c => ['Crea un glossario dei termini importanti: "- **termine**: definizione breve", in ordine alfabetico.', textOf(c)],
    local: c => { const t = textOf(c), b = boldOf(c.html); if (!b.length) return { msg: 'Metti in grassetto i termini importanti: il glossario li raccoglierà con la frase in cui compaiono.' };
      return { html: '<h2>Glossario</h2><ul>' + b.sort((x, y) => x.localeCompare(y, 'it')).map(x => `<li><b>${esc(x)}</b>: ${esc((sentOf(t).find(s => s.includes(x)) || '').slice(0, 200))}</li>`).join('') + '</ul>' }; } },
  { id: 'plan', cat: 'studio', n: 'Piano di studio', d: 'Distribuisce gli argomenti fino alla data dell’esame', ic: MIC.cal, ask: { t: 'Data dell’esame', type: 'date' }, local: (c, o) => {
      const end = kdate(o), today = new Date(); today.setHours(0, 0, 0, 0); const days = Math.max(1, Math.round((end - today) / DAY) - 1);
      const b = S.books.find(x => x.chapters.includes(c.id)); let topics = sectionsOf(c.html).map(x => x.t); if (b && topics.length < 2) topics = chapterViews(b).filter(x => x.v).map(x => x.v.title || 'Capitolo');
      if (!topics.length) topics = termsOf(textOf(c), 6); const per = Math.ceil(topics.length / Math.max(1, days - 1)), plan = [];
      for (let i = 0, d = 0; i < topics.length; i += per, d++) { const dd = new Date(today); dd.setDate(dd.getDate() + d); plan.push({ d: dd, t: 'Studia: ' + topics.slice(i, i + per).join(', ') }); }
      const last = new Date(end); last.setDate(last.getDate() - 1); plan.push({ d: last, t: 'Ripasso generale e domande di verifica' });
      return { html: `<h2>Piano di studio · esame ${fmtD(end)}</h2><ul class="todo">` + plan.map(x => `<li><b>${fmtD(x.d)}</b> — ${esc(x.t)}</li>`).join('') + '</ul>', reminders: plan.map(x => ({ title: x.t, at: dkey(x.d) + 'T09:00' })) }; } },
  /* DIARIO */
  { id: 'week', cat: 'diario', n: 'Analisi della settimana', d: 'Umore, abitudini, temi ricorrenti', ic: ICX.chart, run: () => { navTo('ask'); go('main'); askDiary('Riassumi la mia settimana'); } },
  { id: 'month', cat: 'diario', n: 'Riepilogo mensile', d: 'Com’è andato il mese', ic: MIC.cal, run: () => { navTo('ask'); go('main'); askDiary('Com’è andato il mese?'); } },
  { id: 'moodlink', cat: 'diario', n: 'Umore e attività', d: 'Quali abitudini ti fanno stare meglio', ic: ICX.chart, run: () => { navTo('ask'); go('main'); askDiary('Che legame c’è tra umore e abitudini?'); } },
  { id: 'recur', cat: 'diario', n: 'Ricorrenze', d: 'Parole e temi che tornano nel diario', ic: MIC.key, local: () => { const ds = S.notes.filter(n => n.day && !n.secret); if (ds.length < 2) return { msg: 'Servono almeno due pagine di diario.' }; const tf = termsOf(ds.map(n => strip(n.html)).join(' '), 12);
      return { html: '<h2>Temi ricorrenti</h2><ul>' + tf.map(w => { const dd = ds.filter(n => strip(n.html).toLowerCase().includes(w)); return `<li><b>${esc(w)}</b> — ${dd.length} pagine, l’ultima ${fmtD(kdate(dd.map(x => x.day).sort().pop()))}</li>`; }).join('') + '</ul>' }; } },
  { id: 'evo', cat: 'diario', n: 'Evoluzione dei pensieri', d: 'Come è cambiato nel tempo ciò che scrivi su un tema', ic: MIC.exp, ask: { t: 'Su quale tema?', ph: 'Es. lavoro, studio, fotografia' }, ai: (c, o) => [`Analizza come cambiano nel tempo i pensieri sul tema "${o}" nelle pagine di diario, in ordine di data. Evidenzia svolte e costanti.`, S.notes.filter(n => n.day && !n.secret).sort((a, b) => a.day.localeCompare(b.day)).map(n => `[${n.day}] ${strip(n.html)}`).join('\n').slice(0, 400000)] },
  { id: 'reflect', cat: 'diario', n: 'Domande di riflessione', d: 'Spunti per scrivere di più', ic: MIC.q, ai: c => ['Scrivi 4 domande di riflessione personali e gentili, ispirate al testo.', textOf(c) || 'diario di oggi'],
    local: () => ({ html: '<h2>Per riflettere</h2><ul>' + [0, 1, 2].map(i => `<li>${PROMPTS[seeded(PROMPTS.length, 11 + i * 3)]}</li>`).join('') + '</ul>' }) },
  { id: 'memories', cat: 'diario', n: 'Ricordi di oggi', d: 'Questo giorno negli anni passati', ic: MIC.cal, run: () => { navTo('journal'); } },
  /* CONTATTI */
  { id: 'cnotes', cat: 'contatti', n: 'Note collegate', d: 'Tutte le note che citano questa persona', ic: MIC.link, local: c => { const ns = S.notes.filter(n => !n.secret && (n.html || '').includes(`data-lc="${c.id}"`)); return ns.length ? { html: '<h2>Note collegate</h2><ul>' + ns.map(n => `<li>${lnk('n', n.id, '#' + titleOf(n))} — ${esc(fmtDate(n.updated))}</li>`).join('') + '</ul>' } : { msg: 'Nessuna nota cita ancora questa persona. Usa @ nelle note.' }; } },
  { id: 'meet', cat: 'contatti', n: 'Prepara un incontro', d: 'Cosa sai, cosa è in sospeso, cosa chiedere', ic: MIC.user, ai: c => ['Prepara una scheda per un incontro con questa persona: cosa sappiamo, cose in sospeso, 3 domande da fare, obiettivo dell’incontro.', contactBrief(c)],
    local: c => ({ html: `<h2>Incontro con ${esc(c.title)}</h2><h2>Cosa so</h2><p>${esc(strip(contact(c.id).html).slice(0, 300)) || '—'}</p><h2>Da chiedere</h2><ul class="todo"><li><br></li></ul><h2>Obiettivo</h2><p><br></p>` }) },
  { id: 'crem', cat: 'contatti', n: 'Promemoria per questa persona', d: 'Richiamare, scrivere, consegnare…', ic: ICX.bell, run: c => newReminder({ id: null, title: 'Contattare ' + c.title }) },
  { id: 'chist', cat: 'contatti', n: 'Storico collaborazioni', d: 'Le righe dei database collegate a questa persona', ic: ICX.db, local: c => { const out = []; (S.dbs || []).forEach(d => { const cp = d.props.filter(p => p.type === 'contact'); d.rows.forEach(r => { if (cp.some(p => r.c[p.id] === c.id)) out.push({ d, r }); }); });
      return out.length ? { html: '<h2>Collaborazioni</h2><ul>' + out.map(x => `<li><b>${esc(rowTitle(x.d, x.r))}</b> — ${esc(x.d.name)}${x.d.props.filter(p => ['date', 'status', 'number'].includes(p.type) && x.r.c[p.id] != null).map(p => ' · ' + esc(fmtVal(p, x.r.c[p.id]))).join('')}</li>`).join('') + '</ul>' } : { msg: 'Nessuna riga di database collegata. Aggiungi una proprietà Contatto (es. in Collaborazioni).' }; } },
  { id: 'card', cat: 'contatti', n: 'Scheda professionale', d: 'Un profilo ordinato, pronto da condividere', ic: MIC.card, ai: c => ['Scrivi una breve scheda professionale (presentazione di 3 righe, competenze, contatti) basata solo su questi dati.', contactBrief(c)],
    local: c => { const x = contact(c.id); return { html: `<h2>${esc(cName(x))}</h2>${x.stage ? `<p><i>${esc(x.stage)}</i></p>` : ''}<ul>${[x.email && 'Email: ' + x.email, x.phone && 'Telefono: ' + x.phone, x.web && 'Sito: ' + x.web].filter(Boolean).map(y => `<li>${esc(y)}</li>`).join('')}</ul><p>${esc(strip(x.html).slice(0, 300))}</p>` }; } },
  /* CREATIVITÀ */
  { id: 'ideas', cat: 'creative', n: 'Generatore di idee', d: '10 idee a partire dal testo o da un tema', ic: MIC.bulb, ask: { t: 'Tema (facoltativo)', ph: 'Lascia vuoto per usare la nota', optional: 1 }, ai: (c, o) => ['Genera 10 idee originali e concrete, una per riga, con un titolo in grassetto e una frase di spiegazione.', o || textOf(c)] },
  { id: 'brain', cat: 'creative', n: 'Brainstorming', d: 'Punti di vista, domande e associazioni', ic: MIC.map, ai: c => ['Fai un brainstorming: associazioni libere, domande "e se…", punti di vista opposti, raggruppati per categoria.', textOf(c)] },
  { id: 'proj', cat: 'creative', n: 'Da idea a progetto', d: 'Obiettivo, fasi, attività e scadenze', ic: ICX.db, ai: c => ['Trasforma l’idea in un progetto operativo: obiettivo, risultato atteso, fasi, attività come checklist "- [ ]", risorse, rischi.', textOf(c)],
    local: c => { const lines = (c.sel ? c.sel.split('\n') : blocks(c.html)).map(x => x.trim()).filter(x => x.length > 2).slice(0, 15);
      return { html: `<h2>Obiettivo</h2><p>${esc(c.title || 'Progetto')}</p><h2>Attività</h2><ul class="todo">${lines.map(l => `<li>${esc(l)}</li>`).join('') || '<li><br></li>'}</ul><h2>Scadenza</h2><p><br></p>`, toDb: lines }; } },
  { id: 'names', cat: 'creative', n: 'Generatore di nomi', d: 'Nomi per progetti, eventi, prodotti', ic: MIC.tag, ai: c => ['Proponi 15 nomi brevi e memorabili, in italiano o inglese, con una riga che spiega ognuno.', textOf(c)],
    local: c => { const t = termsOf(textOf(c), 6), pre = ['Atelier', 'Studio', 'Casa', 'Officina', 'Laboratorio', 'Rotta'], suf = ['lab', 'ia', 'ora', 'ista', 'one']; const out = [];
      t.forEach((w, i) => { out.push(cap(w.slice(0, 5)) + suf[i % suf.length]); out.push(pre[i % pre.length] + ' ' + cap(w)); }); return { html: '<h2>Nomi</h2><ul>' + [...new Set(out)].slice(0, 12).map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' }; } },
  { id: 'copy', cat: 'creative', n: 'Copywriting', d: 'Post, didascalia o testo promozionale', ic: MIC.pen, opts: ['Post Instagram', 'Didascalia foto', 'Newsletter', 'Comunicato breve', 'Descrizione evento'], ai: (c, o) => [`Scrivi un testo per: ${o}. Accattivante ma autentico, con una chiusura che invita all’azione.`, textOf(c)] },
  { id: 'story', cat: 'creative', n: 'Storytelling', d: 'Racconta il contenuto come una storia', ic: MIC.sum, ai: c => ['Racconta il contenuto come una breve storia coinvolgente, con un inizio, una svolta e una chiusura.', textOf(c)] },
  { id: 'concept', cat: 'creative', n: 'Concept', d: 'Un concept creativo con titolo, idea e mood', ic: MIC.star, ai: c => ['Sviluppa un concept creativo: titolo, idea centrale in una frase, mood (colori, luce, atmosfera), 3 immagini o scene chiave, pubblico.', textOf(c)] },
  { id: 'organize', cat: 'creative', n: 'Organizza le idee', d: 'Raggruppa gli appunti sparsi per tema', ic: MIC.map, ai: c => ['Organizza questi appunti sparsi in gruppi tematici con un titolo per gruppo, senza perdere nessuna idea.', textOf(c)],
    local: c => { const items = blocks(c.html).filter(x => x.length > 3), tf = termsOf(items.join(' '), 6), g = {}; items.forEach(x => { const k = tf.find(w => x.toLowerCase().includes(w)) || 'altro'; (g[k] ||= []).push(x); });
      return { html: Object.entries(g).map(([k, v]) => `<h2>${esc(cap(k))}</h2><ul>${v.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('') }; } },
  /* INTELLIGENTI */
  { id: 'tasks', cat: 'smart', n: 'Estrai attività', d: 'Trova le cose da fare scritte nel testo', ic: MIC.chk, local: c => { const t = sentOf(textOf(c)).filter(s => /\b(devo|dovrei|bisogna|ricordar|da fare|entro|chiamare|scrivere|inviare|preparare|comprare|prenotare|finire|consegnare)\b/i.test(s));
      return t.length ? { html: '<h2>Da fare</h2><ul class="todo">' + t.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' } : { msg: 'Non ho trovato attività. Le riconosco da parole come “devo”, “entro”, “chiamare”, “preparare”.' }; } },
  { id: 'dates', cat: 'smart', n: 'Trova date e scadenze', d: 'Le date nel testo, pronte da trasformare in promemoria', ic: MIC.cal, local: c => { const t = textOf(c), M = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'], y = new Date().getFullYear(), out = [];
      for (const m of t.matchAll(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/g)) { const yy = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : y; out.push({ d: new Date(yy, m[2] - 1, m[1]), s: m[0] }); }
      for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(${M.join('|')})(?:\\s+(\\d{4}))?`, 'gi'))) out.push({ d: new Date(m[3] ? +m[3] : y, M.indexOf(m[2].toLowerCase()), +m[1]), s: m[0] });
      const ok = out.filter(x => !isNaN(x.d)); if (!ok.length) return { msg: 'Non ho trovato date nel testo.' };
      return { html: '<h2>Date trovate</h2><ul>' + ok.map(x => `<li><b>${fmtD(x.d)}</b> — “${esc((sentOf(t).find(s => s.includes(x.s)) || x.s).slice(0, 120))}”</li>`).join('') + '</ul>', reminders: ok.map(x => ({ title: (sentOf(t).find(s => s.includes(x.s)) || 'Scadenza').slice(0, 80), at: dkey(x.d) + 'T09:00' })) }; } },
  { id: 'read', cat: 'smart', n: 'Leggibilità', d: 'Parole, tempo di lettura, frasi troppo lunghe', ic: MIC.sum, local: c => { const t = textOf(c), w = words(t), ss = sentOf(t), long = ss.filter(s => words(s) > 30);
      return { html: `<h2>Leggibilità</h2><ul><li><b>${w}</b> parole · ${Math.max(1, Math.round(w / 200))} min di lettura</li><li><b>${ss.length}</b> frasi, in media ${ss.length ? Math.round(w / ss.length) : 0} parole</li><li><b>${long.length}</b> frasi lunghe (oltre 30 parole)</li></ul>${long.slice(0, 3).map(s => `<blockquote><p>${esc(s)}</p></blockquote>`).join('')}`, nomut: 1 }; } },
  { id: 'translate', cat: 'smart', n: 'Traduci', d: 'In inglese, spagnolo, francese o tedesco', ic: MIC.link, opts: ['Inglese', 'Spagnolo', 'Francese', 'Tedesco', 'Italiano'], ai: (c, o) => [`Traduci il testo in ${o.toLowerCase()}, mantenendo tono e formattazione.`, textOf(c)] },
];
function contactBrief(c) { const x = contact(c.id); return `Nome: ${cName(x)}${x.stage ? ' (' + x.stage + ')' : ''}\nEmail: ${x.email || '-'}\nTelefono: ${x.phone || '-'}\nAppunti: ${strip(x.html)}\nNote che la citano:\n` + S.notes.filter(n => !n.secret && (n.html || '').includes(`data-lc="${x.id}"`)).map(n => `- ${n.title}: ${strip(n.html).slice(0, 400)}`).join('\n'); }
function magicCtx() {
  const c = cur(); if (!c) return null; const contactCard = isC(c), meta = contactCard ? null : note(c.id);
  let sel = ''; const sl = getSelection(); if (range && !range.collapsed && ed.contains(range.commonAncestorContainer)) sel = range.toString().trim();
  return { id: c.id, title: contactCard ? cName(c) : c.title, html: c.html, sel, contact: contactCard, day: meta?.day, secret: !!meta?.secret, inBook: !contactCard && S.books.some(b => b.chapters.includes(c.id)) };
}
const MAGIC_ORDER = c => c.contact ? ['contatti', 'note', 'creative', 'smart'] : c.day ? ['diario', 'note', 'smart', 'creative', 'studio'] : c.inBook ? ['studio', 'note', 'smart', 'creative'] : ['note', 'smart', 'studio', 'creative', 'diario'];
let MP = { ctx: null, q: '' };
function openMagic() {
  restore(); MP.ctx = magicCtx(); if (!MP.ctx) return; MP.q = ''; $('#mpQ').value = '';
  const p = $('#magicPanel'); p.hidden = false; p.classList.remove('closing'); Snd.play('magic'); renderMagicList();
}
function closeMagic() { const p = $('#magicPanel'); p.classList.add('closing'); setTimeout(() => { p.hidden = true; p.classList.remove('closing'); }, 220); Snd.play('close'); }
function renderMagicList() {
  const c = MP.ctx, ai = !!prefs().aiKey && !c.secret, q = MP.q.toLowerCase();
  $('#mpCtx').innerHTML = `<b>${c.sel ? 'Sul testo selezionato' : c.contact ? 'Sul contatto' : 'Su tutta la nota'}</b><small>${esc(c.sel ? c.sel.slice(0, 80) + (c.sel.length > 80 ? '…' : '') : c.title || 'Senza titolo')}</small>${c.secret ? '<small class="warnl">Nota segreta: solo magie locali, niente AI.</small>' : !ai ? '<small>Senza AI: disponibili le magie locali. Le altre richiedono Gemini.</small>' : ''}`;
  $('#mpBody').innerHTML = MAGIC_ORDER(c).map(cat => { const ms = MAGIC.filter(m => m.cat === cat && (!q || (m.n + ' ' + m.d).toLowerCase().includes(q)) && (cat !== 'contatti' || c.contact) && !(c.contact && ['cards', 'links', 'check', 'mmap', 'outline', 'contra', 'fix', 'rewrite', 'tone'].includes(m.id)));
    if (!ms.length) return ''; return `<h3>${MCAT[cat]}</h3>` + ms.map(m => { const can = m.run || m.local || (ai && m.ai); return `<button class="mgk${can ? '' : ' off'}" data-mgk="${m.id}"><span class="mgic">${m.ic}</span><span><b>${m.n}</b><small>${can ? m.d : 'Richiede l’AI (Impostazioni › Assistente AI)'}</small></span>${m.ai && !m.local && !m.run ? '<i>AI</i>' : ''}</button>`; }).join(''); }).join('') || '<p class="hint">Nessuna magia trovata.</p>';
}
$('#mpQ').addEventListener('input', e => { MP.q = e.target.value; renderMagicList(); });
$('#mpClose').addEventListener('click', closeMagic);
$('#tbMagic').addEventListener('mousedown', e => e.preventDefault());
$('#tbMagic').addEventListener('click', openMagic);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#magicPanel').hidden) closeMagic(); if ((e.metaKey || e.ctrlKey) && e.key === 'j' && !$('#editor').hidden) { e.preventDefault(); openMagic(); } });
$('#mpBody').addEventListener('click', async e => {
  const b = e.target.closest('[data-mgk]'); if (b) return runMagic(MAGIC.find(m => m.id === b.dataset.mgk));
  const a = e.target.closest('[data-mres]'); if (a) return magicApply(a.dataset.mres);
  const q = e.target.closest('[data-qa]'); if (q) { const card = q.closest('.qacard'); if (q.dataset.qa === 'show') card.classList.add('shown'); else { card.classList.add(q.dataset.qa === 'ok' ? 'ok' : 'ko'); Snd.play(q.dataset.qa === 'ok' ? 'done' : 'tap'); MP.score[q.dataset.qa]++; $('#mpScore').textContent = `${MP.score.ok} su ${MP.score.ok + MP.score.ko}`; } }
  if (e.target.closest('[data-mback]')) renderMagicList();
});
async function runMagic(m) {
  const c = MP.ctx = magicCtx() || MP.ctx; if (!c) return; const ai = !!prefs().aiKey && !c.secret;
  if (m.run) { closeMagic(); m.run(c); return; }
  if (!m.local && !(ai && m.ai)) { toast(c.secret ? 'Questa magia usa l’AI: non disponibile sulle note segrete' : 'Questa magia richiede l’AI: collegala in Impostazioni', c.secret ? null : { l: 'Apri', run: () => { closeMagic(); openSettings(); } }); return; }
  let o = null;
  if (m.opts) { o = await sheet(m.n, m.opts.map(x => ({ id: x, label: x }))); if (!o) return; }
  if (m.ask) { o = await dialog({ title: m.ask.t, input: m.ask.type === 'date' ? (() => { const d = new Date(); d.setDate(d.getDate() + 14); return dkey(d); })() : '', type: m.ask.type, ph: m.ask.ph || '', ok: 'Continua' }); if (o == null && !m.ask.optional) return; }
  if (!textOf(c).trim() && !['ideas', 'reflect', 'recur', 'chist', 'cnotes', 'card', 'meet'].includes(m.id)) { toast('La nota è vuota: scrivi qualcosa o seleziona un testo'); return; }
  Snd.play('magic'); $('#mpBody').innerHTML = `<div class="mpwork"><div class="mpsp"></div><p>${esc(m.n)}…</p></div>`;
  try {
    let res;
    if (ai && m.ai) { const [sys, user] = m.ai(c, o); const t = await aiGen(sys, user); res = m.quiz ? { qa: t.split(/\n(?=D:)/).map(x => ({ q: (x.match(/D:\s*(.+)/) || [])[1], a: (x.match(/R:\s*([\s\S]+)/) || [])[1] })).filter(x => x.q && x.a) } : { html: (m.post || (h => h))(mdx(t)), ai: 1 }; }
    else res = m.local(c, o);
    MP.res = { ...res, m, c }; showMagicResult();
  } catch (err) { Snd.play('err'); $('#mpBody').innerHTML = `<div class="mempty">${esc(err.message || 'Qualcosa non ha funzionato.')}</div><button class="pill" data-mback>Torna alle magie</button>`; }
}
function showMagicResult() {
  const r = MP.res; if (r.msg) { $('#mpBody').innerHTML = `<div class="mempty">${esc(r.msg)}</div><button class="pill" data-mback>Torna alle magie</button>`; return; }
  if (r.run) { r.run(); closeMagic(); return; }
  if (r.qa) { MP.score = { ok: 0, ko: 0 }; $('#mpBody').innerHTML = `<div class="mpres"><h3>${esc(r.m.n)} <span id="mpScore" class="score">0 su 0</span></h3>${r.qa.map((x, i) => `<div class="qacard" style="animation-delay:${i * 60}ms"><b>${i + 1}. ${esc(x.q)}</b><div class="qaa">${esc(x.a)}</div><div class="qab"><button class="pill" data-qa="show">Mostra la risposta</button><button class="pill" data-qa="ok">La sapevo</button><button class="pill" data-qa="ko">Da ripassare</button></div></div>`).join('') || '<p class="hint">Non ho trovato abbastanza materiale: aggiungi titoli o grassetti alla nota.</p>'}</div><button class="pill" data-mback>Altre magie</button>`; return; }
  const canReplace = r.m.replace && !MP.ctx.contact;
  $('#mpBody').innerHTML = `<div class="mpres"><h3>${esc(r.m.n)}${r.ai ? ' <i>AI</i>' : ''}</h3><div class="mpout cbody">${r.html}</div>${r.note ? `<p class="mnote">${esc(r.note)}</p>` : ''}
    <div class="mpact">${r.nomut ? '' : `<button class="pill solid" data-mres="insert">Inserisci nella nota</button>`}${canReplace ? `<button class="pill" data-mres="replace">${MP.ctx.sel ? 'Sostituisci la selezione' : 'Sostituisci il testo'}</button>` : ''}<button class="pill" data-mres="new">Nuova nota</button><button class="pill" data-mres="copy">Copia</button>${r.reminders ? `<button class="pill" data-mres="rem">Crea ${r.reminders.length} promemoria</button>` : ''}${r.toDb ? '<button class="pill" data-mres="db">Crea progetto nel database</button>' : ''}${r.m.ai && prefs().aiKey && !MP.ctx.secret ? '<button class="pill" data-mres="again">Riprova</button>' : ''}</div></div><button class="pill" data-mback>Altre magie</button>`;
}
function magicApply(a) {
  const r = MP.res, c = r.c, target = isC(cur()) ? cur() : note(c.id);
  const undo = () => { if (!target) return; target.html = before; target.updated = Date.now(); $('#editor').dataset.id = ''; save(); render(); Snd.play('close'); toast('Magia annullata'); };
  const before = target?.html;
  if (a === 'insert' || a === 'replace') {
    if (!isC(target) && !target.secret) pushVer(target, { t: Date.now(), title: target.title, html: before });
    restore();
    if (a === 'replace') { if (c.sel && range && !range.collapsed) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); document.execCommand('insertHTML', false, r.html); } else { ed.innerHTML = r.html; } }
    else { const box = document.createElement('div'); box.innerHTML = r.html; const tb = range && ed.contains(range.endContainer) ? topBlock(range.endContainer) : null; const frag = [...box.childNodes]; if (tb && tb.parentNode === ed) tb.after(...frag); else ed.append(...frag); frag.forEach(n => n.classList?.add('pop')); }
    ed.dispatchEvent(new Event('input')); refreshLinks(ed); closeMagic(); Snd.play('done'); toast('Magia applicata', { l: 'Annulla', run: undo }); return;
  }
  if (a === 'new') { const now = Date.now(), n = { id: uid(), title: r.m.n + (c.title ? ' · ' + c.title : ''), html: r.html, folderId: null, files: [], parent: c.contact ? undefined : c.id, created: now, updated: now }; S.notes.unshift(n); save(); closeMagic(); openNote(n.id); Snd.play('create'); return; }
  if (a === 'copy') { const d = document.createElement('div'); d.innerHTML = r.html; navigator.clipboard?.writeText(blocks(r.html).join('\n')).then(() => toast('Copiato'), () => toast('Copia non riuscita')); return; }
  if (a === 'rem') { r.reminders.forEach(x => rems().push({ id: uid(), title: x.title, at: x.at, repeat: 'none', noteId: c.contact ? null : c.id, done: false })); save(); renderNav(); Snd.play('done'); toast(`${r.reminders.length} promemoria creati`, { l: 'Annulla', run: () => { S.reminders = rems().filter(x => !r.reminders.some(y => y.title === x.title && y.at === x.at)); save(); renderNav(); } }); return; }
  if (a === 'db') { let d = (S.dbs || []).find(x => /progett/i.test(x.name)); if (!d) { const tp = DB_TPL.find(x => x.id === 'proj'); d = { id: uid(), name: 'Progetti', view: 'kanban', created: Date.now(), props: tp.props.map(([n, type, opts]) => ({ id: uid(), name: n, type, ...(opts ? { opts: opts.map(o => ({ ...o })) } : {}) })), rows: [] }; (S.dbs ||= []).push(d); }
    const tp = titleProp(d), sp = statusProp(d); d.rows.push({ id: uid(), c: { [tp.id]: c.title || 'Nuovo progetto', ...(sp ? { [sp.id]: sp.opts?.[0]?.v } : {}) }, noteId: c.contact ? null : c.id, created: Date.now() }); save(); closeMagic(); Snd.play('done'); toast('Progetto aggiunto a “' + d.name + '”', { l: 'Apri', run: () => navTo('db', d.id) }); renderNav(); return; }
  if (a === 'again') runMagic(r.m);
}
MORE.unshift(n => ({ id: 'magic', label: '✦ Magie…', sub: 'Riassumi, schema, flash card, piano di studio…' }));
MORE_ACT.magic = () => openMagic();
CMDS.push({ id: 'magic', l: 'Magie della nota', k: 'ai riassumi schema flashcard', run: () => { if ($('#editor').hidden) toast('Apri prima una nota'); else openMagic(); } });

/* =====================================================================
   MULTIMEDIA — YouTube (player ufficiale), PDF, galleria, audio
   ===================================================================== */
ICX.media = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/></svg>';
const ytId = u => (String(u).match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/) || [])[1] || (/^[\w-]{11}$/.test(u) ? u : null);
const fmtS = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
async function ytTitle(id) { try { const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`); if (r.ok) return (await r.json()).title; } catch (e) {} return 'Video YouTube'; }
async function insertYT() {
  const u = await dialog({ title: 'Video YouTube', text: 'Incolla il link del video. Per cercarlo, apri YouTube, copia il link e torna qui.', input: '', ph: 'https://youtu.be/…', ok: 'Inserisci' }); if (u == null) return;
  const id = ytId(u.trim()); if (!id) { Snd.play('err'); toast('Link YouTube non riconosciuto'); return; }
  const t = navigator.onLine ? await ytTitle(id) : 'Video YouTube';
  restore(); placeBlock(`<figure class="yt" contenteditable="false" data-yt="${id}" data-title="${esc(t)}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><figcaption><span class="ytplay">▶</span>${esc(t)}</figcaption></figure>`); Snd.play('create');
}
/* lettore flottante */
const VP = { kind: null, id: null, yt: null, split: false, pdf: null };
let ytApi = null;
function loadYTApi() { return ytApi ||= new Promise((res, rej) => { if (window.YT?.Player) return res(); const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { prev?.(); res(); }; const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = () => { ytApi = null; rej(); }; document.head.append(sc); setTimeout(() => rej(new Error('timeout')), 6000); }); }
function vpOpen(kind, title) { const v = $('#vplayer'); VP.kind = kind; $('#vpTitle').textContent = title; v.hidden = false; v.classList.remove('min', 'closing'); v.classList.add('pop'); setTimeout(() => v.classList.remove('pop'), 500); $('#vpTs').hidden = kind !== 'yt'; Snd.play('open'); }
async function playYT(id, title, start = 0, music) {
  if (VP.kind === 'yt' && VP.id === id && VP.yt?.seekTo) { VP.yt.seekTo(start, true); VP.yt.playVideo?.(); $('#vplayer').classList.remove('min'); return; }
  vpClose(true, music); VP.id = id; VP.music = !!music; vpOpen('yt', title || 'Video'); $('#vplayer').classList.toggle('music', !!music); $('#vpBody').innerHTML = '<div id="ytFrame"></div>';
  try { await loadYTApi(); VP.yt = new YT.Player('ytFrame', { host: 'https://www.youtube-nocookie.com', videoId: id, playerVars: { autoplay: 1, start: Math.floor(start), playsinline: 1, rel: 0, modestbranding: 1 }, events: { onStateChange: ev => { if (ev.data === 0) dispatchEvent(new Event('yt-ended')); } } }); }
  catch (e) { VP.yt = null; $('#vpBody').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&start=${Math.floor(start)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="${esc(title || 'Video')}"></iframe>`; $('#vpTs').hidden = true; }
}
function vpClose(silent, keepMusic) { if (!keepMusic && VP.music) { VN.cur = null; VN.queue = null; VP.music = false; $('#vplayer').classList.remove('music'); try { vnRender(); } catch (e) {} } const v = $('#vplayer'); try { VP.yt?.destroy?.(); } catch (e) {} VP.yt = null; VP.id = null; VP.pdf = null; $('#vpBody').innerHTML = ''; if (!silent) { v.classList.add('closing'); setTimeout(() => { v.hidden = true; v.classList.remove('closing'); }, 200); Snd.play('close'); } else v.hidden = true; setSplit(false); }
function setSplit(on) { VP.split = on; const v = $('#vplayer'), m = $('#main'); if (on) { m.prepend(v); m.classList.add('splitmode'); v.removeAttribute('style'); } else { document.body.append(v); m.classList.remove('splitmode'); } $('#vpSplit').classList.toggle('on', on); }
$('#vpClose').addEventListener('click', () => vpClose());
$('#vpMin').addEventListener('click', () => { if (VP.music) { toast('Il video di un brano resta visibile: è una regola di YouTube. Puoi spostarlo e rimpicciolirlo.'); return; } if (VP.split) setSplit(false); $('#vplayer').classList.toggle('min'); Snd.play('tap'); });
$('#vpSplit').addEventListener('click', () => { setSplit(!VP.split); Snd.play('move'); if (window.innerWidth <= 760 && VP.split) go('main'); });
$('#vpTs').addEventListener('click', () => {
  const t = VP.yt?.getCurrentTime?.(); if (t == null) { toast('Minuto non disponibile per questo video'); return; }
  if ($('#editor').hidden || !cur()) { toast('Apri una nota per inserire il minuto'); return; }
  restore(); exec('insertHTML', `<a class="ts" contenteditable="false" data-yt="${VP.id}" data-s="${Math.floor(t)}">▶ ${fmtS(t)}</a>&nbsp;`); Snd.play('link');
});
/* trascinare e ridimensionare */
(() => { const v = $('#vplayer'); let d = null;
  v.querySelector('.vph').addEventListener('pointerdown', e => { if (e.target.closest('button') || VP.split) return; const r = v.getBoundingClientRect(); d = { x: e.clientX - r.left, y: e.clientY - r.top, mode: 'move' }; v.setPointerCapture(e.pointerId); });
  v.querySelector('.vpres').addEventListener('pointerdown', e => { if (VP.split) return; const r = v.getBoundingClientRect(); d = { w: r.width, h: r.height, x: e.clientX, y: e.clientY, mode: 'size' }; v.setPointerCapture(e.pointerId); e.stopPropagation(); });
  v.addEventListener('pointermove', e => { if (!d) return; if (d.mode === 'move') { v.style.left = Math.max(0, Math.min(innerWidth - 120, e.clientX - d.x)) + 'px'; v.style.top = Math.max(0, Math.min(innerHeight - 60, e.clientY - d.y)) + 'px'; v.style.right = v.style.bottom = 'auto'; }
    else { v.style.width = Math.max(260, d.w + e.clientX - d.x) + 'px'; v.style.height = Math.max(180, d.h + e.clientY - d.y) + 'px'; } });
  v.addEventListener('pointerup', () => d = null);
})();
/* clic su video, minuti, file */
document.addEventListener('click', e => {
  const y = e.target.closest('figure.yt'); if (y) { e.preventDefault(); playYT(y.dataset.yt, y.dataset.title); return; }
  const ts = e.target.closest('a.ts'); if (ts) { e.preventDefault(); playYT(ts.dataset.yt, 'Video', +ts.dataset.s); return; }
}, true);
/* PDF nel lettore */
async function openPDF(f) {
  vpClose(true); vpOpen('pdf', f.name); setSplit(window.innerWidth > 900); $('#vpBody').innerHTML = '<div class="pdfv"><p class="mnote">Apro il PDF…</p></div>';
  try { await need('pdf'); const buf = await (await fetch(f.data)).arrayBuffer(), pdf = await pdfjsLib.getDocument({ data: buf }).promise; VP.pdf = pdf;
    const box = $('#vpBody .pdfv'); box.innerHTML = `<div class="pdfbar"><span>${pdf.numPages} pagine</span><button class="pill" data-pz="-1">−</button><button class="pill" data-pz="1">+</button></div>` + Array.from({ length: pdf.numPages }, (_, i) => `<canvas data-pg="${i + 1}" aria-label="Pagina ${i + 1}"></canvas>`).join('');
    VP.zoom = 1; const obs = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting && !en.target.dataset.done) { en.target.dataset.done = 1; drawPage(en.target); } }), { root: box, rootMargin: '400px' });
    box.querySelectorAll('canvas').forEach(c => obs.observe(c));
  } catch (e) { $('#vpBody').innerHTML = '<div class="mempty">Non riesco ad aprire questo PDF.</div>'; }
}
async function drawPage(c) { if (!VP.pdf) return; const pg = await VP.pdf.getPage(+c.dataset.pg), w = $('#vpBody').clientWidth - 24, vp0 = pg.getViewport({ scale: 1 }), sc = w / vp0.width * VP.zoom * (devicePixelRatio || 1), vp = pg.getViewport({ scale: sc });
  c.width = vp.width; c.height = vp.height; c.style.width = (vp.width / (devicePixelRatio || 1)) + 'px'; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; }
$('#vpBody').addEventListener('click', e => { const z = e.target.closest('[data-pz]'); if (!z) return; VP.zoom = Math.max(.5, Math.min(3, VP.zoom + +z.dataset.pz * .25)); $('#vpBody').querySelectorAll('canvas').forEach(c => { if (c.dataset.done) drawPage(c); }); });
/* galleria e lightbox */
function mediaItems() {
  const img = [], vid = [], aud = [], docs = [];
  S.notes.filter(n => !n.secret).forEach(n => { const d = document.createElement('div'); d.innerHTML = n.html || '';
    d.querySelectorAll('img').forEach(i => { if (!i.closest('figure.yt')) img.push({ src: i.getAttribute('src'), n }); });
    d.querySelectorAll('figure.yt').forEach(f => vid.push({ id: f.dataset.yt, t: f.dataset.title || 'Video', n }));
    d.querySelectorAll('figure.memo').forEach(f => aud.push({ src: f.querySelector('audio')?.getAttribute('src'), t: f.querySelector('figcaption')?.textContent || 'Memo vocale', n }));
    (n.files || []).forEach(f => { if (/pdf/.test(f.type) || /\.pdf$/i.test(f.name)) docs.push({ f, n }); else if (/^audio\//.test(f.type)) aud.push({ src: f.data, t: f.name, n }); else if (/^image\//.test(f.type)) img.push({ src: f.data, n }); else docs.push({ f, n }); }); });
  Object.entries(S.days || {}).forEach(([k, d]) => { if (d.photo) img.push({ src: d.photo, n: S.notes.find(x => x.day === k) || null, day: k }); });
  return { img, vid, aud, docs };
}
let LB = { list: [], i: 0 };
function lightbox(list, i) { LB = { list, i }; $('#lightbox').hidden = false; lbShow(); Snd.play('open'); }
function lbShow() { const it = LB.list[LB.i]; if (!it) return; $('#lbImg').src = it.src; $('#lbCap').innerHTML = `${LB.i + 1} di ${LB.list.length}${it.n ? ` · <button class="wlink inl" data-lbnote="${it.n.id}">${esc(titleOf(it.n))}</button>` : it.day ? ' · ' + dayTitle(it.day) : ''}`; $('#lbImg').classList.remove('pop'); void $('#lbImg').offsetWidth; $('#lbImg').classList.add('pop'); }
$('#lbClose').addEventListener('click', () => { $('#lightbox').hidden = true; Snd.play('close'); });
$('#lbPrev').addEventListener('click', () => { LB.i = (LB.i - 1 + LB.list.length) % LB.list.length; lbShow(); Snd.play('move'); });
$('#lbNext').addEventListener('click', () => { LB.i = (LB.i + 1) % LB.list.length; lbShow(); Snd.play('move'); });
$('#lightbox').addEventListener('click', e => { const b = e.target.closest('[data-lbnote]'); if (b) { $('#lightbox').hidden = true; ui.sel = { type: 'all' }; openNote(b.dataset.lbnote); } else if (e.target.id === 'lightbox') $('#lbClose').click(); });
document.addEventListener('keydown', e => { if ($('#lightbox').hidden) return; if (e.key === 'ArrowRight') $('#lbNext').click(); else if (e.key === 'ArrowLeft') $('#lbPrev').click(); else if (e.key === 'Escape') $('#lbClose').click(); });
(() => { let x0 = null; $('#lightbox').addEventListener('pointerdown', e => x0 = e.clientX); $('#lightbox').addEventListener('pointerup', e => { if (x0 != null && Math.abs(e.clientX - x0) > 50) (e.clientX < x0 ? $('#lbNext') : $('#lbPrev')).click(); x0 = null; }); })();
ed.addEventListener('dblclick', e => { const i = e.target.closest('img'); if (!i || i.closest('figure.yt')) return; const all = [...ed.querySelectorAll('img')].filter(x => !x.closest('figure.yt')).map(x => ({ src: x.src, n: null })); lightbox(all, all.findIndex(x => x.src === i.src)); });
ui.mediaTab = 'img';
PANES.media = {
  title: () => 'Multimedia', direct: true, hideNew: true, list: () => '<p class="hint left">Foto, video, audio e documenti di tutte le tue note, in un solo posto. Le note segrete non compaiono.</p>',
  main(el) {
    const M = mediaItems(), T = [['img', 'Foto', M.img.length], ['vid', 'Video', M.vid.length], ['aud', 'Audio', M.aud.length], ['docs', 'Documenti', M.docs.length]];
    $('#paneTools').innerHTML = '<button class="pill solid" data-mm="yt">+ Video YouTube</button>';
    const body = { img: () => M.img.length ? `<div class="mgal">${M.img.map((x, i) => `<button class="mph" data-mimg="${i}" style="animation-delay:${Math.min(i, 20) * 20}ms"><img src="${x.src}" alt="" loading="lazy"></button>`).join('')}</div>` : '<div class="mempty">Nessuna foto ancora. Aggiungile nelle note o come foto del giorno.</div>',
      vid: () => M.vid.length ? `<div class="gal">${M.vid.map(v => `<button class="gcard" data-mvid="${v.id}" data-t="${esc(v.t)}"><span class="gcov" style="background-image:url('https://i.ytimg.com/vi/${v.id}/hqdefault.jpg')"></span><b>${esc(v.t)}</b><small>${esc(titleOf(v.n))}</small></button>`).join('')}</div>` : '<div class="mempty">Nessun video. Nelle note scrivi “/video” oppure usa il pulsante qui sopra.</div>',
      aud: () => M.aud.length ? `<div class="rems">${M.aud.map(a => `<div class="rem"><div class="rtx"><b>${esc(a.t)}</b><small>${esc(titleOf(a.n))}</small><audio controls preload="none" src="${a.src}"></audio></div></div>`).join('')}</div>` : '<div class="mempty">Nessun audio. Registra un memo vocale dal microfono nella barra di una nota.</div>',
      docs: () => M.docs.length ? `<div class="rems">${M.docs.map((d, i) => `<button class="rem doc" data-mdoc="${i}"><span class="fi">${esc((d.f.name.split('.').pop() || '').slice(0, 4).toUpperCase())}</span><div class="rtx"><b>${esc(d.f.name)}</b><small>${esc(titleOf(d.n))} · ${size(d.f.size)}</small></div></button>`).join('')}</div>` : '<div class="mempty">Nessun documento allegato.</div>' };
    el.innerHTML = `<div class="mhead"><div><small>Multimedia</small><h2>La tua galleria</h2></div><div class="seg2" role="radiogroup">${T.map(([k, l, c]) => `<button data-mtab="${k}" role="radio" aria-checked="${ui.mediaTab === k}">${l} <small>${c}</small></button>`).join('')}</div></div>${body[ui.mediaTab]()}`;
    PANES.media.M = M;
  },
};
$('#pane').addEventListener('click', async e => {
  if (ui.sel.type !== 'media') return; const M = PANES.media.M, q = s => e.target.closest(s); let b;
  if ((b = q('[data-mtab]'))) { ui.mediaTab = b.dataset.mtab; Snd.play('tap'); renderMain(); }
  else if ((b = q('[data-mimg]'))) lightbox(M.img, +b.dataset.mimg);
  else if ((b = q('[data-mvid]'))) playYT(b.dataset.mvid, b.dataset.t);
  else if ((b = q('[data-mdoc]'))) { const d = M.docs[+b.dataset.mdoc]; if (/pdf/.test(d.f.type) || /\.pdf$/i.test(d.f.name)) openPDF(d.f); else { ui.sel = { type: 'all' }; openNote(d.n.id); } }
  else if (q('[data-mm=yt]')) { const t = Date.now(), n = { id: uid(), title: 'Video', html: '<p><br></p>', folderId: null, files: [], tags: ['video'], created: t, updated: t }; S.notes.unshift(n); save(); ui.sel = { type: 'all' }; openNote(n.id); setTimeout(() => { caretIn(ed.firstElementChild); insertYT(); }, 200); }
});
/* blocchi "/" multimediali */
BLOCKS.push({ id: 'yt', label: 'Video YouTube', sub: 'Guardalo accanto agli appunti', k: 'video youtube filmato', icon: ICX.media }, { id: 'cam', label: 'Scatta una foto', sub: 'Dalla fotocamera del dispositivo', k: 'foto fotocamera camera', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/></svg>' });
BLOCK_CMD.yt = () => insertYT(); BLOCK_CMD.cam = () => $('#camIn').click();
$('#camIn').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const src = await resizeImage(f); restore(); placeBlock(`<p><img src="${src}" alt="Foto"></p>`); Snd.play('done'); } catch (x) { toast(x.message); } });

/* =====================================================================
   AMBIENTI SONORI (generati in WebAudio, nessun file) + CONCENTRAZIONE
   ===================================================================== */
const AMB = { cur: null, nodes: [], timers: [], gain: null, vol: .5 };
const AMBS = [['pioggia', 'Pioggia'], ['camino', 'Camino'], ['biblioteca', 'Biblioteca'], ['mare', 'Mare'], ['bianco', 'Rumore bianco'], ['rosa', 'Rumore rosa'], ['marrone', 'Rumore marrone']];
function noiseBuf(c, kind) { const n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0, b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1;
    if (kind === 'brown') { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } else if (kind === 'pink') { b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .2; } else d[i] = w * .5; }
  return b; }
function ambStop() { AMB.timers.forEach(clearInterval); AMB.timers = []; AMB.nodes.forEach(n => { try { n.stop?.(); n.disconnect(); } catch (e) {} }); AMB.nodes = []; AMB.cur = null; }
function ambPlay(kind) {
  ambStop(); if (!kind) return; const c = Snd.init(); if (!c) return; AMB.cur = kind;
  AMB.gain = c.createGain(); AMB.gain.gain.value = 0; AMB.gain.connect(c.destination); AMB.gain.gain.linearRampToValueAtTime(AMB.vol * .6, c.currentTime + 1.5); AMB.nodes.push(AMB.gain);
  const src = (type, f) => { const s = c.createBufferSource(); s.buffer = noiseBuf(c, type); s.loop = true; let node = s; if (f) { const fl = c.createBiquadFilter(); Object.assign(fl, { type: f.t }); fl.frequency.value = f.f; if (f.q) fl.Q.value = f.q; s.connect(fl); node = fl; AMB.nodes.push(fl); } const g = c.createGain(); g.gain.value = f?.g ?? 1; node.connect(g).connect(AMB.gain); s.start(); AMB.nodes.push(s, g); return g; };
  const burst = (dur, f, v) => { const s = c.createBufferSource(); s.buffer = noiseBuf(c, 'white'); const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 2; const g = c.createGain(), t = c.currentTime; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(fl).connect(g).connect(AMB.gain); s.start(t); s.stop(t + dur + .05); };
  if (kind === 'bianco') src('white', { t: 'lowpass', f: 9000, g: .5 });
  if (kind === 'rosa') src('pink', { t: 'lowpass', f: 8000, g: .9 });
  if (kind === 'marrone') src('brown', { t: 'lowpass', f: 900, g: 1 });
  if (kind === 'pioggia') { src('pink', { t: 'highpass', f: 900, g: .5 }); src('brown', { t: 'lowpass', f: 400, g: .4 }); AMB.timers.push(setInterval(() => { for (let i = 0; i < 3; i++) if (Math.random() < .7) setTimeout(() => burst(.04, 2500 + Math.random() * 3000, .05 + Math.random() * .08), Math.random() * 200); }, 220)); }
  if (kind === 'camino') { src('brown', { t: 'lowpass', f: 300, g: 1 }); AMB.timers.push(setInterval(() => { if (Math.random() < .5) burst(.015 + Math.random() * .03, 1500 + Math.random() * 3500, .15 + Math.random() * .3); }, 140)); }
  if (kind === 'biblioteca') { src('brown', { t: 'lowpass', f: 250, g: .7 }); src('pink', { t: 'bandpass', f: 500, q: .7, g: .08 }); AMB.timers.push(setInterval(() => { if (Math.random() < .12) burst(.35, 3000, .03); }, 1500)); }
  if (kind === 'mare') { const g = src('brown', { t: 'lowpass', f: 700, g: .2 }); const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .09; lg.gain.value = .8; lfo.connect(lg).connect(g.gain); lfo.start(); AMB.nodes.push(lfo, lg); src('pink', { t: 'highpass', f: 2500, g: .05 }); }
}
function ambVol(v) { AMB.vol = v; prefs().ambVol = v; if (AMB.gain && Snd.ctx) AMB.gain.gain.setTargetAtTime(v * .6, Snd.ctx.currentTime, .2); }
/* timer di concentrazione */
ICX.focus = '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6M12 2v3"/></svg>';
const FT = { mode: 'work', left: 25 * 60, total: 25 * 60, run: false, t0: 0, iv: null, work: 25, brk: 5, rounds: 0 };
const ftFmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function ftTick() {
  const el = Math.floor((Date.now() - FT.t0) / 1000); FT.left = Math.max(0, FT.total - el);
  $('#fcTime').textContent = ftFmt(FT.left); $('#focusChip').style.setProperty('--p', (1 - FT.left / FT.total) * 100);
  { const wb = document.querySelector('[data-w=focus] .wbig'), ct = document.querySelector('.ni[data-t=focus] .ct'); if (wb) wb.textContent = ftFmt(FT.left); if (ct) ct.textContent = ftFmt(FT.left); }
  if (ui.sel.type === 'focus' && $('#ftTime')) { $('#ftTime').textContent = ftFmt(FT.left); $('#ftRing').style.setProperty('--p', (1 - FT.left / FT.total) * 100); }
  if (FT.left <= 0) ftDone();
}
function ftStart() { if (FT.run) return; FT.run = true; FT.t0 = Date.now() - (FT.total - FT.left) * 1000; FT.iv = setInterval(ftTick, 500); $('#focusChip').hidden = false; Snd.play('open'); if (prefs().ambFocus && FT.mode === 'work' && !AMB.cur) ambPlay(prefs().ambFocus); renderFocus(); }
function ftPause() { FT.run = false; clearInterval(FT.iv); renderFocus(); Snd.play('tap'); }
function ftReset(mode = FT.mode) { ftPause(); FT.mode = mode; FT.total = FT.left = (mode === 'work' ? FT.work : FT.brk) * 60; $('#fcTime').textContent = ftFmt(FT.left); $('#focusChip').hidden = true; renderFocus(); }
function ftDone() {
  clearInterval(FT.iv); FT.run = false; Snd.play('remind');
  if (FT.mode === 'work') { FT.rounds++; const d = dayInfo(dkey(), true); d.focus = (d.focus || 0) + FT.work; save(); toast(`Sessione completata: ${FT.work} minuti di concentrazione`); try { if (Notification.permission === 'granted') new Notification('Niktion', { body: 'Sessione completata. Pausa!' }); } catch (e) {} if (prefs().ambFocus) ambStop(); }
  else toast('Pausa finita: si riparte');
  ftReset(FT.mode === 'work' ? 'break' : 'work'); renderFocus();
}
function renderFocus() { if (ui.sel.type === 'focus' || ui.sel.type === 'home') renderMain(); renderNav(); }
$('#focusChip').addEventListener('click', () => navTo('focus'));
PANES.focus = {
  title: () => 'Concentrazione', direct: true, hideNew: true, list: () => '<p class="hint left">Timer a sessioni (lavoro e pausa) con suoni d’ambiente generati sul dispositivo. I minuti finiscono nelle statistiche del giorno.</p>',
  main(el) {
    const p = prefs(), today = dayInfo(dkey()).focus || 0, week = lastDays(7).reduce((a, k) => a + (dayInfo(k).focus || 0), 0);
    el.innerHTML = `<div class="mhead"><div><small>Concentrazione</small><h2>${FT.mode === 'work' ? 'Al lavoro' : 'Pausa'}</h2></div><div class="seg2" role="radiogroup">${[[25, 5], [50, 10], [15, 3]].map(([w, b]) => `<button data-ftp="${w}|${b}" role="radio" aria-checked="${FT.work === w}">${w}/${b}</button>`).join('')}</div></div>
      <div class="ftbox"><div class="ftring${FT.run ? ' run' : ''}" id="ftRing" style="--p:${(1 - FT.left / FT.total) * 100}"><b id="ftTime">${ftFmt(FT.left)}</b><small>${FT.mode === 'work' ? 'concentrazione' : 'pausa'} · sessione ${FT.rounds + 1}</small></div>
      <div class="ftctl"><button class="round big" data-ft="reset" aria-label="Ricomincia"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg></button><button class="round play" data-ft="go" aria-label="${FT.run ? 'Pausa' : 'Avvia'}">${FT.run ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>'}</button><button class="round big" data-ft="skip" aria-label="Salta alla fase successiva"><svg viewBox="0 0 24 24"><path d="M5 5l10 7-10 7zM19 5v14"/></svg></button></div></div>
      <div class="stgrid"><div class="stcard"><small>Oggi</small><b>${today}<i> min</i></b><span>di concentrazione</span></div><div class="stcard"><small>Ultimi 7 giorni</small><b>${week}<i> min</i></b><span>${(week / 60).toFixed(1).replace('.', ',')} ore</span></div></div>
      <h3 class="mlab">Suono d’ambiente</h3><div class="ambs">${[['', 'Silenzio'], ...AMBS].map(([k, l]) => `<button class="hab${(AMB.cur || '') === k ? ' on' : ''}" data-amb="${k}">${l}</button>`).join('')}</div>
      <label class="prate">Volume <input type="range" id="ambVol" min="0" max="1" step="0.05" value="${AMB.vol}"></label>
      <label class="srow ftauto"><span>Avvia l’ambiente con il timer</span><input type="checkbox" class="switch" id="ambAuto" ${p.ambFocus ? 'checked' : ''}></label>
      <p class="mnote">Su iPhone l’audio si ferma quando l’app va in secondo piano: è un limite delle web app. Il timer continua a contare.</p>`;
  },
};
$('#pane').addEventListener('click', e => {
  if (ui.sel.type !== 'focus') return; const q = x => e.target.closest(x); let b;
  if ((b = q('[data-ft]'))) ({ go: () => FT.run ? ftPause() : ftStart(), reset: () => ftReset(), skip: () => ftReset(FT.mode === 'work' ? 'break' : 'work') })[b.dataset.ft]();
  else if ((b = q('[data-ftp]'))) { const [w, br] = b.dataset.ftp.split('|').map(Number); FT.work = w; FT.brk = br; ftReset('work'); Snd.play('tap'); }
  else if ((b = q('[data-amb]'))) { ambPlay(b.dataset.amb); if (prefs().ambFocus) prefs().ambFocus = b.dataset.amb || null; save(); Snd.play('tap'); renderMain(); }
});
$('#pane').addEventListener('change', e => { if (e.target.id === 'ambAuto') { prefs().ambFocus = e.target.checked ? (AMB.cur || 'pioggia') : null; save(); } });
$('#pane').addEventListener('input', e => { if (e.target.id === 'ambVol') ambVol(+e.target.value); });
CMDS.push({ id: 'focus', l: 'Timer di concentrazione', k: 'pomodoro studio focus ambiente pioggia', run: () => navTo('focus') });
W.focus = { t: 'Concentrazione', ic: ICX.focus, body: () => `<div class="wth"><b class="wbig">${FT.run ? ftFmt(FT.left) : (dayInfo(dkey()).focus || 0) + ' min'}</b><span>${FT.run ? (FT.mode === 'work' ? 'in corso' : 'pausa') : 'oggi'}</span></div><button class="pill solid" data-hgo="focus">${FT.run ? 'Apri il timer' : 'Inizia una sessione'}</button>` };
WDEF.splice(3, 0, ['focus', 's']);
/* suono di apertura alla prima interazione */
addEventListener('pointerdown', () => setTimeout(() => Snd.play('start'), 40), { once: true });

/* =====================================================================
   STRUMENTI DI SCRITTURA — archivio, filtri, scorciatoie, statistiche, grafo
   ===================================================================== */
function pDate(v) { let m = v.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/); if (m) return new Date(+m[1], m[2] - 1, +(m[3] || 1)); m = v.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})$/); if (m) return new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], m[2] - 1, +m[1]); if (/^\d{4}$/.test(v)) return new Date(+v, 0, 1); return null; }
function parseQ(q) {
  const tests = [], labels = []; const text = q.replace(/(tag|cartella|prima|dopo|tipo|in):("[^"]+"|\S+)/g, (_, k, v) => { v = v.replace(/"/g, ''); let f;
    if (k === 'tag') { f = n => (n.tags || []).some(t => t.toLowerCase() === v); labels.push('#' + v); }
    else if (k === 'cartella') { f = n => (folder(n.folderId)?.name || '').toLowerCase().includes(v); labels.push('Cartella: ' + v); }
    else if (k === 'prima' || k === 'dopo') { const d = pDate(v); if (!d) return _; const t = d.getTime() + (k === 'prima' ? 0 : DAY); f = k === 'prima' ? n => n.updated < t : n => n.updated >= t - DAY; labels.push((k === 'prima' ? 'Prima del ' : 'Dal ') + d.toLocaleDateString('it-IT')); }
    else if (k === 'tipo' || k === 'in') { const T = { diario: n => !!n.day, foto: n => /<img/.test(n.html || '') || n.files.some(x => /^image/.test(x.type)), video: n => /class="yt"/.test(n.html || ''), pdf: n => n.files.some(x => /pdf/.test(x.type) || /\.pdf$/i.test(x.name)), todo: n => /class="todo"/.test(n.html || ''), fissate: n => !!n.pinned, archivio: n => !!n.archived, allegati: n => n.files.length > 0, memo: n => /class="memo"/.test(n.html || '') }; f = T[v]; if (!f) return _; labels.push(v[0].toUpperCase() + v.slice(1)); }
    tests.push(f); return ''; });
  return { text: text.trim().replace(/\s+/g, ' '), n: tests.length, labels, ok: n => tests.every(f => f(n)) };
}
/* archivia e duplica */
function setArchived(n, v) { n.archived = v || undefined; if (!v) delete n.archived; save(); Snd.play(v ? 'save' : 'open'); if (v && ui.noteId === n.id && ui.sel.type !== 'archive') ui.noteId = null; render(); toast(v ? 'Nota archiviata' : 'Nota ripristinata', { l: 'Annulla', run: () => setArchived(n, !v) }); }
function duplicate(n) { if (n.secret) { toast('Le note segrete non si duplicano'); return; } const t = Date.now(), c = { ...JSON.parse(JSON.stringify(n)), id: uid(), title: (n.title || 'Senza titolo') + ' (copia)', created: t, updated: t, hist: [], day: undefined, pinned: undefined }; delete c.day; delete c.pinned; S.notes.unshift(c); save(); Snd.play('create'); if (ui.sel.type === 'journal') ui.sel = { type: 'all' }; openNote(c.id); toast('Nota duplicata'); }
MORE.push(n => ({ sep: 1 }), n => ({ id: 'dup', label: 'Duplica la nota', off: n.secret }), n => ({ id: 'arch', label: n.archived ? 'Togli dall’archivio' : 'Archivia', sub: n.archived ? '' : 'Sparisce dagli elenchi, resta nella ricerca' }), n => ({ id: 'zen', label: 'Scrittura concentrata', sub: '⌘⌥F' }));
Object.assign(MORE_ACT, { dup: duplicate, arch: n => setArchived(n, !n.archived), zen: () => zen(true) });
const nav0 = NAVX.end; NAVX.end = item => `<div class="grp gap">${item('writing', null, ICX.pen, 'Scrittura', '')}${item('graph', null, ICX.graph, 'Mappa dei collegamenti', '')}${S.notes.some(n => n.archived) ? item('archive', null, ICX.arch, 'Archivio', S.notes.filter(n => n.archived).length) : ''}</div>` + nav0(item);
ICX.pen = '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
ICX.graph = '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="10" cy="18" r="2.5"/><path d="M8.3 7l7.4.6M7 8.3l2.2 7.4M16.4 10l-4.6 6"/></svg>';
ICX.arch = '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/></svg>';
/* scrittura concentrata */
function zen(on) { document.body.classList.toggle('zen', on); Snd.play(on ? 'mode' : 'close'); if (on) { go('main'); toast('Scrittura concentrata · Esc per uscire'); setTimeout(() => ed.focus(), 50); } }
/* parole scritte oggi */
const wc = h => (strip(h || '').match(/[\p{L}\p{N}’']+/gu) || []).length; let wcT = null; const wcLast = new Map();
ed.addEventListener('focus', () => { const n = cur(); if (n) wcLast.set(n.id, wc(n.html)); });
ed.addEventListener('input', () => { clearTimeout(wcT); wcT = setTimeout(() => { const n = cur(); if (!n) return; const now = wc(n.html), was = wcLast.get(n.id) ?? now, d = now - was; wcLast.set(n.id, now); if (d > 0 && d < 2000) { const di = dayInfo(dkey(), true), g = prefs().wordGoal || 0, before = di.words || 0; di.words = before + d; if (g && before < g && di.words >= g) { Snd.play('done'); toast(`Obiettivo raggiunto: ${g} parole oggi`); } save(); } }, 1200); });
PANES.writing = {
  title: () => 'Scrittura', direct: true, hideNew: true, list: () => '<p class="hint left">Quanto scrivi, quando scrivi, e un obiettivo quotidiano. Le parole si contano mentre scrivi, solo su questo dispositivo.</p>',
  main(el) {
    const g = prefs().wordGoal || 0, today = dayInfo(dkey()).words || 0, ks = lastDays(371), act = {}; S.notes.forEach(n => { if (n.secret) return; const k = dkey(new Date(n.created)); act[k] = (act[k] || 0) + 1; });
    const val = k => (S.days?.[k]?.words || 0) + (act[k] || 0) * 20, mx = Math.max(1, ...ks.map(val)), lvl = k => { const v = val(k); return !v ? 0 : v < mx * .25 ? 1 : v < mx * .5 ? 2 : v < mx * .75 ? 3 : 4; };
    const pad = (new Date(kdate(ks[0])).getDay() + 6) % 7, cells = [...Array(pad).fill(null), ...ks];
    const words = S.notes.filter(n => !n.secret).reduce((a, n) => a + wc(n.html), 0), week = lastDays(7).reduce((a, k) => a + (S.days?.[k]?.words || 0), 0);
    let run = 0; for (const k of [...ks].reverse()) { if (val(k)) run++; else if (k !== dkey()) break; }
    el.innerHTML = `<div class="mhead"><div><small>Scrittura</small><h2>${today} parole oggi</h2></div><button class="pill" data-wg>${g ? 'Obiettivo: ' + g : 'Imposta un obiettivo'}</button></div>
      ${g ? `<div class="wgoal"><span style="width:${Math.min(100, today / g * 100)}%"></span></div><p class="mnote">${today >= g ? 'Obiettivo di oggi raggiunto.' : `Mancano ${g - today} parole.`}</p>` : ''}
      <div class="stgrid"><div class="stcard"><small>Ultimi 7 giorni</small><b>${week}</b><span>parole scritte</span></div><div class="stcard"><small>In tutto</small><b>${words.toLocaleString('it-IT')}</b><span>parole in ${S.notes.filter(n => !n.secret).length} note</span></div><div class="stcard"><small>Giorni attivi di fila</small><b>${run}</b><span>con almeno una nota o parola</span></div></div>
      <h3 class="mlab">L’ultimo anno</h3><div class="heat" role="img" aria-label="Attività di scrittura nell’ultimo anno">${cells.map(k => k ? `<i class="h${lvl(k)}" title="${dayTitle(k)}: ${S.days?.[k]?.words || 0} parole${act[k] ? ', ' + act[k] + ' note nuove' : ''}"></i>` : '<i class="hx"></i>').join('')}</div>
      <p class="mnote heatleg">Meno <i class="h0"></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i> Più</p>`;
  },
};
$('#pane').addEventListener('click', async e => { if (ui.sel.type !== 'writing' || !e.target.closest('[data-wg]')) return; const v = await dialog({ title: 'Obiettivo di parole al giorno', input: String(prefs().wordGoal || 300), type: 'number', ok: 'Salva' }); if (v == null) return; prefs().wordGoal = Math.max(0, parseInt(v) || 0); save(); renderMain(); });
/* mappa dei collegamenti */
PANES.graph = {
  title: () => 'Mappa dei collegamenti', direct: true, hideNew: true, list: () => '<p class="hint left">Ogni punto è una nota, ogni linea un collegamento fatto con #. Tocca un punto per aprire la nota. Le note segrete non compaiono.</p>',
  main(el) {
    const ns = S.notes.filter(n => !n.secret && !n.archived), id = new Map(ns.map((n, i) => [n.id, i])), E = [];
    ns.forEach((n, i) => (n.html || '').replace(/data-ln="([^"]+)"/g, (_, t) => { if (id.has(t) && id.get(t) !== i) E.push([i, id.get(t)]); }));
    const deg = ns.map(() => 0); E.forEach(([a, b]) => { deg[a]++; deg[b]++; });
    const keep = ns.map((_, i) => deg[i] > 0); const V = ns.map((n, i) => ({ n, i, x: Math.cos(i * 2.4) * (100 + i * 3), y: Math.sin(i * 2.4) * (100 + i * 3), vx: 0, vy: 0 })).filter((_, i) => keep[i]);
    if (!V.length) { el.innerHTML = '<div class="mhead"><div><small>Mappa</small><h2>Nessun collegamento ancora</h2></div></div><div class="mempty">Scrivi # in una nota e scegline un’altra: qui vedrai come i tuoi pensieri si collegano.</div>'; return; }
    const at = new Map(V.map(v => [v.i, v])), L = E.filter(([a, b]) => at.has(a) && at.has(b)).map(([a, b]) => [at.get(a), at.get(b)]);
    for (let it = 0; it < 220; it++) { for (const a of V) for (const b of V) { if (a === b) continue; const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + .01, f = 2200 / d2; a.vx += dx * f / Math.sqrt(d2); a.vy += dy * f / Math.sqrt(d2); }
      for (const [a, b] of L) { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - 90) * .02; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f; }
      for (const v of V) { v.vx -= v.x * .004; v.vy -= v.y * .004; v.x += v.vx * .5; v.y += v.vy * .5; v.vx *= .6; v.vy *= .6; } }
    const xs = V.map(v => v.x), ys = V.map(v => v.y), x0 = Math.min(...xs) - 70, y0 = Math.min(...ys) - 40, w = Math.max(...xs) - x0 + 70, h = Math.max(...ys) - y0 + 40;
    el.innerHTML = `<div class="mhead"><div><small>Mappa</small><h2>${V.length} note collegate</h2></div><span class="mnote">${L.length} collegamenti</span></div><svg class="graph" viewBox="${x0} ${y0} ${w} ${h}" role="img" aria-label="Mappa dei collegamenti tra le note">${L.map(([a, b]) => `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`).join('')}${V.map((v, k) => `<g class="gn" data-gn="${v.n.id}" tabindex="0" role="button" style="animation-delay:${Math.min(k, 30) * 25}ms"><circle cx="${v.x}" cy="${v.y}" r="${6 + Math.min(10, deg[v.i] * 2)}"/><text x="${v.x}" y="${v.y + 22 + Math.min(10, deg[v.i] * 2)}">${esc(titleOf(v.n).slice(0, 26))}</text></g>`).join('')}</svg>`;
  },
};
$('#pane').addEventListener('click', e => { const g = ui.sel.type === 'graph' && e.target.closest('[data-gn]'); if (g) { ui.sel = { type: 'all' }; openNote(g.dataset.gn); } });
$('#pane').addEventListener('keydown', e => { const g = ui.sel.type === 'graph' && e.key === 'Enter' && e.target.closest('[data-gn]'); if (g) { ui.sel = { type: 'all' }; openNote(g.dataset.gn); } });
/* importa Markdown */
const mdIn = Object.assign(document.createElement('input'), { type: 'file', accept: '.md,.markdown,.txt,text/markdown,text/plain', multiple: true, hidden: true }); document.body.append(mdIn);
mdIn.addEventListener('change', async () => { const fs = [...mdIn.files]; mdIn.value = ''; let last = null;
  for (const f of fs) { if (f.size > 2e6) { toast(f.name + ': file troppo grande'); continue; } const t = await f.text(), m = t.match(/^\s*#\s+(.+)$/m), body = m ? t.replace(m[0], '') : t, now = Date.now();
    last = { id: uid(), title: (m ? m[1] : f.name.replace(/\.(md|markdown|txt)$/i, '')).trim().slice(0, 200), html: cleanHTML(mdx(body)) || '<p><br></p>', folderId: ui.sel.type === 'folder' ? ui.sel.id : null, files: [], tags: ['importata'], created: now, updated: now }; S.notes.unshift(last); }
  if (!last) return; save(); Snd.play('done'); ui.sel = { type: 'all' }; openNote(last.id); toast(fs.length > 1 ? `${fs.length} note importate` : 'Nota importata'); });
/* modelli aggiuntivi */
DEFAULT_TPL.push({ id: 't-lez', name: 'Lezione', title: 'Lezione', html: '<p><b>Materia:</b> </p><p><b>Docente:</b> </p><p><b>Data:</b> </p><h2>Argomenti</h2><ul><li><br></li></ul><h2>Appunti</h2><p><br></p><h2>Parole chiave</h2><p><br></p><h2>Domande da fare</h2><ul class="todo"><li><br></li></ul><h2>Riassunto in 3 righe</h2><p><br></p>' });
DB_TPL.push({ id: 'shoot', name: 'Shooting', props: [['Shooting', 'title'], ['Cliente', 'contact'], ['Data', 'date'], ['Luogo', 'place'], ['Tipo', 'status', st('Foto', 'Video', 'Foto e video')], ['Stato', 'status', st('Da organizzare', 'Confermato', 'Scattato', 'In editing', 'Consegnato')], ['Compenso', 'number', null, '€']] });
/* scorciatoie da tastiera (Mac: ⌘⌥, Windows: Ctrl+Alt) */
const KEYS = [['KeyN', 'Nuova nota', () => $('#newNote').hidden ? (navTo('all'), $('#newNote').click()) : $('#newNote').click()], ['KeyT', 'Pagina di oggi', () => openDay(dkey())], ['KeyH', 'Home', () => navTo('home')], ['KeyF', 'Scrittura concentrata', () => cur() && zen(!document.body.classList.contains('zen'))], ['KeyA', 'Archivia la nota', () => cur() && !cur().secret && setArchived(note(ui.noteId), !note(ui.noteId).archived)], ['KeyD', 'Duplica la nota', () => cur() && duplicate(note(ui.noteId))], ['KeyP', 'Timer di concentrazione', () => navTo('focus')], ['KeyS', 'Cerca', () => { go('list'); $('#q').focus(); }]];
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('zen')) { zen(false); return; }
  const mod = (e.metaKey || e.ctrlKey) && e.altKey; if (!mod) { if ((e.metaKey || e.ctrlKey) && e.key === '/') { e.preventDefault(); showKeys(); } return; }
  const k = KEYS.find(x => x[0] === e.code); if (k) { e.preventDefault(); k[2](); }
});
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
function showKeys() { sheet('Scorciatoie da tastiera', [{ id: '', label: (isMac ? '⌘' : 'Ctrl') + ' K', sub: 'Cerca e comandi' }, { id: '', label: (isMac ? '⌘' : 'Ctrl') + ' J', sub: 'Magie della nota' }, ...KEYS.map(([c, l]) => ({ id: '', label: (isMac ? '⌘⌥ ' : 'Ctrl Alt ') + c.slice(3), sub: l })), { id: '', label: 'Esc', sub: 'Chiude pannelli e la scrittura concentrata' }]); }
CMDS.push({ id: 'zen', l: 'Scrittura concentrata', k: 'zen focus distrazioni', run: () => cur() ? zen(true) : toast('Apri prima una nota') }, { id: 'imd', l: 'Importa file Markdown', k: 'importa md testo', run: () => mdIn.click() }, { id: 'keys', l: 'Scorciatoie da tastiera', k: 'tasti shortcut', run: showKeys }, { id: 'writing', l: 'Statistiche di scrittura', k: 'parole obiettivo', run: () => navTo('writing') }, { id: 'graph', l: 'Mappa dei collegamenti', k: 'grafo link', run: () => navTo('graph') }, { id: 'arch', l: 'Archivio', k: 'archiviate', run: () => navTo('archive') }, { id: 'filt', l: 'Aiuto sui filtri di ricerca', k: 'tag: cartella: prima: dopo: tipo:', run: () => dialog({ title: 'Filtri di ricerca', text: 'Scrivili nella ricerca, anche insieme a parole:\n\ntag:idee\ncartella:università\ndopo:2026-11-01  ·  prima:15/12/2026\ntipo:diario · foto · video · pdf · todo · memo · fissate · allegati · archivio\n\nEsempio: tipo:foto dopo:2026-12 mare', ok: 'Ho capito', noCancel: 1 }) });
/* promemoria di backup (solo un avviso, nessun invio) */
setTimeout(function bkNag() { if (!$('#toast').hidden) return setTimeout(bkNag, 7000); const p = prefs(), n = S.notes.length; if (!S.sample && n >= 3 && (!p.lastBackup || Date.now() - p.lastBackup > 14 * DAY) && sessionStorage.getItem('nkBk') !== '1') { try { sessionStorage.setItem('nkBk', '1'); } catch (e) {} toast(p.lastBackup ? 'Ultimo backup più di due settimane fa' : 'Non hai ancora fatto un backup', { l: 'Esporta', run: () => $('#bkExport').click() }); } }, 4000);

/* =====================================================================
   ACCESSIBILITÀ — focus nelle finestre, movimento ridotto, testo grande
   ===================================================================== */
(() => {
  const MODALS = ['#dlg', '#sheet', '#cmdk', '#lightbox', '#magicPanel'], back = new Map();
  const foc = el => [...el.querySelectorAll('button:not([disabled]),input:not([type=hidden]):not([disabled]),select,textarea,a[href],[tabindex]:not([tabindex="-1"]),[contenteditable=true]')].filter(x => x.offsetParent || x === document.activeElement);
  const top = () => MODALS.map(s => $(s)).filter(el => el && !el.hidden).pop();
  new MutationObserver(ms => ms.forEach(m => { const el = m.target; if (!MODALS.some(x => el.matches(x))) return;
    if (!el.hidden && !back.has(el)) { back.set(el, document.activeElement); el.setAttribute('aria-modal', el.id === 'magicPanel' ? 'false' : 'true'); setTimeout(() => { if (!el.contains(document.activeElement)) (foc(el).find(x => x.matches('input,textarea,select')) || foc(el)[0])?.focus?.({ preventScroll: true }); }, 60); }
    else if (el.hidden && back.has(el)) { const b = back.get(el); back.delete(el); if (b?.isConnected && !top()) b.focus?.({ preventScroll: true }); }
  })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('keydown', e => { if (e.key !== 'Tab') return; const el = top(); if (!el || el.id === 'magicPanel') return; const f = foc(el); if (!f.length) return;
    if (!el.contains(document.activeElement)) { e.preventDefault(); f[0].focus(); return; }
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } });
})();
function applyA11y() { const p = prefs(); const sq = $('#setQuote'); if (sq) sq.innerHTML = `<option value="">Frasi predefinite</option>` + S.folders.map(f => `<option value="${f.id}"${f.id === p.quoteFolder ? ' selected' : ''}>${esc(f.name)}</option>`).join(''); document.documentElement.classList.toggle('rm', !!p.motion); document.documentElement.classList.toggle('big', !!p.big); const m = $('#setMotion'), b = $('#setBig'); if (m) m.checked = !!p.motion; if (b) b.checked = !!p.big; }
$('#setQuote').addEventListener('change', e => { prefs().quoteFolder = e.target.value || null; save(); Snd.play('tap'); if (ui.sel.type === 'home') renderMain(); });
$('#setMotion').addEventListener('change', e => { prefs().motion = e.target.checked || undefined; save(); applyA11y(); Snd.play('tap'); });
$('#setBig').addEventListener('change', e => { prefs().big = e.target.checked || undefined; save(); applyA11y(); Snd.play('tap'); });

/* =====================================================================
   v3.1 — note vuote, diario, frasi, database nelle note, gesti
   ===================================================================== */
/* una nota senza titolo, testo, immagini o allegati non viene conservata */
function isEmptyNote(n) {
  if (!n || n.secret || n.pinned || n.files?.length) return false;
  const tt = (n.title || '').trim(); if (tt && !(n.day && tt === dayTitle(n.day))) return false;
  const h = n.html || ''; if (strip(h).trim() || /<(img|figure|audio|video|iframe|table|hr|canvas|a)\b/i.test(h)) return false;
  if (S.notes.some(x => x.parent === n.id || (x.html || '').includes(n.id))) return false;
  if (S.books.some(b => b.chapters.includes(n.id)) || (S.dbs || []).some(d => d.rows.some(r => r.noteId === n.id)) || (S.reminders || []).some(r => r.noteId === n.id)) return false;
  return true;
}
let lastOpen = null;
function dropLeft() { if (lastOpen && lastOpen !== ui.noteId) { const n = note(lastOpen); if (isEmptyNote(n)) { S.notes = S.notes.filter(x => x !== n); if ($('#editor').dataset.id === n.id) $('#editor').dataset.id = ''; save(); } } lastOpen = ui.noteId; }
addEventListener('pagehide', () => { const n = note(ui.noteId); if (isEmptyNote(n)) { S.notes = S.notes.filter(x => x !== n); try { DB.put('state', S); } catch (e) {} } });
function migrateV31() {
  const n0 = S.notes.length; S.notes = S.notes.filter(n => !isEmptyNote(n)); const gone = n0 - S.notes.length;
  (S.dbs || []).forEach(d => d.props.forEach(p => { if (p.type === 'text' && /^(luogo|indirizzo|posto|location|dove)$/i.test(p.name.trim())) p.type = 'place'; }));
  quoteFolder(); if (gone) save();
}
/* diario: selezione multipla ed eliminazione */
ui.jsel = null;
const jbase = PANES.journal.list;
PANES.journal.list = function () {
  if (!ui.jsel) return `<div class="jtools"><button class="pill" data-js="on" aria-label="Seleziona pagine da eliminare">${ICX.trash}Seleziona ed elimina</button></div>` + jbase();
  const all = S.notes.filter(n => n.day && !n.secret).sort((a, b) => b.day.localeCompare(a.day));
  return `<div class="selbar"><button class="pill" data-js="x">Annulla</button><button class="pill" data-js="all">${ui.jsel.size === all.length && all.length ? 'Nessuna' : 'Tutte'}</button><button class="pill red" data-js="del"${ui.jsel.size ? '' : ' disabled'}>${ICX.trash}Elimina${ui.jsel.size ? ' (' + ui.jsel.size + ')' : ''}</button></div>` +
    (all.map(n => `<button class="it jpick${ui.jsel.has(n.id) ? ' picked' : ''}" data-jp="${n.id}" aria-pressed="${ui.jsel.has(n.id)}"><span class="jck">${ui.jsel.has(n.id) ? '✓' : ''}</span><span class="cinfo"><h3>${esc(dayTitle(n.day))}</h3><div class="sn">${esc(strip(n.html).slice(0, 90)) || '<i>Pagina vuota</i>'}</div></span></button>`).join('') || '<p class="hint">Nessuna pagina nel diario.</p>');
};
$('#items').addEventListener('click', async e => {
  if (ui.sel.type !== 'journal') return; const b = e.target.closest('[data-js],[data-jp]'); if (!b) return; e.stopPropagation(); e.preventDefault();
  const all = S.notes.filter(n => n.day && !n.secret);
  if (b.dataset.jp) { ui.jsel.has(b.dataset.jp) ? ui.jsel.delete(b.dataset.jp) : ui.jsel.add(b.dataset.jp); Snd.play('tap'); }
  else ({ on: () => { ui.jsel = new Set(); Snd.play('open'); }, x: () => { ui.jsel = null; Snd.play('close'); }, all: () => { ui.jsel = ui.jsel.size === all.length ? new Set() : new Set(all.map(n => n.id)); Snd.play('tap'); },
    del: async () => { const k = ui.jsel.size; if (!k) return; if (await dialog({ title: `Eliminare ${k} ${k === 1 ? 'pagina' : 'pagine'}?`, text: 'Finiscono in “Eliminati”: puoi recuperarle per 30 giorni. Umore e abitudini dei giorni restano.', ok: 'Elimina', danger: true }) !== '__ok') return;
      S.notes.filter(n => ui.jsel.has(n.id)).forEach(n => { toTrash('note', n); S.notes.filter(x => x.parent === n.id).forEach(x => delete x.parent); S.books.forEach(bk => bk.chapters = bk.chapters.filter(c => c !== n.id)); });
      S.notes = S.notes.filter(n => !ui.jsel.has(n.id)); if (ui.jsel.has(ui.noteId)) ui.noteId = null; ui.jsel = null; save(); Snd.play('del'); toast(`${k} ${k === 1 ? 'pagina eliminata' : 'pagine eliminate'}`); render(); } })[b.dataset.js]?.();
  renderList();
}, true);
/* saluto e frasi della Home */
const greeting = h => h >= 5 && h < 13 ? 'Buongiorno' : h >= 13 && h < 18 ? 'Buon pomeriggio' : 'Buonasera';
function quoteFolder() {
  const p = prefs(); if (p.quoteFolder && folder(p.quoteFolder)) return folder(p.quoteFolder); if (p.quoteInit) return null;
  const f = { id: uid(), name: 'Frasi del giorno' }, t = Date.now(); S.folders.push(f);
  S.notes.push({ id: uid(), title: 'Frasi', html: PHRASES.map(x => `<p>${esc(x)}</p>`).join('') + '<p>Aggiungi qui le tue frasi: una per riga. Le vedrai nella Home, una diversa ogni 10 secondi.</p>', folderId: f.id, files: [], created: t, updated: t });
  p.quoteFolder = f.id; p.quoteInit = 1; save(); return f;
}
function quotesAll() { const f = folder(prefs().quoteFolder), out = []; if (f) S.notes.filter(n => n.folderId === f.id && !n.secret && !n.archived).forEach(n => { const d = document.createElement('div'); d.innerHTML = n.html || ''; d.querySelectorAll('p,li,blockquote,h1,h2,h3').forEach(b => { if (b.querySelector('p,li')) return; const t = b.textContent.trim(); if (t.length > 2 && t.length < 300 && !/^Aggiungi qui le tue frasi/.test(t)) out.push(t); }); }); return out.length ? out : PHRASES; }
let lastQ = ''; function heroQuote() { const q = quotesAll(); let t = q[Math.floor(Math.random() * q.length)]; if (q.length > 1) while (t === lastQ) t = q[Math.floor(Math.random() * q.length)]; return lastQ = t; }
setInterval(() => { if (ui.sel.type !== 'home' || document.hidden) return; const hq = document.querySelector('.hero .hq'), hg = document.querySelector('.hero .hg'); if (hg) hg.textContent = greeting(new Date().getHours());
  if (!hq || ui.homeEdit) return; const t = heroQuote(); if (reduced()) { hq.textContent = t; return; } hq.classList.add('qout'); setTimeout(() => { hq.textContent = t; hq.classList.remove('qout'); hq.classList.add('qin'); setTimeout(() => hq.classList.remove('qin'), 500); }, 350); }, 10000);
async function pickQuoteFolder() { const r = await sheet('Da quale cartella prendo le frasi?', [...S.folders.map(f => ({ id: f.id, label: f.name, sub: f.id === prefs().quoteFolder ? 'In uso' : `${S.notes.filter(n => n.folderId === f.id).length} note` })), { sep: 1 }, { id: '__none', label: 'Frasi predefinite di Niktion' }]); if (!r) return; prefs().quoteFolder = r === '__none' ? null : r; save(); applyA11y(); Snd.play('tap'); if (ui.sel.type === 'home') renderMain(); toast('Frasi aggiornate'); }
$('#pane').addEventListener('click', e => { if (ui.sel.type === 'home' && e.target.closest('[data-hquote]')) pickQuoteFolder(); });
/* database dentro le note */
ICX.pinmap = '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const mapsUrl = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const relRow = (p, id) => { const d = dbOf(p.rel), r = d?.rows.find(x => x.id === id); return r ? { d, r, t: rowTitle(d, r) } : null; };
const relChips = (p, v, cell) => (v || []).map(id => relRow(p, id)).filter(Boolean).map(x => `<button class="relc" data-relgo="${x.d.id}|${x.r.id}" title="Apri in ${esc(x.d.name)}">${esc(x.t)}</button>`).join(cell ? ' ' : '');
async function pickRel(d, r, p) {
  const t = dbOf(p.rel); if (!t) { toast('Il database collegato non esiste più'); return; }
  for (;;) { const cur0 = r.c[p.id] || []; const k = await sheet(`${p.name}: righe di “${t.name}”`, [...t.rows.map(x => ({ id: x.id, label: (cur0.includes(x.id) ? '✓ ' : '') + rowTitle(t, x) })), { sep: 1 }, { id: '__new', label: '+ Nuova riga in ' + t.name }]); if (!k) break;
    if (k === '__new') { const name = await dialog({ title: 'Nuova riga in ' + t.name, input: '', ph: 'Titolo', ok: 'Aggiungi' }); if (!name) continue; const nr = { id: uid(), c: { [titleProp(t).id]: name.trim() }, created: Date.now() }; t.rows.push(nr); r.c[p.id] = [...cur0, nr.id]; }
    else r.c[p.id] = cur0.includes(k) ? cur0.filter(x => x !== k) : [...cur0, k];
    if (!r.c[p.id].length) delete r.c[p.id]; save(); Snd.play('tap'); }
  if (rowCtx) openRow(rowCtx.d, rowCtx.r, false, rowCtx.only);
}
function goRow(dbId, rowId) { const d = dbOf(dbId), r = d?.rows.find(x => x.id === rowId); if (!d) return; navTo('db', d.id); if (r) setTimeout(() => openRow(d, r), 120); }
function cellOrRow(d, row, pid) {
  const p = pid && d.props.find(x => x.id === pid); Snd.play('open');
  if (!p || p.type === 'title') return openRow(d, row);
  if (p.type === 'check') { if (row.c[p.id]) delete row.c[p.id]; else row.c[p.id] = true; save(); Snd.play('tap'); render(); return; }
  if (p.type === 'rel') { rowCtx = null; return pickRel(d, row, p).then(() => render()); }
  openRow(d, row, false, p.id);
}
const dbLink = id => `<a class="lk dbl" data-ldb="${id}" contenteditable="false">▦ ${esc(dbOf(id)?.name || 'Database')}</a>`;
function renderEmbeds(root) {
  root.querySelectorAll('figure.dbe').forEach(f => { const d = dbOf(f.dataset.db);
    f.innerHTML = !d ? '<div class="dbeh"><b>Database eliminato</b></div>' : `<div class="dbeh"><span class="wgi">${ICX.db}</span><b>${esc(d.name)}</b><small>${d.rows.length} ${d.rows.length === 1 ? 'riga' : 'righe'}</small><button class="pill" data-dbeadd>+ Riga</button><button class="pill" data-dbeopen>Apri</button></div>${d.rows.length ? DBV.table(d).replace('<tr class="addr">', '<tr class="addr" hidden>') : '<p class="mnote">Ancora vuoto: aggiungi la prima riga.</p>'}`; });
  root.querySelectorAll('[data-ldb]').forEach(a => { const d = dbOf(a.dataset.ldb); a.classList.toggle('broken', !d); if (d) a.textContent = '▦ ' + d.name; });
}
ed.addEventListener('click', e => {
  const l = e.target.closest('[data-ldb]'); if (l) { e.preventDefault(); if (dbOf(l.dataset.ldb)) navTo('db', l.dataset.ldb); return; }
  const f = e.target.closest('figure.dbe'); if (!f) return; const d = dbOf(f.dataset.db); if (!d) return; e.preventDefault();
  const pl = e.target.closest('a.plc'); if (pl) { open(pl.href, '_blank', 'noopener'); return; }
  const rg = e.target.closest('[data-relgo]'); if (rg) { const [db, row] = rg.dataset.relgo.split('|'); goRow(db, row); return; }
  if (e.target.closest('[data-dbeopen]')) { navTo('db', d.id); return; }
  if (e.target.closest('[data-dbeadd]')) { newRow(d); return; }
  if (e.target.closest('th')) { editProps(d).then(() => renderEmbeds(ed)); return; }
  const tr = e.target.closest('[data-row]'); if (tr) { const row = d.rows.find(x => x.id === tr.dataset.row); if (row) cellOrRow(d, row, e.target.closest('td[data-pid]')?.dataset.pid); }
});
async function makeDb(tplId, name) { const tp = DB_TPL.find(x => x.id === tplId); const d = { id: uid(), name: name.trim(), view: 'table', created: Date.now(), props: tp.props.map(([n, type, opts, unit]) => ({ id: uid(), name: n, type, ...(opts ? { opts: opts.map(o => ({ ...o })) } : {}), ...(unit ? { unit } : {}) })), rows: [] }; (S.dbs ||= []).push(d); save(); return d; }
BLOCKS.push({ id: 'dbe', label: 'Database', sub: 'Nuovo o già esistente, dentro la nota', k: 'database tabella kanban progetti', icon: ICX.db });
BLOCK_CMD.dbe = async () => {
  const ex = S.dbs || []; const w = ex.length ? await sheet('Database nella nota', [{ id: '__new', label: '+ Nuovo database' }, { sep: 1 }, ...ex.map(x => ({ id: x.id, label: x.name, sub: `${x.rows.length} righe` }))]) : '__new'; if (!w) return;
  let d = dbOf(w); if (w === '__new') { const t = await sheet('Nuovo database', DB_TPL.map(x => ({ id: x.id, label: x.name, sub: x.props.slice(1).map(p => p[0]).join(' · ') }))); if (!t) return; const name = await dialog({ title: 'Nome del database', input: t === 'empty' ? (cur()?.title || '') : DB_TPL.find(x => x.id === t).name, ok: 'Crea' }); if (!name) return; d = await makeDb(t, name); }
  restore(); placeBlock(`<figure class="dbe" contenteditable="false" data-db="${d.id}"></figure>`); renderEmbeds(ed); ed.dispatchEvent(new Event('input')); renderNav(); Snd.play('create');
};
/* telefono: scorri dal bordo sinistro per aprire il menu */
(() => { let s = null;
  const free = el => !el.closest('#ed,.content,.dbscroll,.kan,.heat,.mgal,.gal,input,textarea,select,[contenteditable=true],#vplayer,#vinyl,#rowdlg,#sheet,#dlg');
  document.addEventListener('touchstart', e => { s = null; if (innerWidth > 760 || e.touches.length !== 1 || !$('#lightbox').hidden || document.body.dataset.view === 'side') return; const t = e.touches[0];
    if (t.clientX < 44 || free(e.target)) s = { x: t.clientX, y: t.clientY, edge: t.clientX < 44 }; }, { passive: true, capture: true });
  document.addEventListener('touchmove', e => { if (!s) return; const t = e.touches[0], dx = t.clientX - s.x, dy = Math.abs(t.clientY - s.y); if (dy > 40 || dx < -20) { s = null; return; } if (dx > (s.edge ? 50 : 90) && dx > dy * 2) { s = null; Snd.play('move'); go('side'); } }, { passive: true, capture: true });
  addEventListener('touchend', () => s = null, { passive: true });
})();

/* =====================================================================
   VINILI — raccolte di brani YouTube, lettore ufficiale sempre visibile
   ===================================================================== */
const vinyls = () => (S.vinyls ||= []);
const VN = { tab: 'search', q: '', res: null, open: null, queue: null, qi: 0, cur: null, loading: false };
const VCOL = ['#4E2E1E', '#8C5A3C', '#2F4F6F', '#5B3F72', '#2F6B4F', '#9A3B3B', '#B07A2A'];
function vnShow(on = true) { const v = $('#vinyl'); if (on) { v.hidden = false; v.classList.remove('closing'); v.classList.add('pop'); setTimeout(() => v.classList.remove('pop'), 450); Snd.play('open'); vnRender(); setTimeout(() => $('#vnQ')?.focus(), 80); } else { v.classList.add('closing'); setTimeout(() => { v.hidden = true; v.classList.remove('closing'); }, 200); Snd.play('close'); } }
$('#openVinyl').addEventListener('click', () => vnShow($('#vinyl').hidden));
$('#vnClose').addEventListener('click', () => vnShow(false));
$('#vinylChip').addEventListener('click', () => vnShow(true));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#vinyl').hidden && $('#dlg').hidden && $('#sheet').hidden) vnShow(false); });
async function ytSearch(q) {
  const key = prefs().ytKey; if (!key) return null;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=15&q=${encodeURIComponent(q)}`, { headers: { 'x-goog-api-key': key } });
  if (!r.ok) throw new Error(r.status === 403 ? 'La chiave non è abilitata per YouTube Data API v3, oppure la quota di oggi è finita.' : r.status === 400 ? 'Chiave non valida.' : 'Ricerca non riuscita (' + r.status + ').');
  return (await r.json()).items.map(x => ({ id: x.id.videoId, t: x.snippet.title.replace(/&#39;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&'), ch: x.snippet.channelTitle }));
}
const vthumb = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const trackRow = (t, acts) => `<div class="vtr${VN.cur?.id === t.id ? ' on' : ''}"><button class="vplay" data-vplay="${t.id}" data-t="${esc(t.t)}"><img src="${vthumb(t.id)}" alt="" loading="lazy"><span>▶</span></button><div class="vtx"><b>${esc(t.t)}</b>${t.ch ? `<small>${esc(t.ch)}</small>` : ''}</div>${acts}</div>`;
function vnRender() {
  $('#vinyl').querySelectorAll('[data-vtab]').forEach(b => b.setAttribute('aria-selected', b.dataset.vtab === VN.tab));
  const nw = $('#vnNow'); nw.hidden = !VN.cur; if (VN.cur) { const q = VN.queue; nw.innerHTML = `<span class="vdisc spin"${q ? ` style="--vc:${q.color}"` : ''}></span><div class="vtx"><small>${q ? 'Dal vinile ' + esc(q.name) : 'In riproduzione'}</small><b>${esc(VN.cur.t)}</b></div>${q ? `<button class="round" data-vn="prev" aria-label="Brano precedente">‹</button><button class="round" data-vn="next" aria-label="Brano successivo">›</button>` : ''}<button class="pill solid" data-vadd="${VN.cur.id}" data-t="${esc(VN.cur.t)}">+ Aggiungi a vinile</button>`; }
  const b = $('#vnBody');
  if (VN.tab === 'search') {
    const key = !!prefs().ytKey;
    b.innerHTML = `<form class="vsearch" id="vnForm"><input id="vnQ" type="search" placeholder="${key ? 'Cerca una canzone su YouTube' : 'Cerca su YouTube o incolla un link'}" value="${esc(VN.q)}" autocomplete="off" enterkeyhint="search"><button class="pill solid">${key ? 'Cerca' : 'Vai'}</button></form>` +
      (VN.loading ? '<p class="mnote">Cerco…</p>' : VN.err ? `<p class="mnote err">${esc(VN.err)}</p>` : '') +
      (VN.res ? (VN.res.map(t => trackRow(t, `<button class="pill" data-vadd="${t.id}" data-t="${esc(t.t)}">+ Vinile</button>`)).join('') || '<p class="mnote">Nessun risultato.</p>') : '') +
      (!key ? `<div class="vhelp"><p>Senza chiave, “Vai” apre la ricerca di YouTube in una nuova scheda: copia il link del brano e incollalo qui sopra, parte subito.</p><p>Per cercare direttamente qui serve una chiave gratuita di Google per <b>YouTube Data API v3</b>. Resta solo su questo dispositivo e non entra nei backup.</p><button class="pill" data-vkey>Inserisci la chiave</button></div>` : `<p class="mnote">Ricerca con la tua chiave YouTube. <button class="wlink inl" data-vkey>Cambia o rimuovi</button></p>`);
  } else if (!VN.open) {
    b.innerHTML = `<div class="vgrid">${vinyls().map(v => `<button class="vcard" data-vopen="${v.id}"><span class="vdisc big" style="--vc:${v.color}"></span><b>${esc(v.name)}</b><small>${v.tracks.length} ${v.tracks.length === 1 ? 'brano' : 'brani'}</small></button>`).join('')}<button class="vcard add" data-vnew><span class="vdisc big ghost"></span><b>Nuovo vinile</b><small>Dagli un nome</small></button></div>`;
  } else {
    const v = vinyls().find(x => x.id === VN.open); if (!v) { VN.open = null; return vnRender(); }
    b.innerHTML = `<div class="vhead"><button class="pill" data-vback>‹ Vinili</button><span class="vdisc" style="--vc:${v.color}"></span><h3>${esc(v.name)}</h3><button class="pill solid" data-vplayall="${v.id}"${v.tracks.length ? '' : ' disabled'}>▶ Riproduci</button><button class="pill" data-vshuf="${v.id}"${v.tracks.length > 1 ? '' : ' disabled'}>Casuale</button><button class="pill" data-vedit="${v.id}">⋯</button></div>` +
      (v.tracks.map((t, i) => trackRow(t, `<button class="round sm" data-vup="${i}" aria-label="Sposta su"${i ? '' : ' disabled'}>↑</button><button class="round sm" data-vrm="${i}" aria-label="Togli dal vinile">✕</button>`)).join('') || '<p class="mnote">Ancora vuoto. Cerca un brano e premi “+ Vinile”.</p>');
  }
  const ch = $('#vinylChip'); ch.hidden = !VN.cur; if (VN.cur) $('#vcT').textContent = VN.cur.t;
}
function vnPlay(t, queue, qi = 0) {
  VN.cur = t; VN.queue = queue || null; VN.qi = qi; playYT(t.id, t.t, 0, true); vnRender(); Snd.play('start');
}
function vnNext(d = 1) { const q = VN.queue; if (!q?.list?.length) return; VN.qi = (VN.qi + d + q.list.length) % q.list.length; vnPlay(q.list[VN.qi], q, VN.qi); }
window.addEventListener('yt-ended', () => { if (VN.queue && VN.cur) vnNext(1); });
async function addToVinyl(id, t) {
  const r = await sheet('Aggiungi a vinile', [...vinyls().map(v => ({ id: v.id, label: v.name, sub: v.tracks.some(x => x.id === id) ? 'Già dentro' : `${v.tracks.length} brani` })), { sep: 1 }, { id: '__new', label: '+ Nuovo vinile' }]); if (!r) return;
  let v = vinyls().find(x => x.id === r);
  if (r === '__new') { const n = await dialog({ title: 'Nome del vinile', input: '', ph: 'Es. Sera, Studio, In macchina', ok: 'Crea' }); if (!n) return; v = { id: uid(), name: n.trim(), color: VCOL[vinyls().length % VCOL.length], tracks: [], created: Date.now(), updated: Date.now() }; vinyls().push(v); }
  if (v.tracks.some(x => x.id === id)) { toast('Questo brano è già in “' + v.name + '”'); return; }
  v.tracks.push({ id, t, added: Date.now() }); v.updated = Date.now(); save(); Snd.play('done'); toast(`Aggiunto a “${v.name}”`); vnRender();
}
$('#vinyl').addEventListener('submit', async e => {
  e.preventDefault(); const q = $('#vnQ').value.trim(); if (!q) return; VN.q = q; VN.err = '';
  const id = ytId(q); if (id) { const t = navigator.onLine ? await ytTitle(id) : 'Brano'; VN.res = [{ id, t }]; vnPlay({ id, t }); return; }
  if (!prefs().ytKey) { open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), '_blank', 'noopener'); return; }
  VN.loading = true; vnRender(); try { VN.res = await ytSearch(q); } catch (x) { VN.err = x.message; VN.res = null; } VN.loading = false; vnRender();
});
$('#vinyl').addEventListener('click', async e => {
  const q = s => e.target.closest(s); let b;
  if ((b = q('[data-vtab]'))) { VN.tab = b.dataset.vtab; VN.open = null; Snd.play('tap'); vnRender(); }
  else if ((b = q('[data-vplay]'))) { const v = VN.open && vinyls().find(x => x.id === VN.open), i = v ? v.tracks.findIndex(t => t.id === b.dataset.vplay) : -1; vnPlay({ id: b.dataset.vplay, t: b.dataset.t }, v && i >= 0 ? { id: v.id, name: v.name, color: v.color, list: [...v.tracks] } : VN.queue, i >= 0 ? i : 0); if (!v) VN.queue = null; }
  else if ((b = q('[data-vadd]'))) addToVinyl(b.dataset.vadd, b.dataset.t);
  else if ((b = q('[data-vn]'))) vnNext(b.dataset.vn === 'next' ? 1 : -1);
  else if ((b = q('[data-vopen]'))) { VN.open = b.dataset.vopen; Snd.play('open'); vnRender(); }
  else if (q('[data-vback]')) { VN.open = null; Snd.play('close'); vnRender(); }
  else if (q('[data-vnew]')) { const n = await dialog({ title: 'Nuovo vinile', input: '', ph: 'Es. Sera, Studio, In macchina', ok: 'Crea' }); if (!n) return; const v = { id: uid(), name: n.trim(), color: VCOL[vinyls().length % VCOL.length], tracks: [], created: Date.now(), updated: Date.now() }; vinyls().push(v); save(); Snd.play('create'); VN.open = v.id; vnRender(); }
  else if ((b = q('[data-vplayall],[data-vshuf]'))) { const v = vinyls().find(x => x.id === (b.dataset.vplayall || b.dataset.vshuf)); let list = [...v.tracks]; if (b.dataset.vshuf) list = list.map(x => [Math.random(), x]).sort((a, c) => a[0] - c[0]).map(x => x[1]); vnPlay(list[0], { id: v.id, name: v.name, color: v.color, list }, 0); }
  else if ((b = q('[data-vup]'))) { const v = vinyls().find(x => x.id === VN.open), i = +b.dataset.vup; [v.tracks[i - 1], v.tracks[i]] = [v.tracks[i], v.tracks[i - 1]]; v.updated = Date.now(); save(); Snd.play('move'); vnRender(); }
  else if ((b = q('[data-vrm]'))) { const v = vinyls().find(x => x.id === VN.open), i = +b.dataset.vrm, t = v.tracks.splice(i, 1)[0]; v.updated = Date.now(); save(); Snd.play('del'); vnRender(); toast('Brano tolto', { l: 'Annulla', run: () => { v.tracks.splice(i, 0, t); save(); vnRender(); } }); }
  else if ((b = q('[data-vedit]'))) { const v = vinyls().find(x => x.id === b.dataset.vedit), a = await sheet(v.name, [{ id: 'ren', label: 'Rinomina' }, { id: 'col', label: 'Cambia colore' }, { id: 'del', label: 'Elimina vinile', danger: 1 }]);
    if (a === 'ren') { const n = await dialog({ title: 'Rinomina', input: v.name, ok: 'Salva' }); if (n) v.name = n.trim(); }
    else if (a === 'col') v.color = VCOL[(VCOL.indexOf(v.color) + 1) % VCOL.length];
    else if (a === 'del') { if (await dialog({ title: `Eliminare “${v.name}”?`, text: `${v.tracks.length} brani escono dal vinile. I video restano su YouTube.`, ok: 'Elimina', danger: true }) !== '__ok') return; S.vinyls = vinyls().filter(x => x !== v); VN.open = null; Snd.play('del'); }
    else return; v.updated = Date.now(); save(); vnRender(); }
  else if (q('[data-vkey]')) { const k = await dialog({ title: 'Chiave YouTube Data API v3', text: 'Creala gratis su console.cloud.google.com: nuovo progetto → abilita “YouTube Data API v3” → Credenziali → Crea chiave API. Ogni ricerca usa una piccola parte della quota gratuita giornaliera. Lascia vuoto per rimuoverla.', input: prefs().ytKey || '', password: true, ok: 'Salva' }); if (k == null) return; if (k.trim()) prefs().ytKey = k.trim(); else delete prefs().ytKey; save(); Snd.play('tap'); vnRender(); }
});
CMDS.push({ id: 'vinyl', l: 'Vinili: musica', k: 'musica canzoni youtube vinile playlist', run: () => vnShow(true) });

/* =====================================================================
   SINCRONIZZAZIONE CIFRATA — il server conserva solo dati illeggibili
   Chiave: PBKDF2-SHA256 (600.000 giri) dalla password di sincronizzazione.
   Sul dispositivo resta una chiave AES non esportabile e un gettone d'accesso;
   la password non viene mai salvata né inviata.
   ===================================================================== */
const SYNC_URL = 'https://poetic-linen-cod-64.hostingersite.com/nk-sync.php';
const SY = { key: null, tok: null, busy: false, t: null, again: false, msg: '' };
const syc = () => prefs().sync;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function syDerive(pw, space) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('niktion-sync|' + space), iterations: 600000 }, raw, 512);
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key, tok: hex(bits.slice(32)) };
}
async function syLoad() { if (SY.key) return true; const k = await DB.get('syncKey'); if (k?.key) { SY.key = k.key; SY.tok = k.tok; return true; } return false; }
const SY_SKIP = ['aiKey', 'aiModels', 'ytKey', 'sync'];
function syPayload() { const o = JSON.parse(JSON.stringify(S)); o.prefs = { ...(o.prefs || {}) }; SY_SKIP.forEach(k => delete o.prefs[k]); delete o.sample; return o; }
async function syPack(obj) {
  let data = new TextEncoder().encode(JSON.stringify(obj)), gz = 0;
  if (window.CompressionStream) { try { data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); gz = 1; } catch (e) {} }
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new Uint8Array([1, gz]) }, SY.key, data));
  const out = new Uint8Array(14 + ct.length); out.set([1, gz]); out.set(iv, 2); out.set(ct, 14); return out;
}
async function syUnpack(buf) {
  const u = new Uint8Array(buf), gz = u[1]; let data = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(2, 14), additionalData: new Uint8Array([u[0], gz]) }, SY.key, u.slice(14)));
  if (gz) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(data));
}
async function syFetch(method, body, base) {
  const c = syc(); const r = await fetch(c.url || SYNC_URL, { method, cache: 'no-store', headers: { 'X-Space': c.space, 'X-Token': SY.tok, ...(method === 'PUT' ? { 'X-Base': String(base), 'Content-Type': 'application/octet-stream' } : {}) }, body });
  return r;
}
/* unione a tre vie: locale, remoto, ultima versione comune */
const J = x => JSON.stringify(x ?? null);
function pick(l, r, b, isNote) {
  const jl = J(l), jr = J(r); if (jl === jr) return l; const jb = J(b); if (jl === jb) return r; if (jr === jb) return l;
  if (l && r && typeof l === 'object' && !Array.isArray(l)) {
    if (l.rows && r.rows && l.props) return { ...r, ...l, props: mergeArr(l.props, r.props, b?.props), rows: mergeArr(l.rows, r.rows, b?.rows) };
    if (l.updated != null && r.updated != null) { const [win, lose] = (r.updated > l.updated) ? [r, l] : [l, r]; if (isNote && lose.html != null && lose.html !== win.html) return { ...win, hist: [...(win.hist || []), { t: lose.updated, title: lose.title, html: lose.html }].slice(-20) }; return win; }
  }
  return l;
}
function mergeArr(L = [], R = [], B = [], key = x => x.id, isNote) {
  const ml = new Map(L.map(x => [key(x), x])), mr = new Map(R.map(x => [key(x), x])), mb = new Map((B || []).map(x => [key(x), x])), out = [], seen = new Set();
  const one = k => { if (seen.has(k)) return; seen.add(k); const l = ml.get(k), r = mr.get(k), b = mb.get(k);
    if (l && r) out.push(pick(l, r, b, isNote));
    else if (l) { if (!b || J(l) !== J(b)) out.push(l); }   // remoto l'ha eliminato: resta solo se qui è cambiato
    else if (r) { if (!b || J(r) !== J(b)) out.push(r); } };
  R.forEach(x => { const k = key(x); if (!ml.has(k) && !mb.has(k)) one(k); }); L.forEach(x => one(key(x))); R.forEach(x => one(key(x)));
  return out;
}
function mergeMap(L = {}, R = {}, B = {}) { const o = {}; new Set([...Object.keys(L), ...Object.keys(R)]).forEach(k => { const l = L[k], r = R[k], b = B?.[k]; if (l !== undefined && r !== undefined) { const v = pick(l, r, b); o[k] = J(l) !== J(r) && J(l) !== J(b) && J(r) !== J(b) && typeof l === 'object' && !Array.isArray(l) ? { ...r, ...l } : v; } else if (l !== undefined) { if (b === undefined || J(l) !== J(b)) o[k] = l; } else if (b === undefined || J(r) !== J(b)) o[k] = r; }); return o; }
const SY_ARR = { notes: 1, folders: 0, books: 0, contacts: 0, habits: 0, templates: 0, dbs: 0, reminders: 0, vinyls: 0 };
function merge3(L, R, B) {
  B = B || {}; const o = {};
  new Set([...Object.keys(L), ...Object.keys(R)]).forEach(k => {
    if (k in SY_ARR) o[k] = mergeArr(L[k], R[k], B[k], x => x.id, !!SY_ARR[k]);
    else if (k === 'trash') o[k] = mergeArr(L[k], R[k], B[k], x => `${x.kind}:${x.item?.id}:${x.at}`);
    else if (k === 'days' || k === 'prefs') o[k] = mergeMap(L[k], R[k], B[k]);
    else o[k] = pick(L[k], R[k], B[k]);
  });
  return o;
}
function syApply(m) {
  const curId = ui.noteId, before = J(note(curId)?.html), keep = { aiKey: S.prefs?.aiKey, aiModels: S.prefs?.aiModels, ytKey: S.prefs?.ytKey, sync: S.prefs?.sync };
  Object.keys(S).forEach(k => { if (!(k in m) && k !== 'prefs' && k !== 'sample') delete S[k]; });
  Object.assign(S, m); S.prefs = { ...m.prefs }; Object.entries(keep).forEach(([k, v]) => { if (v !== undefined) S.prefs[k] = v; }); delete S.sample;
  if (curId && !note(curId) && !contact(curId)) ui.noteId = null;
  if (curId && note(curId) && J(note(curId).html) !== before && document.activeElement !== ed) $('#editor').dataset.id = '';
  DB.put('state', S); applyPrefs(); render();
}
async function syncNow(why) {
  const c = syc(); if (!c?.on || !navigator.onLine) return; if (SY.busy) { SY.again = true; return; } if (!(await syLoad())) { syStatus('Serve la password di sincronizzazione su questo dispositivo'); return; }
  SY.busy = true; syStatus('Sincronizzo…');
  try {
    for (let tries = 0; tries < 3; tries++) {
      const g = await syFetch('GET'); let rev = 0, remote = null;
      if (g.status === 403) throw new Error('Password o codice di sincronizzazione non corretti');
      if (g.status === 200) { rev = +g.headers.get('X-Rev') || 0; remote = await syUnpack(await g.arrayBuffer()); } else if (g.status !== 404) throw new Error('Il server ha risposto ' + g.status);
      const local = syPayload(), base = await DB.get('syncBase');
      const merged = remote ? merge3(local, remote, rev === c.rev ? base : base) : local;
      if (J(merged) !== J(local)) syApply(merged);
      if (!remote || J(merged) !== J(remote)) { const p = await syFetch('PUT', await syPack(merged), rev); if (p.status === 409) continue; if (!p.ok) throw new Error(p.status === 413 ? 'Troppi dati per il server (foto e allegati pesanti)' : 'Invio non riuscito (' + p.status + ')'); rev = +p.headers.get('X-Rev') || rev + 1; }
      DB.put('syncBase', merged); c.rev = rev; c.at = Date.now(); DB.put('state', S); syStatus(''); break;
    }
  } catch (e) { syStatus(e.message === 'Failed to fetch' ? 'Server non raggiungibile: riprovo più tardi' : e.message, true); }
  SY.busy = false; if (SY.again) { SY.again = false; syncSoon(1500); }
}
function syncSoon(ms = 4000) { if (!syc()?.on || SY.applying) return; clearTimeout(SY.t); SY.t = setTimeout(() => syncNow('save'), ms); }
window.nkSaved = () => syncSoon();
addEventListener('online', () => syncSoon(500));
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncSoon(300); });
function syStatus(t, err) { SY.msg = t; SY.err = !!err; fillSync(); }
function fillSync() {
  const c = syc(), el = $('#syncBox'); if (!el) return; const when = c?.at ? new Date(c.at).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  el.innerHTML = c?.on ? `<p class="synst${SY.err ? ' err' : ''}">${esc(SY.msg || (when ? 'Ultima sincronizzazione: ' + when : 'Attiva, in attesa della prima sincronizzazione'))}</p><div class="syncbtn"><button class="pill solid" data-sy="now">Sincronizza ora</button><button class="pill" data-sy="code">Codice per l’altro dispositivo</button><button class="pill" data-sy="off">Disattiva qui</button></div>`
    : `<p class="synst">Spenta. Le note restano solo su questo dispositivo.</p><div class="syncbtn"><button class="pill solid" data-sy="new">Attiva (primo dispositivo)</button><button class="pill" data-sy="join">Collega a uno spazio esistente</button></div>`;
}
async function syAskPw(confirm2) {
  const pw = await dialog({ title: 'Password di sincronizzazione', text: 'Cifra le note prima che lascino il dispositivo. Usa la stessa su telefono e computer. Non viene salvata: se la dimentichi, la copia online non si può aprire (quella sul dispositivo resta).', input: '', password: true, ok: 'Avanti' }); if (!pw) return null;
  if (pw.length < 8) { toast('Almeno 8 caratteri'); return null; }
  if (confirm2) { const p2 = await dialog({ title: 'Ripeti la password', input: '', password: true, ok: 'Attiva' }); if (p2 !== pw) { toast('Le due password non coincidono'); return null; } }
  return pw;
}
async function syStart(space, pw, joining) {
  syStatus('Preparo la chiave…'); const d = await syDerive(pw, space); SY.key = d.key; SY.tok = d.tok;
  prefs().sync = { on: false, space, url: SYNC_URL, rev: 0 };
  try { const g = await syFetch('GET'); if (g.status === 403) { SY.key = SY.tok = null; delete prefs().sync; syStatus(''); toast('Codice o password non corretti'); Snd.play('err'); return false; } if (joining && g.status === 404) { SY.key = SY.tok = null; delete prefs().sync; syStatus(''); toast('Nessuno spazio con questo codice'); return false; } }
  catch (e) { SY.key = SY.tok = null; delete prefs().sync; syStatus(''); toast('Server non raggiungibile: controlla la connessione'); return false; }
  prefs().sync.on = true; DB.put('syncKey', { key: d.key, tok: d.tok }); DB.put('syncBase', null);
  if (joining && S.sample) { S.notes = []; S.contacts = []; S.folders = []; S.books = []; delete S.sample; }
  save(); await syncNow('start'); if (SY.err) return false; toast(joining ? 'Collegato: le note arrivano qui' : 'Sincronizzazione attiva'); return true;
}
$('#set').addEventListener('click', async e => {
  const b = e.target.closest('[data-sy]'); if (!b) return; const a = b.dataset.sy;
  if (a === 'now') syncNow('manual');
  else if (a === 'new') { const pw = await syAskPw(true); if (!pw) return; const sp = hex(crypto.getRandomValues(new Uint8Array(16))); if (await syStart(sp, pw)) syShowCode(); }
  else if (a === 'join') { const code = await dialog({ title: 'Codice di sincronizzazione', text: 'Lo trovi sull’altro dispositivo: Impostazioni → Sincronizzazione → Codice.', input: '', ph: '32 caratteri', ok: 'Avanti' }); if (!code) return; const sp = code.toLowerCase().replace(/[^a-f0-9]/g, ''); if (sp.length !== 32) { toast('Il codice deve avere 32 caratteri'); return; } const pw = await syAskPw(false); if (!pw) return; if (!(await syStart(sp, pw, true))) { save(); fillSync(); } }
  else if (a === 'code') syShowCode();
  else if (a === 'off') { if (await dialog({ title: 'Disattivare la sincronizzazione qui?', text: 'Le note restano su questo dispositivo e la copia online resta com’è. Per riattivare servirà di nuovo codice e password.', ok: 'Disattiva', danger: true }) !== '__ok') return; prefs().sync.on = false; SY.key = SY.tok = null; DB.put('syncKey', null); save(); fillSync(); }
});
function syShowCode() { const c = syc().space.match(/.{4}/g).join('-'); dialog({ title: 'Codice di sincronizzazione', text: `${c}\n\nSull’altro dispositivo: Impostazioni → Sincronizzazione → “Collega a uno spazio esistente”, poi questo codice e la stessa password. Il codice da solo non basta per leggere le note.`, ok: 'Copia il codice', noCancel: 1 }).then(r => { if (r) navigator.clipboard?.writeText(c).then(() => toast('Codice copiato'), () => {}); }); }
$('#openSet').addEventListener('click', () => setTimeout(fillSync, 30));

const MAGIE = [
  { id: 'flash', name: 'Flash card', desc: 'Ogni capitolo diventa una carta: davanti il titolo, dietro il contenuto. Girale, scorrile o mescolale per studiare.',
    icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="13" height="15" rx="2"/><path d="M8 3h11a2 2 0 012 2v12"/></svg>' },
  { id: 'ai', name: 'Assistente AI', desc: 'Domande sul libro: riassunti, punti chiave e link diretti al passaggio giusto. Puoi importare Word e PDF.',
    icon: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>' },
  { id: 'quiz', name: 'Quiz', desc: 'Domande a scelta multipla create dai tuoi capitoli, con punteggio. Ottimo per verificare cosa ricordi.',
    icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17h.01"/></svg>' },
  { id: 'voice', name: 'Ascolta', desc: 'Il libro letto ad alta voce, capitolo per capitolo, con velocità regolabile. Per ripassare camminando o in viaggio.',
    icon: '<svg viewBox="0 0 24 24"><path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/></svg>' },
  { id: 'progress', name: 'Segnalibro', desc: 'Ricorda dove eri arrivata, segna i capitoli letti e stima quanto tempo ti manca per finire.',
    icon: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>' },
];
const magia = id => MAGIE.find(m => m.id === id);
ui.bookTab = 'read';
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const chapterViews = b => b.chapters.map(note).filter(Boolean).map((n, k) => ({ n, v: view(n), k }));
const words = t => (t.match(/[\p{L}\d’']+/gu) || []).length;

/* --- scelta delle magie --- */
function pickMagic(b) {
  return new Promise(res => {
    const box = $('#mg'), sel = new Set(b.magic || []);
    const draw = () => { $('#mgList').innerHTML = MAGIE.map(m => `<button class="mgi${sel.has(m.id) ? ' on' : ''}" data-mg="${m.id}" aria-pressed="${sel.has(m.id)}"><span class="mgic">${m.icon}</span><span><b>${m.name}</b><small>${m.desc}</small></span><span class="mgck" aria-hidden="true"></span></button>`).join(''); };
    draw(); box.classList.remove('closing'); box.hidden = false; Snd.play('tap');
    $('#mgList').onclick = e => { const t = e.target.closest('[data-mg]'); if (!t) return; sel.has(t.dataset.mg) ? sel.delete(t.dataset.mg) : sel.add(t.dataset.mg); Snd.play(sel.has(t.dataset.mg) ? 'link' : 'tap'); draw(); };
    const close = () => { b.magic = MAGIE.map(m => m.id).filter(id => sel.has(id)); save(); box.classList.add('closing'); setTimeout(() => { box.hidden = true; box.classList.remove('closing'); }, 190); $('#mgDone').onclick = null; box.onclick = null; res(); };
    $('#mgDone').onclick = close; box.onclick = e => { if (e.target === box) close(); };
  });
}

/* --- schede in alto nel libro --- */
function renderTabs(b) {
  const tabs = [['read', 'Leggi'], ...(b.magic || []).map(id => [id, magia(id)?.name])].filter(t => t[1]);
  $('#bkTabs').innerHTML = tabs.map(([id, l]) => `<button role="tab" data-tab="${id}" aria-selected="${ui.bookTab === id}">${esc(l)}</button>`).join('') +
    `<button class="tabmg" data-act="magic" title="Magie del libro" aria-label="Magie del libro"><svg viewBox="0 0 24 24"><path d="M5 19L15 9M14 4v3M19 9h3M18.5 5.5l-2 2M10 3l.7 1.8L12.5 5.5l-1.8.7L10 8l-.7-1.8L7.5 5.5l1.8-.7z"/></svg></button>`;
  $('#bkCopy').hidden = $('#bkAdd').hidden = ui.bookTab !== 'read';
}
$('#bkTabs').addEventListener('click', async e => {
  const t = e.target.closest('[data-tab]'), b = book(ui.sel.id);
  if (t && t.dataset.tab !== ui.bookTab) { ui.bookTab = t.dataset.tab; Snd.play('tap'); renderBook(); bookEnter(); }
  if (e.target.closest('[data-act=magic]')) { await pickMagic(b); if (!b.magic.includes(ui.bookTab)) ui.bookTab = 'read'; renderBook(); }
});
const bookEnter = () => { const el = $('#book'); el.scrollTop = 0; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); };
const MAGIC_RENDER = {};

/* ================= FLASH CARD ================= */
const FC = { bookId: null, deck: [], i: 0, flip: false, rand: false, todo: false };
function cardData(it) {
  if (!it.v) return { front: 'Capitolo segreto', desc: 'Sbloccalo per vedere questa carta', back: '<p class="lockedp">Contenuto cifrato.</p>' };
  const d = document.createElement('div'); d.innerHTML = it.v.html || ''; let desc = '';
  const f = d.firstElementChild; if (f && /^H[12]$/.test(f.tagName)) { desc = f.textContent.trim(); f.remove(); }
  return { front: it.v.title || 'Senza titolo', desc, back: d.innerHTML.trim() || '<p class="lockedp">Nessun testo sul retro.</p>' };
}
function fcBuild(b) {
  const keep = FC.deck[FC.i]?.n.id; let items = chapterViews(b);
  if (FC.todo) items = items.filter(x => !(b.known || {})[x.n.id]);
  if (FC.srs) { const t = dkey(); items = items.filter(x => !(b.srs || {})[x.n.id] || b.srs[x.n.id].due <= t); }
  if (FC.rand) shuffle(items);
  FC.deck = items; FC.bookId = b.id; FC.flip = false;
  const k = items.findIndex(x => x.n.id === keep); FC.i = k >= 0 && !FC.rand ? k : 0;
}
MAGIC_RENDER.flash = (b, dir) => {
  if (FC.bookId !== b.id) { FC.i = 0; FC.deck = []; fcBuild(b); }
  const all = chapterViews(b), known = b.known || {}, nk = all.filter(x => known[x.n.id]).length;
  const it = FC.deck[FC.i];
  let h = `<div class="mhead"><div><small>Flash card</small><h2>${esc(b.title)}</h2></div><div class="mtools">
    <button class="pill${FC.rand ? ' solid' : ''}" data-fc="rand" aria-pressed="${FC.rand}">Casuale</button>
    <button class="pill${FC.todo ? ' solid' : ''}" data-fc="todo" aria-pressed="${FC.todo}">Da ripassare</button><button class="pill${FC.srs ? ' solid' : ''}" data-fc="srs" aria-pressed="${!!FC.srs}" title="Ripetizione dilazionata: solo le carte da ripassare oggi">Ripasso di oggi</button></div></div>
    <div class="fcprog"><span style="width:${all.length ? nk / all.length * 100 : 0}%"></span></div>
    <p class="mnote">${nk} di ${all.length} carte sapute</p>`;
  if (!it && FC.srs) h += '<div class="mempty">Nessuna carta da ripassare oggi. Torna domani: le carte che sai si ripresentano dopo 1, 2, 4, 8 e 16 giorni.</div>';
  else if (!it) h += `<div class="mempty">${all.length ? 'Hai segnato tutte le carte come sapute. Togli “Da ripassare” per rivederle tutte.' : 'Il libro non ha ancora capitoli: aggiungine uno per creare la prima carta.'}</div>`;
  else {
    const c = cardData(it);
    h += `<div class="fcstage"><div class="fcard${FC.flip ? ' flip' : ''}${dir ? ' in-' + dir : ''}" id="fcCard" role="button" tabindex="0" aria-label="Carta: ${esc(c.front)}. Tocca per girarla">
      <div class="fin"><div class="ff fr"><small>Carta ${FC.i + 1} di ${FC.deck.length}${known[it.n.id] ? ' · saputa' : ''}</small><b>${esc(c.front)}</b>${c.desc ? `<em>${esc(c.desc)}</em>` : ''}<span class="fhint">Tocca per girare · scorri per cambiare</span></div>
      <div class="ff bk"><div class="bkin cbody">${c.back}</div></div></div></div></div>
      <div class="fcnav"><button class="round big" data-fc="prev" aria-label="Carta precedente">${SV.up.replace('M6 15l6-6 6 6', 'M15 6l-6 6 6 6')}</button>
      ${known[it.n.id] ? `<button class="pill" data-fc="unknow">Da ripassare</button>` : `<button class="pill solid" data-fc="know">Lo so</button>`}
      <button class="round big" data-fc="next" aria-label="Carta successiva">${SV.up.replace('M6 15l6-6 6 6', 'M9 6l6 6-6 6')}</button></div>`;
  }
  $('#book').innerHTML = h;
};
function fcGo(d) { const b = book(ui.sel.id); if (!FC.deck.length) return; FC.i = (FC.i + d + FC.deck.length) % FC.deck.length; FC.flip = false; Snd.play('move'); MAGIC_RENDER.flash(b, d > 0 ? 'r' : 'l'); }
function fcFlip() { const c = $('#fcCard'); if (!c) return; FC.flip = !FC.flip; c.classList.toggle('flip', FC.flip); c.classList.remove('in-r', 'in-l'); Snd.play('tap'); }
$('#book').addEventListener('click', e => {
  if (ui.bookTab !== 'flash') return;
  const a = e.target.closest('[data-fc]'), b = book(ui.sel.id);
  if (!a) { if (e.target.closest('#fcCard') && !fcSwiped) fcFlip(); return; }
  const k = a.dataset.fc, it = FC.deck[FC.i];
  if (k === 'prev') fcGo(-1); else if (k === 'next') fcGo(1);
  else if (k === 'srs') { FC.srs = !FC.srs; fcBuild(b); Snd.play('tap'); MAGIC_RENDER.flash(b); }
  else if (k === 'rand' || k === 'todo') { FC[k] = !FC[k]; fcBuild(b); Snd.play('tap'); MAGIC_RENDER.flash(b); }
  else if (k === 'know' || k === 'unknow') {
    b.known ||= {}; if (k === 'know') b.known[it.n.id] = 1; else delete b.known[it.n.id];
    { b.srs ||= {}; const cur0 = b.srs[it.n.id] || { box: 0 }, box = k === 'know' ? Math.min(5, cur0.box + 1) : 0, dd = new Date(); dd.setDate(dd.getDate() + [1, 1, 2, 4, 8, 16][box]); b.srs[it.n.id] = { box, due: dkey(dd) }; }
    save();
    Snd.play(k === 'know' ? 'done' : 'tap');
    if (k === 'know') { if (FC.todo) { fcBuild(b); MAGIC_RENDER.flash(b, 'r'); } else fcGo(1); } else MAGIC_RENDER.flash(b);
  }
});
let fcX = null, fcSwiped = false;
$('#book').addEventListener('pointerdown', e => { if (ui.bookTab === 'flash' && e.target.closest('#fcCard')) { fcX = e.clientX; fcSwiped = false; } });
$('#book').addEventListener('pointerup', e => { if (fcX == null) return; const dx = e.clientX - fcX; fcX = null; if (Math.abs(dx) > 50) { fcSwiped = true; fcGo(dx < 0 ? 1 : -1); setTimeout(() => fcSwiped = false, 50); } });
$('#book').addEventListener('keydown', e => { if (ui.bookTab === 'flash' && e.target.id === 'fcCard' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fcFlip(); } });
document.addEventListener('keydown', e => {
  if (ui.sel.type !== 'book' || ui.bookTab !== 'flash' || $('#reader').hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  if (e.key === 'ArrowRight') fcGo(1); else if (e.key === 'ArrowLeft') fcGo(-1);
});

/* ================= QUIZ ================= */
const QZ = { bookId: null, q: null, score: 0, n: 0, done: false };
function qzNew(b) {
  const items = chapterViews(b).filter(x => x.v && strip(cardData(x).back).length > 8);
  if (items.length < 4) return null;
  const right = items[Math.floor(Math.random() * items.length)];
  const opts = shuffle([right, ...shuffle(items.filter(x => x !== right)).slice(0, 3)]).map(x => ({ id: x.n.id, t: strip(cardData(x).back).slice(0, 150) + (strip(cardData(x).back).length > 150 ? '…' : '') }));
  return { title: cardData(right).front, right: right.n.id, opts, pick: null };
}
MAGIC_RENDER.quiz = b => {
  if (QZ.bookId !== b.id) Object.assign(QZ, { bookId: b.id, q: qzNew(b), score: 0, n: 0 });
  let h = `<div class="mhead"><div><small>Quiz</small><h2>${esc(b.title)}</h2></div><div class="mtools"><span class="score">${QZ.score} / ${QZ.n}</span><button class="pill" data-qz="reset">Ricomincia</button></div></div>`;
  if (!QZ.q) h += `<div class="mempty">Servono almeno 4 capitoli con del testo per creare un quiz.</div>`;
  else {
    const q = QZ.q;
    h += `<div class="qzq pop"><small>Domanda ${QZ.n + (q.pick ? 0 : 1)}</small><h3>Quale testo corrisponde a “${esc(q.title)}”?</h3></div><div class="qzopts">` +
      q.opts.map((o, i) => { const st = !q.pick ? '' : o.id === q.right ? ' ok' : o.id === q.pick ? ' no' : ' dim';
        return `<button class="qzo pop${st}" style="animation-delay:${i * 60}ms" data-qz="${o.id}" ${q.pick ? 'disabled' : ''}><span class="qzl">${'ABCD'[i]}</span><span>${esc(o.t)}</span>${st === ' ok' ? '<b>Giusta</b>' : st === ' no' ? '<b>Sbagliata</b>' : ''}</button>`; }).join('') + '</div>' +
      (q.pick ? `<div class="fcnav"><button class="pill solid" data-qz="next">Prossima domanda</button></div>` : '');
  }
  $('#book').innerHTML = h;
};
$('#book').addEventListener('click', e => {
  if (ui.bookTab !== 'quiz') return;
  const a = e.target.closest('[data-qz]'); if (!a) return; const b = book(ui.sel.id), k = a.dataset.qz;
  if (k === 'reset') { QZ.bookId = null; Snd.play('tap'); }
  else if (k === 'next') { QZ.q = qzNew(b); Snd.play('move'); }
  else if (QZ.q && !QZ.q.pick) { QZ.q.pick = k; QZ.n++; if (k === QZ.q.right) { QZ.score++; Snd.play('done'); } else Snd.play('err'); }
  MAGIC_RENDER.quiz(b);
});

/* ================= ASCOLTA (lettura ad alta voce) =================
   Due motori: la voce naturale “Paola” (Piper, rete neurale che gira sul dispositivo, in un worker)
   e le voci di sistema. Il testo viene diviso in frasi; tra una frase e l'altra una pausa che
   dipende dalla punteggiatura e dalla struttura (titoli, paragrafi, elenchi). */
const PAOLA = { model: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/it/it_IT/paola/medium/it_IT-paola-medium.onnx' };
PAOLA.cfg = PAOLA.model + '.json';
const RD = { items: [], idx: 0, on: false, src: null, token: 0, buf: new Map(), w: null, ready: false, loading: false, prog: {}, avail: null, installed: null, ac: null, node: null, timer: null, wait: new Map() };
const ttsOk = () => 'speechSynthesis' in window || RD.installed;
const rate = () => prefs().ttsRate || 1;
const fmtR = r => String(Math.round(r * 100) / 100).replace('.', ',') + '×';
/* —— testo: pulizia e divisione in frasi —— */
const ABBR = [[/\bp\.\s?es\./gi, 'per esempio'], [/\bad es\./gi, 'ad esempio'], [/\bes\.(?=\s)/gi, 'esempio'], [/\b(ecc|etc)\.(?=\s+[A-ZÀ-Ý]|\s*$)/g, 'eccetera.'], [/\b(ecc|etc)\./gi, 'eccetera'], [/\bpagg\./gi, 'pagine'], [/\bpag\./gi, 'pagina'], [/\bcap\./gi, 'capitolo'], [/\bsig\.ra\b/gi, 'signora'], [/\bsig\./gi, 'signor'], [/\bdott\.ssa\b/gi, 'dottoressa'], [/\bdott\./gi, 'dottor'], [/\bprof\.ssa\b/gi, 'professoressa'], [/\bprof\./gi, 'professor'], [/\bavv\./gi, 'avvocato'], [/\bing\./gi, 'ingegner'], [/\btel\./gi, 'telefono'], [/\bcfr\./gi, 'confronta'], [/\bca\.(?=\s*\d)/gi, 'circa'], [/\bn\.\s?(?=\d)/gi, 'numero '], [/\bvs\.?(?=\s)/gi, 'contro'], [/\bnb\b/gi, 'nota bene'], [/\bpp\.\s?(?=\d)/gi, 'pagine ']];
function nrm(t) {
  t = t.replace(/https?:\/\/\S+|www\.\S+/g, ' un link ').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\.{3}/g, '…');
  ABBR.forEach(([r, w]) => t = t.replace(r, w));
  t = t.replace(/(\d)\.(\d{3})\b/g, '$1$2').replace(/(\d)[.,](\d)/g, '$1 virgola $2').replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => m === '00' ? h : `${h} e ${+m}`)
    .replace(/€\s?(\d[\d.,]*)/g, '$1 euro').replace(/(\d)\s?€/g, '$1 euro').replace(/(\d)\s?%/g, '$1 per cento').replace(/\s&\s/g, ' e ').replace(/(\w)\s?\+\s?(\w)/g, '$1 più $2')
    .replace(/\s[–—]\s/g, ', ').replace(/^[\s•·\-–—*>]+/, '').replace(/[#*_~`|<>[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
  return t;
}
const PZ = { '…': 600, '?': 440, '!': 440, '.': 400, ';': 260, ':': 280, ',': 140 };
function rdSentences(t, endPause, k) {
  const out = []; (nrm(t).match(/[^.!?…;:]+(?:[.!?…]+["»”’)]*|[;:]|$)/g) || []).forEach(x => {
    x = x.trim(); if (!x) return; const prev = out[out.length - 1];
    if (prev && !/[\p{L}\p{N}]/u.test(x)) { prev.t += ' ' + x; return; }
    out.push({ t: x, k, pause: PZ[(x.match(/[.!?…;:,](?=["»”’)]*$)/) || [''])[0]] ?? 300 });
  });
  const fin = []; out.forEach(o => { if (o.t.length <= 320) return fin.push(o); let buf = ''; o.t.split(/(?<=,)\s/).forEach(c => { if ((buf + ' ' + c).length > 260 && buf) { fin.push({ t: buf.trim(), k, pause: 160 }); buf = ''; } buf += ' ' + c; }); if (buf.trim()) fin.push({ t: buf.trim(), k, pause: o.pause }); });
  if (fin.length) fin[fin.length - 1].pause = Math.max(fin[fin.length - 1].pause, endPause); return fin;
}
function readItems(html, k = 0, title) {
  const d = document.createElement('div'), out = []; d.innerHTML = html || '';
  if (title) out.push(...rdSentences(title.replace(/[.!?]*$/, '.'), 800, k).map(x => ({ ...x, h: 1 })));
  const walk = el => [...el.children].forEach(c => { const tg = c.tagName;
    if (/^H[1-4]$/.test(tg)) { const t = c.textContent.trim(); if (t) out.push(...rdSentences(t.replace(/[.!?:]*$/, '.'), 700, k).map(x => ({ ...x, h: 1 }))); }
    else if (tg === 'UL' || tg === 'OL') { [...c.children].forEach((li, i, a) => { const t = li.textContent.trim(); if (t) out.push(...rdSentences((tg === 'OL' ? (i + 1) + '. ' : '') + t.replace(/[^.!?…:;]$/, '$&.'), i === a.length - 1 ? 550 : 380, k)); }); }
    else if (tg === 'FIGURE') { if (c.classList.contains('yt')) out.push({ t: 'Video: ' + (c.dataset.title || 'senza titolo') + '.', k, pause: 450 }); }
    else if (tg === 'HR') { if (out.length) out[out.length - 1].pause = 900; }
    else if (tg === 'TABLE' || tg === 'IMG' || tg === 'AUDIO') {}
    else if (tg === 'DIV' && c.children.length && !c.matches('.callout')) walk(c);
    else { const t = c.textContent.trim(); if (t) out.push(...rdSentences(t, tg === 'BLOCKQUOTE' ? 650 : 550, k)); } });
  walk(d); if (!d.children.length && d.textContent.trim()) out.push(...rdSentences(d.textContent, 550, k));
  return out;
}
/* —— voci disponibili —— */
const sysVoices = () => (window.speechSynthesis?.getVoices() || []).filter(v => /^it/i.test(v.lang)).sort((a, b) => vscore(b) - vscore(a));
const vscore = v => (/premium/i.test(v.name) ? 6 : /enhanced|migliorat/i.test(v.name) ? 5 : /siri/i.test(v.name) ? 4 : /neural|natural|online/i.test(v.name) ? 4 : /google/i.test(v.name) ? 3 : 0) + (v.localService ? 0.5 : 0);
function voiceChoice() { const p = prefs().ttsVoice; if (p === 'paola' && RD.installed) return 'paola'; if (p && p !== 'paola' && sysVoices().some(v => v.voiceURI === p)) return p; return RD.installed ? 'paola' : sysVoices()[0]?.voiceURI || ''; }
async function nvAvail() { if (RD.avail != null) return RD.avail; try { RD.avail = location.protocol.startsWith('http') && !!window.Worker && !!window.caches && (await fetch('vendor/piper/worker.js', { method: 'HEAD', cache: 'no-store' })).ok; } catch (e) { RD.avail = false; } return RD.avail; }
async function nvInstalled() { if (RD.installed != null) return RD.installed; try { const c = await caches.open('niktion-voice-v1'); RD.installed = !!(await c.match(PAOLA.model)); } catch (e) { RD.installed = false; } return RD.installed; }
function nvWorker() {
  if (RD.w) return RD.w; const w = RD.w = new Worker('vendor/piper/worker.js');
  w.onmessage = ({ data: m }) => {
    if (m.type === 'progress') { RD.prog[m.url] = [m.got, m.total]; const g = Object.values(RD.prog).reduce((a, x) => a + x[0], 0); RD.pct = Math.min(99, Math.round(g / 92e6 * 100)); rdUI(); }
    else if (m.type === 'ready') { RD.ready = true; RD.loading = false; RD.installed = true; RD.sr = m.sr; RD.wait.get('init')?.res(); rdUI(); }
    else if (m.type === 'audio') { const p = RD.wait.get(m.id); RD.wait.delete(m.id); p?.res(m); }
    else if (m.type === 'error') { const p = RD.wait.get(m.id ?? 'init'); RD.wait.delete(m.id ?? 'init'); if (p) p.rej(new Error(m.msg)); else { RD.loading = false; toast('Voce: ' + m.msg); rdUI(); } }
  };
  w.onerror = e => { RD.loading = false; RD.wait.get('init')?.rej(new Error(e.message || 'errore del motore vocale')); };
  return w;
}
function nvInit() { if (RD.ready) return Promise.resolve(); if (RD.initP) return RD.initP; RD.loading = true; rdUI();
  RD.initP = new Promise((res, rej) => { RD.wait.set('init', { res, rej }); nvWorker().postMessage({ type: 'init', model: PAOLA.model, cfg: PAOLA.cfg }); }).finally(() => { RD.wait.delete('init'); RD.initP = null; });
  return RD.initP; }
let nvSeq = 0;
function nvSynth(i) {
  const key = i + '|' + rate(); if (RD.buf.has(key)) return RD.buf.get(key);
  const p = nvInit().then(() => new Promise((res, rej) => { const id = ++nvSeq; RD.wait.set(id, { res, rej }); RD.w.postMessage({ type: 'say', id, text: RD.items[i].t, ls: 1 / rate() }); }))
    .then(m => { const ac = rdAC(), ab = ac.createBuffer(1, m.pcm.length, m.sr); ab.copyToChannel(m.pcm, 0); return ab; });
  p.catch(() => RD.buf.delete(key)); RD.buf.set(key, p); return p;
}
const rdAC = () => RD.ac ||= new (window.AudioContext || window.webkitAudioContext)();
async function nvInstall() {
  if (!(await nvAvail())) { toast('La voce naturale si installa dall’app (27alphabeto-design.github.io), non dall’anteprima'); return; }
  if (await dialog({ title: 'Installare la voce “Paola”?', text: 'È una voce neurale italiana che lavora interamente su questo dispositivo: il testo non viene mai inviato a nessuno.\n\nSi scaricano una volta circa 92 MB (motore 29 MB da Niktion, voce 63 MB da Hugging Face, licenza MIT). Meglio con il Wi-Fi. Dopo funziona anche offline.', ok: 'Installa' }) !== '__ok') return;
  RD.prog = {}; RD.pct = 0; try { navigator.storage?.persist?.(); } catch (e) {}
  try { await nvInit(); prefs().ttsVoice = 'paola'; save(); Snd.play('done'); toast('Voce Paola installata'); } catch (e) { toast('Installazione non riuscita: ' + e.message); RD.w?.terminate(); RD.w = null; RD.ready = false; }
  rdUI();
}
async function nvRemove() { if (await dialog({ title: 'Rimuovere la voce Paola?', text: 'Libera circa 92 MB. Potrai reinstallarla quando vuoi.', ok: 'Rimuovi', danger: true }) !== '__ok') return; rdStop(); try { await caches.delete('niktion-voice-v1'); } catch (e) {} RD.w?.terminate(); RD.w = null; RD.ready = false; RD.installed = false; if (prefs().ttsVoice === 'paola') delete prefs().ttsVoice; save(); rdUI(); }
/* —— riproduzione —— */
function rdLoad(items, src) { rdStop(); RD.items = items; RD.idx = 0; RD.src = src; RD.buf.clear(); }
function rdStop() { RD.on = false; RD.token++; clearTimeout(RD.timer); try { RD.node?.stop(); } catch (e) {} RD.node = null; try { window.speechSynthesis?.cancel(); } catch (e) {} rdUI(); }
function rdNext(my, pauseMs) { clearTimeout(RD.timer); RD.timer = setTimeout(() => { if (my !== RD.token || !RD.on) return; RD.idx++; rdSpeak(); }, pauseMs / Math.max(.6, rate())); }
async function rdSpeak() {
  const my = ++RD.token; clearTimeout(RD.timer); try { RD.node?.stop(); } catch (e) {} try { window.speechSynthesis?.cancel(); } catch (e) {}
  if (RD.idx >= RD.items.length) { RD.on = false; RD.idx = 0; rdUI(); Snd.play('done'); return; }
  RD.on = true; rdUI(); const it = RD.items[RD.idx], vc = voiceChoice();
  if (vc === 'paola') {
    try { const ab = await nvSynth(RD.idx); if (my !== RD.token) return; for (let j = 1; j <= 2; j++) if (RD.idx + j < RD.items.length) nvSynth(RD.idx + j).catch(() => {});
      const ac = rdAC(); if (ac.state === 'suspended') await ac.resume(); const n = RD.node = ac.createBufferSource(); n.buffer = ab; const g = ac.createGain(); g.gain.value = 1; n.connect(g).connect(ac.destination);
      n.onended = () => { if (my === RD.token && RD.on) rdNext(my, it.pause); }; n.start();
      for (const k of RD.buf.keys()) if (+k.split('|')[0] < RD.idx - 1) RD.buf.delete(k);
    } catch (e) { if (my !== RD.token) return; RD.on = false; toast('La voce Paola non è riuscita a leggere: uso la voce del dispositivo'); prefs().ttsVoice = sysVoices()[0]?.voiceURI || ''; rdUI(); }
    return;
  }
  if (!window.speechSynthesis) { RD.on = false; rdUI(); toast('Questo browser non sa leggere ad alta voce'); return; }
  const u = new SpeechSynthesisUtterance(it.t); u.lang = 'it-IT'; const v = sysVoices().find(x => x.voiceURI === vc); if (v) u.voice = v; u.rate = rate() * (it.h ? .94 : 1); u.pitch = 1;
  u.onend = () => { if (my === RD.token && RD.on) rdNext(my, it.pause); };
  u.onerror = e => { if (my !== RD.token || e.error === 'interrupted' || e.error === 'canceled') return; RD.on = false; rdUI(); };
  speechSynthesis.speak(u);
}
function rdToggle() { if (RD.on) { rdStop(); return; } if (!RD.items.length) return; if (RD.ac?.state === 'suspended') RD.ac.resume(); rdSpeak(); }
function rdSkip(d) { if (!RD.items.length) return; RD.idx = Math.max(0, Math.min(RD.items.length - 1, RD.idx + d)); if (RD.on) rdSpeak(); else rdUI(); }
function rdSetRate(r) { prefs().ttsRate = Math.round(r * 100) / 100; save(); RD.buf.clear(); if (RD.on && voiceChoice() === 'paola') for (let j = 1; j <= 2; j++) if (RD.idx + j < RD.items.length) nvSynth(RD.idx + j).catch(() => {}); }
/* —— interfaccia condivisa: barra di lettura per le note, pannello per i libri —— */
function voiceOpts() {
  const vc = voiceChoice(), sv = sysVoices();
  return `<select class="vsel" data-rdvoice aria-label="Voce di lettura">${RD.installed ? `<option value="paola"${vc === 'paola' ? ' selected' : ''}>Paola · voce naturale</option>` : ''}${sv.map(v => `<option value="${esc(v.voiceURI)}"${vc === v.voiceURI ? ' selected' : ''}>${esc(v.name.replace(/\s*\(.*?\)\s*/g, ' ').trim())}${vscore(v) >= 4 ? ' · alta qualità' : ''}</option>`).join('')}${!RD.installed && !sv.length ? '<option>Nessuna voce italiana</option>' : ''}</select>`;
}
function rateCtl() { const r = rate(); return `<label class="prate">Velocità <input type="range" data-rdrate min="0.5" max="2" step="0.05" value="${r}" aria-label="Velocità di lettura"><output>${fmtR(r)}</output></label><div class="rpre">${[0.8, 1, 1.25, 1.5].map(x => `<button class="pill${Math.abs(x - r) < .01 ? ' solid' : ''}" data-rdpre="${x}">${String(x).replace('.', ',')}×</button>`).join('')}</div>`; }
function installRow() {
  if (RD.loading) return `<div class="nvrow"><div class="nvbar"><span style="width:${RD.pct || 2}%"></span></div><small>Installo la voce Paola… ${RD.pct || 0}%</small></div>`;
  if (RD.installed) return `<p class="mnote">Voce naturale Paola installata: lavora sul dispositivo, anche offline. <button class="wlink inl" data-rdrm>Rimuovi</button></p>`;
  return RD.avail === false ? '<p class="mnote">La voce naturale Paola si installa dall’app installata, non da questa anteprima.</p>' : `<div class="nvrow"><button class="pill solid" data-rdinst>Installa la voce naturale Paola</button><small>Voce neurale italiana, 92 MB una volta sola. Il testo resta sul dispositivo.</small></div>`;
}
function rdUI() {
  if (ui.bookTab === 'voice' && !$('#reader').hidden && book(ui.sel.id)) MAGIC_RENDER.voice(book(ui.sel.id));
  const bar = $('#rdBar'); if (!bar) return; const show = RD.src?.kind === 'note' && RD.items.length;
  bar.hidden = !show; if (!show) return; const it = RD.items[RD.idx];
  const sig = (RD.opts ? 1 : 0) + '|' + RD.installed + '|' + RD.loading + '|' + voiceChoice();
  if (bar.dataset.sig === sig && bar.firstElementChild) { const pb = bar.querySelector('[data-rd=play]'); pb.setAttribute('aria-label', RD.on ? 'Pausa' : 'Leggi'); pb.innerHTML = RD.on ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>';
    bar.querySelector('.rdnow small').textContent = `${RD.src.title || 'Nota'} · ${RD.idx + 1} di ${RD.items.length}`; bar.querySelector('.rdnow p').textContent = it?.t || ''; bar.querySelector('.fcprog span').style.width = (RD.idx / RD.items.length) * 100 + '%'; { const o = bar.querySelector('.rdopts output'), r = rate(); if (o) { o.textContent = fmtR(r); bar.querySelector('[data-rdrate]').value = r; bar.querySelectorAll('[data-rdpre]').forEach(b => b.classList.toggle('solid', Math.abs(+b.dataset.rdpre - r) < .01)); } } if (RD.loading) { const nb = bar.querySelector('.nvbar span'); if (nb) nb.style.width = (RD.pct || 2) + '%'; } rdMedia(it); return; }
  bar.dataset.sig = sig; rdMedia(it);
  bar.innerHTML = `<div class="rdtop"><button class="round" data-rd="back" aria-label="Frase precedente">‹</button><button class="round play" data-rd="play" aria-label="${RD.on ? 'Pausa' : 'Leggi'}">${RD.on ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>'}</button><button class="round" data-rd="fwd" aria-label="Frase successiva">›</button>
    <div class="rdnow"><small>${esc(RD.src.title || 'Nota')} · ${RD.idx + 1} di ${RD.items.length}</small><p>${esc(it?.t || '')}</p></div><button class="round" data-rd="opts" aria-label="Voce e velocità" aria-expanded="${!!RD.opts}">⚙︎</button><button class="round" data-rd="x" aria-label="Chiudi">✕</button></div>
    <div class="fcprog"><span style="width:${(RD.idx / RD.items.length) * 100}%"></span></div>
    ${RD.opts ? `<div class="rdopts">${rateCtl()}<div class="srow"><span>Voce</span>${voiceOpts()}</div>${installRow()}</div>` : ''}`;
}
document.addEventListener('click', e => {
  const q = s => e.target.closest(s); let b;
  if (!q('#rdBar,#book')) return;
  if ((b = q('[data-rd]'))) { const k = b.dataset.rd; if (k === 'play') rdToggle(); else if (k === 'back') rdSkip(-1); else if (k === 'fwd') rdSkip(1); else if (k === 'x') { rdStop(); RD.src = null; RD.items = []; rdUI(); } else if (k === 'opts') { RD.opts = !RD.opts; nvAvail().then(rdUI); } }
  else if ((b = q('[data-rdpre]'))) { rdSetRate(+b.dataset.rdpre); rdUI(); }
  else if (q('[data-rdinst]')) nvInstall();
  else if (q('[data-rdrm]')) nvRemove();
});
document.addEventListener('input', e => { const r = e.target.closest?.('[data-rdrate]'); if (!r) return; const v = +r.value; r.nextElementSibling.textContent = fmtR(v); rdSetRate(v); });
document.addEventListener('change', e => { const s = e.target.closest?.('[data-rdvoice]'); if (!s) return; prefs().ttsVoice = s.value; save(); RD.buf.clear(); if (RD.on) rdSpeak(); Snd.play('tap'); });
window.speechSynthesis?.addEventListener?.('voiceschanged', () => rdUI());
nvInstalled().then(() => nvAvail()).then(() => rdUI());
function rdMedia(it) { const ms = navigator.mediaSession; if (!ms || !RD.src) return; try {
  if (!rdMedia.set) { rdMedia.set = 1; ms.setActionHandler('play', () => !RD.on && rdToggle()); ms.setActionHandler('pause', () => RD.on && rdToggle()); ms.setActionHandler('nexttrack', () => rdSkip(1)); ms.setActionHandler('previoustrack', () => rdSkip(-1)); }
  ms.metadata = new MediaMetadata({ title: RD.src.title || 'Niktion', artist: 'Niktion · lettura', album: it?.t?.slice(0, 80) || '' }); ms.playbackState = RD.on ? 'playing' : 'paused'; } catch (e) {} }
function readNote(n) { const items = readItems(n.html, 0, n.title || (n.day ? dayTitle(n.day) : '')); if (!items.length) { toast('Non c’è testo da leggere'); return; } rdLoad(items, { kind: 'note', id: n.id, title: titleOf(n) }); RD.opts = false; rdSpeak(); }
MORE.splice(1, 0, n => ({ id: 'read', label: 'Ascolta la nota', sub: 'Lettura ad alta voce, con voce e velocità regolabili', off: n.secret && !Vault.plain.get(n.id) }));
MORE_ACT.read = n => readNote(n.secret ? { ...n, html: Vault.plain.get(n.id)?.html || '' } : n);
CMDS.push({ id: 'read', l: 'Ascolta la nota aperta', k: 'leggi voce ad alta voce audio', run: () => cur() ? readNote(cur()) : toast('Apri prima una nota') });
/* libri: capitolo per capitolo */
function ttsBuild(b, from) { const items = []; chapterViews(b).slice(from).forEach(x => { if (x.v) items.push(...readItems(x.v.html, x.k, `Capitolo ${x.k + 1}. ${x.v.title || 'Senza titolo'}`)); }); rdLoad(items, { kind: 'book', id: b.id, title: b.title }); }
function ttsStop() { rdStop(); }
const ttsUI = rdUI;
MAGIC_RENDER.voice = b => {
  if (!ttsOk() && !RD.avail) { $('#book').innerHTML = `<div class="mhead"><div><small>Ascolta</small><h2>${esc(b.title)}</h2></div></div><div class="mempty">Questo browser non sa leggere ad alta voce.</div>${installRow()}`; return; }
  const mine = RD.src?.kind === 'book' && RD.src.id === b.id, cur = mine ? RD.items[RD.idx] : null, items = chapterViews(b);
  $('#book').innerHTML = `<div class="mhead"><div><small>Ascolta</small><h2>${esc(b.title)}</h2></div></div>
    <div class="player">
      <div class="pnow">${cur ? `<small>Capitolo ${cur.k + 1}</small><p>${esc(cur.t)}</p>` : '<small>Pronto</small><p>Premi play per ascoltare il libro dall’inizio, oppure scegli un capitolo qui sotto.</p>'}</div>
      <div class="pctl">
        <button class="round" data-tts="back" aria-label="Frase precedente"><svg viewBox="0 0 24 24"><path d="M11 18l-6-6 6-6M19 18l-6-6 6-6"/></svg></button>
        <button class="round play" data-tts="play" aria-label="${RD.on && mine ? 'Pausa' : 'Riproduci'}">${RD.on && mine ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>'}</button>
        <button class="round" data-tts="fwd" aria-label="Frase successiva"><svg viewBox="0 0 24 24"><path d="M13 6l6 6-6 6M5 6l6 6-6 6"/></svg></button>
      </div>
      ${rateCtl()}
      <div class="srow vrow"><span>Voce</span>${voiceOpts()}</div>
      ${installRow()}
      ${mine && RD.items.length ? `<div class="fcprog"><span style="width:${RD.idx / RD.items.length * 100}%"></span></div>` : ''}
    </div>
    <h3 class="mlab">Capitoli</h3>
    <div class="chs">${items.map(x => `<div class="ch${cur && cur.k === x.k ? ' playing' : ''}"><span class="chn">${x.k + 1}</span><span class="cht">${esc(x.v ? x.v.title || 'Senza titolo' : 'Capitolo segreto')}</span>${x.v ? `<button class="mv" data-tts="ch" data-k="${x.k}" aria-label="Ascolta dal capitolo ${x.k + 1}"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></button>` : ''}</div>`).join('')}</div>
    <p class="mnote">Le pause seguono la punteggiatura: virgole brevi, punti e due punti più lunghi, pausa ampia tra paragrafi e titoli. Su iPhone puoi aggiungere voci di sistema migliori in Impostazioni › Accessibilità › Contenuto letto › Voci.</p>`;
};
$('#book').addEventListener('click', e => {
  if (ui.bookTab !== 'voice') return; const a = e.target.closest('[data-tts]'); if (!a) return; const b = book(ui.sel.id), k = a.dataset.tts, mine = RD.src?.kind === 'book' && RD.src.id === b.id;
  if (k === 'play') { if (RD.on && mine) { rdStop(); return; } if (!mine || !RD.items.length) ttsBuild(b, 0); rdSpeak(); }
  else if (k === 'ch') { ttsBuild(b, +a.dataset.k); rdSpeak(); }
  else if ((k === 'back' || k === 'fwd') && mine) rdSkip(k === 'fwd' ? 1 : -1);
});

/* ================= SEGNALIBRO (progressi di lettura) ================= */
const mins = h => Math.max(1, Math.round(words(strip(h)) / 200));
MAGIC_RENDER.progress = b => {
  const items = chapterViews(b), read = b.read || {}, nr = items.filter(x => read[x.n.id]).length;
  const left = items.filter(x => !read[x.n.id] && x.v).reduce((s, x) => s + mins(x.v.html), 0);
  const last = b.last && items.find(x => x.n.id === b.last);
  $('#book').innerHTML = `<div class="mhead"><div><small>Segnalibro</small><h2>${esc(b.title)}</h2></div></div>
    <div class="pgcard"><div class="ring" style="--p:${items.length ? nr / items.length * 100 : 0}"><b>${items.length ? Math.round(nr / items.length * 100) : 0}%</b></div>
      <div><b>${nr} di ${items.length} capitoli letti</b><p>${left ? `Circa ${left} min per finire` : items.length ? 'Libro completato!' : 'Nessun capitolo ancora'}</p>
      ${last ? `<button class="pill solid" data-pg="resume">Riprendi dal capitolo ${last.k + 1}</button>` : ''}</div></div>
    <h3 class="mlab">Capitoli</h3>
    <div class="chs">${items.map(x => `<label class="ch pgrow"><input type="checkbox" class="switch sm" data-pg="${x.n.id}" ${read[x.n.id] ? 'checked' : ''}><span class="cht">${esc(x.v ? x.v.title || 'Senza titolo' : 'Capitolo segreto')}</span><small>${x.v ? mins(x.v.html) + ' min' : ''}</small></label>`).join('')}</div>
    <p class="mnote">Mentre leggi nella scheda “Leggi”, il segnalibro si sposta da solo e i capitoli letti fino in fondo si segnano in automatico.</p>`;
};
$('#book').addEventListener('change', e => { if (ui.bookTab !== 'progress' || !e.target.dataset.pg) return; const b = book(ui.sel.id); b.read ||= {}; if (e.target.checked) b.read[e.target.dataset.pg] = 1; else delete b.read[e.target.dataset.pg]; save(); Snd.play(e.target.checked ? 'link' : 'tap'); MAGIC_RENDER.progress(b); });
$('#book').addEventListener('click', e => { if (ui.bookTab === 'progress' && e.target.closest('[data-pg=resume]')) { const b = book(ui.sel.id), id = b.last; ui.bookTab = 'read'; renderBook(); setTimeout(() => document.getElementById('c-' + id)?.scrollIntoView({ behavior: 'smooth' }), 60); } });
let readObs = null;
function trackReading(b) {
  readObs?.disconnect(); readObs = null; if (!(b.magic || []).includes('progress')) return;
  let t; readObs = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return; const el = en.target;
    if (el.classList.contains('chapter')) { b.last = el.id.slice(2); clearTimeout(t); t = setTimeout(save, 800); }
    if (el.classList.contains('cend')) { const id = el.dataset.id; b.read ||= {}; if (!b.read[id]) { b.read[id] = 1; save(); const lb = document.querySelector(`#c-${id} .lbl`); if (lb && !lb.querySelector('.rd')) lb.insertAdjacentHTML('beforeend', ' <span class="rd">· letto ✓</span>'); } }
  }), { root: $('#book'), threshold: 0.15 });
  document.querySelectorAll('#book .chapter').forEach(a => { readObs.observe(a); const s = document.createElement('div'); s.className = 'cend'; s.dataset.id = a.id.slice(2); a.append(s); readObs.observe(s);
    if (b.read?.[a.id.slice(2)]) a.querySelector('.lbl')?.insertAdjacentHTML('beforeend', ' <span class="rd">· letto ✓</span>'); });
}

/* ================= ASSISTENTE AI ================= */
const AI = { chats: {}, busy: false };
const AI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
function bookContext(b) {
  let out = '', skipped = 0;
  chapterViews(b).forEach(x => { if (x.n.secret) { skipped++; return; } out += `\n\n[Capitolo ${x.k + 1}] ${x.v.title || 'Senza titolo'}\n${strip(x.v.html)}`; });
  return { text: out.slice(0, 900000), skipped };
}
async function aiModels(key) {
  const r = await fetch(AI_URL + '?pageSize=200', { headers: { 'x-goog-api-key': key } });
  if (!r.ok) throw new Error(aiErr(r.status, (await r.json().catch(() => ({})))?.error?.message));
  const j = await r.json(), ver = n => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1]);
  return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/image|tts|audio|live|embed|robotics|computer/i.test(m.name))
    .map(m => m.name.replace('models/', ''))
    .sort((a, b) => (/flash/.test(b) - /flash/.test(a)) || (/preview|exp/.test(a) - /preview|exp/.test(b)) || (/lite/.test(a) - /lite/.test(b)) || ver(b) - ver(a));
}
function aiErr(st, msg) {
  if (st === 400 && /location|country|region/i.test(msg || '')) return 'Il piano gratuito di Gemini non è disponibile nel tuo paese.';
  if (st === 400 || st === 401 || st === 403) return 'La chiave non è valida o non è attiva. Controllala in Impostazioni.';
  if (st === 429) return 'Hai raggiunto il limite gratuito per ora: riprova tra un minuto.';
  if (st === 404) return 'Il modello scelto non esiste più: in Impostazioni premi “Salva e verifica” per aggiornarlo.';
  return 'Gemini non risponde (' + st + '). ' + (msg || '');
}
async function gemini(b, hist) {
  const p = prefs(); if (!p.aiModel) { p.aiModel = (await aiModels(p.aiKey))[0]; save(); }
  const ctx = bookContext(b);
  const sys = `Sei l'assistente di studio dell'app Niktion. Rispondi in italiano, in modo chiaro e conciso, basandoti SOLO sul libro «${b.title}» qui sotto.
Ogni volta che ti riferisci a un passaggio, aggiungi un riferimento nel formato [[N|frase]] dove N è il numero del capitolo e "frase" sono da 3 a 10 parole copiate ESATTAMENTE dal testo di quel capitolo: servirà all'utente per saltare a quel punto.
Se la risposta non è nel libro dillo chiaramente. Per elenchi usa righe che iniziano con "- ". Puoi usare **grassetto**.${ctx.skipped ? `\n(${ctx.skipped} capitoli segreti non sono inclusi.)` : ''}
\nTESTO DEL LIBRO:${ctx.text || '\n(il libro è vuoto)'}`;
  const r = await fetch(`${AI_URL}/${encodeURIComponent(p.aiModel)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': p.aiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: hist.map(m => ({ role: m.me ? 'user' : 'model', parts: [{ text: m.t }] })), generationConfig: { temperature: 0.3 } }) });
  if (!r.ok) throw new Error(aiErr(r.status, (await r.json().catch(() => ({})))?.error?.message));
  const j = await r.json();
  return (j.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('').trim() || 'Non ho ricevuto una risposta: prova a riformulare la domanda.';
}
/* testo di ogni paragrafo separato, così le citazioni non mescolano titolo e testo */
function blocks(html) { const d = document.createElement('div'); d.innerHTML = html || ''; const els = [...d.querySelectorAll('h1,h2,h3,p,li,blockquote')].filter(e => !e.querySelector('p,li')); return els.length ? els.map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean) : [strip(html)]; }
function localAnswer(b, q) {
  const S2 = []; chapterViews(b).forEach(x => { if (!x.v) return; blocks(x.v.html).forEach(t => (t.match(/[^.!?…]+[.!?…]*/g) || []).forEach(s => { s = s.trim(); if (s.length > 25) S2.push({ k: x.k, s }); })); });
  if (!S2.length) return 'Il libro non ha ancora testo da leggere.';
  const tok = t => (t.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []);
  const ref = x => `[[${x.k + 1}|${x.s.split(/\s+/).slice(0, 8).join(' ')}]]`;
  const qw = tok(q), sum = /riassun|sintesi|riepilog|punti chiave|principal|di cosa parla/i.test(q) || !qw.length;
  let pick;
  if (sum) { const f = {}; S2.forEach(x => tok(x.s).forEach(w => f[w] = (f[w] || 0) + 1));
    pick = S2.map((x, i) => ({ ...x, i, sc: tok(x.s).reduce((a, w) => a + f[w], 0) / Math.sqrt(tok(x.s).length + 1) })).sort((a, b) => b.sc - a.sc).slice(0, 6).sort((a, b) => a.i - b.i);
    return '**Passaggi più rappresentativi del libro:**\n' + pick.map(x => `- ${x.s} ${ref(x)}`).join('\n'); }
  pick = S2.map(x => ({ ...x, sc: qw.filter(w => x.s.toLowerCase().includes(w)).length })).filter(x => x.sc).sort((a, b) => b.sc - a.sc).slice(0, 5);
  return pick.length ? '**Ho trovato questi passaggi:**\n' + pick.map(x => `- ${x.s} ${ref(x)}`).join('\n') : 'Non ho trovato passaggi con queste parole. Prova con un termine diverso.';
}
function md(t) {
  let h = esc(t).replace(/\[\[(\d+)(?:\|([^\]]{1,240}))?\]\]/g, (m, n, q) => `<button class="cite" data-ch="${n}" data-q="${q || ''}">Cap. ${n} ›</button>`)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  let out = '', list = false;
  h.split('\n').forEach(l => { const m = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (m) { if (!list) { out += '<ul>'; list = true; } out += `<li>${m[1]}</li>`; }
    else { if (list) { out += '</ul>'; list = false; } if (l.trim()) out += `<p>${l}</p>`; } });
  return out + (list ? '</ul>' : '');
}
MAGIC_RENDER.ai = b => {
  const p = prefs(), chat = AI.chats[b.id] ||= [];
  $('#book').innerHTML = `<div class="mhead"><div><small>Assistente AI</small><h2>${esc(b.title)}</h2></div>
      <div class="mtools"><button class="pill" data-ai="doc">Importa Word o PDF</button>${chat.length ? '<button class="pill" data-ai="clear">Nuova chat</button>' : ''}</div></div>
    <div class="aistat ${p.aiKey ? 'on' : ''}">${p.aiKey ? `<span class="dot"></span>Gemini · ${esc(p.aiModel || 'modello automatico')}` : `<span>Modalità base senza AI: trova passaggi e fa riassunti semplici. Per risposte vere collega Gemini, è gratis.</span><button class="pill solid" data-ai="key">Collega</button>`}</div>
    <div class="ailog" id="aiLog">${chat.length ? chat.map(m => `<div class="msg ${m.me ? 'me' : 'bot'}${m.err ? ' err' : ''}">${m.me ? esc(m.t) : md(m.t)}${m.local ? '<small>Risposta senza AI</small>' : ''}</div>`).join('') :
      `<div class="aiempty"><p>Chiedimi qualcosa su questo libro.</p><div class="chips2">${['Riassumi il libro', 'Quali sono i punti chiave?', 'Fammi 5 domande di ripasso', 'Dove si parla di…'].map(c => `<button class="pill" data-ask="${c}">${c}</button>`).join('')}</div></div>`}
      ${AI.busy ? '<div class="msg bot typing"><span></span><span></span><span></span></div>' : ''}</div>
    <form class="aiform" id="aiForm"><textarea id="aiQ" rows="1" placeholder="Scrivi una domanda…" aria-label="Domanda per l’assistente"></textarea><button class="round" aria-label="Invia" ${AI.busy ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></form>
    <p class="mnote">${p.aiKey ? 'Le note segrete non vengono mai inviate. Con il piano gratuito Google può usare i testi inviati per migliorare i suoi servizi.' : 'Puoi importare documenti Word (.docx) e PDF: diventano capitoli del libro, con testo e immagini.'}</p>`;
  const log = $('#aiLog'); log.scrollTop = log.scrollHeight;
};
async function aiAsk(q) {
  const b = book(ui.sel.id); if (!q.trim() || AI.busy) return;
  const chat = AI.chats[b.id] ||= []; chat.push({ me: true, t: q.trim() }); AI.busy = true; Snd.play('tap'); MAGIC_RENDER.ai(b);
  try {
    if (prefs().aiKey) chat.push({ t: await gemini(b, chat.filter(m => !m.err && !m.local)) });
    else { await new Promise(r => setTimeout(r, 450)); chat.push({ t: localAnswer(b, q), local: true }); }
    Snd.play('link');
  } catch (e) { chat.push({ t: e.message || 'Errore di rete: controlla la connessione.', err: true }); Snd.play('err'); }
  AI.busy = false; if (ui.bookTab === 'ai' && ui.sel.id === b.id) MAGIC_RENDER.ai(b);
}
$('#book').addEventListener('submit', e => { if (e.target.id !== 'aiForm') return; e.preventDefault(); const q = $('#aiQ').value; $('#aiQ').value = ''; aiAsk(q); });
$('#book').addEventListener('keydown', e => { if (e.target.id === 'aiQ' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#aiForm').requestSubmit(); } });
$('#book').addEventListener('input', e => { if (e.target.id === 'aiQ') { e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; } });
$('#book').addEventListener('click', e => {
  if (ui.bookTab !== 'ai') return; const b = book(ui.sel.id);
  const ask = e.target.closest('[data-ask]'); if (ask) { const t = ask.dataset.ask; if (t.endsWith('…')) { $('#aiQ').value = t.replace('…', ' '); $('#aiQ').focus(); } else aiAsk(t); return; }
  const a = e.target.closest('[data-ai]'); if (!a) return;
  if (a.dataset.ai === 'doc') $('#docIn').click();
  if (a.dataset.ai === 'clear') { AI.chats[b.id] = []; Snd.play('tap'); MAGIC_RENDER.ai(b); }
  if (a.dataset.ai === 'key') { openSettings(); setTimeout(() => { $('#aiKey').scrollIntoView({ block: 'center' }); $('#aiKey').focus(); }, 250); }
});
/* salto al passaggio citato */
document.addEventListener('click', e => {
  const c = e.target.closest('.cite'); if (!c) return;
  const b = book(ui.sel.id); const it = chapterViews(b)[+c.dataset.ch - 1]; if (!it) { toast('Capitolo non trovato'); return; }
  ui.bookTab = 'read'; renderBook(); Snd.play('link');
  setTimeout(() => {
    const art = document.getElementById('c-' + it.n.id); if (!art) return;
    const mk = c.dataset.q && highlight(art, c.dataset.q);
    (mk || art).scrollIntoView({ behavior: 'smooth', block: mk ? 'center' : 'start' });
  }, 80);
});
function highlight(root, phrase) {
  const norm = s => s.toLowerCase().replace(/\s+/g, ' ');
  const tries = [phrase, phrase.split(/\s+/).slice(0, 4).join(' ')];
  for (const p of tries) {
    const w = document.createTreeWalker(root.querySelector('.cbody') || root, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) { const i = norm(n.data).indexOf(norm(p).trim()); if (i < 0) continue;
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, Math.min(n.data.length, i + p.trim().length));
      const m = document.createElement('mark'); m.className = 'hit'; try { r.surroundContents(m); return m; } catch (x) { return n.parentElement; } }
  }
  return null;
}

/* ================= IMPORTA WORD E PDF ================= */
const LIBS = {
  pdf: [['vendor/pdf.worker.min.js', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'], ['vendor/pdf.min.js', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js']],
  docx: [['vendor/mammoth.browser.min.js', 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js']],
};
const loaded = {};
const loadScript = srcs => new Promise((res, rej) => { const go = i => { if (i >= srcs.length) return rej(new Error('Non riesco a caricare il convertitore: controlla la connessione.')); const s = document.createElement('script'); s.src = srcs[i]; s.onload = () => res(srcs[i]); s.onerror = () => { s.remove(); go(i + 1); }; document.head.append(s); }; go(0); });
function need(name) { return loaded[name] ||= (async () => { const got = []; for (const srcs of LIBS[name]) got.push(await loadScript(srcs)); if (name === 'pdf') pdfjsLib.GlobalWorkerOptions.workerSrc = got[0]; })().catch(e => { delete loaded[name]; throw e; }); }
function clean(html) {
  const t = document.createElement('template'); t.innerHTML = html;
  t.content.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach(x => x.remove());
  t.content.querySelectorAll('*').forEach(el => [...el.attributes].forEach(a => { if (/^on/i.test(a.name) || (/href|src/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name); }));
  return t.innerHTML;
}
async function pdfToHtml(buf, onp) {
  await need('pdf');
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise, OPS = pdfjsLib.OPS; let html = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    onp(i, pdf.numPages); const pg = await pdf.getPage(i);
    const tc = await pg.getTextContent(); const lines = []; let cur = '', lastY = null;
    for (const it of tc.items) { if (!('str' in it)) continue; const y = Math.round(it.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(cur); cur = ''; } cur += it.str; lastY = y; if (it.hasEOL) { lines.push(cur); cur = ''; lastY = null; } }
    if (cur) lines.push(cur);
    const paras = []; let p = '';
    lines.map(l => l.trim()).forEach(l => { if (!l) { if (p) paras.push(p); p = ''; return; } p = p ? (p.endsWith('-') ? p.slice(0, -1) + l : p + ' ' + l) : l; if (/[.!?:;»"]$/.test(l) && l.length < 60) { paras.push(p); p = ''; } });
    if (p) paras.push(p);
    const text = paras.join(' ');
    const ops = await pg.getOperatorList(); const hasImg = ops.fnArray.some(f => f === OPS.paintImageXObject || f === OPS.paintJpegXObject || f === OPS.paintInlineImageXObject);
    if (pdf.numPages > 1) html += `<h2>Pagina ${i}</h2>`;
    html += paras.map(x => `<p>${esc(x)}</p>`).join('');
    if (hasImg || text.length < 40) {
      const vp = pg.getViewport({ scale: text.length < 40 ? 1.6 : 1.2 }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      html += `<p><img src="${cv.toDataURL('image/jpeg', 0.78)}" alt="Pagina ${i}"></p>`;
    }
  }
  return { html, pages: pdf.numPages };
}
async function docxToHtml(buf) { await need('docx'); const r = await mammoth.convertToHtml({ arrayBuffer: buf }); return { html: clean(r.value) }; }
$('#docIn').addEventListener('change', async e => {
  const files = [...e.target.files]; e.target.value = ''; const b = book(ui.sel.id); if (!b || !files.length) return;
  for (const f of files) {
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!['pdf', 'docx'].includes(ext)) { Snd.play('err'); await dialog({ title: 'Formato non supportato', text: `“${f.name}”: posso importare solo file Word .docx e PDF. Per i vecchi .doc, aprili in Word o Pages e salvali come .docx.`, ok: 'Ok', noCancel: true }); continue; }
    if (f.size > 40e6) { await dialog({ title: 'File troppo grande', text: `“${f.name}” supera 40 MB.`, ok: 'Ok', noCancel: true }); continue; }
    try {
      toast(`Converto “${f.name}”…`);
      const buf = await f.arrayBuffer();
      const r = ext === 'pdf' ? await pdfToHtml(buf, (i, n) => toast(`Converto pagina ${i} di ${n}…`)) : await docxToHtml(buf);
      const now = Date.now(), n = { id: uid(), title: f.name.replace(/\.[^.]+$/, ''), html: r.html || '<p></p>', folderId: null, files: [], created: now, updated: now };
      S.notes.unshift(n); b.chapters.push(n.id); S.sample = false; save();
      Snd.play('done'); toast(`Importato come capitolo ${b.chapters.length}${r.pages ? ` (${r.pages} pagine)` : ''}`);
    } catch (x) { Snd.play('err'); await dialog({ title: 'Importazione non riuscita', text: `“${f.name}”: ${x.message || 'il file sembra danneggiato o protetto da password.'}`, ok: 'Ok', noCancel: true }); }
  }
  renderNav(); renderList(); renderBook();
});

/* --- impostazioni AI --- */
function fillAiPrefs() {
  const p = prefs(); $('#aiKey').value = p.aiKey ? '••••••••••••' : ''; $('#aiKey').dataset.set = p.aiKey ? '1' : '';
  $('#aiModel').innerHTML = (p.aiModels || (p.aiModel ? [p.aiModel] : [])).map(m => `<option${m === p.aiModel ? ' selected' : ''}>${esc(m)}</option>`).join('') || '<option value="">Automatico</option>';
  $('#aiModelRow').hidden = !p.aiKey; $('#aiDel').hidden = !p.aiKey;
}
$('#aiKey').addEventListener('focus', e => { if (e.target.dataset.set) { e.target.value = ''; } });
$('#aiSave').addEventListener('click', async () => {
  const p = prefs(), v = $('#aiKey').value.trim(), key = v && !/^•+$/.test(v) ? v : p.aiKey;
  if (!key) { toast('Incolla prima la chiave'); $('#aiKey').focus(); return; }
  $('#aiSave').textContent = 'Verifico…';
  try { const list = await aiModels(key); if (!list.length) throw new Error('Nessun modello disponibile per questa chiave.');
    p.aiKey = key; p.aiModels = list.slice(0, 12); if (!list.includes(p.aiModel)) p.aiModel = list[0]; save(); Snd.play('done'); toast('Assistente AI collegato');
  } catch (e) { Snd.play('err'); toast(e.message || 'Verifica non riuscita'); }
  $('#aiSave').textContent = 'Salva e verifica'; fillAiPrefs(); if (ui.bookTab === 'ai') renderBook();
});
$('#aiModel').addEventListener('change', e => { prefs().aiModel = e.target.value; save(); Snd.play('tap'); });
$('#aiDel').addEventListener('click', () => { const p = prefs(); delete p.aiKey; delete p.aiModel; delete p.aiModels; save(); fillAiPrefs(); Snd.play('del'); toast('Chiave rimossa'); if (ui.bookTab === 'ai') renderBook(); });

function render() { dropLeft(); document.body.dataset.sel = ui.sel.type; renderNav(); renderList(); renderMain(); }

/* ---------- avvio ---------- */
(async () => {
  await DB.open();
  S = (await DB.get('state')) || sample();
  if (!S.notes) S = sample();
  if (!S.contacts) S.contacts = S.sample ? sampleContacts() : [];
  S.trash = (S.trash || []).filter(x => Date.now() - x.at < 30 * 864e5);
  S.days ||= {}; S.habits ||= [{ id: uid(), name: 'Movimento' }, { id: uid(), name: 'Lettura' }, { id: uid(), name: 'Dormito bene' }];
  applyPrefs(); applyA11y(); AMB.vol = prefs().ambVol ?? .5; migrateV31(); applyA11y(); setTimeout(() => syncNow('open'), 1200);
  try { navigator.storage?.persist?.(); } catch (e) {}
  ui.sel = { type: 'home', id: null }; if (window.innerWidth <= 760) document.body.dataset.view = 'main';
  render();
  const az = new URLSearchParams(location.search).get('azione');
  if (az) { history.replaceState(null, '', location.pathname); ({ oggi: () => openDay(dkey()), nota: () => CMDS[0].run(), cerca: () => openCmd(), memo: () => CMDS[7].run(), promemoria: () => newReminder(), idea: () => setTimeout(() => $('[data-hcap] textarea')?.focus(), 200) })[az]?.(); } checkReminders();
  if ('serviceWorker' in navigator && location.protocol === 'https:') { try {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(reg => { addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); }); }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('È pronta una nuova versione di Niktion', { l: 'Aggiorna', run: () => { try { DB.put('state', S); } catch (e) {} setTimeout(() => location.reload(), 300); } }); });
  } catch (e) {} }
})();
}
