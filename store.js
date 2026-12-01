// Armazenamento local do protótipo: pedidos/sessão em localStorage, PDFs em IndexedDB.
(function () {
  const K = { pedidos: 'cff_pedidos', seq: 'cff_seq', sessao: 'cff_sessao' };
  const ler = (k, padrao) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const agora = () => new Date().toISOString().slice(0, 19);
  function diaISO(delta) {
    const d = new Date(); d.setDate(d.getDate() + (delta || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function pedidos() { return ler(K.pedidos, []); }
  function pedido(id) { return pedidos().find(p => p.id === id) || null; }
  function salvar(p) {
    const ps = pedidos();
    const i = ps.findIndex(x => x.id === p.id);
    if (i >= 0) ps[i] = p; else ps.push(p);
    gravar(K.pedidos, ps);
    window.dispatchEvent(new Event('cff-mudou'));
    return p;
  }
  function novoId() {
    const n = (ler(K.seq, 0) || 0) + 1;
    gravar(K.seq, n);
    return String(n).padStart(4, '0');
  }
  function log(id, usuario, acao) {
    const p = pedido(id); if (!p) return;
    p.historico = p.historico || [];
    p.historico.push({ usuario, acao, em: agora() });
    salvar(p);
  }
  function sessao() { return ler(K.sessao, null); }
  function setSessao(s) { if (s) gravar(K.sessao, s); else localStorage.removeItem(K.sessao); }

  // ---- IndexedDB para PDFs
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((ok, erro) => {
      const r = indexedDB.open('cff', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pdfs');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    });
    return dbp;
  }
  async function guardarPdf(blob) {
    const buf = await blob.arrayBuffer();
    const id = 'pdf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const d = await db();
    await new Promise((ok, erro) => { const t = d.transaction('pdfs', 'readwrite'); t.objectStore('pdfs').put(buf, id); t.oncomplete = ok; t.onerror = () => erro(t.error); });
    return id;
  }
  async function lerPdf(id) {
    const d = await db();
    return new Promise((ok, erro) => { const r = d.transaction('pdfs').objectStore('pdfs').get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => erro(r.error); });
  }

  function base(o) {
    return Object.assign({ placa: '', transportador: '', caixasLista: [], nfs: [], gtvs: [], historico: [], avisoLido: true, pendenteSinal: false, emAtendimento: o.status !== 'aguardando' }, o);
  }
  function semear() {
    const h = diaISO(0), am = diaISO(1), on = diaISO(-1);
    const P = [
      base({ fazendaId: 'amanda', destino: 'acara', data: am, caixasLista: [{ arrendatario: 'GOIANO', numero: '' }, { arrendatario: 'GOIANO', numero: '' }], caixas: 2, toneladas: 28, placa: 'TVO-3J07', status: 'aguardando', criadoEm: h + 'T07:40:00', historico: [{ usuario: 'Fazenda AMANDA', acao: 'fez o pedido', em: h + 'T07:40:00' }] }),
      base({ fazendaId: 'nippak', destino: 'concordia', data: am, caixasLista: [{ arrendatario: 'Coop. T.A.', numero: '73' }, { arrendatario: 'Coop. T.A.', numero: '72' }, { arrendatario: 'Coop. T.A.', numero: '70' }], caixas: 3, toneladas: 45, placa: 'QVT-3I31', status: 'aguardando', criadoEm: h + 'T08:05:00', historico: [{ usuario: 'Fazenda Nippak', acao: 'fez o pedido', em: h + 'T08:05:00' }] }),
      base({ fazendaId: 'amanda', destino: 'acara', data: h, caixasLista: [{ arrendatario: 'VALMIR', numero: '112388' }, { arrendatario: 'ANTONIO CARLOS (CASTRO)', numero: '112352' }, { arrendatario: 'ROSEMILSON CARVALHO (CAMBITO)', numero: '110400' }], caixas: 3, toneladas: 42, placa: 'TWB-1A17', transportador: 'HC Soluções', nfs: [{ pdfId: null, numero: '71680', toneladas: 42, por: 'Ana', em: h + 'T09:10:00' }], status: 'documentos', criadoEm: on + 'T16:20:00', historico: [{ usuario: 'Fazenda AMANDA', acao: 'fez o pedido', em: on + 'T16:20:00' }, { usuario: 'Ana', acao: 'anexou NF 71680', em: h + 'T09:10:00' }] }),
      base({ fazendaId: 'malhada', destino: 'acara', data: h, caixasLista: [{ arrendatario: 'VICPALMA', numero: '0' }, { arrendatario: 'VICPALMA', numero: '12024' }, { arrendatario: 'VICPALMA', numero: '12182' }], caixas: 3, toneladas: 42, placa: 'QVC-2D81', transportador: 'CIF Arrendatário', nfs: [{ pdfId: null, numero: '71585', toneladas: 42, por: 'Ana', em: h + 'T10:02:00' }], gtvs: [{ pdfId: null, numero: '15178695-D', por: 'Carlos', em: h + 'T10:20:00' }], status: 'pronto', criadoEm: h + 'T06:15:00', historico: [{ usuario: 'Fazenda Malhada da Areia', acao: 'fez o pedido', em: h + 'T06:15:00' }, { usuario: 'Ana', acao: 'anexou NF 71585', em: h + 'T10:02:00' }, { usuario: 'Carlos', acao: 'anexou GTV 15178695-D', em: h + 'T10:20:00' }] }),
      base({ fazendaId: 'rancho', destino: 'acara', data: on, caixasLista: [{ arrendatario: 'Mardônio Oliveira Maciel', numero: '35051' }, { arrendatario: 'Mardônio Oliveira Maciel', numero: '40' }], caixas: 2, toneladas: 28, placa: 'QEC-8I26', transportador: 'CIF Arrendatário', nfs: [{ pdfId: null, numero: '71590', toneladas: 28, por: 'Ana', em: on + 'T09:30:00' }], gtvs: [{ pdfId: null, numero: '15177357-D', por: 'Carlos', em: on + 'T09:50:00' }], status: 'enviado', enviadoEm: on + 'T10:12:00', criadoEm: on + 'T07:00:00', avisoLido: true, historico: [{ usuario: 'Fazenda Rancho Barbosa', acao: 'fez o pedido', em: on + 'T07:00:00' }, { usuario: 'Ana', acao: 'enviou pelo WhatsApp', em: on + 'T10:12:00' }] })
    ];
    gravar(K.seq, 0);
    gravar(K.pedidos, []);
    P.forEach(p => { p.id = novoId(); salvar(p); });
  }
  function resetar() { localStorage.removeItem(K.pedidos); localStorage.removeItem(K.seq); semear(); }
  function iniciar() { if (!localStorage.getItem(K.pedidos)) semear(); }

  window.Store = { pedidos, pedido, salvar, novoId, log, sessao, setSessao, guardarPdf, lerPdf, semear, resetar, iniciar, diaISO, agora };
})();
