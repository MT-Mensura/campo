// Service worker: guarda o app no aparelho para funcionar sem internet.
const CACHE = 'mtm-campo-v1.3.0';
const ARQUIVOS = ['./', './index.html', './manifest.webmanifest', './app.css',
  './app.js', './db.js', './forms.js', './util.js', './geo.js', './sensores.js', './fotos.js', './camera.js', './croqui.js', './pdf.js', './sync.js', './midia.js', './ata.js', './mapa.js',
  './piexif.js', './jspdf.umd.min.js', './jszip.min.js',
  './logo.jpg', './marca.png', './icon-180.png', './icon-192.png', './icon-512.png',
  ...Array.from({ length: 10 }, (_, i) => `./manual-${String(i + 1).padStart(2, '0')}.jpg`)];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS))); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'pular') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // envios ao Drive passam direto
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(resp => {
    if (resp.ok) { const cp = resp.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return resp;
  }).catch(() => caches.match('./index.html'))));
});
