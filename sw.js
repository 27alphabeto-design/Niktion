/* Service worker: fa funzionare Niktion anche senza connessione */
const CACHE = 'niktion-v31';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'logo.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && !k.startsWith('niktion-voice')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      // memorizza anche i font e i convertitori Word/PDF dopo il primo uso
      if (res.ok && (/fonts\.(googleapis|gstatic)\.com/.test(e.request.url) || /\/vendor\//.test(e.request.url))) {
        const copy = res.clone(); caches.open(/\/vendor\/piper\//.test(e.request.url) ? 'niktion-voice-v1' : CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
