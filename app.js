// Núcleo da interface: navegação, utilidades, diálogos, eventos globais.
(function () {
  const $app = () => document.getElementById('app');
  const estado = { tela: null, params: {} };
  const telas = {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  // Quem está logado decide a tela: fazenda (celular) ou escritório (painel).
  // Escritório pode "ver como fazenda": usa as telas da fazenda sem senha (já está logado com e-mail).
  // cff_ver_como = { fazendaId } (fazenda escolhida) ou { fazendaId: null } (escolhendo na lista).
  function verComo() { try { return JSON.parse(localStorage.getItem('cff_ver_como')); } catch (e) { return null; } }
  function modo() {
    const p = window.Nuvem && Nuvem.logado() ? Nuvem.perfil() : null;
    if (p) return p.papel === 'escritorio' ? (verComo() ? 'fazenda' : 'escritorio') : 'fazenda';
    return localStorage.getItem('cff_modo') || 'fazenda';
  }
  function setModo(m) { localStorage.setItem('cff_modo', m); estado.tela = null; render(); }
  function sessao() {
    const p = window.Nuvem && Nuvem.logado() ? Nuvem.perfil() : null;
    if (!p) return {};
    if (p.papel === 'escritorio') { const v = verComo(); return { fazendaId: v ? v.fazendaId : null, usuario: p.nome, escritorio: true }; }
    return { fazendaId: p.fazenda_id || null, usuario: p.nome };
  }
  function entrarComoFazenda(id) {
    localStorage.setItem('cff_ver_como', JSON.stringify({ fazendaId: id || null }));
    estado.tela = null; render(); window.scrollTo(0, 0);
  }
  function voltarAoPainel() { localStorage.removeItem('cff_ver_como'); estado.tela = null; render(); window.scrollTo(0, 0); }
  // Depois de um login bem-sucedido.
  async function entrou() {
    await Cadastro.aposEntrar();
    const p = Nuvem.perfil(); if (!p) return;
    Store.prepararUsuario(p.papel + ':' + (p.fazenda_id || p.email));
    estado.tela = null;
    try { history.replaceState({ tela: null, params: {} }, ''); } catch (e) { }
    render(); window.scrollTo(0, 0);
    Store.Sinc.agendar(0);
  }
  async function sair() {
    const n = Store.pendentes();
    if (n && !await confirmar('Ainda há ' + n + ' alteração(ões) que não chegaram ao servidor (sem sinal). Se sair agora, elas se perdem. Sair mesmo assim?', 'SAIR MESMO ASSIM', 'NÃO, ESPERAR')) return;
    if (window.Avisos && Avisos.ligado()) { try { await Avisos.desligar(); } catch (e) { } }   // quem sai deixa de receber neste aparelho
    await Nuvem.sair();
    localStorage.removeItem('cff_ver_como');
    Store.prepararUsuario(null);
    Cadastro.esquecer();
    estado.tela = null; render(); window.scrollTo(0, 0);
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

  // "ADEMAR" ou, no atendimento direto com mais de uma fazenda, "ADEMAR + ANDORINHA"
  const nomeFazendas = p => Regras.nomeFazendas(p, DADOS.fazendas);
  function nomeArquivoDe(p) {
    return Regras.nomeArquivo({ placa: p.placa, fazenda: nomeFazendas(p), destino: p.destino, nfs: p.nfs.map(n => n.numero), toneladas: p.toneladas });
  }

  // Mensagens amigáveis para erros do servidor.
  function msgErro(e) {
    if (!e) return 'Algo deu errado.';
    if (e.codigo === 'rede' || e.status === 0) return 'Sem sinal de internet. Tente de novo quando tiver sinal.';
    return e.message || 'Algo deu errado.';
  }

  function iniciar() {
    window.addEventListener('online', () => { toast('✔ Sinal voltou. Enviando o que ficou guardado…', 'ok'); Store.Sinc.agendar(0); });
    window.addEventListener('offline', () => toast('Sem sinal. O que você fizer fica guardado e é enviado quando o sinal voltar.', 'alerta'));
    window.addEventListener('cff-sincronizou', () => { renderSuave(); if (window.Campo) Campo.checarAviso(); });
    window.addEventListener('cff-recusado', e => { const p = Store.pedido(e.detail); toast('⚠ O servidor NÃO aceitou ' + (p && !Store.ehTemp(p.id) ? 'o pedido #' + p.id : 'um pedido novo') + ': ' + (p && p._erro || '') + '. A equipe não está vendo essa mudança — abra o pedido para resolver.', 'erro'); renderSuave(); });
    window.addEventListener('cff-conflito', e => { toast('O pedido #' + e.detail + ' foi alterado por outra pessoa ao mesmo tempo. A tela mostra a versão mais nova; confira e refaça se precisar.', 'alerta'); renderSuave(); });
    window.addEventListener('cff-cadastro', () => renderSuave());
    window.addEventListener('cff-saiu', () => { Cadastro.esquecer(); toast('Sua sessão terminou. Entre de novo.', 'alerta'); estado.tela = null; render(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) Store.Sinc.agendar(0); });
    // Outra aba do mesmo aparelho mudou os dados
    window.addEventListener('storage', e => { if (e.key === 'cff_pedidos') { renderSuave(); if (window.Campo) Campo.checarAviso(); } });
    // Aviso de versão nova (16/12/2026): o painel fica aberto o dia todo e seguia com o código antigo na memória
    // depois de uma publicação. Quando a versão nova assume, mostra uma faixa; não recarrega sozinho para não perder
    // o que estiver sendo digitado. Confere no servidor ao voltar para a aba e a cada 10 minutos.
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      const tinhaVersao = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinhaVersao) avisoVersaoNova(); });
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
        const conferir = () => reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });
        setInterval(conferir, 10 * 60000);
      }).catch(() => {});
    }
    Cadastro.iniciar();
    if (window.Avisos) Avisos.iniciar();
    render();
    try { history.replaceState({ tela: estado.tela, params: estado.params }, ''); } catch (e) { }
    if (window.Nuvem && Nuvem.logado()) {
      Store.Sinc.agendar(0);
      Nuvem.carregarPerfil().then(() => render()).catch(e => { if (e.status === 403) { estado.tela = null; render(); } });
    }
  }

  function avisoVersaoNova() {
    if (document.getElementById('versao-nova')) return;
    const b = document.createElement('button');
    b.id = 'versao-nova'; b.type = 'button';
    b.textContent = '🔄 Há uma versão nova do app — clique aqui para atualizar';
    b.onclick = () => location.reload();
    document.body.appendChild(b);
  }

  window.App = { esc, avisoVersaoNova, modo, setModo, sessao, entrou, sair, entrarComoFazenda, voltarAoPainel, msgErro, fazenda, registrar, ir, render, renderSuave, toast, confirmar, dataCurta, horaCurta, salvarPedido, nomeArquivoDe, nomeFazendas, estado, iniciar };
})();
