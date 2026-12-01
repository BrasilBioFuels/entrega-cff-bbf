// Núcleo da interface: navegação, utilidades, diálogos, eventos globais.
(function () {
  const $app = () => document.getElementById('app');
  const estado = { tela: null, params: {} };
  const telas = {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function modo() { return localStorage.getItem('cff_modo') || 'fazenda'; }
  function setModo(m) { localStorage.setItem('cff_modo', m); estado.tela = null; render(); }
  function sessao() { return Store.sessao() || {}; }
  function setSessao(parcial) {
    const s = Object.assign({}, sessao(), parcial);
    Object.keys(s).forEach(k => s[k] == null && delete s[k]);
    Store.setSessao(Object.keys(s).length ? s : null);
  }
  function fazenda(id) { return DADOS.fazendas.find(f => f.id === id) || null; }

  function registrar(nome, fn) { telas[nome] = fn; }
  // Navegação com histórico: o botão "voltar" do Android volta uma tela em vez de fechar o app.
  function ir(tela, params) {
    estado.tela = tela; estado.params = params || {};
    try { history.pushState({ tela, params: estado.params }, ''); } catch (e) { }
    render(); window.scrollTo(0, 0);
  }
  window.addEventListener('popstate', e => {
    const m = document.getElementById('modal');
    if (m && !m.hidden) { m.hidden = true; m.innerHTML = ''; }
    const s = e.state;
    estado.tela = s && s.tela || null; estado.params = s && s.params || {};
    render(); window.scrollTo(0, 0);
  });

  // Re-desenha sem perder o campo em que a pessoa está digitando nem o clique em andamento.
  let ponteiroBaixo = false, pendente = false;
  document.addEventListener('pointerdown', () => { ponteiroBaixo = true; }, true);
  document.addEventListener('pointerup', () => { ponteiroBaixo = false; if (pendente) { pendente = false; setTimeout(renderPreservandoFoco, 0); } }, true);
  function renderSuave() { if (ponteiroBaixo) pendente = true; else setTimeout(renderPreservandoFoco, 0); }
  function renderPreservandoFoco() {
    const a = document.activeElement;
    const k = a && a.dataset ? a.dataset.k : null;
    const sel = k && typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd] : null;
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    if (k) {
      const b = document.querySelector('[data-k="' + k + '"]');
      if (b) { b.focus(); if (sel) try { b.setSelectionRange(sel[0], sel[1]); } catch (e) { } }
    }
  }

  function render() {
    const m = modo();
    document.body.className = 'modo-' + m;
    document.querySelectorAll('#demo [data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === m));
    if (!estado.tela || !telas[estado.tela] || !estado.tela.startsWith(m === 'fazenda' ? 'c_' : 'e_')) {
      estado.tela = m === 'fazenda' ? 'c_inicio' : 'e_fila'; estado.params = {};
    }
    try { $app().innerHTML = telas[estado.tela](estado.params) || ''; }
    catch (e) { console.error(e); $app().innerHTML = '<div class="erro-geral">Algo deu errado. <button onclick="location.reload()">Recarregar</button></div>'; }
    const pos = telas[estado.tela + ':depois']; if (pos) pos(estado.params);
  }

  let toastT = null;
  function toast(msg, tipo) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.className = 'toast show ' + (tipo || '');
    clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'toast'; }, 3500);
  }

  // Diálogo de confirmação com botões grandes. Retorna Promise<boolean>.
  function confirmar(texto, sim, nao) {
    return new Promise(ok => {
      const m = document.getElementById('modal');
      m.innerHTML = '<div class="modal-box"><p class="modal-txt">' + esc(texto) + '</p>' +
        '<button class="btn btn-verde" data-r="1">' + esc(sim || 'SIM') + '</button>' +
        (nao === null ? '' : '<button class="btn btn-cinza" data-r="0">' + esc(nao || 'NÃO') + '</button>') + '</div>';
      m.hidden = false;
      m.onclick = e => {
        const b = e.target.closest('[data-r]'); if (!b) return;
        m.hidden = true; m.innerHTML = ''; ok(b.dataset.r === '1');
      };
    });
  }

  function dataCurta(iso) {
    if (!iso) return '';
    const hoje = Store.diaISO(0), am = Store.diaISO(1), on = Store.diaISO(-1);
    const d = iso.slice(0, 10);
    const sem = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T12:00:00').getDay()];
    const br = Regras.dataBR(d).slice(0, 5);
    if (d === hoje) return 'Hoje, ' + br;
    if (d === am) return 'Amanhã, ' + br;
    if (d === on) return 'Ontem, ' + br;
    return sem + ', ' + br;
  }
  function horaCurta(iso) { return iso ? Regras.dataBR(iso).slice(0, 5) + ' ' + String(iso).slice(11, 16) : ''; }

  // Mantém o status coerente e salva
  function salvarPedido(p) { p.status = Regras.statusCalculado(p); return Store.salvar(p); }

  function nomeArquivoDe(p) {
    const f = fazenda(p.fazendaId) || {};
    return Regras.nomeArquivo({ placa: p.placa, fazenda: f.nome, destino: p.destino, nfs: p.nfs.map(n => n.numero), toneladas: p.toneladas });
  }

  function aoVoltarSinal() {
    let n = 0;
    Store.pedidos().filter(p => p.pendenteSinal).forEach(p => { p.pendenteSinal = false; Store.salvar(p); Store.log(p.id, 'Sistema', 'pedido enviado ao voltar o sinal'); n++; });
    if (n) { toast('✔ Sinal voltou. ' + n + ' pedido(s) enviado(s).', 'ok'); render(); }
  }

  function iniciar() {
    Store.iniciar();
    document.querySelectorAll('#demo [data-modo]').forEach(b => b.onclick = () => setModo(b.dataset.modo));
    document.getElementById('demo-reset').onclick = async () => {
      if (await confirmar('Apagar tudo o que foi feito no protótipo e voltar aos dados de exemplo?', 'SIM, REINICIAR', 'NÃO')) {
        Store.resetar(); Store.setSessao(null); estado.tela = null; render(); toast('Dados de exemplo restaurados.');
      }
    };
    window.addEventListener('online', aoVoltarSinal);
    window.addEventListener('offline', () => toast('Sem sinal. Seus pedidos ficam guardados.', 'alerta'));
    // Outra aba mudou os dados (ex.: escritório numa aba, fazenda na outra)
    window.addEventListener('storage', e => { if (e.key === 'cff_pedidos') { render(); if (window.Campo) Campo.checarAviso(); } });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    render();
    try { history.replaceState({ tela: estado.tela, params: estado.params }, ''); } catch (e) { }
    if (navigator.onLine) aoVoltarSinal();
  }

  window.App = { esc, modo, setModo, sessao, setSessao, fazenda, registrar, ir, render, renderSuave, toast, confirmar, dataCurta, horaCurta, salvarPedido, nomeArquivoDe, estado, iniciar };
})();
