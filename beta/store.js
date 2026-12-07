// Armazenamento: cópia local (localStorage/IndexedDB) sincronizada com o servidor (Nuvem).
// As telas leem e gravam sempre na cópia local, na hora; a sincronização roda por trás.
// Sem login (só nos testes automáticos) tudo fica apenas no aparelho.
(function () {
  const K = { pedidos: 'cffb_pedidos', seq: 'cffb_seq', sessao: 'cffb_sessao', cursor: 'cffb_cursor', alias: 'cffb_alias', dono: 'cffb_dono' };
  const ler = (k, padrao) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const agora = () => {
    const d = new Date(), z = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds());
  };
  function diaISO(delta) {
    const d = new Date(); d.setDate(d.getDate() + (delta || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const naNuvem = () => !!(window.Nuvem && Nuvem.logado());
  const ehTemp = id => /^T/.test(String(id || ''));

  function pedidos() { return ler(K.pedidos, []); }
  function resolver(id) { const a = ler(K.alias, {}); return a[id] || id; }
  function pedido(id) { const r = resolver(id); return pedidos().find(p => p.id === r) || null; }
  function gravarLocal(p, pendente) {
    const ps = pedidos();
    const i = ps.findIndex(x => x.id === p.id);
    if (pendente) p._pendente = true;
    if (i >= 0) ps[i] = p; else ps.push(p);
    gravar(K.pedidos, ps);
  }
  function salvar(p) {
    gravarLocal(p, naNuvem());
    window.dispatchEvent(new Event('cff-mudou'));
    if (naNuvem()) Sinc.agendar();
    return p;
  }
  function novoId() {
    if (naNuvem()) return 'T' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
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

  // ---- PDFs: cópia no aparelho (IndexedDB) + cofre no servidor
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((ok, erro) => {
      const r = indexedDB.open('cffb', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pdfs');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    });
    return dbp;
  }
  async function cacheGravar(id, buf) {
    const d = await db();
    await new Promise((ok, erro) => { const t = d.transaction('pdfs', 'readwrite'); t.objectStore('pdfs').put(buf, id); t.oncomplete = ok; t.onerror = () => erro(t.error); });
  }
  async function cacheLer(id) {
    const d = await db();
    return new Promise((ok, erro) => { const r = d.transaction('pdfs').objectStore('pdfs').get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => erro(r.error); });
  }
  // Com login: sobe para a pasta da fazenda no cofre (fazendaId/arquivo.pdf). Sem login: só no aparelho.
  async function guardarPdf(blob, fazendaId) {
    const buf = await blob.arrayBuffer();
    const rand = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    let id = 'pdf_' + rand;
    if (naNuvem() && fazendaId) {
      id = fazendaId + '/' + diaISO(0) + '_' + rand + '.pdf';
      await Nuvem.subirPdf(id, new Blob([buf], { type: 'application/pdf' }));
    }
    await cacheGravar(id, buf);
    return id;
  }
  async function lerPdf(id) {
    const c = await cacheLer(id);
    if (c) return c;
    if (naNuvem() && id && id.indexOf('/') > 0) {
      const buf = await Nuvem.baixarPdf(id);
      try { await cacheGravar(id, buf); } catch (e) { }
      return buf;
    }
    return null;
  }

  // ---- Sincronização com o servidor
  // 4xx do servidor (menos sessão expirada) = recusa que não adianta repetir (regra do servidor, permissão).
  const recusaDefinitiva = e => !!e && e.status >= 400 && e.status < 500 && e.status !== 401 && e.codigo !== 'rede';

  // ---- Fazendas (beta): cadastro vem do servidor e fica guardado para abrir sem sinal.
  // Sem cópia guardada (primeira abertura, testes sem login) usa o dados.js como reserva.
  const KF = { lista: 'cffb_fazendas', quando: 'cffb_fazendas_em', login: 'cffb_fazendas_login' };
  function fazendas() { const l = ler(KF.lista, null); return l && l.length ? l : (window.DADOS ? DADOS.fazendas : []); }
  async function atualizarFazendas(forcar) {
    if (!naNuvem() || !Nuvem.baixarFazendas) return false;
    if (!forcar && Date.now() - (ler(KF.quando, 0) || 0) < 10 * 60 * 1000) return false;
    const l = await Nuvem.baixarFazendas();
    if (!Array.isArray(l) || !l.length) return false;
    gravar(KF.lista, l); gravar(KF.quando, Date.now());
    return true;
  }
  // Lista da tela de entrada (sem login), também guardada para abrir sem sinal.
  async function fazendasLogin() {
    try { const l = await Nuvem.fazendasLogin(); if (l && l.length) gravar(KF.login, l); return l; }
    catch (e) { return ler(KF.login, null) || fazendas().map(f => ({ id: f.id, nome: f.nome, polo: f.polo })); }
  }
  function fazendasLoginGuardadas() { return ler(KF.login, null); }

  const limpo = p => { const o = {}; Object.keys(p).forEach(k => { if (k[0] !== '_') o[k] = p[k]; }); return o; };
  function deServidor(row) { return Object.assign({}, row.dados, { id: row.id, fazendaId: row.fazenda_id, _v: row.versao }); }
  const Sinc = {
    rodando: false, timer: null, ultimaFalha: false, intervalo: 5000,
    agendar(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.rodar(), ms == null ? 300 : ms); },
    async rodar() {
      if (this.rodando) { this.agendar(1000); return; }
      if (!naNuvem()) return;
      this.rodando = true;
      let mudou = false;
      try {
        mudou = (await this.empurrar()) || mudou;
        mudou = (await this.puxar()) || mudou;
        mudou = (await atualizarFazendas(false).catch(() => false)) || mudou;   // cadastro: no máximo a cada 10 min
        if (this.ultimaFalha) { this.ultimaFalha = false; window.dispatchEvent(new CustomEvent('cff-sinal', { detail: true })); }
      } catch (e) {
        if (!this.ultimaFalha) { this.ultimaFalha = true; window.dispatchEvent(new CustomEvent('cff-sinal', { detail: false })); }
        console.warn('sincronização:', e.message);
      } finally {
        this.rodando = false;
        if (mudou) window.dispatchEvent(new Event('cff-sincronizou'));
        if (naNuvem()) this.agendar(document.hidden ? 30000 : this.intervalo);
      }
    },
    async empurrar() {
      let mudou = false;
      for (const p of pedidos().filter(x => x._pendente)) {
        const dados = limpo(p);
        if (ehTemp(p.id)) {
          dados.pendenteSinal = false;
          const tempId = p.id; delete dados.id;
          let row;
          try { row = await Nuvem.criarPedido(p.fazendaId, dados); }
          catch (e) {
            if (!recusaDefinitiva(e)) throw e;
            gravar(K.pedidos, pedidos().filter(x => x.id !== p.id));
            window.dispatchEvent(new CustomEvent('cff-recusado', { detail: { id: p.id, msg: e.message, novo: true } }));
            mudou = true; continue;
          }
          const novo = deServidor(row);
          const ps = pedidos().filter(x => x.id !== tempId); ps.push(novo); gravar(K.pedidos, ps);
          const a = ler(K.alias, {}); a[tempId] = novo.id; gravar(K.alias, a);
          mudou = true;
        } else {
          let row;
          try { row = await Nuvem.atualizarPedido(p.id, p._v || 1, dados); }
          catch (e) {
            // Servidor recusou de vez (ex.: "GTV já usada no pedido #12"): volta ao que está no servidor, avisa e segue a fila.
            // Sem sinal (status 0 / erro de rede) continua guardado para tentar de novo.
            if (!recusaDefinitiva(e)) throw e;
            const s = await Nuvem.baixarPedido(p.id);
            if (s) gravarLocal(deServidor(s), false);
            window.dispatchEvent(new CustomEvent('cff-recusado', { detail: { id: p.id, msg: e.message } }));
            mudou = true; continue;
          }
          if (row) { gravarLocal(deServidor(row), false); }
          else {
            // Outra pessoa alterou antes: fica valendo a versão do servidor.
            const s = await Nuvem.baixarPedido(p.id);
            if (s) gravarLocal(deServidor(s), false);
            window.dispatchEvent(new CustomEvent('cff-conflito', { detail: p.id }));
          }
          mudou = true;
        }
      }
      return mudou;
    },
    async puxar() {
      const cursor = ler(K.cursor, null);
      const rows = await Nuvem.baixarPedidos(cursor);
      if (!rows.length) return false;
      const ps = pedidos();
      let mudou = false, ult = cursor;
      rows.forEach(row => {
        if (!ult || row.atualizado_em > ult) ult = row.atualizado_em;
        const i = ps.findIndex(x => x.id === row.id);
        if (i >= 0 && ps[i]._pendente) return;           // alteração local ainda não enviada
        if (i >= 0 && ps[i]._v === row.versao) return;   // já temos esta versão
        const n = deServidor(row);
        if (i >= 0) ps[i] = n; else ps.push(n);
        mudou = true;
      });
      gravar(K.pedidos, ps); gravar(K.cursor, ult);
      return mudou;
    }
  };
  // Ao entrar com outro usuário, descarta a cópia local do anterior.
  function prepararUsuario(chaveUsuario) {
    if (ler(K.dono, null) === chaveUsuario) return;
    [K.pedidos, K.seq, K.cursor, K.alias].forEach(k => localStorage.removeItem(k));
    gravar(K.dono, chaveUsuario);
  }
  function pendentes() { return pedidos().filter(p => p._pendente).length; }

  // ---- Dados de exemplo (só para os testes automáticos, sem login)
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

  window.Store = { fazendas, atualizarFazendas, fazendasLogin, fazendasLoginGuardadas, pedidos, pedido, salvar, novoId, log, sessao, setSessao, guardarPdf, lerPdf, semear, resetar, diaISO, agora, Sinc, prepararUsuario, pendentes, ehTemp };
})();
