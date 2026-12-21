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
const Snd = {
  ctx: null, on: true,
  init() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  },
  tone(f, dur, o = {}) {
    const c = this.init(); if (!c) return;
    const t = c.currentTime + (o.delay || 0), osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(f * o.slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol || .05, t + .012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(c.destination); osc.start(t); osc.stop(t + dur + .03);
  },
  play(n) {
    if (!this.on) return;
    const T = (f, d, o) => this.tone(f, d, o);
    ({
      open: () => T(1180, .05, { vol: .03, type: 'triangle' }),
      tap: () => T(980, .035, { vol: .022, type: 'triangle' }),
      create: () => { T(660, .1, { vol: .05 }); T(990, .14, { vol: .045, delay: .065 }); },
      del: () => T(540, .24, { vol: .055, slide: .42, type: 'triangle' }),
      link: () => { T(1480, .045, { vol: .035, type: 'triangle' }); T(1980, .06, { vol: .028, delay: .04, type: 'triangle' }); },
      move: () => T(820, .06, { vol: .035, type: 'triangle', slide: 1.2 }),
      done: () => [523, 659, 784].forEach((f, i) => T(f, .28, { vol: .045, delay: i * .08 })),
      err: () => T(196, .2, { vol: .05, type: 'triangle' }),
    })[n]?.();
  },
};
try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2200); }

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
const save = () => { status('Salvataggio…'); clearTimeout(saveT); saveT = setTimeout(() => status(DB.put('state', S) ? 'Salvato' : 'Non salvato su questo dispositivo'), 350); };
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
function renderNav() {
  const on = (t, id) => ui.sel.type === t && (id == null || ui.sel.id === id) ? ' on' : '';
  const item = (t, id, icon, name, ct) => `<div class="ni${on(t, id)}" role="button" tabindex="0" data-t="${t}" data-id="${id || ''}">${icon}<span class="nm">${esc(name)}</span><span class="ct">${ct}</span>${id ? `<button class="ed" data-edit="${t}" data-id="${id}" aria-label="Modifica ${esc(name)}">${SV.more}</button>` : ''}</div>`;
  $('#nav').innerHTML =
    `<div class="grp">${item('all', null, IC.all, 'Tutte le note', S.notes.length)}</div>` +
    `<div class="nh">Rubrica</div><div class="grp">${item('contacts', null, IC.person, 'Contatti', S.contacts.length)}</div>` +
    `<div class="nh">Cartelle<button id="addFolder" aria-label="Nuova cartella" title="Nuova cartella">${SV.plus}</button></div>` +
    (S.folders.length ? `<div class="grp">${S.folders.map(f => item('folder', f.id, IC.folder, f.name, S.notes.filter(n => n.folderId === f.id).length)).join('')}</div>` : '<p class="sidehint">Nessuna cartella</p>') +
    `<div class="nh">Libri<button id="addBook" aria-label="Nuovo libro" title="Nuovo libro">${SV.plus}</button></div>` +
    (S.books.length ? `<div class="grp">${S.books.map(b => item('book', b.id, IC.book, b.title, b.chapters.length)).join('')}</div>` : '<p class="sidehint">Un libro unisce più note in un unico testo a capitoli.</p>');
}
$('#nav').addEventListener('click', async e => {
  if (e.target.closest('#addFolder')) return newFolder();
  if (e.target.closest('#addBook')) return newBook();
  const ed = e.target.closest('[data-edit]');
  if (ed) { e.stopPropagation(); return ed.dataset.edit === 'folder' ? editFolder(ed.dataset.id) : editBook(ed.dataset.id); }
  const it = e.target.closest('.ni'); if (!it) return;
  ui.sel = { type: it.dataset.t, id: it.dataset.id || null };
  ui.noteId = null; ui.q = ''; $('#q').value = '';
  if (window.innerWidth > 760) {
    if (ui.sel.type === 'contacts') ui.contactId = sortC()[0]?.id || null;
    else if (ui.sel.type !== 'book') { const first = visibleNotes()[0]; ui.noteId = first ? first.id : null; }
  }
  Snd.play('tap'); render(); go('list');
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
  if (!t) return; const b = { id: uid(), title: t.trim(), chapters: [] }; S.books.push(b);
  ui.sel = { type: 'book', id: b.id }; ui.noteId = null; Snd.play('create'); save(); render(); go('list');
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
  let list = S.notes;
  if (ui.sel.type === 'folder') list = list.filter(n => n.folderId === ui.sel.id);
  return [...list].sort((a, b) => b.updated - a.updated);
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
    <h3>${n.secret ? `<span class="lki">${LOCK}</span>` : ''}${hl(title, n.secret ? '' : q)}</h3><div class="sn">${sn}</div>
    <div class="dt"><span>${fmtDate(n.updated)}</span>${f ? `<span class="tag">${SV.folder}${esc(f.name)}</span>` : ''}${bks.map(b => `<span class="tag">${SV.book}${esc(b.title)}</span>`).join('')}${n.files.length ? `<span class="tag">${SV.clip}${n.files.length}</span>` : ''}</div></button>`;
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
  const head = ui.sel.type === 'contacts' ? 'Contatti' : ui.sel.type === 'all' ? 'Tutte le note' : ui.sel.type === 'folder' ? folder(ui.sel.id)?.name : book(ui.sel.id)?.title;
  $('#ltitle').textContent = q ? 'Risultati' : head || 'Note';
  $('#newNote').title = $('#newNote').ariaLabel = $('#newNote2').ariaLabel = ui.sel.type === 'book' ? 'Nuovo capitolo' : ui.sel.type === 'contacts' ? 'Nuovo contatto' : 'Nuova nota';
  $('#q').placeholder = ui.sel.type === 'contacts' ? 'Cerca contatti e note' : 'Cerca in note e contatti';
  let h = '';
  if (q) {
    const hits = S.notes.filter(n => !n.secret && (n.title + ' ' + strip(n.html) + ' ' + n.files.map(f => f.name).join(' ')).toLowerCase().includes(q)).sort((a, b) => b.updated - a.updated);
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
  if (ui.sel.type === 'contacts') {
    const c = { id: uid(), first: '', last: '', stage: '', phone: '', email: '', web: '', html: '', files: [], created: Date.now(), updated: Date.now() };
    S.contacts.push(c); ui.q = ''; $('#q').value = ''; save(); openContact(c.id, true); Snd.play('create'); setTimeout(() => $('#cFirst').focus(), 60); return;
  }
  const n = { id: uid(), title: '', html: '', folderId: ui.sel.type === 'folder' ? ui.sel.id : null, files: [], created: Date.now(), updated: Date.now() };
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
  const showBook = ui.sel.type === 'book' && !ui.noteId;
  const sn = ui.sel.type !== 'contacts' && ui.noteId && note(ui.noteId);
  const locked = !showBook && !!sn && sn.secret && !Vault.plain.has(sn.id);
  const n = !showBook && !locked && cur();
  $('#lockv').hidden = !locked;
  if (locked) { $('#lkErr').textContent = ''; $('#lkPw').value = ''; }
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
  const chs = b.chapters.map(note).filter(Boolean).map(n => n.secret ? (view(n) || { id: n.id, title: 'Capitolo segreto', html: '<p class="lockedp">Questo capitolo è cifrato. Aprilo e inserisci la password per leggerlo.</p>', files: [] }) : n);
  $('#book').innerHTML = `<div class="cover"><small>Libro · ${chs.length} capitoli</small><h1>${esc(b.title)}</h1><button id="bkRename">Rinomina</button></div>` +
    (chs.length ? `<nav class="toc"><h3>Indice</h3><ol>${chs.map(n => `<li><button data-jump="${n.id}">${esc(n.title || 'Senza titolo')}</button></li>`).join('')}</ol></nav>` +
      chs.map((n, i) => `<article class="chapter pop" style="animation-delay:${Math.min(i, 6) * 60 + 120}ms" id="c-${n.id}"><div class="lbl">Capitolo ${i + 1}</div><h2 class="ct">${esc(n.title || 'Senza titolo')}</h2><div class="cbody">${n.html}</div>${filesHTML(n, false)}<button class="edit" data-editch="${n.id}">✎ Modifica capitolo</button></article>`).join('')
      : '<p class="hint">Ancora nessun capitolo. Premi “+ Capitolo”.</p>');
  refreshLinks($('#book'));
}
$('#book').addEventListener('click', e => {
  const j = e.target.closest('[data-jump]'); if (j) document.getElementById('c-' + j.dataset.jump)?.scrollIntoView({ behavior: 'smooth' });
  const ed = e.target.closest('[data-editch]'); if (ed) openNote(ed.dataset.editch);
  if (e.target.closest('#bkRename')) editBook(ui.sel.id);
  const l = e.target.closest('[data-ln],[data-lc]'); if (l) { e.preventDefault(); follow(l); }
});
$('#bkAdd').addEventListener('click', async () => {
  const b = book(ui.sel.id);
  const opts = [['__new', '+ Nuova nota vuota'], ...S.notes.filter(n => !b.chapters.includes(n.id)).map(n => [n.id, n.title || 'Senza titolo'])];
  const r = await dialog({ title: 'Aggiungi capitolo', text: 'Scegli una nota esistente o creane una nuova.', select: opts, ok: 'Aggiungi' });
  if (!r) return;
  if (r === '__new') { $('#newNote').click(); return; }
  b.chapters.push(r); Snd.play('create'); save(); render();
});
$('#bkCopy').addEventListener('click', async () => {
  const b = book(ui.sel.id);
  const txt = b.title + '\n\n' + b.chapters.map(note).filter(Boolean).map(n => n.secret ? (view(n) || { title: 'Capitolo segreto', html: '' }) : n).map((n, i) => `Capitolo ${i + 1} — ${n.title || 'Senza titolo'}\n\n${strip(n.html)}`).join('\n\n');
  try { await navigator.clipboard.writeText(txt); $('#bkCopy').textContent = 'Copiato ✓'; } catch (e) { $('#bkCopy').textContent = 'Copia non riuscita'; }
  setTimeout(() => $('#bkCopy').textContent = 'Copia Testo', 1800);
});

/* --- editor --- */
const ed = $('#ed');
function fillEditor(n) {
  const c = isC(n);
  if ($('#editor').dataset.id !== n.id) {
    ed.innerHTML = n.html; $('#editor').dataset.id = n.id; status(''); $('.paper').scrollTop = 0; closeAc();
    if (c) ['first', 'last', 'stage', 'phone', 'email', 'web'].forEach(k => { $('#c' + k[0].toUpperCase() + k.slice(1)).value = n[k] || ''; });
    else $('#edTitle').value = n.title;
  }
  refreshLinks(ed);
  ['#edTitle', '#edBooks', '#edFolder', '#edBook', '#edLock'].forEach(x => $(x).hidden = c);
  $('#cHead').hidden = !c;
  ed.dataset.ph = c ? 'Scrivi qui tutto quello che sai su questa persona… # collega una nota, @ un altro contatto' : 'Inizia a scrivere… usa # per collegare una nota e @ per un contatto';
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
  $('#edBack span').textContent = ui.sel.type === 'book' ? 'Libro' : 'Note';
  $('#edBack').style.display = ui.sel.type === 'book' ? 'inline-block' : '';
}
function filesHTML(n, edit) {
  return n.files.map(f => `<div class="file"><span class="fi">${esc((f.name.split('.').pop() || 'file').slice(0, 4).toUpperCase())}</span><a href="#" data-fopen="${n.id}|${f.id}">${esc(f.name)}</a><small>${size(f.size)}</small>${edit ? `<button data-fdel="${f.id}" aria-label="Rimuovi file">×</button>` : ''}</div>`).join('');
}
const touch = () => { const n = cur(); if (!n) return; n.updated = Date.now(); if (n._secret) { note(n.id).updated = n.updated; Vault.queue(n.id); Vault.poke(); } if (S.sample) S.sample = false; save(); renderList(); };
ed.addEventListener('input', () => { const n = cur(); if (!n) return; n.html = ed.innerHTML; touch(); checkTrigger(); });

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
['first', 'last', 'stage', 'phone', 'email', 'web'].forEach(k => $('#c' + k[0].toUpperCase() + k.slice(1)).addEventListener('input', e => {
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
  const m = node.data.slice(0, r.startOffset).match(/(^|[\s\u00a0(])([#@])([^\s\u00a0#@]{0,40})$/);
  if (!m) return closeAc();
  ac = { kind: m[2], q: m[3], node, start: r.startOffset - m[3].length - 1, end: r.startOffset, i: 0, items: [] };
  renderAc(r);
}
function renderAc(r) {
  const q = ac.q.toLowerCase(), d = cur();
  if (ac.kind === '#') {
    ac.items = S.notes.filter(n => !n.secret && n.id !== d?.id && (n.title || 'senza titolo').toLowerCase().includes(q)).slice(0, 6)
      .map(n => ({ id: n.id, label: n.title || 'Senza titolo', sub: folder(n.folderId)?.name || 'Nota', icon: SV.doc }));
    if (ac.q) ac.items.push({ create: true, label: `Crea la nota “${ac.q}”`, icon: SV.plus });
  } else {
    ac.items = sortC().filter(c => c.id !== d?.id && [c.first, c.last, c.stage].join(' ').toLowerCase().includes(q)).slice(0, 6)
      .map(c => ({ id: c.id, label: cName(c), sub: c.stage && (c.first || c.last) ? c.stage : c.email || 'Contatto', av: initials(c) }));
    if (ac.q) ac.items.push({ create: true, label: `Nuovo contatto “${ac.q}”`, icon: SV.plus });
  }
  if (!ac.items.length) { acBox.innerHTML = `<p>${ac.kind === '#' ? 'Scrivi il titolo di una nota' : 'Scrivi il nome di un contatto'}</p>`; }
  else acBox.innerHTML = `<p>${ac.kind === '#' ? 'Collega una nota' : 'Menziona un contatto'}</p>` + ac.items.map((it, i) =>
    `<button role="option" data-i="${i}" class="${i === ac.i ? 'on' : ''}${it.create ? ' cr' : ''}">${it.av ? `<span class="avatar sm">${esc(it.av)}</span>` : it.icon}<span><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span></button>`).join('');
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
  let id = it.id;
  if (it.create) {
    if (kind === '#') { const n = { id: uid(), title: q, html: '', folderId: null, files: [], created: Date.now(), updated: Date.now() }; S.notes.unshift(n); id = n.id; }
    else { const [first, ...rest] = q.split(/[._-]/); const c = { id: uid(), first: first, last: rest.join(' '), stage: '', phone: '', email: '', web: '', html: '', files: [], created: Date.now(), updated: Date.now() }; S.contacts.push(c); id = c.id; }
  }
  const label = kind === '#' ? '#' + (note(id).title || 'Senza titolo') : '@' + cTag(contact(id));
  ed.focus(); const r = document.createRange(); r.setStart(node, start); r.setEnd(node, end);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  document.execCommand('insertHTML', false, lnk(kind === '#' ? 'n' : 'c', id, label) + '\u00a0');
  closeAc(); Snd.play('link'); const n = cur(); n.html = ed.innerHTML; touch(); renderNav(); renderBacklinks(n);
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
$('#edBack').addEventListener('click', () => { if (ui.sel.type === 'book' && !isC(cur())) { ui.noteId = null; render(); go('main'); } else go('list'); });
$('#edDel').addEventListener('click', async () => {
  if (isC(cur())) {
    if (await dialog({ title: 'Eliminare il contatto?', text: 'Le menzioni @ nelle note resteranno come testo. Non si può annullare.', ok: 'Elimina', danger: true }) !== '__ok') return;
    Snd.play('del'); S.contacts = S.contacts.filter(c => c.id !== ui.contactId); ui.contactId = null; $('#editor').dataset.id = ''; save(); render(); go('list'); return;
  }
  if (await dialog({ title: 'Eliminare la nota?', text: 'La nota verrà tolta anche dai libri. Non si può annullare.', ok: 'Elimina', danger: true }) !== '__ok') return;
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
    if (f.type.startsWith('image/') && f.size < 8e6) exec('insertHTML', `<img src="${data}" alt="${esc(f.name)}">`);
    else n.files.push({ id: uid(), name: f.name, type: f.type, size: f.size, data });
  }
  e.target.value = ''; n.html = ed.innerHTML; touch(); fillEditor(n);
});
document.addEventListener('click', e => {
  const a = e.target.closest('[data-fopen]'); if (a) {
    e.preventDefault(); const [nid, fid] = a.dataset.fopen.split('|'); const f = (Vault.plain.get(nid) || note(nid) || contact(nid))?.files.find(x => x.id === fid); if (!f) return;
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
    inp.hidden = o.input == null; inp.value = o.input || ''; inp.placeholder = o.ph || ''; inp.type = o.password ? 'password' : 'text'; inp.autocomplete = 'off';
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
  if (p.theme === 'auto') { if (root.dataset.nkTheme) { delete root.dataset.theme; delete root.dataset.nkTheme; } }
  else { root.dataset.theme = p.theme; root.dataset.nkTheme = '1'; }
  Snd.on = p.sound !== false;
  document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-checked', b.dataset.themeSet === p.theme));
  $('#setSound').checked = Snd.on;
  $('#secInfo').textContent = !S.vault ? 'Nessuna password impostata. Crea una nota segreta per sceglierla.' : Vault.open ? 'Sbloccate. Si bloccano da sole quando esci dall’app o dopo 5 minuti.' : 'Bloccate.';
  $('#secLock').hidden = !Vault.open; $('#secPw').hidden = !S.vault;
  $('#bkInfo').textContent = p.lastBackup ? 'Ultimo backup: ' + new Date(p.lastBackup).toLocaleString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Nessun backup ancora. Salva il file su iCloud Drive o in un posto sicuro.';
}
const setBox = $('#set');
function openSettings() { applyPrefs(); setBox.classList.remove('closing'); setBox.hidden = false; Snd.play('tap'); setTimeout(() => $('#setClose').focus(), 40); }
function closeSettings() { setBox.classList.add('closing'); setTimeout(() => { setBox.hidden = true; setBox.classList.remove('closing'); }, 190); }
$('#openSet').addEventListener('click', openSettings);
$('#setClose').addEventListener('click', closeSettings);
setBox.addEventListener('click', e => { if (e.target === setBox) closeSettings(); });
setBox.addEventListener('keydown', e => { if (e.key === 'Escape') closeSettings(); });
document.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => { prefs().theme = b.dataset.themeSet; applyPrefs(); Snd.play('tap'); save(); }));
$('#setSound').addEventListener('change', e => { prefs().sound = e.target.checked; applyPrefs(); Snd.play('tap'); save(); });

$('#secLock').addEventListener('click', () => { Vault.lock(); applyPrefs(); Snd.play('tap'); });
$('#secPw').addEventListener('click', async () => {
  closeSettings(); if (!(await ensureVault())) return;
  const pw = await askNewPassword('Nuova password'); if (!pw) return;
  toast('Cifro di nuovo le note…');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 600000, key = await Vault.derive(pw, salt, iter);
  for (const n of S.notes.filter(n => n.secret)) { const p = Vault.plain.get(n.id); if (p) n.enc = await Vault.seal({ title: p.title, html: p.html, files: p.files }, key); }
  S.vault = { v: 1, salt: toB64(salt), iter, check: await Vault.seal({ ok: 'niktion' }, key) };
  Vault.key = key; save(); Snd.play('done'); toast('Password cambiata');
});
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
$('#bkExport').addEventListener('click', async () => {
  const name = `Niktion-backup-${today()}.json`;
  const file = new File([JSON.stringify({ app: 'Niktion', format: 1, exported: new Date().toISOString(), data: S })], name, { type: 'application/json' });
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

function render() { renderNav(); renderList(); renderMain(); }

/* ---------- avvio ---------- */
(async () => {
  await DB.open();
  S = (await DB.get('state')) || sample();
  if (!S.notes) S = sample();
  if (!S.contacts) S.contacts = S.sample ? sampleContacts() : [];
  applyPrefs();
  try { navigator.storage?.persist?.(); } catch (e) {}
  const first = visibleNotes()[0];
  if (first && window.innerWidth > 760) ui.noteId = first.id;
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {} }
})();
}
