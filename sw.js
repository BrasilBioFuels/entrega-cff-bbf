// Service worker: guarda os arquivos do app para abrir sem internet.
const VERSAO = 'cff-20261202-1126';
const ARQUIVOS = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'logo-bbf.png', 'icone-bbf-192.png', 'icone-bbf-512.png',
  'regras.js', 'dados.js', 'nuvem.js', 'store.js', 'pdf.js', 'coleta.js', 'app.js', 'campo.js', 'escritorio.js',
  'pdf-lib.min.js', 'xlsx.full.min.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Rede primeiro (pega atualizações); sem rede, usa o que está guardado.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    const copia = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
