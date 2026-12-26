// Painel do escritório: fila, detalhe do pedido, anexos, PDF único, WhatsApp e Excel.
(function () {
  const E = App.esc;
  const filtro = { destino: '', polo: '', busca: '' };
  let ocupado = false;

  const COLS = [
    { st: 'aguardando', tit: '🆕 Novos' },
    { st: 'documentos', tit: '📎 Faltam documentos' },
    { st: 'pronto', tit: '✅ Pronto para enviar' },
    { st: 'enviado', tit: '📤 Enviados' }
  ];
  function usuario() { return App.sessao().usuario; }
  // Gustavo e Izael (marcado no servidor; decisão do gestor, 06/12/2026)
  function ehAprovador() { return !!(window.Nuvem && Nuvem.logado() && Nuvem.perfil() && Nuvem.perfil().aprovador); }
  // Gestor Analítico (26/12/2026): vê tudo e não altera nada. O servidor também recusa.
  const soConsulta = () => !!(window.Cadastro && Cadastro.soConsulta());
  function barrado() { if (soConsulta()) App.toast("Seu cargo é somente consulta.", "alerta"); return soConsulta(); }
  function destinoNome(d) { return Regras.DESTINOS[d] ? Regras.DESTINOS[d].nome : d; }
  const polosDo = p => [...new Set(Regras.fazendasDo(p).map(id => (App.fazenda(id) || {}).polo).filter(Boolean))];
  function filtrados(todos) {
    const b = filtro.busca.trim().toLowerCase();
    return (todos || Store.pedidos()).filter(p => {
      if (filtro.destino && p.destino !== filtro.destino) return false;
      if (filtro.polo && polosDo(p).indexOf(filtro.polo) < 0) return false;
      if (b && ![App.nomeFazendas(p), p.placa, p.id, ...p.nfs.map(n => n.numero), ...(p.caixasLista || []).map(c => c.arrendatario + ' ' + c.numero)].join(' ').toLowerCase().includes(b)) return false;
      return true;
    });
  }
  function cab(sub) {
    return '<header class="e-top"><div class="e-marca"><img src="logo-bbf.png" alt="Brasil BioFuels"><div>Entrega de CFF BBF <span>Painel do escritório</span></div></div>' +
      '<div class="e-acoes">' + sinoAprovacoes() + (sub || '') + (usuario() && window.Avisos ? Avisos.botao() : '') + (usuario() ? '<button class="btn-e btn-e-claro" onclick="Cad.abrir()" title="Fazendas, arrendatários, transportadoras e equipe">📋 Cadastros</button>' + (soConsulta() ? '<span class="e-user">👁 somente consulta</span>' : '<button class="btn-e btn-e-claro" onclick="App.entrarComoFazenda(null)" title="Usar o app como uma fazenda (sem senha)">📱 Ver como fazenda</button>') : "") + (usuario() ? '<span class="e-user">👤' + E(usuario()) + ' <button class="link-claro" onclick="Esc.sairUsuario()">sair</button></span>' : '') + '</div></header>';
  }

  function sinoAprovacoes() {
    if (!usuario() || !ehAprovador()) return '';
    const n = Regras.aguardandoAprovacao(Store.pedidos()).length;
    return n ? '<button class="btn-e btn-e-sino" onclick="Esc.verAprovacoes()" title="Pedidos de alteração aguardando você ou o Izael/Gustavo">🔔 Aprovações <b>' + n + '</b></button>' : '';
  }
  function verAprovacoes() {
    if (App.estado.tela !== 'e_fila') App.ir('e_fila');
    setTimeout(() => { const el = document.getElementById('aprovacoes'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
  }
  // Lista do aprovador, no topo da fila
  function blocoAprovacoes() {
    if (!ehAprovador()) return '';
    const l = Regras.aguardandoAprovacao(Store.pedidos());
    if (!l.length) return '';
    return '<section class="aprov-lista" id="aprovacoes"><h3>🔔 Pedidos de alteração aguardando aprovação (' + l.length + ')</h3>' +
      l.map(p => {
        const s = p.solicitacaoAlteracao;
        return '<div class="aprov-item"><div class="aprov-txt"><b>#' + E(p.id) + ' · ' + E(App.nomeFazendas(p)) + '</b> · ' + destinoNome(p.destino) + ' · ' + E(p.placa) +
          '<br>Pedido por <b>' + E(s.solicitante) + '</b> em ' + App.horaCurta(s.em) + ' · <b>' + E(s.motivo) + '</b>' +
          (s.explicacao ? '<div class="aprov-expl">“' + E(s.explicacao) + '”</div>' : '') + '</div>' +
          '<div class="aprov-bts"><button class="btn-e btn-e-verde" onclick="Esc.decidir(\'' + p.id + '\',true)">✔ Aprovar</button>' +
          '<button class="btn-e btn-e-verm" onclick="Esc.decidir(\'' + p.id + '\',false)">✖ Recusar</button>' +
          '<button class="link" onclick="App.ir(\'e_pedido\',{id:\'' + p.id + '\'})">abrir o pedido</button></div></div>';
      }).join('') + '</section>';
  }

  // ---------- RESUMO (KPIs do escritório, 08/12/2026) — só no computador ----------
  const PERIODOS = [['hoje', 'Hoje'], ['7dias', '7 dias'], ['mes', 'Mês'], ['mesAnterior', 'Mês anterior']];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  let resumoVisivel = false;   // fechado ao abrir o app: o foco é atender (decisão do gestor, 08/12/2026)
  let periodoRes = 'mes';
  function tituloPeriodo(r) {
    const [a, m] = r.de.split('-').map(Number);
    if (periodoRes === 'mes' || periodoRes === 'mesAnterior') return MESES[m - 1] + '/' + a;
    return r.de === r.ate ? Regras.dataBR(r.de) : Regras.dataBR(r.de) + ' a ' + Regras.dataBR(r.ate);
  }
  function blocoResumo(todos) {
    if (!resumoVisivel) return '';
    try { return desenharResumo(todos || Store.pedidos()); } catch (e) { console.error('Resumo:', e); return ''; }
  }
  function desenharResumo(todos) {
    const faz = DADOS.fazendas;
    const r = Regras.resumoOperacao(todos, faz, {
      periodo: periodoRes, hoje: Store.diaISO(0),
      filtro: p => (!filtro.destino || p.destino === filtro.destino) && (!filtro.polo || polosDo(p).indexOf(filtro.polo) >= 0)
    });
    const num = (rot, val, extra) => '<div class="rs-num"><b>' + val + '</b><span>' + rot + (extra ? ' <i>' + extra + '</i>' : '') + '</span></div>';
    const ton = n => Number(n).toLocaleString('pt-BR') + ' t';
    const vazio = '<li class="rs-vazio">Nada no período</li>';
    const filtros = [filtro.destino && destinoNome(filtro.destino), filtro.polo && 'Polo ' + filtro.polo].filter(Boolean);
    return '<section class="resumo"><div class="rs-topo">' +
      '<h3>📈 Resumo · ' + E(tituloPeriodo(r)) + (filtros.length ? ' · ' + E(filtros.join(' · ')) : '') + '</h3>' +
      '<button class="rs-fechar" onclick="Esc.alternarResumo()">✕ Fechar resumo</button></div>' +
      '<div class="rs-per">' + PERIODOS.map(([v, t]) => '<button class="' + (v === periodoRes ? 'on' : '') + '" onclick="Esc.periodoResumo(\'' + v + '\')">' + t + '</button>').join('') +
      '<span class="rs-obs">pela data do pedido</span></div>' +
      '<div class="rs-nums">' + num('Solicitações', r.total) + num('Atendidas', r.atendidas, r.pctAtendidas + '%') + num('Em aberto', r.abertas) +
      num('Canceladas', r.canceladas, r.pctCanceladas + '%') + num('Tempo médio até o envio', Regras.duracaoCurta(r.tempoMedioMin)) + num('Enviadas', ton(r.toneladas)) + '</div>' +
      '<div class="rs-cols">' +
      '<div><h4>Atendidas por pessoa</h4><ol>' + (r.porPessoa.map(x => '<li><span>' + E(x.nome) + '</span><b>' + x.n + '</b><small>' + Regras.duracaoCurta(x.tempoMedioMin) + '</small></li>').join('') || vazio) + '</ol></div>' +
      '<div><h4>Fazendas com mais pedidos</h4><ol>' + (r.fazendas.map(x => '<li><span>' + E(x.nome) + '</span><b>' + x.n + '</b><small>' + ton(x.toneladas) + '</small></li>').join('') || vazio) + '</ol></div>' +
      '<div><h4>Cancelados' + (r.canceladas > r.cancelados.length ? ' (últimos ' + r.cancelados.length + ')' : '') + '</h4><ol>' + (r.cancelados.map(x => '<li><button class="link" onclick="App.ir(\'e_pedido\',{id:\'' + x.id + '\'})">#' + E(x.id) + ' ' + E(x.fazenda) + '</button><small>' + E(x.por) + ' · ' + App.horaCurta(x.em) + '</small></li>').join('') || vazio) + '</ol></div>' +
      '</div></section>';
  }
  function periodoResumo(v) { periodoRes = v; App.render(); }
  function alternarResumo() { resumoVisivel = !resumoVisivel; App.render(); if (resumoVisivel) window.scrollTo(0, 0); }

  // ---------- ENTRADA (e-mail e senha de cada pessoa)
  let primeiroAcesso = false;
  App.registrar('e_fila', () => {
    if (!usuario()) {
      return cab() + '<main class="e-body e-login"><h2>' + (primeiroAcesso ? 'Primeiro acesso: crie sua senha' : 'Entrar no painel') + '</h2>' +
        '<p class="e-dica">' + (primeiroAcesso ? 'Use o seu e-mail da empresa (precisa estar liberado pela logística). A senha precisa ter pelo menos 8 caracteres.' : 'Use o seu e-mail da empresa e a sua senha.') + '</p>' +
        '<form class="e-form" onsubmit="event.preventDefault();Esc.entrar(this)">' +
        '<label>E-mail<input name="email" type="email" autocomplete="username" required></label>' +
        '<label>Senha<input name="senha" type="password" autocomplete="' + (primeiroAcesso ? 'new-password' : 'current-password') + '" minlength="' + (primeiroAcesso ? 8 : 1) + '" required></label>' +
        (primeiroAcesso ? '<label>Repita a senha<input name="senha2" type="password" autocomplete="new-password" minlength="8" required></label>' : '') +
        '<div id="e-login-msg" class="falta" hidden></div>' +
        '<button class="btn btn-verde btn-m" type="submit">' + (primeiroAcesso ? 'CRIAR SENHA E ENTRAR' : 'ENTRAR') + '</button></form>' +
        '<button class="link" onclick="Esc.alternarPrimeiro()">' + (primeiroAcesso ? '‹ Já tenho senha' : 'Primeiro acesso? Criar minha senha') + '</button>' +
        '<p style="margin-top:22px"><button class="link" onclick="App.setModo(\'fazenda\')">Sou fazenda</button></p></main>';
    }
    const todos = Store.pedidos(), ps = filtrados(todos);
    const polos = [...new Set(DADOS.fazendas.map(f => f.polo))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const cancelados = ps.filter(p => p.status === 'cancelado');
    const ordena = (a, b) => (a.data || '').localeCompare(b.data || '') || (a.criadoEm || '').localeCompare(b.criadoEm || '');
    return cab((soConsulta() ? "" : '<button class="btn-e btn-e-verde" onclick="Esc.novoDireto()" title="Criar um caminhão sem pedido da fazenda">＋ Atendimento direto</button>') + '<button class="btn-e btn-e-amarelo" onclick="Esc.excel()">⬇ Baixar Excel</button>' + excelPastaBotao() + '<button class="btn-e btn-e-claro btn-resumo' + (resumoVisivel ? ' on' : '') + '" onclick="Esc.alternarResumo()" title="Números da operação: atendidas por pessoa, fazendas e cancelados">📈 Resumo</button>') +
      '<main class="e-body">' + blocoAprovacoes() + blocoResumo(todos) + '<div class="e-filtros">' +
      '<select onchange="Esc.filtrar(\'destino\',this.value)" aria-label="Destino"><option value="">Todos os destinos</option>' + Object.keys(Regras.DESTINOS).map(d => '<option value="' + d + '"' + (filtro.destino === d ? ' selected' : '') + '>' + destinoNome(d) + '</option>').join('') + '</select>' +
      '<select onchange="Esc.filtrar(\'polo\',this.value)" aria-label="Polo"><option value="">Todos os polos</option>' + polos.map(p => '<option' + (filtro.polo === p ? ' selected' : '') + '>' + E(p) + '</option>').join('') + '</select>' +
      '<input type="search" placeholder="Buscar fazenda, placa, NF, arrendatário…" value="' + E(filtro.busca) + '" oninput="Esc.buscar(this.value)" id="busca">' +
      '</div><div class="kan">' +
      COLS.map(c => {
        const lista = ps.filter(p => p.status === c.st).sort(ordena);
        if (c.st === 'enviado') lista.sort((a, b) => (b.enviadoEm || '').localeCompare(a.enviadoEm || ''));
        return '<section class="col col-' + c.st + '"><h3>' + c.tit + '<span>' + lista.length + '</span></h3>' +
          (lista.length ? lista.map(cartao).join('') : '<div class="col-vazia">Nada aqui</div>') + '</section>';
      }).join('') + '</div>' +
      (cancelados.length ? '<details class="cancelados"><summary>Cancelados (' + cancelados.length + ')</summary>' + cancelados.map(cartao).join('') + '</details>' : '') +
      '</main>';
  });
  App.registrar('e_fila:depois', () => {
    const b = document.getElementById('busca');
    if (b && filtro._foco) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); filtro._foco = false; }
  });
  function cartao(p) {
    const ok = (l, v) => l + ' ' + (v ? '✔' : '✖');
    return '<button class="tk tk-' + p.status + '" onclick="App.ir(\'e_pedido\',{id:\'' + p.id + '\'})">' +
      '<div class="tk-l1"><b>' + E(App.nomeFazendas(p)) + '</b><span>' + (p._erro ? '⚠ não salvo' : Store.ehTemp(p.id) ? 'salvando…' : '#' + p.id) + '</span></div>' +
      (p._erro ? '<div class="tk-erro">⚠ NÃO CHEGOU AO SERVIDOR · abra para resolver</div>' : '') +
      '<div>' + destinoNome(p.destino) + ' · ' + p.caixas + ' cx · ' + p.toneladas + ' t</div>' +
      '<div>' + App.dataCurta(p.data) + (p.placa ? ' · ' + E(p.placa) : ' · <i>sem placa</i>') + '</div>' +
      '<div class="tk-arr">' + E(Regras.resumoArrendatarios(p.caixasLista)) + '</div>' +
      (p.atendimentoDireto ? '<div class="tk-direto">⚡ atendimento direto</div>' : '') +
      (p.status === 'documentos' || p.status === 'pronto' ? '<div class="tk-docs">' + ok('NF', p.nfs.length) + ' · ' + ok('GTV', p.gtvs.length) + ' · ' + ok('placa', Regras.placaValida(p.placa)) + '</div>' : '') +
      (p.status === 'enviado' ? '<div class="tk-nf">NF ' + E(p.nfs.map(n => n.numero).filter(Boolean).join(', ') || '—') + '</div><div class="tk-docs">enviado ' + App.horaCurta(p.enviadoEm) + (p.alteracoes && p.alteracoes.length ? ' · alterado ' + p.alteracoes.length + 'x' : '') + '</div>' : '') +
      (p.status === 'enviado' && p.edicaoLiberada ? '<div class="tk-alt">' + (Regras.ehCancelamento(p.edicaoLiberada) ? '✖ cancelamento aprovado' : '✏ em alteração') + ' (' + E(p.edicaoLiberada.solicitante) + ')</div>' : '') +
      (Regras.solicitacaoPendente(p) ? '<div class="tk-alt">⏳ alteração aguardando aprovação (' + E(p.solicitacaoAlteracao.solicitante) + ')</div>' : '') +
      (p.pendenteSinal ? '<div class="tk-docs">📶 aguardando sinal da fazenda</div>' : '') + '</button>';
  }
  function alternarPrimeiro() { primeiroAcesso = !primeiroAcesso; App.render(); }
  async function entrar(form) {
    const msg = document.getElementById('e-login-msg');
    const mostrar = t => { msg.textContent = t; msg.hidden = !t; };
    const email = form.email.value.trim(), senha = form.senha.value;
    if (primeiroAcesso && senha !== form.senha2.value) { mostrar('As duas senhas não são iguais.'); return; }
    const b = form.querySelector('button[type=submit]'); b.disabled = true; mostrar('');
    try {
      if (primeiroAcesso) {
        const r = await Nuvem.criarSenha(email, senha);
        if (r.confirmarEmail) { b.disabled = false; mostrar('Conta criada. Abra o e-mail de confirmação que o sistema enviou e depois entre com a sua senha.'); primeiroAcesso = false; return; }
      } else await Nuvem.entrar(email, senha);
      primeiroAcesso = false;
      App.entrou();
    } catch (e) {
      b.disabled = false;
      const m = String(e.message || '');
      if (/autorizado|Database error saving new user/i.test(m)) mostrar('Este e-mail não está liberado. Peça para a logística liberar o seu acesso.');
      else if (/already registered|already exists/i.test(m)) mostrar('Este e-mail já tem senha. Volte e use "Já tenho senha".');
      else if (/not confirmed/i.test(m)) mostrar('Falta confirmar o e-mail. Abra o e-mail de confirmação que o sistema enviou.');
      else if (e.codigo === 'senha' || e.codigo === 'invalid_credentials') mostrar('E-mail ou senha errados.');
      else mostrar(App.msgErro(e));
    }
  }
  async function sairUsuario() { if (await App.confirmar('Sair do painel?', 'SIM, SAIR', 'NÃO')) App.sair(); }
  function filtrar(k, v) { filtro[k] = v; App.render(); }
  let buscaT = null;
  function buscar(v) { filtro.busca = v; clearTimeout(buscaT); buscaT = setTimeout(() => { filtro._foco = true; App.render(); }, 250); }

  // ---------- ATENDIMENTO DIRETO (caminhão programado pela logística, sem pedido da fazenda)
  let direto = null;
  function novoDireto() { if (barrado()) return;
    direto = { destino: '', data: Store.diaISO(0), qtd: 0, caixas: [], toneladas: 0, tonManual: false, placa: '', transportador: '' };
    App.ir('e_novo');
  }
  function calcDireto() { if (!direto.tonManual) direto.toneladas = Regras.calcToneladas(direto.destino, direto.qtd); }
  function setDireto(campo, v) {
    if (!direto) return;
    if (campo === 'qtd') {
      const n = Number(v) || 0;
      while (direto.caixas.length < n) direto.caixas.push(caixaComo(direto.caixas[direto.caixas.length - 1]));
      direto.caixas.length = n; direto.qtd = n;
    } else if (campo === 'toneladas') { direto.toneladas = Math.max(0, Math.round(Number(v) || 0)); direto.tonManual = true; }
    else direto[campo] = v;
    if (campo === 'destino' || campo === 'qtd') calcDireto();
    App.renderSuave();
  }
  // ---- Fazenda e local da recolha por caixa (gestor, 24/12/2026) — só no atendimento direto
  // Caixa em outra fazenda: arrendatário e local recomeçam (um arrendatário só já vem marcado; local = "Faz. Nome").
  function porFazenda(c, fazendaId) {
    const l = (App.fazenda(fazendaId) || {}).arrendatarios || [];
    return Object.assign(c, { fazendaId, arrendatario: l.length === 1 ? l[0] : '', local: Regras.localPadrao(fazendaId, DADOS.fazendas) });
  }
  // Caixa nova: mesma fazenda e mesmo local da anterior; o arrendatário e o número são dela.
  function caixaComo(ant) {
    const c = porFazenda({ numero: '' }, ant ? ant.fazendaId : '');
    if (ant && ant.local) c.local = ant.local;
    return c;
  }
  function setCaixaDireto(i, campo, v) {
    const c = direto && direto.caixas[i]; if (!c) return;
    if (campo === 'fazendaId') {
      porFazenda(c, v);
      if (i === 0) direto.caixas.forEach((x, k) => { if (k && !x.fazendaId) porFazenda(x, v); });   // as que ainda estão em branco seguem a caixa 1
    } else c[campo] = String(v).trim();
    if (campo === 'arrendatario' || campo === 'fazendaId') App.renderSuave();
  }
  function opcFazendas(atual) {
    const l = Cadastro.ativas().slice(), a = App.fazenda(atual);
    if (a && l.indexOf(a) < 0) l.push(a);   // saiu do cadastro, mas está no pedido
    return '<option value="">— qual fazenda? —</option>' + l.map(x => '<option value="' + E(x.id) + '"' + (x.id === atual ? ' selected' : '') + '>' + E(x.nome) + '</option>').join('');
  }
  // Sugestões de local: as fazendas do caminhão e os locais já usados em outros atendimentos.
  function listaLocais(ids) {
    const l = ids.map(id => Regras.localPadrao(id, DADOS.fazendas));
    Store.pedidos().forEach(p => { if (p.atendimentoDireto) (p.caixasLista || []).forEach(c => { if (c.local) l.push(c.local); }); });
    return '<datalist id="locais">' + [...new Set(l)].slice(0, 30).map(x => '<option value="' + E(x) + '">').join('') + '</datalist>';
  }
  // Pede os locais que faltam, um por fazenda. true = tudo apontado; false = a pessoa desistiu.
  async function garantirLocais(id) {
    const p = Store.pedido(id), falta = Regras.caixasSemLocal(p);
    if (!falta.length) return true;
    if (!Regras.podeAlterar(p, usuario())) { App.toast('Falta apontar o local da recolha e este pedido está travado para alteração.', 'alerta'); return false; }
    const fazs = [...new Set(falta.map(i => Regras.fazendaDaCaixa(p, p.caixasLista[i])))];
    const nums = fz => { const l = falta.filter(i => Regras.fazendaDaCaixa(p, p.caixasLista[i]) === fz).map(i => i + 1); return (l.length > 1 ? 'caixas ' : 'caixa ') + l.join(', ').replace(/, (\d)$/, ' e $1'); };
    const novos = {};
    const ok = await janela('📍 Onde vai ser a recolha?',
      '<p class="modal-txt" style="font-size:15px">Para gerar a ordem de coleta, aponte o local onde o caminhão vai recolher cada caixa.</p>' +
      fazs.map((fz, i) => '<label>' + E((App.fazenda(fz) || {}).nome || fz) + ' <small>(' + nums(fz) + ')</small><input name="local' + i + '" list="locais" maxlength="60" placeholder="local da recolha" value="' + E(Regras.localPadrao(fz, DADOS.fazendas)) + '"></label>').join('') + listaLocais(fazs),
      '✔ CONFIRMAR O LOCAL', form => {
        for (let i = 0; i < fazs.length; i++) { const v = form['local' + i].value.trim(); if (!v) return 'Aponte o local da recolha da fazenda ' + ((App.fazenda(fazs[i]) || {}).nome || fazs[i]) + '.'; novos[fazs[i]] = v; }
      });
    if (!ok) return false;
    return !!editar(id, q => Regras.caixasSemLocal(q).forEach(i => { const c = q.caixasLista[i], v = novos[Regras.fazendaDaCaixa(q, c)]; if (v) c.local = v; }),
      'apontou o local da recolha: ' + fazs.map(fz => ((App.fazenda(fz) || {}).nome || fz) + ' → ' + novos[fz]).join('; ')) && !Regras.caixasSemLocal(Store.pedido(id)).length;
  }
  // WhatsApp de um caminhão com mais de uma fazenda: para qual delas mandar agora?
  function escolherFazendaWhats(p) {
    const l = Regras.fazendasDo(p);
    if (l.length < 2) return Promise.resolve(l[0]);
    return new Promise(ok => {
      const m = document.getElementById('modal');
      m.innerHTML = '<div class="modal-box modal-aprov"><h3>💬 Mandar para qual fazenda?</h3><p class="modal-txt" style="font-size:15px">Este caminhão leva caixas de ' + l.length + ' fazendas. Mande para uma e depois use "Reenviar pelo WhatsApp" para a outra.</p>' +
        l.map(id => '<button class="btn btn-verde" data-f="' + E(id) + '">' + E((App.fazenda(id) || {}).nome || id) + '</button>').join('') + '<button class="btn btn-cinza" data-f="">CANCELAR</button></div>';
      m.hidden = false;
      m.onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; m.hidden = true; m.innerHTML = ''; m.onclick = null; ok(b.dataset.f || null); };
    });
  }
  App.registrar('e_novo', () => {
    if (!usuario()) { setTimeout(() => App.ir('e_fila')); return ''; }
    if (!direto) { setTimeout(() => App.ir('e_fila')); return ''; }
    const d = direto;
    const opt = (v, t, sel) => '<option value="' + E(v) + '"' + (sel ? ' selected' : '') + '>' + E(t) + '</option>';
    const caixas = d.caixas.map((c, i) => {
      const arrs = (App.fazenda(c.fazendaId) || {}).arrendatarios || [];
      return '<div class="cx-dir"><b>Caixa ' + (i + 1) + '</b>' +
        '<label>Fazenda<select data-k="dcx' + i + 'f" onchange="Esc.setCaixaDireto(' + i + ',\'fazendaId\',this.value)">' + opcFazendas(c.fazendaId) + '</select></label>' +
        '<label>Arrendatário<select data-k="dcx' + i + 'a"' + (c.fazendaId ? '' : ' disabled') + ' onchange="Esc.setCaixaDireto(' + i + ',\'arrendatario\',this.value)">' + opt('', c.fazendaId ? '— de quem é? —' : 'escolha a fazenda', !c.arrendatario) + arrs.map(a => opt(a, a, c.arrendatario === a)).join('') + '</select></label>' +
        '<label>Nº da caixa<input data-k="dcx' + i + 'n" placeholder="sem nº = TBD" value="' + E(c.numero) + '" oninput="Esc.setCaixaDireto(' + i + ',\'numero\',this.value)"></label>' +
        '<label>Local da recolha<input data-k="dcx' + i + 'l" list="locais" maxlength="60" placeholder="onde recolher a caixa" value="' + E(c.local) + '" oninput="Esc.setCaixaDireto(' + i + ',\'local\',this.value)"></label></div>';
    }).join('') + (d.caixas.length ? '<div class="e-dica">O local da recolha sai na ordem de coleta. Já vem com o nome da fazenda; troque se a recolha for em outro lugar.</div>' + listaLocais([...new Set(d.caixas.map(c => c.fazendaId).filter(Boolean))]) : '');
    return cab() + '<main class="e-body"><div class="e-det-top"><button class="btn-voltar" onclick="Esc.cancelarDireto()">‹ VOLTAR AOS PEDIDOS</button>' +
      '<h2>＋ Atendimento direto</h2><div class="e-dica">Caminhão programado pela logística, sem pedido da fazenda. Depois de criado, segue o processo normal: anexar NF e GTV, enviar e entrar no Excel. O caminhão pode levar caixas de fazendas diferentes, com a mesma nota e a mesma GTV: cada fazenda vê o pedido e recebe os documentos no app.</div></div>' +
      '<div class="det det-novo"><section class="det-col"><h3>Destino e caminhão</h3>' +
      '<label>Destino<select data-k="ddest" onchange="Esc.setDireto(\'destino\',this.value)">' + opt('', '— escolher —', !d.destino) + Object.keys(Regras.DESTINOS).map(k => opt(k, destinoNome(k), d.destino === k)).join('') + '</select></label>' +
      '<label>Dia<input data-k="ddia" type="date" value="' + E(d.data) + '" onchange="Esc.setDireto(\'data\',this.value)"></label>' +
      '<label>Transportador<select data-k="dtr" onchange="Esc.setDireto(\'transportador\',this.value)">' + opt('', '— escolher —', !d.transportador) + DADOS.transportadores.map(t => opt(t, t, d.transportador === t)).join('') + '</select></label>' +
      '<label>Toneladas<input data-k="dton" type="number" min="1" step="1" value="' + (d.toneladas || '') + '" onchange="Esc.setDireto(\'toneladas\',this.value)"></label>' +
      '<label>Placa <small>(pode deixar para depois; é obrigatória para enviar)</small><input data-k="dplaca" maxlength="10" placeholder="ABC-1D23" value="' + E(d.placa) + '" onchange="Esc.setDireto(\'placa\',this.value)"></label>' +
      '</section><section class="det-col"><h3>Caixas</h3>' +
      '<label>Quantas caixas<select data-k="dqtd" onchange="Esc.setDireto(\'qtd\',this.value)">' + opt('0', '— escolher —', !d.qtd) + [1, 2, 3].slice(0, Regras.MAX_CAIXAS).map(n => opt(n, n + (n > 1 ? ' caixas' : ' caixa'), d.qtd === n)).join('') + '</select></label>' +
      caixas +
      '<div id="direto-msg" class="falta" hidden></div>' +
      '<button class="btn-e btn-e-verde btn-e-g" onclick="Esc.criarDireto()">✔ CRIAR ATENDIMENTO</button>' +
      '</section></div></main>';
  });
  async function cancelarDireto() {
    if (direto && (direto.destino || direto.qtd) && !await App.confirmar('Sair sem criar o atendimento?', 'SIM, SAIR', 'NÃO')) return;
    direto = null; App.ir('e_fila');
  }
  async function criarDireto() {
    const d = direto, msg = document.getElementById('direto-msg');
    const falta = [];
    if (!d.destino) falta.push('destino');
    if (!d.data) falta.push('dia');
    if (!d.transportador) falta.push('transportadora');
    if (!d.qtd) falta.push('quantas caixas');
    const lst = l => l.length > 1 ? 's ' + l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : ' ' + l[0];
    const semFaz = d.caixas.map((c, i) => c.fazendaId ? 0 : i + 1).filter(Boolean), semArr = d.caixas.map((c, i) => c.fazendaId && !c.arrendatario ? i + 1 : 0).filter(Boolean);
    if (semFaz.length) falta.push('fazenda da' + (semFaz.length > 1 ? 's' : '') + ' caixa' + lst(semFaz));
    if (semArr.length) falta.push('arrendatário da' + (semArr.length > 1 ? 's' : '') + ' caixa' + lst(semArr));
    if (!(d.toneladas >= 1)) falta.push('toneladas');
    const placa = Regras.normalizaPlaca(d.placa);
    if (d.placa && !Regras.placaValida(placa)) falta.push('placa válida (ex.: ABC-1D23)');
    if (falta.length) { msg.innerHTML = 'Falta: <b>' + E(falta.join(', ')) + '</b>'; msg.hidden = false; return; }
    // Cada caixa leva a sua fazenda. O pedido fica guardado na fazenda da caixa 1 (coluna fazenda_id e pasta dos PDFs).
    const caixasLista = d.caixas.map(c => ({ fazendaId: c.fazendaId, arrendatario: c.arrendatario, numero: c.numero || '', local: c.local || '' }));
    const novo = { fazendaId: caixasLista[0].fazendaId, destino: d.destino, data: d.data, caixasLista, caixas: caixasLista.length, toneladas: d.toneladas };
    const nomes = App.nomeFazendas(novo);
    if (Regras.pedidoDuplicado(novo, Store.pedidos()) &&
      !await App.confirmar('Já existe um caminhão igual para ' + nomes + ' em ' + App.dataCurta(d.data) + ' (' + destinoNome(d.destino) + ', ' + novo.caixas + ' caixas). Criar OUTRO?', 'SIM, É OUTRO', 'NÃO')) return;
    const agora = Store.agora();
    const p = Object.assign(novo, {
      id: Store.novoId(), placa, transportador: d.transportador, nfs: [], gtvs: [],
      emAtendimento: true, atendimentoDireto: true, criadoEm: agora, avisoLido: true, pendenteSinal: false,
      historico: [{ usuario: usuario(), acao: 'criou atendimento direto (sem pedido da fazenda): ' + nomes, em: agora }]
    });
    App.salvarPedido(p);
    direto = null;
    App.toast('✔ Atendimento criado para ' + nomes + '. Agora anexe a NF e a GTV.', 'ok');
    App.ir('e_pedido', { id: p.id });
  }

  // ---------- DETALHE
  App.registrar('e_pedido', ({ id }) => {
    if (!usuario()) { App.estado.tela = 'e_fila'; App.estado.params = {}; setTimeout(App.render); return ''; }
    const p = Store.pedido(id);
    if (!p) return cab() + '<main class="e-body"><button class="btn-voltar" onclick="App.ir(\'e_fila\')">‹ VOLTAR AOS PEDIDOS</button><p>Pedido não encontrado.</p></main>';
    const fazs = Regras.fazendasDo(p).map(x => App.fazenda(x) || { nome: x });
    const f = App.fazenda(p.fazendaId) || {};
    const trava = soConsulta() || !Regras.podeAlterar(p, usuario());
    const lib = p.status === 'enviado' ? p.edicaoLiberada : null;   // alteração aprovada em andamento
    const minha = lib && lib.solicitante === usuario();
    const dis = trava ? ' disabled' : '';
    const pe = Regras.podeEnviar(p);
    const somaNF = p.nfs.reduce((s, n) => s + (Number(n.toneladas) || 0), 0);
    const diverge = p.nfs.length && p.nfs.every(n => n.toneladas) && Regras.confereTon(p.toneladas, somaNF) === 'diverge';
    const divs = Regras.divergenciasDocs(p, Store.diaISO(0));
    const sol = p.solicitacaoAlteracao || null;
    const arrs = f.arrendatarios || [], nCx = (p.caixasLista || []).length;
    // Arrendatário da caixa: com mais de um na fazenda, dá para escolher (vale para caixa incluída aqui).
    const arrCx = (c, k) => arrs.length > 1 && !trava
      ? '<select class="cx-arr' + (c.arrendatario ? '' : ' falta-ind') + '" onchange="Esc.setArrCaixa(\'' + p.id + '\',' + k + ',this.value)"><option value="">— de quem é? —</option>' + Cadastro.comAtual(arrs, c.arrendatario).map(a => '<option' + (c.arrendatario === a ? ' selected' : '') + '>' + E(a) + '</option>').join('') + '</select>'
      : E(c.arrendatario);
    // Atendimento direto: fazenda, arrendatário, nº e local da recolha de cada caixa.
    const cxDireto = (c, k) => {
      const fid = Regras.fazendaDaCaixa(p, c), l = Cadastro.comAtual((App.fazenda(fid) || {}).arrendatarios || [], c.arrendatario);
      return '<div class="cx-dir"><b>Caixa ' + (k + 1) + (!trava && nCx > 1 ? ' <button class="cx-x" title="Excluir esta caixa" onclick="Esc.excluirCaixa(\'' + p.id + '\',' + k + ')">✖ excluir</button>' : '') + '</b>' +
        '<label>Fazenda<select data-k="cxf-' + k + '" onchange="Esc.setFazCaixa(\'' + p.id + '\',' + k + ',this.value)"' + dis + '>' + opcFazendas(fid) + '</select></label>' +
        '<label>Arrendatário<select data-k="cxa-' + k + '"' + (c.arrendatario ? '' : ' class="falta-ind"') + ' onchange="Esc.setArrCaixa(\'' + p.id + '\',' + k + ',this.value)"' + dis + '><option value="">— de quem é? —</option>' + l.map(a => '<option' + (c.arrendatario === a ? ' selected' : '') + '>' + E(a) + '</option>').join('') + '</select></label>' +
        '<label>Nº da caixa<input value="' + E(c.numero || '') + '" data-k="cx-' + k + '" placeholder="sem nº = TBD" onchange="Esc.setCaixa(\'' + p.id + '\',' + k + ',this.value)"' + dis + '></label>' +
        '<label>Local da recolha<input value="' + E(Regras.localDaCaixa(p, c, DADOS.fazendas)) + '" data-k="cxl-' + k + '" list="locais" maxlength="60" placeholder="onde recolher a caixa" onchange="Esc.setLocalCaixa(\'' + p.id + '\',' + k + ',this.value)"' + dis + '></label></div>';
    };
    const caixasInputs = p.atendimentoDireto ? (p.caixasLista || []).map(cxDireto) : (p.caixasLista || []).map((c, k) => '<div class="cx"><span>Caixa ' + (k + 1) + ' · ' + arrCx(c, k) +
      (!trava && nCx > 1 ? ' <button class="cx-x" title="Excluir esta caixa" onclick="Esc.excluirCaixa(\'' + p.id + '\',' + k + ')">✖ excluir</button>' : '') + '</span>' +
      '<input value="' + E(c.numero || '') + '" data-k="cx-' + k + '" placeholder="nº da caixa (sem nº = TBD)" onchange="Esc.setCaixa(\'' + p.id + '\',' + k + ',this.value)"' + dis + '></div>');
    if (!trava && nCx < Regras.MAX_CAIXAS) caixasInputs.push('<button class="btn-e cx-mais" onclick="Esc.incluirCaixa(\'' + p.id + '\')">＋ Incluir caixa</button>');
    if (p.atendimentoDireto) caixasInputs.push(listaLocais(Regras.fazendasDo(p)));
    const pesoCx = somaNF > 0 && p.caixas ? Math.round(somaNF * 1000 / p.caixas) : 0;
    const docLinha = (tipo, d, idx) => '<div class="doc-l">' +
      '<span class="doc-ic">' + (d.pdfId ? '📄' : '🗒') + '</span><div class="doc-campos">' +
      '<label>Nº ' + tipo + '<input data-k="' + tipo + idx + 'n" value="' + E(d.numero || '') + '" onchange="Esc.setDoc(\'' + p.id + '\',\'' + tipo + '\',' + idx + ',\'numero\',this.value)"' + dis + '></label>' +
      (tipo === 'NF' ? '<label>Toneladas<input data-k="' + tipo + idx + 't" type="number" min="0" step="0.01" value="' + E(d.toneladas || '') + '" onchange="Esc.setDoc(\'' + p.id + '\',\'NF\',' + idx + ',\'toneladas\',this.value)"' + dis + '></label>' : '') +
      // Indústria do documento: na GTV vem lida do PDF; na NF (ou GTV que não deu para ler) o funcionário marca.
      (d.destinoLido
        ? '<div class="doc-lido">Lido da GTV: <b>' + destinoNome(d.destino) + '</b>' + (d.placaLida ? ' · placa <b>' + E(d.placaLida) + '</b>' : '') + (d.validoAte ? ' · válida até <b>' + Regras.dataBR(d.validoAte) + '</b>' : '') + '</div>'
        : '<label class="doc-ind' + (d.destino ? '' : ' falta-ind') + '">Indústria<select onchange="Esc.setDocDestino(\'' + p.id + '\',\'' + tipo + '\',' + idx + ',this.value)"' + dis + '><option value="">— marcar —</option>' +
          Object.keys(Regras.DESTINOS).map(k => '<option value="' + k + '"' + (d.destino === k ? ' selected' : '') + '>' + destinoNome(k) + '</option>').join('') + '</select></label>' +
          (tipo === 'GTV' && d.pdfId && !d.destinoLido && (d.placaLida || d.validoAte) ? '<div class="doc-lido">Lido da GTV: ' + (d.placaLida ? 'placa <b>' + E(d.placaLida) + '</b> ' : '') + (d.validoAte ? '· válida até <b>' + Regras.dataBR(d.validoAte) + '</b>' : '') + '</div>' : '')) +
      '<small>' + (d.pdfId ? E(d.arquivo || 'arquivo anexado') : 'exemplo, sem arquivo') + ' · ' + E(d.por || '') + ' ' + App.horaCurta(d.em) + '</small></div>' +
      (trava ? '' : '<button class="doc-x" title="Remover" onclick="Esc.removerDoc(\'' + p.id + '\',\'' + tipo + '\',' + idx + ')">✖</button>') + '</div>';
    const drop = tipo => trava ? '' : '<label class="drop" data-tipo="' + tipo + '" ondragover="event.preventDefault();this.classList.add(\'sobre\')" ondragleave="this.classList.remove(\'sobre\')" ondrop="Esc.soltar(event,\'' + p.id + '\',\'' + tipo + '\')">' +
      '<input type="file" accept=".pdf,application/pdf" multiple hidden onchange="Esc.anexar(\'' + p.id + '\',\'' + tipo + '\',this.files);this.value=\'\'">＋ ' + (tipo === 'NF' ? 'Anexar NF' : 'Anexar GTV') + ' <small>(arraste o PDF aqui ou clique)</small></label>';
    const stTxt = Regras.STATUS[p.status];
    return cab() + '<main class="e-body"><div class="e-det-top"><button class="btn-voltar" onclick="App.ir(\'e_fila\')">‹ VOLTAR AOS PEDIDOS</button>' +
      '<h2>Pedido ' + (Store.ehTemp(p.id) ? '(salvando…)' : '#' + p.id) + ' · ' + E(App.nomeFazendas(p)) + ' <span class="st st-' + p.status + '">' + stTxt + '</span></h2>' +
      '<div class="e-dica">' + (p.atendimentoDireto ? 'Atendimento direto criado em ' : 'Pedido pela fazenda em ') + App.horaCurta(p.criadoEm) + ' · Polo ' + E(polosDo(p).join(' + ')) + (p.pendenteSinal ? ' · 📶 ainda no celular da fazenda (sem sinal)' : '') + '</div>' +
      (p._erro ? '<div class="erro-serv"><b>⚠ Este pedido NÃO foi gravado no servidor</b> — o resto da equipe não está vendo estas mudanças.<br>Motivo: <b>' + E(p._erro) + '</b><br>Para resolver: desfaça o que não foi salvo' + (Store.ehTemp(p.id) ? ' (este pedido novo sai deste computador)' : ' (o pedido volta a ficar como está no servidor)') + ' e refaça com o documento certo.<br><button class="btn-e btn-e-vermelho" onclick="Esc.desfazerLocal(\'' + p.id + '\')">Desfazer o que não foi salvo</button></div>' : '') + '</div>' +
      '<div class="det">' +
      '<section class="det-col"><h3>Dados do caminhão</h3>' +
      '<label>Destino<select data-k="destino" onchange="Esc.setCampo(\'' + p.id + '\',\'destino\',this.value)"' + dis + '>' + Object.keys(Regras.DESTINOS).map(d => '<option value="' + d + '"' + (p.destino === d ? ' selected' : '') + '>' + destinoNome(d) + '</option>').join('') + '</select></label>' +
      '<label>Dia<input data-k="data" type="date" value="' + E(p.data) + '" onchange="Esc.setCampo(\'' + p.id + '\',\'data\',this.value)"' + dis + '></label>' +
      '<label>Toneladas<input data-k="ton" type="number" min="1" step="1" value="' + p.toneladas + '" onchange="Esc.setCampo(\'' + p.id + '\',\'toneladas\',this.value)"' + dis + '></label>' +
      '<label>Placa<input data-k="placa" value="' + E(p.placa) + '" placeholder="ABC-1D23" maxlength="8" onchange="Esc.setCampo(\'' + p.id + '\',\'placa\',this.value)"' + dis + '></label>' +
      '<label>Transportador<select onchange="Esc.setCampo(\'' + p.id + '\',\'transportador\',this.value)"' + dis + '><option value="">— escolher —</option>' + Cadastro.comAtual(DADOS.transportadores, p.transportador).map(t => '<option' + (p.transportador === t ? ' selected' : '') + '>' + E(t) + '</option>').join('') + '</select></label>' +
      '<div class="lbl">Caixas (' + p.caixas + ') — coloque o nº de cada caixa <small>(sem nº sai TBD no Excel)</small></div>' + caixasInputs.join('') + '</section>' +
      '<section class="det-col"><h3>Documentos</h3>' +
      '<div class="lbl">Nota fiscal</div>' + p.nfs.map((d, k) => docLinha('NF', d, k)).join('') + drop('NF') +
      '<div class="lbl" style="margin-top:14px">GTV</div>' + p.gtvs.map((d, k) => docLinha('GTV', d, k)).join('') + drop('GTV') +
      (divs.length && p.status !== 'cancelado' ? '<div class="alerta alerta-div">⚠ <b>Confira antes de enviar:</b><br>' + divs.map(E).join('<br>') + '</div>' : '') +
      (diverge ? '<div class="alerta">⚠ A NF soma ' + somaNF + ' t, mas o pedido é de ' + p.toneladas + ' t. Confira antes de enviar.</div>' : '') + (pesoCx ? '<div class="e-dica" style="margin-top:10px">No Excel: ' + Regras.nfsPorCaixa(p.nfs, (p.caixasLista || []).length).map((c, i) => 'caixa ' + (i + 1) + ' → NF <b>' + E(c.numero || '—') + '</b>' + (c.pesoKg !== '' ? ' · <b>' + c.pesoKg.toLocaleString('pt-BR') + ' kg</b>' : '')).join('<br>') + '</div>' : '') + '</section>' +
      '<section class="det-col"><h3>Arquivo que será enviado</h3>' +
      '<div class="fname">' + E(App.nomeArquivoDe(p)) + '</div>' +
      '<div class="e-dica">Páginas: ' + (p.nfs.length + p.gtvs.length ? p.nfs.map(n => 'NF ' + E(n.numero)).concat(p.gtvs.map(g => 'GTV ' + E(g.numero))).join(' → ') : '—') + '</div>' +
      '<div class="lbl">WhatsApp ' + (fazs.length > 1 ? 'das fazendas' : 'da fazenda') + '</div>' + fazs.map(f => '<div class="e-fone">' + (fazs.length > 1 ? '<b>' + E(f.nome) + ':</b> ' : '') + (f.whatsapp ? E(f.whatsapp.replace(/^55(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')) + (f.contato ? ' · ' + E(f.contato) : '') : '<small>sem número cadastrado: o WhatsApp vai pedir para escolher o contato' + (f.contato ? ' (' + E(f.contato) + ')' : '') + '</small>') + '</div>').join('') +
      (p.nfs.length + p.gtvs.length ? '<button class="btn-e" onclick="Esc.previa(\'' + p.id + '\')">👁 Ver o PDF único</button>' : '') +
      '<label class="chk-coleta' + (p.ordemColeta ? ' on' : '') + '"><input type="checkbox"' + (p.ordemColeta ? ' checked' : '') + dis + ' onchange="Esc.setColeta(\'' + p.id + '\',this.checked)"><span>📋 Enviar também a <b>ordem de coleta</b> (imagem, uma linha por caixa)</span></label>' +
      (p.ordemColeta ? '<button class="btn-e" onclick="Esc.verColeta(\'' + p.id + '\')">👁 Ver a ordem de coleta</button>' : '') +
      (soConsulta() ? '<div class="ok-box">👁 Seu cargo é <b>somente consulta</b>.' + (p.status === "enviado" ? " Enviado em " + App.horaCurta(p.enviadoEm) + "." : "") + '</div>'
        : Regras.liberadoParaCancelar(p, usuario())
        ? '<div class="alt-box alt-canc">✖ <b>Cancelamento aprovado por ' + E(lib.aprovador) + '</b> · ' + E(lib.motivo) + '<br><small>Ao cancelar, o pedido sai do Excel, a NF e a GTV ficam livres para outro pedido e a fazenda passa a ver CANCELADO. Tudo fica no histórico.</small></div>' +
          '<button class="btn-e btn-e-verm btn-e-g" onclick="Esc.cancelarAtendido(\'' + p.id + '\')">✖ CANCELAR ESTE PEDIDO</button>' +
          '<button class="link" onclick="Esc.encerrarAlteracao(\'' + p.id + '\')">Desistir do cancelamento</button>'
        : p.status === 'enviado' && minha
        ? '<div class="alt-box">✏ <b>Alteração aprovada por ' + E(lib.aprovador) + '</b> · ' + E(lib.motivo) + '<br><small>Liberada para você em ' + App.horaCurta(lib.em) + '. Troque o que precisar (GTV, NF, destino…) e envie de novo. Tudo fica no histórico.</small></div>' +
          (!pe.ok ? '<div class="falta">Para enviar falta: <b>' + pe.falta.join(', ') + '</b></div>' : '') +
          '<button class="btn-e btn-e-amarelo btn-e-g" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'whats\')">💬 ENVIAR A ALTERAÇÃO PELO WHATSAPP</button>' +
          '<button class="btn-e" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'email\')">✉ Enviar a alteração por e-mail</button>' +
          '<button class="btn-e btn-e-verde" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'app\')">📲 Só liberar a alteração no app</button>' +
          '<button class="link" onclick="Esc.encerrarAlteracao(\'' + p.id + '\')">Encerrar a alteração sem reenviar</button>'
        : p.status === 'enviado'
        ? '<div class="ok-box">✔ Enviado em ' + App.horaCurta(p.enviadoEm) + '</div>' +
          (lib ? '<div class="alt-box">✏ Em alteração por <b>' + E(lib.solicitante) + '</b> (aprovada por ' + E(lib.aprovador) + ' · ' + E(lib.motivo) + ').</div>' +
              (ehAprovador() ? '<button class="btn-e" onclick="Esc.assumirAlteracao(\'' + p.id + '\')">✏ Assumir a alteração <small>(encerra a de ' + E(lib.solicitante) + ' e abre a sua)</small></button>' : '')
            : Regras.solicitacaoPendente(p)
            ? '<div class="alt-box alt-espera">⏳ <b>' + E(sol.solicitante) + '</b> pediu para alterar em ' + App.horaCurta(sol.em) + ' · <b>' + E(sol.motivo) + '</b>' +
                (sol.explicacao ? '<br>“' + E(sol.explicacao) + '”' : '') + '<br><small>Aguardando a aprovação do Gustavo ou do Izael.</small></div>' +
              (ehAprovador() ? '<button class="btn-e btn-e-verde" onclick="Esc.decidir(\'' + p.id + '\',true)">✔ Aprovar a alteração</button><button class="btn-e btn-e-verm" onclick="Esc.decidir(\'' + p.id + '\',false)">✖ Recusar</button>' : '') +
              (sol.solicitante === usuario() ? '<button class="link" onclick="Esc.desistir(\'' + p.id + '\')">Desistir do pedido de alteração</button>' : '')
            : (sol && sol.status === 'recusada' && sol.solicitante === usuario() ? '<div class="alerta">✖ Seu pedido de alteração foi recusado por <b>' + E(sol.decididoPor) + '</b>' + (sol.resposta ? ': “' + E(sol.resposta) + '”' : '') + '</div>' : '') +
              '<button class="btn-e btn-e-amarelo" onclick="Esc.disparar(\'' + p.id + '\',\'whats\')">💬 Reenviar pelo WhatsApp</button>' +
              '<button class="btn-e" onclick="Esc.disparar(\'' + p.id + '\',\'email\')">✉ Reenviar por e-mail</button>' +
              (ehAprovador()
                ? '<button class="btn-e" onclick="Esc.solicitarAlteracao(\'' + p.id + '\')">✏ Alterar ou cancelar este pedido <small>(você é aprovador: libera na hora)</small></button>'
                : '<button class="btn-e" onclick="Esc.solicitarAlteracao(\'' + p.id + '\')">✏ Pedir para alterar ou cancelar este pedido <small>(o Gustavo ou o Izael aprovam pelo app)</small></button>'))
        : p.status === 'cancelado' ? '<div class="alerta">Pedido cancelado.</div>'
          : (!pe.ok ? '<div class="falta">Para enviar falta: <b>' + pe.falta.join(', ') + '</b></div>' : '') +
          '<button class="btn-e btn-e-amarelo btn-e-g" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'whats\')">💬 ENVIAR PELO WHATSAPP</button>' +
          '<button class="btn-e" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'email\')">✉ Enviar por e-mail</button>' +
          '<button class="btn-e btn-e-verde" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'app\')">📲 Só liberar no app</button>') +
      (!soConsulta() && Regras.podeCancelar(p, "escritorio") ? '<button class="link link-verm" onclick="Esc.cancelar(\'' + p.id + '\')">Cancelar pedido</button>' : '') +
      '<h3 style="margin-top:18px">Histórico</h3><ul class="hist">' + p.historico.slice().reverse().map(h => '<li><b>' + E(h.usuario) + '</b> ' + E(h.acao) + '<small>' + App.horaCurta(h.em) + '</small></li>').join('') + '</ul>' +
      '</section></div><button class="btn-voltar btn-voltar-fim" onclick="App.ir(\'e_fila\')">‹ VOLTAR AOS PEDIDOS</button></main>';
  });

  function editar(id, fn, acao) {
    if (barrado()) { App.render(); return null; }
    const p = Store.pedido(id);
    if (!Regras.podeAlterar(p, usuario())) {
      App.toast(p && p.status === 'enviado' ? 'Pedido já enviado: para alterar, toque em "Pedir para alterar" (o Gustavo ou o Izael aprovam pelo app).' : 'Este pedido não pode mais ser alterado.', 'alerta');
      App.render(); return null;
    }
    const eram = Regras.fazendasDo(p);
    fn(p);
    p.emAtendimento = true;
    // Fazenda que saiu do caminhão: fica anotada para o celular dela receber a mudança e tirar o pedido da lista.
    const sairam = eram.concat(p.fazendasAntes || []).filter((x, i, l) => l.indexOf(x) === i && Regras.fazendasDo(p).indexOf(x) < 0);
    if (sairam.length) p.fazendasAntes = sairam; else delete p.fazendasAntes;
    if (acao && p.status === 'enviado') {
      // Alteração depois do envio: registra no histórico e na lista de mudanças desta aprovação.
      (p.edicaoLiberada.mudancas = p.edicaoLiberada.mudancas || []).push({ acao, em: Store.agora() });
      acao = acao + ' (alteração pós-envio aprovada por ' + p.edicaoLiberada.aprovador + ')';
    }
    if (acao) p.historico.push({ usuario: usuario(), acao, em: Store.agora() });
    App.salvarPedido(p); App.renderSuave();
    return p;
  }
  function setCampo(id, campo, v) {
    if (campo === 'placa') v = Regras.normalizaPlaca(v);
    if (campo === 'toneladas') { v = Math.round(Number(v)); if (!(v >= 1)) { App.toast('Toneladas precisam ser 1 ou mais.', 'alerta'); App.render(); return; } }
    if (campo === 'data' && !v) { App.render(); return; }
    const rot = { destino: 'destino', data: 'dia', toneladas: 'toneladas', placa: 'placa', transportador: 'transportador' }[campo];
    const mostra = x => campo === 'destino' ? destinoNome(x) : campo === 'data' ? Regras.dataBR(x) : (x == null || x === '' ? '(vazio)' : x);
    const antes = (Store.pedido(id) || {})[campo];
    editar(id, p => { p[campo] = v; }, 'alterou ' + rot + ' de ' + mostra(antes) + ' para ' + mostra(v));
  }
  function setCaixa(id, i, v) { const val = String(v).trim(); editar(id, p => { if (p.caixasLista[i]) p.caixasLista[i].numero = val; }, 'alterou nº da caixa ' + (i + 1) + ' para ' + (val || '(vazio)')); }
  // Incluir/excluir caixa (gestor, 10/12/2026). Toneladas no padrão acompanham; ajustadas à mão ficam.
  function mudarQtdCaixas(id, delta, fn, acao) {
    const p = Store.pedido(id), antes = p.caixasLista.length;
    const ton = Regras.tonAposCaixas(p.destino, p.toneladas, antes, antes + delta);
    if (ton !== Number(p.toneladas)) acao += '; toneladas de ' + p.toneladas + ' para ' + ton;
    editar(id, q => { fn(q); q.caixas = q.caixasLista.length; q.toneladas = ton; }, acao);
  }
  function incluirCaixa(id) {
    const p = Store.pedido(id); if (!p) return;
    if (p.caixasLista.length >= Regras.MAX_CAIXAS) { App.toast('No máximo ' + Regras.MAX_CAIXAS + ' caixas por caminhão.', 'alerta'); return; }
    if (p.atendimentoDireto) {
      const ant = p.caixasLista[p.caixasLista.length - 1];
      const nova = caixaComo({ fazendaId: Regras.fazendaDaCaixa(p, ant), local: Regras.localDaCaixa(p, ant, DADOS.fazendas) });
      mudarQtdCaixas(id, 1, q => { q.caixasLista.push(nova); }, 'incluiu a caixa ' + (p.caixasLista.length + 1) + ' (' + (App.fazenda(nova.fazendaId) || {}).nome + ')');
      return;
    }
    const arrs = (App.fazenda(p.fazendaId) || {}).arrendatarios || [];
    mudarQtdCaixas(id, 1, q => { q.caixasLista.push({ arrendatario: arrs.length === 1 ? arrs[0] : '', numero: '' }); }, 'incluiu a caixa ' + (p.caixasLista.length + 1));
  }
  async function excluirCaixa(id, k) {
    const p = Store.pedido(id); if (!p || !p.caixasLista[k]) return;
    if (p.caixasLista.length <= 1) { App.toast('O pedido precisa de pelo menos 1 caixa. Para desistir, cancele o pedido.', 'alerta'); return; }
    const c = p.caixasLista[k];
    if (!await App.confirmar('Excluir a caixa ' + (k + 1) + (c.numero ? ' (nº ' + c.numero + ')' : '') + ' deste pedido?', 'SIM, EXCLUIR', 'NÃO')) return;
    mudarQtdCaixas(id, -1, q => { q.caixasLista.splice(k, 1); }, 'excluiu a caixa ' + (k + 1) + ' (' + (c.numero ? 'nº ' + c.numero : 'sem nº') + (c.arrendatario ? ', ' + c.arrendatario : '') + ')');
  }
  function setArrCaixa(id, k, v) { editar(id, p => { if (p.caixasLista[k]) p.caixasLista[k].arrendatario = v; }, 'marcou a caixa ' + (k + 1) + ' como de ' + (v || '(ninguém)')); }
  function setFazCaixa(id, k, v) {
    const p = Store.pedido(id); if (!p || !p.caixasLista[k]) return;
    if (!v) { App.toast('Cada caixa precisa de uma fazenda.', 'alerta'); App.render(); return; }
    const de = (App.fazenda(Regras.fazendaDaCaixa(p, p.caixasLista[k])) || {}).nome;
    // Se todas as caixas saírem da fazenda do pedido, a fazenda de cada caixa é que vale (Excel, ordem, app).
    editar(id, q => { q.caixasLista.forEach(c => { if (!c.fazendaId) c.fazendaId = q.fazendaId; }); porFazenda(q.caixasLista[k], v); }, 'mudou a fazenda da caixa ' + (k + 1) + ' de ' + de + ' para ' + (App.fazenda(v) || {}).nome);
  }
  function setLocalCaixa(id, k, v) { const val = String(v).trim(); editar(id, p => { if (p.caixasLista[k]) p.caixasLista[k].local = val; }, 'apontou o local da recolha da caixa ' + (k + 1) + ': ' + (val || '(vazio)')); }
  function lista(p, tipo) { return tipo === 'NF' ? p.nfs : p.gtvs; }
  // NF ou GTV já usada em outro pedido (ou em outra linha deste)? Retorna a mensagem, ou null.
  function usadoEm(tipo, numero, pedidoId, idx) {
    return (tipo === 'NF' ? Regras.nfUsadaEm : Regras.gtvUsadaEm)(numero, Store.pedidos(), pedidoId, idx);
  }
  function msgDocUsado(tipo, numero, onde) {
    return 'A ' + tipo + ' ' + numero + ' já foi usada ' + (onde.id && !Store.ehTemp(onde.id) ? 'no pedido #' + onde.id : 'em outro pedido') + ' (' + App.nomeFazendas(onde) + ', ' + (Regras.STATUS[onde.status] || onde.status || '') + '). Não pode ser usada de novo.';
  }
  function setDoc(id, tipo, idx, campo, v) {
    const val = campo === 'toneladas' ? (v === '' ? null : Number(v)) : String(v).trim();
    if (campo === 'numero' && val) {
      const onde = usadoEm(tipo, val, Store.pedido(id).id, idx);
      if (onde) { App.toast(msgDocUsado(tipo, val, onde), 'erro'); App.render(); return; }   // volta o número anterior na tela
    }
    editar(id, p => { const d = lista(p, tipo)[idx]; if (d) d[campo] = val; }, 'alterou ' + (campo === 'toneladas' ? 'toneladas da ' : 'nº da ') + tipo + ' para ' + (val == null || val === '' ? '(vazio)' : val));
  }
  function setDocDestino(id, tipo, idx, v) {
    const d = lista(Store.pedido(id), tipo)[idx];
    if (!d) return;
    editar(id, p => { const x = lista(p, tipo)[idx]; if (x) x.destino = v || ''; }, 'marcou a indústria da ' + tipo + ' ' + (d.numero || '') + ': ' + (v ? destinoNome(v) : '(nenhuma)'));
  }
  // Janela "vai para qual indústria?" — retorna a chave do destino, ou null se desistiu.
  function escolherIndustria(pergunta) {
    return new Promise(ok => {
      const m = document.getElementById('modal');
      m.innerHTML = '<div class="modal-box modal-aprov"><h3>🏭 ' + E(pergunta) + '</h3>' +
        '<p class="modal-txt" style="font-size:15px">Olhe na nota o destinatário/endereço de entrega. O app vai comparar com a indústria da solicitação antes de enviar.</p>' +
        Object.keys(Regras.DESTINOS).map(k => '<button class="btn btn-verde" data-d="' + k + '">' + destinoNome(k) + '</button>').join('') +
        '<button class="btn btn-cinza" data-d="">NÃO ANEXAR</button></div>';
      m.hidden = false;
      m.onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; m.hidden = true; m.innerHTML = ''; m.onclick = null; ok(b.dataset.d || null); };
    });
  }
  // Trava da conferência: mostra o que não bate. Retorna 'ciente' | 'corrigir' | null (cancelou).
  function avisoDivergencia(divs) {
    return new Promise(ok => {
      const m = document.getElementById('modal');
      m.innerHTML = '<div class="modal-box modal-aprov"><h3>⚠ Os documentos não batem com a solicitação</h3>' +
        '<ul class="div-lista">' + divs.map(d => '<li>' + E(d) + '</li>').join('') + '</ul>' +
        '<button class="btn btn-verde" data-r="corrigir">CORRIGIR A SOLICITAÇÃO</button>' +
        '<button class="btn btn-amarelo" data-r="ciente">ESTOU CIENTE, ENVIAR ASSIM</button>' +
        '<button class="btn btn-cinza" data-r="">CANCELAR</button>' +
        '<p class="modal-txt" style="font-size:13px">"Estou ciente" fica registrado no histórico com o seu nome.</p></div>';
      m.hidden = false;
      m.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; m.hidden = true; m.innerHTML = ''; m.onclick = null; ok(b.dataset.r || null); };
    });
  }
  async function removerDoc(id, tipo, idx) {
    const d = lista(Store.pedido(id), tipo)[idx];
    if (!await App.confirmar('Remover a ' + tipo + ' ' + (d.numero || '') + ' deste pedido?', 'SIM, REMOVER', 'NÃO')) return;
    // Nada é apagado: o documento removido fica guardado no histórico do pedido.
    // Num pedido já enviado, o documento trocado (GTV vencida, NF de outra indústria) continua contando como "usado".
    editar(id, p => { const [r] = lista(p, tipo).splice(idx, 1); (p.docsRemovidos = p.docsRemovidos || []).push(Object.assign({ tipo, removidoPor: usuario(), removidoEm: Store.agora() }, r, p.status === 'enviado' ? { substituido: true } : {})); }, 'removeu ' + tipo + ' ' + (d.numero || ''));
  }
  function soltar(ev, id, tipo) { ev.preventDefault(); ev.currentTarget.classList.remove('sobre'); anexar(id, tipo, ev.dataTransfer.files); }
  async function anexar(id, tipo, files) { if (barrado()) return;
    if (ocupado) { App.toast('Aguarde: ainda estou anexando o arquivo anterior.', 'alerta'); return; }
    const arqs = Array.from(files || []);
    if (!arqs.length) return;
    ocupado = true;
    const recusados = [];
    try {
      for (const f of arqs) {
        if (!Regras.ehPdf(f.name, f.type)) { recusados.push('"' + f.name + '" não é PDF'); continue; }
        let buf;
        try { buf = await f.arrayBuffer(); await PDFLib.PDFDocument.load(buf, { ignoreEncryption: true }); }
        catch (e) { recusados.push('"' + f.name + '" está danificado'); continue; }
        // GTV: lê destino, placa, nº e validade de dentro do PDF (conferência antes de enviar, 06/12/2026)
        let gtvLida = {};
        if (tipo === 'GTV') { try { gtvLida = Regras.interpretarGTV(await Pdf.textoDoPdf(buf.slice(0))); } catch (e) { gtvLida = {}; } }
        // Avisa se parece ser o tipo errado (ex.: GTV no campo de NF)
        const pareceGTV = /GTV/i.test(f.name), pareceNF = /(^|[^A-Z])NF/i.test(f.name);
        if ((tipo === 'NF' && pareceGTV && !pareceNF) || (tipo === 'GTV' && pareceNF && !pareceGTV)) {
          if (!await App.confirmar('O arquivo "' + f.name + '" parece ser ' + (tipo === 'NF' ? 'uma GTV' : 'uma NF') + '. Anexar como ' + tipo + ' mesmo assim?', 'SIM, ANEXAR', 'NÃO')) continue;
        }
        const lido = tipo === 'NF' ? Regras.lerNomeNF(f.name) : Regras.lerNomeGTV(f.name);
        if (tipo === 'GTV' && !lido.numero && gtvLida.numero) lido.numero = gtvLida.numero;
        const p0 = Store.pedido(id);
        // NF: o PDF não traz texto legível, então quem anexa diz para qual indústria ela vai.
        let destNF = '';
        if (tipo === 'NF') {
          destNF = await escolherIndustria('Esta NF ' + (lido.numero || '"' + f.name + '"') + ' vai para qual indústria?');
          if (destNF === null) continue;
        }
        if (lido.numero) {
          const onde = usadoEm(tipo, lido.numero, p0.id, -1);
          if (onde) { recusados.push(msgDocUsado(tipo, lido.numero, onde)); continue; }
        }
        let pdfId;
        App.toast('Enviando o arquivo para o servidor…');
        try { pdfId = await Store.guardarPdf(f, p0.fazendaId); }
        catch (e) { recusados.push('"' + f.name + '" não foi enviado (' + App.msgErro(e) + ')'); continue; }
        const doc = { pdfId, arquivo: f.name, numero: lido.numero || '', toneladas: tipo === 'NF' ? (lido.toneladas || null) : undefined, por: usuario(), em: Store.agora() };
        if (tipo === 'NF') doc.destino = destNF;
        else Object.assign(doc, { destino: gtvLida.destino || '', destinoLido: !!gtvLida.destino, placaLida: gtvLida.placa || '', validoAte: gtvLida.validoAte || '' });
        const leu = tipo === 'GTV' ? [gtvLida.destino && 'indústria ' + destinoNome(gtvLida.destino), gtvLida.placa && 'placa ' + gtvLida.placa, gtvLida.validoAte && 'válida até ' + Regras.dataBR(gtvLida.validoAte)].filter(Boolean) : [];
        editar(id, p => { lista(p, tipo).push(doc); },
          'anexou ' + tipo + ' ' + (lido.numero || f.name) + (tipo === 'NF' && destNF ? ' (indústria marcada: ' + destinoNome(destNF) + ')' : '') + (leu.length ? ' (lido da GTV: ' + leu.join(', ') + ')' : ''));
        if (!lido.numero) App.toast('Anexado. Digite o nº da ' + tipo + ' no campo ao lado.', 'alerta');
        else if (tipo === 'GTV' && !gtvLida.destino) App.toast('GTV ' + lido.numero + ' anexada, mas não consegui ler a indústria no PDF. Marque a indústria no campo ao lado.', 'alerta');
        else App.toast('✔ ' + tipo + ' ' + lido.numero + ' anexada.', 'ok');
      }
    } finally { ocupado = false; }
    if (recusados.length) App.toast(recusados.map(s => s.replace(/\.$/, '')).join('; ') + '.', 'erro');
  }
  async function previa(id) {
    try { Pdf.abrir(await Pdf.juntarPdfs(Store.pedido(id).nfs, Store.pedido(id).gtvs)); }
    catch (e) { App.toast(e.message, 'erro'); }
  }
  async function disparar(id, como) { if (barrado()) return;
    if (ocupado) return;
    let p = Store.pedido(id);
    const alteracao = p.status === 'enviado' && Regras.podeAlterar(p, usuario());   // envio de uma alteração aprovada
    const reenvio = p.status === 'enviado' && !alteracao;
    if (!reenvio && !Regras.podeEnviar(p).ok) { App.toast('Falta: ' + Regras.podeEnviar(p).falta.join(', '), 'alerta'); return; }
    if (!reenvio) {
      // Última conferência antes de enviar: alguém pode ter usado a mesma NF ou GTV em outro pedido nesse meio tempo.
      try { await Store.Sinc.rodar(); } catch (e) { }
      for (const tipo of ['NF', 'GTV']) {
        const docs = lista(Store.pedido(id), tipo);
        for (let i = 0; i < docs.length; i++) {
          const onde = usadoEm(tipo, docs[i].numero, Store.pedido(id).id, i);
          if (onde) { App.toast(msgDocUsado(tipo, docs[i].numero, onde) + ' Troque a ' + tipo + ' antes de enviar.', 'erro'); App.render(); return; }
        }
      }
    }
    // Atendimento direto com ordem de coleta: sem local da recolha não sai.
    if (p.ordemColeta && !await garantirLocais(id)) return;
    p = Store.pedido(id);
    // Conferência dos documentos com a solicitação: indústria, placa, GTV vencida (decisão do gestor, 06/12/2026)
    let ciente = null;
    if (!reenvio) {
      const divs = Regras.divergenciasDocs(Store.pedido(id), Store.diaISO(0));
      if (divs.length) {
        const r = await avisoDivergencia(divs);
        if (!r) return;
        if (r === 'corrigir') {
          App.toast('Corrija a indústria ou a placa da solicitação (ou troque o documento) e envie de novo.', 'alerta');
          App.render();
          setTimeout(() => { const el = document.querySelector(/placa/.test(divs.join(' ')) && !/vai para/.test(divs.join(' ')) ? '[data-k="placa"]' : '[data-k="destino"]'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }, 60);
          return;
        }
        ciente = divs;
      }
    }
    const alvo = como === 'whats' ? App.fazenda(await escolherFazendaWhats(p)) : null;
    if (como === 'whats' && !alvo) return;
    const variasFaz = Regras.fazendasDo(p).length > 1;
    const somaNF = p.nfs.reduce((s, n) => s + (Number(n.toneladas) || 0), 0);
    if (!reenvio && p.nfs.every(n => n.toneladas) && Regras.confereTon(p.toneladas, somaNF) === 'diverge') {
      if (!await App.confirmar('A NF soma ' + somaNF + ' t e o pedido é de ' + p.toneladas + ' t. Enviar mesmo assim?', 'SIM, ENVIAR', 'NÃO, VOU CONFERIR')) return;
    } else if (!reenvio && !ciente && como !== 'email') {   // quem já confirmou "Estou ciente" não precisa confirmar de novo
      const txt = (como === 'app' ? (alteracao ? 'Liberar a ALTERAÇÃO no app da fazenda ' : 'Liberar no app da fazenda ') : (alteracao ? 'Enviar a ALTERAÇÃO pelo WhatsApp para a fazenda ' : 'Enviar pelo WhatsApp para a fazenda ')) + (alvo ? alvo.nome : App.nomeFazendas(p)) + ':\nNF ' + p.nfs.map(n => n.numero).join(', ') + ' + GTV ' + p.gtvs.map(g => g.numero).join(', ') + (p.ordemColeta ? ' + ordem de coleta' : '') + ' · ' + p.placa + ' · ' + p.toneladas + ' t?\nDepois disso o pedido ' + (alteracao ? 'volta a ficar travado.' : 'não pode mais ser alterado.');
      if (!await App.confirmar(txt, como === 'app' ? 'SIM, LIBERAR' : 'SIM, ENVIAR', 'NÃO')) return;
    }
    if (Store.pedido(id).status === 'cancelado') { App.toast('Este pedido foi cancelado.', 'alerta'); App.render(); return; }
    let emailPara = '';
    if (como === 'email') {
      const ok = await janela('✉ ' + (alteracao ? 'Enviar a alteração' : reenvio ? 'Reenviar' : 'Enviar') + ' por e-mail · pedido #' + E(p.id),
        '<p class="modal-txt" style="font-size:15px">' + E(App.nomeFazendas(p)) + ' · ' + E(p.placa) + ' · ' + p.toneladas + ' t. ' + (p.ordemColeta ? 'O app baixa o e-mail pronto, com o PDF e a ordem de coleta anexados' : 'O app baixa o e-mail pronto, com o PDF anexado') + '. Clique no arquivo baixado: o Outlook abre a mensagem, é só clicar em Enviar.' + (reenvio ? '' : '<br>Depois disso o pedido ' + (alteracao ? 'volta a ficar travado.' : 'não pode mais ser alterado.')) + '</p>' +
        '<label>Para (e-mail) — opcional, pode deixar em branco e digitar no Outlook<input name="para" type="email" inputmode="email" placeholder="nome@empresa.com.br"></label>',
        '✉ ABRIR O E-MAIL', form => { const v = form.para.value.trim(); if (v && !Regras.emailValido(v)) return 'E-mail inválido. Corrija ou deixe em branco.'; emailPara = v; });
      if (!ok) return;
    }
    ocupado = true;
    try {
      const blob = await Pdf.juntarPdfs(p.nfs, p.gtvs);
      const nome = App.nomeArquivoDe(p);
      let res = 'app';
      // Ordem de coleta (se marcada): imagem gerada na hora, com a data de envio de hoje.
      const extras = p.ordemColeta ? [await Coleta.doPedido(p, Store.diaISO(0))] : [];
      if (como === 'whats') {
        res = await Pdf.compartilhar(blob, nome, alvo.whatsapp, nome.replace(/\.pdf$/, ''), extras);
        if (res === 'cancelado') { App.toast('Envio cancelado. Nada foi marcado.', 'alerta'); return; }
      }
      if (como === 'email') {
        const m = Regras.emailDocumentacao(Store.pedido(id), nome, new Date().getHours(), extras.length > 0);
        const b64 = async bl => { const u = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
        const anexos = [];
        for (const x of [{ blob, nome }].concat(extras)) anexos.push({ nome: x.nome, tipo: x.blob.type || 'application/pdf', base64: await b64(x.blob) });
        const eml = Regras.montarEml({ para: emailPara, assunto: m.assunto, corpo: m.corpo, anexos });
        Pdf.baixar(new Blob([eml], { type: 'message/rfc822' }), 'E-mail - ' + nome.replace(/\.pdf$/i, '') + '.eml');
        res = 'email';
      }
      const q = Store.pedido(id);
      if (ciente) {
        (q.cienteDivergencias = q.cienteDivergencias || []).push({ por: usuario(), em: Store.agora(), itens: ciente });
        q.historico.push({ usuario: usuario(), acao: 'confirmou "Estou ciente" e enviou com divergência: ' + ciente.join(' '), em: Store.agora() });
      }
      let sufixo = '';
      if (alteracao) {
        // Fecha a alteração: guarda quem pediu, quem aprovou, o motivo e o que mudou; o pedido volta a ficar travado.
        const lib = q.edicaoLiberada || {};
        (q.alteracoes = q.alteracoes || []).push(Object.assign({}, lib, { concluidaEm: Store.agora(), concluida: como === 'app' ? 'liberada no app' : como === 'email' ? 'enviada por e-mail' + (emailPara ? ' para ' + emailPara : '') : 'enviada pelo WhatsApp' }));
        delete q.edicaoLiberada;
        q.reenviadoEm = Store.agora(); q.avisoLido = false; delete q.lidoPor;
        sufixo = ' a alteração (aprovada por ' + lib.aprovador + ')';
      } else if (!reenvio) { q.status = 'enviado'; q.enviadoEm = Store.agora(); q.avisoLido = false; delete q.lidoPor; }
      q.historico.push({ usuario: usuario(), acao: (como === 'app' ? 'liberou' + sufixo + ' no app' : (reenvio ? 'reenviou' : 'enviou' + sufixo) + (como === 'email' ? ' por e-mail' + (emailPara ? ' para ' + emailPara : '') : ' pelo WhatsApp' + (variasFaz ? ' para ' + alvo.nome : ''))) + (extras.length ? ' (com ordem de coleta)' : ''), em: Store.agora() });
      Store.salvar(q);
      App.toast(res === 'email' ? '✔ E-mail pronto baixado' + (extras.length ? ' (PDF e ordem de coleta anexados)' : ' (PDF anexado)') + '. Clique no arquivo baixado: o Outlook abre a mensagem, é só clicar em Enviar. Já está liberado no app da fazenda.' : res === 'baixado' ? '✔ ' + (extras.length ? 'PDF e ordem de coleta baixados' : 'PDF baixado') + ' e WhatsApp Web aberto. Anexe ' + (extras.length ? 'os dois arquivos' : 'o arquivo') + ' na conversa. Já está liberado no app da fazenda.' : '✔ Pronto! A fazenda já vê o documento no app.', 'ok');
      App.render();
    } catch (e) { App.toast(e.message || 'Erro ao gerar o PDF.', 'erro'); }
    finally { ocupado = false; }
  }
  // ---------- Alteração de pedido já enviado (decisão do gestor, 06/12/2026)
  // Sem senha: quem é do escritório PEDE (motivo + explicação); o Gustavo ou o Izael aprovam/recusam
  // pelo próprio login. Pedido, decisão e histórico são gravados pelo servidor (função no Supabase).
  // Aprovador que quer alterar: liberação direta, registrada do mesmo jeito.
  const MOTIVOS = ['GTV vencida (nova GTV)', 'Carga mudou de indústria (nova NF)', Regras.MOTIVO_CANCELAR, 'Outro motivo'];
  // Janela com formulário; enviar(valores) faz o trabalho e devolve a mensagem de erro (ou nada se deu certo).
  function janela(titulo, corpo, botao, enviar, classe) {
    return new Promise(ok => {
      const m = document.getElementById('modal');
      m.innerHTML = '<form class="modal-box modal-aprov ' + (classe || '') + '" autocomplete="off"><h3>' + titulo + '</h3>' + corpo +
        '<p class="modal-erro" hidden></p><button class="btn btn-verde" type="submit">' + botao + '</button><button class="btn btn-cinza" type="button" data-r="0">CANCELAR</button></form>';
      m.hidden = false;
      const form = m.querySelector('form'), erro = m.querySelector('.modal-erro');
      const fechar = v => { m.hidden = true; m.innerHTML = ''; m.onclick = null; ok(v); };
      m.onclick = e => { if (e.target.closest('[data-r="0"]')) fechar(false); };
      const primeiro = form.querySelector('textarea,input,select'); if (primeiro) primeiro.focus();
      form.onsubmit = async e => {
        e.preventDefault();
        const b = form.querySelector('button[type=submit]'); b.disabled = true; erro.hidden = true;
        let msg;
        try { msg = await enviar(form); } catch (x) { msg = x.codigo === 'rede' ? 'Sem internet: isto precisa de conexão.' : App.msgErro(x); }
        if (!msg) { fechar(true); return; }
        erro.textContent = msg; erro.hidden = false; b.disabled = false;
      };
    });
  }
  const aposServidor = async () => { try { await Store.Sinc.rodar(); } catch (e) { } App.render(); };
  async function solicitarAlteracao(id) { if (barrado()) return;
    const p = Store.pedido(id);
    if (!p || p.status !== 'enviado') return;
    if (p.edicaoLiberada) { App.toast('Este pedido já está em alteração por ' + p.edicaoLiberada.solicitante + '.', 'alerta'); return; }
    const aprov = ehAprovador();
    let motivo = '';
    const ok = await janela('✏ ' + (aprov ? 'Alterar ou cancelar' : 'Pedir para alterar ou cancelar') + ' o pedido #' + E(p.id),
      '<p class="modal-txt" style="font-size:15px">' + E(App.nomeFazendas(p)) + ' · ' + destinoNome(p.destino) + ' · ' + E(p.placa) + '. ' +
        (aprov ? 'Você é aprovador: a alteração é liberada na hora e fica registrada.' : 'O <b>Gustavo</b> e o <b>Izael</b> recebem o pedido no app. Quando um deles aprovar, você consegue alterar.') + '</p>' +
      '<label>Motivo<select name="motivo">' + MOTIVOS.map(x => '<option>' + E(x) + '</option>').join('') + '</select></label>' +
      '<label>Explicação' + (aprov ? ' (opcional)' : '') + '<textarea name="expl" rows="3" maxlength="500" placeholder="ex.: preciso trocar a nota fiscal porque a carga mudou para Concórdia"' + (aprov ? '' : ' required') + '></textarea></label>',
      aprov ? 'LIBERAR A ALTERAÇÃO' : 'ENVIAR PEDIDO DE APROVAÇÃO',
      async form => {
        const expl = form.expl.value.trim();
        if (!aprov && !expl) return 'Escreva a explicação para quem vai aprovar.';
        motivo = form.motivo.value;
        await Nuvem.solicitarAlteracao(p.id, motivo, expl);
      });
    if (!ok) return;
    const canc = motivo === Regras.MOTIVO_CANCELAR;
    if (aprov && canc) { await aposServidor(); return cancelarAtendido(id); }   // aprovador: cancela na hora (com confirmação)
    App.toast(aprov ? '✔ Alteração liberada. Agora você pode trocar GTV, NF e os dados do caminhão.' : (canc ? '✔ Pedido de cancelamento enviado. ' : '✔ Pedido enviado. ') + 'Você será avisado aqui quando o Gustavo ou o Izael decidirem.', 'ok');
    await aposServidor();
  }
  async function decidir(id, aprovar) {
    const p = Store.pedido(id);
    if (!Regras.solicitacaoPendente(p)) { App.toast('Esta solicitação não está mais aguardando.', 'alerta'); App.render(); return; }
    const s = p.solicitacaoAlteracao;
    const ok = await janela((aprovar ? '✔ Aprovar' : '✖ Recusar') + ' a alteração do pedido #' + E(p.id),
      '<p class="modal-txt" style="font-size:15px"><b>' + E(s.solicitante) + '</b> pediu: <b>' + E(s.motivo) + '</b>' + (s.explicacao ? '<br>“' + E(s.explicacao) + '”' : '') + '</p>' +
      '<label>' + (aprovar ? 'Recado para quem pediu (opcional)' : 'Motivo da recusa') + '<textarea name="resp" rows="2" maxlength="300"' + (aprovar ? '' : ' required') + '></textarea></label>',
      aprovar ? 'APROVAR' : 'RECUSAR',
      async form => {
        const r = form.resp.value.trim();
        if (!aprovar && !r) return 'Escreva o motivo da recusa.';
        await Nuvem.decidirAlteracao(p.id, aprovar, r);
      });
    if (!ok) return;
    App.toast(aprovar ? '✔ Aprovada. ' + s.solicitante + (s.motivo === Regras.MOTIVO_CANCELAR ? ' já pode cancelar o pedido.' : ' já pode alterar o pedido.') : 'Recusada. ' + s.solicitante + ' vai ver o motivo.', 'ok');
    await aposServidor();
  }
  async function desistir(id) {
    if (!await App.confirmar('Desistir do pedido de alteração?', 'SIM, DESISTIR', 'NÃO')) return;
    try { await Nuvem.cancelarSolicitacao(id); App.toast('Pedido de alteração cancelado.'); }
    catch (e) { App.toast(App.msgErro(e), 'erro'); }
    await aposServidor();
  }
  // Avisos no app quando chega pedido novo (aprovador) ou sai a decisão (quem pediu).
  let vistos = null;
  function conferirAvisos() {
    if (!usuario() || App.modo() !== 'escritorio') return;
    const atual = {};
    Store.pedidos().forEach(p => { const s = p.solicitacaoAlteracao; if (s && s.em) atual[p.id + '|' + s.em] = s.status; });
    if (vistos) {
      Object.keys(atual).forEach(k => {
        if (vistos[k] === atual[k]) return;
        const [id] = k.split('|'); const p = Store.pedido(id); const s = p && p.solicitacaoAlteracao; if (!s) return;
        if (s.status === 'pendente' && ehAprovador() && s.solicitante !== usuario())
          App.toast('🔔 ' + s.solicitante + ' pediu para alterar o pedido #' + id + ': ' + s.motivo + '. Veja em "Aprovações".', 'alerta');
        else if (vistos[k] === 'pendente' && s.solicitante === usuario() && (s.status === 'aprovada' || s.status === 'recusada'))
          App.toast(s.status === 'aprovada' ? '✔ ' + s.decididoPor + (s.motivo === Regras.MOTIVO_CANCELAR ? ' aprovou o cancelamento do pedido #' + id + '. Já pode cancelar.' : ' aprovou a sua alteração do pedido #' + id + '. Já pode alterar.') : '✖ ' + s.decididoPor + ' recusou a sua alteração do pedido #' + id + (s.resposta ? ': ' + s.resposta : '') + '.', s.status === 'aprovada' ? 'ok' : 'erro');
      });
    }
    vistos = atual;
  }
  window.addEventListener('cff-sincronizou', conferirAvisos);
  // Quem já estava logado antes desta versão: confere se é aprovador e redesenha se mudou.
  setTimeout(async () => { try { if (window.Nuvem && Nuvem.conferirAprovador && await Nuvem.conferirAprovador()) App.render(); } catch (e) { } conferirAvisos(); }, 1500);
  // Cancelar pedido já atendido, depois da aprovação do Gustavo ou do Izael (16/12/2026).
  async function cancelarAtendido(id) { if (barrado()) return;
    const p = Store.pedido(id);
    if (!Regras.liberadoParaCancelar(p, usuario())) { App.toast('O cancelamento deste pedido não está liberado para você.', 'alerta'); App.render(); return; }
    if (!await App.confirmar('Cancelar o pedido #' + p.id + ' da fazenda ' + App.nomeFazendas(p) + ', que já foi atendido? Ele sai do Excel, a NF e a GTV ficam livres para outro pedido e a fazenda passa a ver CANCELADO.', 'SIM, CANCELAR', 'NÃO')) return;
    const q = Store.pedido(id);
    if (!Regras.liberadoParaCancelar(q, usuario())) { App.toast('O cancelamento deste pedido não está mais liberado.', 'alerta'); App.render(); return; }
    const lib = q.edicaoLiberada;
    (q.alteracoes = q.alteracoes || []).push(Object.assign({}, lib, { concluidaEm: Store.agora(), concluida: 'pedido cancelado' }));
    delete q.edicaoLiberada;
    q.status = 'cancelado';
    q.historico.push({ usuario: usuario(), acao: 'cancelou o pedido já atendido (aprovado por ' + lib.aprovador + ' · ' + lib.motivo + ')', em: Store.agora() });
    Store.salvar(q);
    App.toast('✔ Pedido #' + id + ' cancelado. Saiu do Excel e a NF/GTV está livre para outro pedido.', 'ok'); App.render();
  }
  async function encerrarAlteracao(id) {
    const p = Store.pedido(id);
    if (!p || !p.edicaoLiberada || p.edicaoLiberada.solicitante !== usuario()) return;
    const n = (p.edicaoLiberada.mudancas || []).length;
    if (!await App.confirmar(Regras.ehCancelamento(p.edicaoLiberada) ? 'Desistir do cancelamento? O pedido continua atendido, como está.' : n ? 'Você fez ' + n + ' mudança(s) e ainda não reenviou para a fazenda. Encerrar mesmo assim? As mudanças ficam salvas e registradas.' : 'Encerrar a alteração sem mudar nada?', 'SIM, ENCERRAR', 'NÃO')) return;
    const q = Store.pedido(id);
    const lib = q.edicaoLiberada; if (!lib) return;
    (q.alteracoes = q.alteracoes || []).push(Object.assign({}, lib, { concluidaEm: Store.agora(), concluida: 'encerrada sem reenviar' }));
    delete q.edicaoLiberada;
    q.historico.push({ usuario: usuario(), acao: 'encerrou a alteração sem reenviar (' + n + ' mudança(s); aprovada por ' + lib.aprovador + ')', em: Store.agora() });
    App.salvarPedido(q); App.render();
  }

  // Alteração esquecida aberta por outra pessoa: o aprovador encerra a dela e abre a própria (24/12/2026).
  async function assumirAlteracao(id) {
    const p = Store.pedido(id), lib = p && p.status === 'enviado' ? p.edicaoLiberada : null;
    if (!lib || lib.solicitante === usuario() || !ehAprovador()) { App.render(); return; }
    const n = (lib.mudancas || []).length;
    if (!await App.confirmar('Encerrar a alteração de ' + lib.solicitante + ' no pedido #' + id + ' e abrir a sua? ' +
      (n ? lib.solicitante + ' já fez ' + n + ' mudança(s) e ainda não reenviou para a fazenda. Elas ficam salvas no pedido.' : lib.solicitante + ' ainda não mudou nada.'), 'SIM, ASSUMIR', 'NÃO')) return;
    const q = Store.pedido(id), l = q.edicaoLiberada;
    if (!l || l.em !== lib.em || l.solicitante !== lib.solicitante) { App.toast('Esta alteração mudou agora há pouco. Confira o pedido.', 'alerta'); App.render(); return; }
    (q.alteracoes = q.alteracoes || []).push(Object.assign({}, l, { concluidaEm: Store.agora(), concluida: 'encerrada por ' + usuario() + ', que assumiu' }));
    delete q.edicaoLiberada;
    q.historico.push({ usuario: usuario(), acao: 'encerrou a alteração de ' + l.solicitante + ' para assumir (' + (l.mudancas || []).length + ' mudança(s))', em: Store.agora() });
    App.salvarPedido(q);
    await aposServidor();   // o servidor precisa receber o encerramento antes de abrir a nova
    await solicitarAlteracao(id);
  }

  async function setColeta(id, v) {
    if (v && !await garantirLocais(id)) { App.render(); return; }   // sem local apontado, a ordem não é marcada
    editar(id, p => { p.ordemColeta = !!v; }, v ? 'marcou: enviar ordem de coleta' : 'desmarcou: enviar ordem de coleta');
  }
  async function verColeta(id) {
    if (!await garantirLocais(id)) return;
    try { const c = await Coleta.doPedido(Store.pedido(id), Store.diaISO(0)); Pdf.abrir(c.blob); }
    catch (e) { App.toast(e.message || 'Não consegui gerar a ordem de coleta.', 'erro'); }
  }
  async function cancelar(id) { if (barrado()) return;
    const p = Store.pedido(id);
    if (!await App.confirmar('Cancelar o pedido #' + p.id + ' da fazenda ' + App.nomeFazendas(p) + '?', 'SIM, CANCELAR', 'NÃO')) return;
    const q = Store.pedido(id);
    if (!Regras.podeCancelar(q, 'escritorio')) { App.toast('Este pedido não pode mais ser cancelado.', 'alerta'); App.render(); return; }
    q.status = 'cancelado'; q.historico.push({ usuario: usuario(), acao: 'cancelou o pedido', em: Store.agora() }); Store.salvar(q);
    App.toast('Pedido cancelado.'); App.render();
  }
  function excel() {
    if (!window.XLSX) { App.toast('O gerador de Excel ainda está carregando. Tente de novo em instantes.', 'alerta'); return; }
    const linhas = Regras.linhasExcel(filtrados(), DADOS.fazendas).filter(l => !filtro.polo || l.Polo === filtro.polo);   // caminhão com fazendas de dois polos
    if (!linhas.length) { App.toast('Nenhum pedido para exportar com estes filtros.', 'alerta'); return; }
    const ws = XLSX.utils.json_to_sheet(linhas);
    ws['!cols'] = Object.keys(linhas[0]).map(k => ({ wch: Math.max(12, k.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Fechamento Aberto');
    XLSX.writeFile(wb, 'Entrega CFF BBF - ' + Regras.dataBR(Store.diaISO(0)).replace(/\//g, '-') + '.xlsx');
    App.toast('✔ Excel gerado com ' + linhas.length + ' linha(s) (uma por caixa).', 'ok');
  }

  // ---------- EXCEL AUTOMÁTICO NA PASTA (gestor, 10/12/2026)
  // O gestor aponta uma vez o arquivo "CONTROLE APP GC.xlsx" na pasta do APP (Google Drive).
  // Enquanto o painel estiver aberto neste computador, o arquivo é regravado a cada pedido novo
  // ou atendimento de qualquer pessoa (evento cff-mudou, que também vem da sincronização).
  const EXCEL_NOME = 'CONTROLE APP GC.xlsx';
  const xp = { handle: null, estado: 'off', hora: '', ultimo: '', timer: null, iniciado: false, msg: '' };
  const temPasta = () => typeof window.showSaveFilePicker === 'function';
  function idb(modo, fn) {
    return new Promise((ok, falha) => {
      const r = indexedDB.open('cff_excel', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('h');
      r.onerror = () => falha(r.error);
      r.onsuccess = () => {
        try { const t = r.result.transaction('h', modo); const q = fn(t.objectStore('h')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => falha(t.error); }
        catch (e) { falha(e); }
      };
    });
  }
  function excelPastaBotao() {
    if (!temPasta()) return '';
    if (!xp.iniciado) { xp.iniciado = true; setTimeout(iniciarExcelPasta); }
    const txt = { off: '📁 Excel na pasta', ok: '📁 Excel na pasta ✔ ' + xp.hora, reativar: '📁 Reativar Excel na pasta', erro: '📁 ⚠ Excel não gravado' }[xp.estado];
    const tit = { off: 'Gravar o ' + EXCEL_NOME + ' na pasta do APP e manter atualizado', ok: EXCEL_NOME + ' atualizado às ' + xp.hora + '. Atualiza sozinho enquanto este painel estiver aberto.', reativar: 'O navegador pede para confirmar de novo o acesso ao ' + EXCEL_NOME + '. Clique para continuar atualizando.', erro: xp.msg }[xp.estado];
    return '<button id="excel-pasta" class="btn-e btn-e-claro' + (xp.estado === 'erro' || xp.estado === 'reativar' ? ' btn-e-alerta' : '') + '" onclick="Esc.configurarExcelPasta()" title="' + E(tit) + '">' + E(txt) + '</button>';
  }
  function atualizarBotaoExcel() {
    const b = document.getElementById('excel-pasta'); if (!b) return;
    const t = document.createElement('div'); t.innerHTML = excelPastaBotao(); b.replaceWith(t.firstChild);
  }
  async function iniciarExcelPasta() {
    // Regrava quando muda algo aqui (cff-mudou) E quando chega mudança de outra pessoa pela sincronização
    // (cff-sincronizou) — corrigido em 14/12/2026: antes só ouvia cff-mudou e perdia os atendimentos da equipe.
    window.addEventListener('cff-mudou', agendarExcelPasta);
    window.addEventListener('cff-sincronizou', agendarExcelPasta);
    setInterval(agendarExcelPasta, 60000);   // rede de segurança: confere a cada minuto (só grava se o conteúdo mudou)
    try { xp.handle = await idb('readonly', s => s.get('arquivo')); } catch (e) { xp.handle = null; }
    if (!xp.handle) return;
    let perm = 'prompt'; try { perm = await xp.handle.queryPermission({ mode: 'readwrite' }); } catch (e) { }
    xp.estado = perm === 'granted' ? 'ok' : 'reativar';
    if (xp.estado === 'ok') await escreverExcelPasta(); else atualizarBotaoExcel();
  }
  async function configurarExcelPasta() {
    if (!temPasta()) { App.toast('Este navegador não grava em pasta. Use o Chrome ou o Edge no computador.', 'alerta'); return; }
    try {
      if (xp.handle && xp.estado !== 'ok') {
        if (await xp.handle.requestPermission({ mode: 'readwrite' }) === 'granted') { xp.estado = 'ok'; xp.ultimo = ''; await escreverExcelPasta(); App.toast('✔ ' + EXCEL_NOME + ' voltou a ser atualizado.', 'ok'); }
        return;
      }
      if (xp.handle && xp.estado === 'ok' && !await App.confirmar(EXCEL_NOME + ' já está sendo atualizado (última vez às ' + xp.hora + '). Escolher outro lugar para o arquivo?', 'ESCOLHER OUTRO LUGAR', 'NÃO')) return;
      const h = await window.showSaveFilePicker({ suggestedName: EXCEL_NOME, types: [{ description: 'Planilha do Excel', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }] });
      xp.handle = h; xp.estado = 'ok'; xp.ultimo = '';
      try { await idb('readwrite', s => s.put(h, 'arquivo')); } catch (e) { }
      const gravou = await escreverExcelPasta();
      if (gravou) App.toast('✔ ' + h.name + ' gravado. Ele se atualiza sozinho enquanto este painel estiver aberto.', 'ok');
    } catch (e) {
      if (e && e.name === 'AbortError') return;   // fechou a janela sem escolher
      App.toast('Não deu para gravar o Excel: ' + App.msgErro(e), 'erro');
    }
  }
  function agendarExcelPasta() {
    if (xp.estado !== 'ok' && xp.estado !== 'erro') return;
    clearTimeout(xp.timer); xp.timer = setTimeout(escreverExcelPasta, 3000);
  }
  async function escreverExcelPasta() {
    if (!xp.handle || (xp.estado !== 'ok' && xp.estado !== 'erro')) return false;
    for (let i = 0; i < 20 && !window.XLSX; i++) await new Promise(r => setTimeout(r, 500));   // biblioteca do Excel ainda carregando
    if (!window.XLSX) { clearTimeout(xp.timer); xp.timer = setTimeout(escreverExcelPasta, 5000); return false; }
    const linhas = Regras.linhasExcel(Store.pedidos(), DADOS.fazendas);
    const assinatura = JSON.stringify(linhas);
    if (assinatura === xp.ultimo && xp.estado === 'ok') return true;   // nada mudou no conteúdo
    const ws = linhas.length ? XLSX.utils.json_to_sheet(linhas) : XLSX.utils.aoa_to_sheet([['Nenhum pedido ainda']]);
    if (linhas.length) ws['!cols'] = Object.keys(linhas[0]).map(k => ({ wch: Math.max(12, k.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Fechamento Aberto');
    const dados = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    try {
      const w = await xp.handle.createWritable();
      await w.write(new Blob([dados], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      await w.close();
      xp.ultimo = assinatura; xp.estado = 'ok'; xp.msg = '';
      xp.hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) { xp.estado = 'reativar'; }
      else {
        const novo = xp.estado !== 'erro';
        xp.estado = 'erro';
        xp.msg = 'Não consegui gravar o ' + EXCEL_NOME + '. Se ele estiver aberto no Excel, feche-o: tento de novo a cada minuto.';
        if (novo) App.toast('⚠ ' + xp.msg, 'alerta');
        clearTimeout(xp.timer); xp.timer = setTimeout(escreverExcelPasta, 60000);
      }
    }
    atualizarBotaoExcel();
    return xp.estado === 'ok';
  }

  // Pedido recusado pelo servidor (ex.: GTV já usada em outro pedido): volta ao que está no servidor.
  async function desfazerLocal(id) {
    const p = Store.pedido(id); if (!p) return;
    if (!await App.confirmar('Desfazer o que não foi salvo neste pedido? ' + (Store.ehTemp(p.id) ? 'Este pedido novo nunca chegou ao servidor e vai sair deste computador.' : 'Ele volta a ficar como está no servidor (o que a equipe está vendo).') + ' Depois, refaça com o documento certo.', 'SIM, DESFAZER', 'NÃO')) return;
    try { await Store.descartarLocal(id); } catch (e) { App.toast('Não deu: ' + App.msgErro(e), 'erro'); return; }
    App.toast('Pronto: o pedido voltou a ficar como está no servidor.');
    if (Store.pedido(id)) App.render(); else App.ir('e_fila');
  }
  window.Esc = { cab, janela, configurarExcelPasta, desfazerLocal, periodoResumo, alternarResumo, entrar, alternarPrimeiro, sairUsuario, solicitarAlteracao, decidir, desistir, verAprovacoes, setDocDestino, encerrarAlteracao, assumirAlteracao, setColeta, verColeta, novoDireto, setDireto, setCaixaDireto, criarDireto, cancelarDireto, filtrar, buscar, setCampo, setCaixa, incluirCaixa, excluirCaixa, setArrCaixa, setFazCaixa, setLocalCaixa, setDoc, removerDoc, soltar, anexar, previa, disparar, cancelar, cancelarAtendido, excel };
})();
