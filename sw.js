// Service worker: guarda os arquivos do app para abrir sem internet.
const VERSAO = 'cff-20261226-1048';
const ARQUIVOS = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'logo-bbf.png', 'icone-bbf-192.png', 'icone-bbf-512.png',
  'regras.js', 'dados.js', 'nuvem.js', 'store.js', 'cadastro.js', 'cadastro-tela.js', 'pdf.js', 'coleta.js', 'app.js', 'avisos.js', 'campo.js', 'escritorio.js',
  'pdf-lib.min.js', 'xlsx.full.min.js'];
// Ao instalar, baixa tudo direto do servidor (sem cópia velha do navegador).
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cff-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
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
// Avisos de solicitação nova (26/12/2026): chegam mesmo com o app fechado. O texto vem pronto do servidor.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch (x) { }
  e.waitUntil(self.registration.showNotification(m.titulo || 'Entrega de CFF BBF', { body: m.corpo || 'Há novidade no app.', tag: m.tag, icon: 'icone-bbf-192.png', lang: 'pt-BR', vibrate: [200, 100, 200] }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const base = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => /^(index\.html)?([?#].*)?$/.test(x.url.slice(base.length)) && x.url.startsWith(base));   // não pega a Beta
    if (!c) return self.clients.openWindow(base);
    c.postMessage({ tipo: 'abrir-fila' });
    return c.focus();
  }));
});
