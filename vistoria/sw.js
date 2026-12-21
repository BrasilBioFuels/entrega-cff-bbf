// Service worker: guarda os arquivos do app para abrir sem internet. Prefixo próprio (vbbf-): não mexe nos caches do app de entrega de CFF.
const VERSAO = 'vbbf-v13';
const MANUAIS = [1, 2, 3, 4].map(i => 'manuais/guia-' + i + '.jpg').concat([1, 2, 3, 4, 5, 6].map(i => 'manuais/manual-' + i + '.jpg'));
const ARQUIVOS = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'logo-bbf.png', 'icone-vistorias-192.png', 'icone-vistorias-512.png', 'icone-vistorias-apple.png',
  'vendor/jspdf.umd.min.js', 'vendor/jspdf.plugin.autotable.min.js', 'vendor/xlsx.full.min.js', ...MANUAIS];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('vbbf-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Páginas dos manuais: usa a cópia guardada (só mudam com uma versão nova do app).
// Demais arquivos, com internet: confere com o servidor e guarda a versão nova. Sem internet: usa o que está guardado.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.includes('/manuais/')) {
    e.respondWith(caches.open(VERSAO).then(c => c.match(e.request, { ignoreSearch: true }).then(g => g || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  const req = e.request.mode === 'navigate' ? e.request : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.open(VERSAO).then(c => c.match(e.request, { ignoreSearch: true }))));
});
