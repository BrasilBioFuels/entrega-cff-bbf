// Service worker: guarda os arquivos do app para abrir sem internet.
const VERSAO = 'cffb-20261207-1714';   // beta: prefixo próprio (o endereço é o mesmo da v1)
const ARQUIVOS = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'logo-bbf.png', 'icone-bbf-192.png', 'icone-bbf-512.png',
  'regras.js', 'dados.js', 'nuvem.js', 'store.js', 'pdf.js', 'coleta.js', 'app.js', 'campo.js', 'escritorio.js', 'relatorio.js',
  'pdf-lib.min.js', 'xlsx.full.min.js'];
// Ao instalar, baixa tudo direto do servidor (sem cópia velha do navegador).
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cffb-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Com internet: sempre confere com o servidor (no-cache) e guarda a versão nova. Sem internet: usa o que está guardado.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const req = e.request.mode === 'navigate' ? e.request : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
