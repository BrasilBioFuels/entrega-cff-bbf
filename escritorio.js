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
  function destinoNome(d) { return Regras.DESTINOS[d] ? Regras.DESTINOS[d].nome : d; }
  function filtrados() {
    const b = filtro.busca.trim().toLowerCase();
    return Store.pedidos().filter(p => {
      const f = App.fazenda(p.fazendaId) || {};
      if (filtro.destino && p.destino !== filtro.destino) return false;
      if (filtro.polo && f.polo !== filtro.polo) return false;
      if (b && ![f.nome, p.placa, p.id, ...p.nfs.map(n => n.numero), ...(p.caixasLista || []).map(c => c.arrendatario + ' ' + c.numero)].join(' ').toLowerCase().includes(b)) return false;
      return true;
    });
  }
  function cab(sub) {
    return '<header class="e-top"><div class="e-marca"><img src="logo-bbf.png" alt="Brasil BioFuels"><div>Entrega de CFF BBF <span>Painel do escritório</span></div></div>' +
      '<div class="e-acoes">' + (sub || '') + (usuario() ? '<button class="btn-e btn-e-claro" onclick="App.entrarComoFazenda(null)" title="Usar o app como uma fazenda (sem senha)">📱 Ver como fazenda</button>' : '') + (usuario() ? '<span class="e-user">👤' + E(usuario()) + ' <button class="link-claro" onclick="Esc.sairUsuario()">sair</button></span>' : '') + '</div></header>';
  }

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
    const ps = filtrados();
    const polos = [...new Set(DADOS.fazendas.map(f => f.polo))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const cancelados = ps.filter(p => p.status === 'cancelado');
    const ordena = (a, b) => (a.data || '').localeCompare(b.data || '') || (a.criadoEm || '').localeCompare(b.criadoEm || '');
    return cab('<button class="btn-e btn-e-verde" onclick="Esc.novoDireto()" title="Criar um caminhão sem pedido da fazenda">＋ Atendimento direto</button><button class="btn-e btn-e-amarelo" onclick="Esc.excel()">⬇ Baixar Excel</button>') +
      '<main class="e-body"><div class="e-filtros">' +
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
    const f = App.fazenda(p.fazendaId) || {};
    const ok = (l, v) => l + ' ' + (v ? '✔' : '✖');
    return '<button class="tk tk-' + p.status + '" onclick="App.ir(\'e_pedido\',{id:\'' + p.id + '\'})">' +
      '<div class="tk-l1"><b>' + E(f.nome) + '</b><span>' + (Store.ehTemp(p.id) ? 'salvando…' : '#' + p.id) + '</span></div>' +
      '<div>' + destinoNome(p.destino) + ' · ' + p.caixas + ' cx · ' + p.toneladas + ' t</div>' +
      '<div>' + App.dataCurta(p.data) + (p.placa ? ' · ' + E(p.placa) : ' · <i>sem placa</i>') + '</div>' +
      '<div class="tk-arr">' + E(Regras.resumoArrendatarios(p.caixasLista)) + '</div>' +
      (p.atendimentoDireto ? '<div class="tk-direto">⚡ atendimento direto</div>' : '') +
      (p.status === 'documentos' || p.status === 'pronto' ? '<div class="tk-docs">' + ok('NF', p.nfs.length) + ' · ' + ok('GTV', p.gtvs.length) + ' · ' + ok('placa', Regras.placaValida(p.placa)) + '</div>' : '') +
      (p.status === 'enviado' ? '<div class="tk-nf">NF ' + E(p.nfs.map(n => n.numero).filter(Boolean).join(', ') || '—') + '</div><div class="tk-docs">enviado ' + App.horaCurta(p.enviadoEm) + (p.alteracoes && p.alteracoes.length ? ' · alterado ' + p.alteracoes.length + 'x' : '') + '</div>' : '') +
      (p.status === 'enviado' && p.edicaoLiberada ? '<div class="tk-alt">✏ em alteração (' + E(p.edicaoLiberada.solicitante) + ')</div>' : '') +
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
  function novoDireto() {
    direto = { fazendaId: '', destino: '', data: Store.diaISO(0), qtd: 0, caixas: [], toneladas: 0, tonManual: false, placa: '', transportador: '' };
    App.ir('e_novo');
  }
  function calcDireto() { if (!direto.tonManual) direto.toneladas = Regras.calcToneladas(direto.destino, direto.qtd); }
  function setDireto(campo, v) {
    if (!direto) return;
    if (campo === 'fazendaId') {
      direto.fazendaId = v;
      const f = App.fazenda(v);
      // fazenda com um arrendatário só: já preenche
      direto.caixas = direto.caixas.map(c => ({ arrendatario: f && f.arrendatarios.length === 1 ? f.arrendatarios[0] : '', numero: c.numero }));
    } else if (campo === 'qtd') {
      const n = Number(v) || 0, f = App.fazenda(direto.fazendaId);
      while (direto.caixas.length < n) direto.caixas.push({ arrendatario: f && f.arrendatarios.length === 1 ? f.arrendatarios[0] : '', numero: '' });
      direto.caixas.length = n; direto.qtd = n;
    } else if (campo === 'toneladas') { direto.toneladas = Math.max(0, Math.round(Number(v) || 0)); direto.tonManual = true; }
    else direto[campo] = v;
    if (campo === 'destino' || campo === 'qtd') calcDireto();
    App.renderSuave();
  }
  function setCaixaDireto(i, campo, v) { if (direto && direto.caixas[i]) { direto.caixas[i][campo] = String(v).trim(); if (campo === 'arrendatario') App.renderSuave(); } }
  App.registrar('e_novo', () => {
    if (!usuario()) { setTimeout(() => App.ir('e_fila')); return ''; }
    if (!direto) { setTimeout(() => App.ir('e_fila')); return ''; }
    const d = direto, f = App.fazenda(d.fazendaId);
    const opt = (v, t, sel) => '<option value="' + E(v) + '"' + (sel ? ' selected' : '') + '>' + E(t) + '</option>';
    const varios = f && f.arrendatarios.length > 1;
    const caixas = d.caixas.map((c, i) => '<div class="cx-direto"><b>Caixa ' + (i + 1) + '</b>' +
      (f ? (varios ? '<select data-k="dcx' + i + 'a" onchange="Esc.setCaixaDireto(' + i + ',\'arrendatario\',this.value)">' + opt('', '— de quem é? —', !c.arrendatario) + f.arrendatarios.map(a => opt(a, a, c.arrendatario === a)).join('') + '</select>' : '<span>' + E(f.arrendatarios[0]) + '</span>') : '<span class="e-dica">escolha a fazenda</span>') +
      '<input data-k="dcx' + i + 'n" placeholder="nº da caixa (sem nº = TBD)" value="' + E(c.numero) + '" oninput="Esc.setCaixaDireto(' + i + ',\'numero\',this.value)"></div>').join('');
    return cab() + '<main class="e-body"><div class="e-det-top"><button class="btn-voltar" onclick="Esc.cancelarDireto()">‹ VOLTAR AOS PEDIDOS</button>' +
      '<h2>＋ Atendimento direto</h2><div class="e-dica">Caminhão programado pela logística, sem pedido da fazenda. Depois de criado, segue o processo normal: anexar NF e GTV, enviar e entrar no Excel. A fazenda vê o pedido e recebe os documentos no app.</div></div>' +
      '<div class="det det-novo"><section class="det-col"><h3>Fazenda e destino</h3>' +
      '<label>Fazenda<select data-k="dfaz" onchange="Esc.setDireto(\'fazendaId\',this.value)">' + opt('', '— escolher —', !d.fazendaId) + DADOS.fazendas.map(x => opt(x.id, x.nome + ' · ' + x.polo, d.fazendaId === x.id)).join('') + '</select></label>' +
      '<label>Destino<select data-k="ddest" onchange="Esc.setDireto(\'destino\',this.value)">' + opt('', '— escolher —', !d.destino) + Object.keys(Regras.DESTINOS).map(k => opt(k, destinoNome(k), d.destino === k)).join('') + '</select></label>' +
      '<label>Dia<input data-k="ddia" type="date" value="' + E(d.data) + '" onchange="Esc.setDireto(\'data\',this.value)"></label>' +
      '<label>Transportador<select data-k="dtr" onchange="Esc.setDireto(\'transportador\',this.value)">' + opt('', '— escolher —', !d.transportador) + DADOS.transportadores.map(t => opt(t, t, d.transportador === t)).join('') + '</select></label>' +
      '</section><section class="det-col"><h3>Caixas e caminhão</h3>' +
      '<label>Quantas caixas<select data-k="dqtd" onchange="Esc.setDireto(\'qtd\',this.value)">' + opt('0', '— escolher —', !d.qtd) + [1, 2, 3].slice(0, Regras.MAX_CAIXAS).map(n => opt(n, n + (n > 1 ? ' caixas' : ' caixa'), d.qtd === n)).join('') + '</select></label>' +
      caixas +
      '<label>Toneladas<input data-k="dton" type="number" min="1" step="1" value="' + (d.toneladas || '') + '" onchange="Esc.setDireto(\'toneladas\',this.value)"></label>' +
      '<label>Placa <small>(pode deixar para depois; é obrigatória para enviar)</small><input data-k="dplaca" maxlength="10" placeholder="ABC-1D23" value="' + E(d.placa) + '" onchange="Esc.setDireto(\'placa\',this.value)"></label>' +
      '<div id="direto-msg" class="falta" hidden></div>' +
      '<button class="btn-e btn-e-verde btn-e-g" onclick="Esc.criarDireto()">✔ CRIAR ATENDIMENTO</button>' +
      '</section></div></main>';
  });
  async function cancelarDireto() {
    if (direto && (direto.fazendaId || direto.qtd) && !await App.confirmar('Sair sem criar o atendimento?', 'SIM, SAIR', 'NÃO')) return;
    direto = null; App.ir('e_fila');
  }
  async function criarDireto() {
    const d = direto, msg = document.getElementById('direto-msg');
    const falta = [];
    if (!d.fazendaId) falta.push('fazenda');
    if (!d.destino) falta.push('destino');
    if (!d.data) falta.push('dia');
    if (!d.transportador) falta.push('transportadora');
    if (!d.qtd) falta.push('quantas caixas');
    if (d.caixas.some(c => !c.arrendatario)) falta.push('de quem é cada caixa');
    if (!(d.toneladas >= 1)) falta.push('toneladas');
    const placa = Regras.normalizaPlaca(d.placa);
    if (d.placa && !Regras.placaValida(placa)) falta.push('placa válida (ex.: ABC-1D23)');
    if (falta.length) { msg.innerHTML = 'Falta: <b>' + E(falta.join(', ')) + '</b>'; msg.hidden = false; return; }
    const f = App.fazenda(d.fazendaId);
    const caixasLista = d.caixas.map(c => ({ arrendatario: c.arrendatario, numero: c.numero || '' }));
    const novo = { fazendaId: f.id, destino: d.destino, data: d.data, caixasLista, caixas: caixasLista.length, toneladas: d.toneladas };
    if (Regras.pedidoDuplicado(novo, Store.pedidos()) &&
      !await App.confirmar('Já existe um caminhão igual para ' + f.nome + ' em ' + App.dataCurta(d.data) + ' (' + destinoNome(d.destino) + ', ' + novo.caixas + ' caixas). Criar OUTRO?', 'SIM, É OUTRO', 'NÃO')) return;
    const agora = Store.agora();
    const p = Object.assign(novo, {
      id: Store.novoId(), placa, transportador: d.transportador, nfs: [], gtvs: [],
      emAtendimento: true, atendimentoDireto: true, criadoEm: agora, avisoLido: true, pendenteSinal: false,
      historico: [{ usuario: usuario(), acao: 'criou atendimento direto (sem pedido da fazenda)', em: agora }]
    });
    App.salvarPedido(p);
    direto = null;
    App.toast('✔ Atendimento criado para ' + f.nome + '. Agora anexe a NF e a GTV.', 'ok');
    App.ir('e_pedido', { id: p.id });
  }

  // ---------- DETALHE
  App.registrar('e_pedido', ({ id }) => {
    if (!usuario()) { App.estado.tela = 'e_fila'; App.estado.params = {}; setTimeout(App.render); return ''; }
    const p = Store.pedido(id);
    if (!p) return cab() + '<main class="e-body"><button class="btn-voltar" onclick="App.ir(\'e_fila\')">‹ VOLTAR AOS PEDIDOS</button><p>Pedido não encontrado.</p></main>';
    const f = App.fazenda(p.fazendaId) || {};
    const trava = !Regras.podeAlterar(p, usuario());
    const lib = p.status === 'enviado' ? p.edicaoLiberada : null;   // alteração aprovada em andamento
    const minha = lib && lib.solicitante === usuario();
    const dis = trava ? ' disabled' : '';
    const pe = Regras.podeEnviar(p);
    const somaNF = p.nfs.reduce((s, n) => s + (Number(n.toneladas) || 0), 0);
    const diverge = p.nfs.length && p.nfs.every(n => n.toneladas) && Regras.confereTon(p.toneladas, somaNF) === 'diverge';
    const caixasInputs = (p.caixasLista || []).map((c, k) => '<label class="cx"><span>Caixa ' + (k + 1) + ' · ' + E(c.arrendatario) + '</span><input value="' + E(c.numero || '') + '" data-k="cx-' + k + '" placeholder="nº da caixa (sem nº = TBD)" onchange="Esc.setCaixa(\'' + p.id + '\',' + k + ',this.value)"' + dis + '></label>');
    const pesoCx = somaNF > 0 && p.caixas ? Math.round(somaNF * 1000 / p.caixas) : 0;
    const docLinha = (tipo, d, idx) => '<div class="doc-l">' +
      '<span class="doc-ic">' + (d.pdfId ? '📄' : '🗒') + '</span><div class="doc-campos">' +
      '<label>Nº ' + tipo + '<input data-k="' + tipo + idx + 'n" value="' + E(d.numero || '') + '" onchange="Esc.setDoc(\'' + p.id + '\',\'' + tipo + '\',' + idx + ',\'numero\',this.value)"' + dis + '></label>' +
      (tipo === 'NF' ? '<label>Toneladas<input data-k="' + tipo + idx + 't" type="number" min="0" step="0.01" value="' + E(d.toneladas || '') + '" onchange="Esc.setDoc(\'' + p.id + '\',\'NF\',' + idx + ',\'toneladas\',this.value)"' + dis + '></label>' : '') +
      '<small>' + (d.pdfId ? E(d.arquivo || 'arquivo anexado') : 'exemplo, sem arquivo') + ' · ' + E(d.por || '') + ' ' + App.horaCurta(d.em) + '</small></div>' +
      (trava ? '' : '<button class="doc-x" title="Remover" onclick="Esc.removerDoc(\'' + p.id + '\',\'' + tipo + '\',' + idx + ')">✖</button>') + '</div>';
    const drop = tipo => trava ? '' : '<label class="drop" data-tipo="' + tipo + '" ondragover="event.preventDefault();this.classList.add(\'sobre\')" ondragleave="this.classList.remove(\'sobre\')" ondrop="Esc.soltar(event,\'' + p.id + '\',\'' + tipo + '\')">' +
      '<input type="file" accept=".pdf,application/pdf" multiple hidden onchange="Esc.anexar(\'' + p.id + '\',\'' + tipo + '\',this.files);this.value=\'\'">＋ ' + (tipo === 'NF' ? 'Anexar NF' : 'Anexar GTV') + ' <small>(arraste o PDF aqui ou clique)</small></label>';
    const stTxt = Regras.STATUS[p.status];
    return cab() + '<main class="e-body"><div class="e-det-top"><button class="btn-voltar" onclick="App.ir(\'e_fila\')">‹ VOLTAR AOS PEDIDOS</button>' +
      '<h2>Pedido ' + (Store.ehTemp(p.id) ? '(salvando…)' : '#' + p.id) + ' · ' + E(f.nome) + ' <span class="st st-' + p.status + '">' + stTxt + '</span></h2>' +
      '<div class="e-dica">Pedido pela fazenda em ' + App.horaCurta(p.criadoEm) + ' · Polo ' + E(f.polo) + (p.pendenteSinal ? ' · 📶 ainda no celular da fazenda (sem sinal)' : '') + '</div></div>' +
      '<div class="det">' +
      '<section class="det-col"><h3>Dados do caminhão</h3>' +
      '<label>Destino<select onchange="Esc.setCampo(\'' + p.id + '\',\'destino\',this.value)"' + dis + '>' + Object.keys(Regras.DESTINOS).map(d => '<option value="' + d + '"' + (p.destino === d ? ' selected' : '') + '>' + destinoNome(d) + '</option>').join('') + '</select></label>' +
      '<label>Dia<input data-k="data" type="date" value="' + E(p.data) + '" onchange="Esc.setCampo(\'' + p.id + '\',\'data\',this.value)"' + dis + '></label>' +
      '<label>Toneladas<input data-k="ton" type="number" min="1" step="1" value="' + p.toneladas + '" onchange="Esc.setCampo(\'' + p.id + '\',\'toneladas\',this.value)"' + dis + '></label>' +
      '<label>Placa<input data-k="placa" value="' + E(p.placa) + '" placeholder="ABC-1D23" maxlength="8" onchange="Esc.setCampo(\'' + p.id + '\',\'placa\',this.value)"' + dis + '></label>' +
      '<label>Transportador<select onchange="Esc.setCampo(\'' + p.id + '\',\'transportador\',this.value)"' + dis + '><option value="">— escolher —</option>' + DADOS.transportadores.map(t => '<option' + (p.transportador === t ? ' selected' : '') + '>' + E(t) + '</option>').join('') + '</select></label>' +
      '<div class="lbl">Caixas (' + p.caixas + ') — coloque o nº de cada caixa <small>(sem nº sai TBD no Excel)</small></div>' + caixasInputs.join('') + '</section>' +
      '<section class="det-col"><h3>Documentos</h3>' +
      '<div class="lbl">Nota fiscal</div>' + p.nfs.map((d, k) => docLinha('NF', d, k)).join('') + drop('NF') +
      '<div class="lbl" style="margin-top:14px">GTV</div>' + p.gtvs.map((d, k) => docLinha('GTV', d, k)).join('') + drop('GTV') +
      (diverge ? '<div class="alerta">⚠ A NF soma ' + somaNF + ' t, mas o pedido é de ' + p.toneladas + ' t. Confira antes de enviar.</div>' : '') + (pesoCx ? '<div class="e-dica" style="margin-top:10px">No Excel: ' + Regras.nfsPorCaixa(p.nfs, (p.caixasLista || []).length).map((c, i) => 'caixa ' + (i + 1) + ' → NF <b>' + E(c.numero || '—') + '</b>' + (c.pesoKg !== '' ? ' · <b>' + c.pesoKg.toLocaleString('pt-BR') + ' kg</b>' : '')).join('<br>') + '</div>' : '') + '</section>' +
      '<section class="det-col"><h3>Arquivo que será enviado</h3>' +
      '<div class="fname">' + E(App.nomeArquivoDe(p)) + '</div>' +
      '<div class="e-dica">Páginas: ' + (p.nfs.length + p.gtvs.length ? p.nfs.map(n => 'NF ' + E(n.numero)).concat(p.gtvs.map(g => 'GTV ' + E(g.numero))).join(' → ') : '—') + '</div>' +
      '<div class="lbl">WhatsApp da fazenda</div><div class="e-fone">' + (f.whatsapp ? E(f.whatsapp.replace(/^55(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')) + (f.contato ? ' · ' + E(f.contato) : '') : '<small>sem número cadastrado: o WhatsApp vai pedir para escolher o contato' + (f.contato ? ' (' + E(f.contato) + ')' : '') + '</small>') + '</div>' +
      (p.nfs.length + p.gtvs.length ? '<button class="btn-e" onclick="Esc.previa(\'' + p.id + '\')">👁 Ver o PDF único</button>' : '') +
      '<label class="chk-coleta' + (p.ordemColeta ? ' on' : '') + '"><input type="checkbox"' + (p.ordemColeta ? ' checked' : '') + dis + ' onchange="Esc.setColeta(\'' + p.id + '\',this.checked)"><span>📋 Enviar também a <b>ordem de coleta</b> (imagem, uma linha por caixa)</span></label>' +
      (p.ordemColeta ? '<button class="btn-e" onclick="Esc.verColeta(\'' + p.id + '\')">👁 Ver a ordem de coleta</button>' : '') +
      (p.status === 'enviado' && minha
        ? '<div class="alt-box">✏ <b>Alteração aprovada por ' + E(lib.aprovador) + '</b> · ' + E(lib.motivo) + '<br><small>Liberada para você em ' + App.horaCurta(lib.em) + '. Troque o que precisar (GTV, NF, destino…) e envie de novo. Tudo fica no histórico.</small></div>' +
          (!pe.ok ? '<div class="falta">Para enviar falta: <b>' + pe.falta.join(', ') + '</b></div>' : '') +
          '<button class="btn-e btn-e-amarelo btn-e-g" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'whats\')">💬 ENVIAR A ALTERAÇÃO PELO WHATSAPP</button>' +
          '<button class="btn-e btn-e-verde" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'app\')">📲 Só liberar a alteração no app</button>' +
          '<button class="link" onclick="Esc.encerrarAlteracao(\'' + p.id + '\')">Encerrar a alteração sem reenviar</button>'
        : p.status === 'enviado'
        ? '<div class="ok-box">✔ Enviado em ' + App.horaCurta(p.enviadoEm) + '</div>' +
          (lib ? '<div class="alt-box">✏ Em alteração por <b>' + E(lib.solicitante) + '</b> (aprovada por ' + E(lib.aprovador) + ' · ' + E(lib.motivo) + ').</div>'
            : '<button class="btn-e btn-e-amarelo" onclick="Esc.disparar(\'' + p.id + '\',\'whats\')">💬 Reenviar pelo WhatsApp</button>' +
              '<button class="btn-e" onclick="Esc.pedirAlteracao(\'' + p.id + '\')">✏ Alterar este pedido <small>(precisa da senha do Izael ou do Gustavo)</small></button>')
        : p.status === 'cancelado' ? '<div class="alerta">Pedido cancelado.</div>'
          : (!pe.ok ? '<div class="falta">Para enviar falta: <b>' + pe.falta.join(', ') + '</b></div>' : '') +
          '<button class="btn-e btn-e-amarelo btn-e-g" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'whats\')">💬 ENVIAR PELO WHATSAPP</button>' +
          '<button class="btn-e btn-e-verde" ' + (pe.ok ? '' : 'disabled') + ' onclick="Esc.disparar(\'' + p.id + '\',\'app\')">📲 Só liberar no app</button>') +
      (Regras.podeCancelar(p, 'escritorio') ? '<button class="link link-verm" onclick="Esc.cancelar(\'' + p.id + '\')">Cancelar pedido</button>' : '') +
      '<h3 style="margin-top:18px">Histórico</h3><ul class="hist">' + p.historico.slice().reverse().map(h => '<li><b>' + E(h.usuario) + '</b> ' + E(h.acao) + '<small>' + App.horaCurta(h.em) + '</small></li>').join('') + '</ul>' +
      '</section></div><button class="btn-voltar btn-voltar-fim" onclick="App.ir(\'e_fila\')">‹ VOLTAR AOS PEDIDOS</button></main>';
  });

  function editar(id, fn, acao) {
    const p = Store.pedido(id);
    if (!Regras.podeAlterar(p, usuario())) {
      App.toast(p && p.status === 'enviado' ? 'Pedido já enviado: para alterar, peça a aprovação (senha do Izael ou do Gustavo).' : 'Este pedido não pode mais ser alterado.', 'alerta');
      App.render(); return null;
    }
    fn(p);
    p.emAtendimento = true;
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
  function lista(p, tipo) { return tipo === 'NF' ? p.nfs : p.gtvs; }
  // NF ou GTV já usada em outro pedido (ou em outra linha deste)? Retorna a mensagem, ou null.
  function usadoEm(tipo, numero, pedidoId, idx) {
    return (tipo === 'NF' ? Regras.nfUsadaEm : Regras.gtvUsadaEm)(numero, Store.pedidos(), pedidoId, idx);
  }
  function msgDocUsado(tipo, numero, onde) {
    const f = App.fazenda(onde.fazendaId) || {};
    return 'A ' + tipo + ' ' + numero + ' já foi usada ' + (onde.id && !Store.ehTemp(onde.id) ? 'no pedido #' + onde.id : 'em outro pedido') + ' (' + (f.nome || '') + ', ' + (Regras.STATUS[onde.status] || onde.status || '') + '). Não pode ser usada de novo.';
  }
  function setDoc(id, tipo, idx, campo, v) {
    const val = campo === 'toneladas' ? (v === '' ? null : Number(v)) : String(v).trim();
    if (campo === 'numero' && val) {
      const onde = usadoEm(tipo, val, Store.pedido(id).id, idx);
      if (onde) { App.toast(msgDocUsado(tipo, val, onde), 'erro'); App.render(); return; }   // volta o número anterior na tela
    }
    editar(id, p => { const d = lista(p, tipo)[idx]; if (d) d[campo] = val; }, 'alterou ' + (campo === 'toneladas' ? 'toneladas da ' : 'nº da ') + tipo + ' para ' + (val == null || val === '' ? '(vazio)' : val));
  }
  async function removerDoc(id, tipo, idx) {
    const d = lista(Store.pedido(id), tipo)[idx];
    if (!await App.confirmar('Remover a ' + tipo + ' ' + (d.numero || '') + ' deste pedido?', 'SIM, REMOVER', 'NÃO')) return;
    // Nada é apagado: o documento removido fica guardado no histórico do pedido.
    // Num pedido já enviado, o documento trocado (GTV vencida, NF de outra indústria) continua contando como "usado".
    editar(id, p => { const [r] = lista(p, tipo).splice(idx, 1); (p.docsRemovidos = p.docsRemovidos || []).push(Object.assign({ tipo, removidoPor: usuario(), removidoEm: Store.agora() }, r, p.status === 'enviado' ? { substituido: true } : {})); }, 'removeu ' + tipo + ' ' + (d.numero || ''));
  }
  function soltar(ev, id, tipo) { ev.preventDefault(); ev.currentTarget.classList.remove('sobre'); anexar(id, tipo, ev.dataTransfer.files); }
  async function anexar(id, tipo, files) {
    if (ocupado) { App.toast('Aguarde: ainda estou anexando o arquivo anterior.', 'alerta'); return; }
    const arqs = Array.from(files || []);
    if (!arqs.length) return;
    ocupado = true;
    const recusados = [];
    try {
      for (const f of arqs) {
        if (!Regras.ehPdf(f.name, f.type)) { recusados.push('"' + f.name + '" não é PDF'); continue; }
        try { await PDFLib.PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true }); }
        catch (e) { recusados.push('"' + f.name + '" está danificado'); continue; }
        // Avisa se parece ser o tipo errado (ex.: GTV no campo de NF)
        const pareceGTV = /GTV/i.test(f.name), pareceNF = /(^|[^A-Z])NF/i.test(f.name);
        if ((tipo === 'NF' && pareceGTV && !pareceNF) || (tipo === 'GTV' && pareceNF && !pareceGTV)) {
          if (!await App.confirmar('O arquivo "' + f.name + '" parece ser ' + (tipo === 'NF' ? 'uma GTV' : 'uma NF') + '. Anexar como ' + tipo + ' mesmo assim?', 'SIM, ANEXAR', 'NÃO')) continue;
        }
        const lido = tipo === 'NF' ? Regras.lerNomeNF(f.name) : Regras.lerNomeGTV(f.name);
        const p0 = Store.pedido(id);
        if (lido.numero) {
          const onde = usadoEm(tipo, lido.numero, p0.id, -1);
          if (onde) { recusados.push(msgDocUsado(tipo, lido.numero, onde)); continue; }
        }
        let pdfId;
        App.toast('Enviando o arquivo para o servidor…');
        try { pdfId = await Store.guardarPdf(f, p0.fazendaId); }
        catch (e) { recusados.push('"' + f.name + '" não foi enviado (' + App.msgErro(e) + ')'); continue; }
        editar(id, p => {
          lista(p, tipo).push({ pdfId, arquivo: f.name, numero: lido.numero || '', toneladas: tipo === 'NF' ? (lido.toneladas || null) : undefined, por: usuario(), em: Store.agora() });
        }, 'anexou ' + tipo + ' ' + (lido.numero || f.name));
        if (!lido.numero) App.toast('Anexado. Digite o nº da ' + tipo + ' no campo ao lado.', 'alerta');
        else App.toast('✔ ' + tipo + ' ' + lido.numero + ' anexada.', 'ok');
      }
    } finally { ocupado = false; }
    if (recusados.length) App.toast(recusados.map(s => s.replace(/\.$/, '')).join('; ') + '.', 'erro');
  }
  async function previa(id) {
    try { Pdf.abrir(await Pdf.juntarPdfs(Store.pedido(id).nfs, Store.pedido(id).gtvs)); }
    catch (e) { App.toast(e.message, 'erro'); }
  }
  async function disparar(id, como) {
    if (ocupado) return;
    const p = Store.pedido(id);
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
    const somaNF = p.nfs.reduce((s, n) => s + (Number(n.toneladas) || 0), 0);
    if (!reenvio && p.nfs.every(n => n.toneladas) && Regras.confereTon(p.toneladas, somaNF) === 'diverge') {
      if (!await App.confirmar('A NF soma ' + somaNF + ' t e o pedido é de ' + p.toneladas + ' t. Enviar mesmo assim?', 'SIM, ENVIAR', 'NÃO, VOU CONFERIR')) return;
    } else if (!reenvio) {
      const f = App.fazenda(p.fazendaId);
      const txt = (como === 'app' ? (alteracao ? 'Liberar a ALTERAÇÃO no app da fazenda ' : 'Liberar no app da fazenda ') : (alteracao ? 'Enviar a ALTERAÇÃO pelo WhatsApp para a fazenda ' : 'Enviar pelo WhatsApp para a fazenda ')) + f.nome + ':\nNF ' + p.nfs.map(n => n.numero).join(', ') + ' + GTV ' + p.gtvs.map(g => g.numero).join(', ') + (p.ordemColeta ? ' + ordem de coleta' : '') + ' · ' + p.placa + ' · ' + p.toneladas + ' t?\nDepois disso o pedido ' + (alteracao ? 'volta a ficar travado.' : 'não pode mais ser alterado.');
      if (!await App.confirmar(txt, como === 'app' ? 'SIM, LIBERAR' : 'SIM, ENVIAR', 'NÃO')) return;
    }
    if (Store.pedido(id).status === 'cancelado') { App.toast('Este pedido foi cancelado.', 'alerta'); App.render(); return; }
    ocupado = true;
    try {
      const blob = await Pdf.juntarPdfs(p.nfs, p.gtvs);
      const nome = App.nomeArquivoDe(p);
      let res = 'app';
      // Ordem de coleta (se marcada): imagem gerada na hora, com a data de envio de hoje.
      const extras = p.ordemColeta ? [await Coleta.doPedido(p, Store.diaISO(0))] : [];
      if (como === 'whats') {
        res = await Pdf.compartilhar(blob, nome, App.fazenda(p.fazendaId).whatsapp, nome.replace(/\.pdf$/, ''), extras);
        if (res === 'cancelado') { App.toast('Envio cancelado. Nada foi marcado.', 'alerta'); return; }
      }
      const q = Store.pedido(id);
      let sufixo = '';
      if (alteracao) {
        // Fecha a alteração: guarda quem pediu, quem aprovou, o motivo e o que mudou; o pedido volta a ficar travado.
        const lib = q.edicaoLiberada || {};
        (q.alteracoes = q.alteracoes || []).push(Object.assign({}, lib, { concluidaEm: Store.agora(), concluida: como === 'app' ? 'liberada no app' : 'enviada pelo WhatsApp' }));
        delete q.edicaoLiberada;
        q.reenviadoEm = Store.agora(); q.avisoLido = false;
        sufixo = ' a alteração (aprovada por ' + lib.aprovador + ')';
      } else if (!reenvio) { q.status = 'enviado'; q.enviadoEm = Store.agora(); q.avisoLido = false; }
      q.historico.push({ usuario: usuario(), acao: (como === 'app' ? 'liberou' + sufixo + ' no app' : (reenvio ? 'reenviou' : 'enviou' + sufixo) + ' pelo WhatsApp') + (extras.length ? ' (com ordem de coleta)' : ''), em: Store.agora() });
      Store.salvar(q);
      App.toast(res === 'baixado' ? '✔ ' + (extras.length ? 'PDF e ordem de coleta baixados' : 'PDF baixado') + ' e WhatsApp Web aberto. Anexe ' + (extras.length ? 'os dois arquivos' : 'o arquivo') + ' na conversa. Já está liberado no app da fazenda.' : '✔ Pronto! A fazenda já vê o documento no app.', 'ok');
      App.render();
    } catch (e) { App.toast(e.message || 'Erro ao gerar o PDF.', 'erro'); }
    finally { ocupado = false; }
  }
  // ---------- Alteração de pedido já enviado (decisão do gestor, 06/12/2026)
  // Precisa da senha de aprovação do coordenador (Izael) ou do gestor (Gustavo). A senha é conferida
  // no servidor (nunca fica no app) e cada tentativa fica registrada lá.
  const MOTIVOS = ['GTV vencida (nova GTV)', 'Carga mudou de indústria (nova NF)', 'Outro motivo'];
  function formAprovacao(p) {
    return new Promise(ok => {
      const m = document.getElementById('modal');
      m.innerHTML = '<form class="modal-box modal-aprov" autocomplete="off"><h3>✏ Alterar pedido já enviado</h3>' +
        '<p class="modal-txt" style="font-size:15px">Pedido #' + E(p.id) + ' · ' + E((App.fazenda(p.fazendaId) || {}).nome) + '. Para liberar a alteração, o <b>Izael</b> ou o <b>Gustavo</b> digita a senha de aprovação.</p>' +
        '<label>Motivo<select name="motivo">' + MOTIVOS.map(x => '<option>' + E(x) + '</option>').join('') + '</select></label>' +
        '<label>Detalhe (opcional)<input name="detalhe" maxlength="120" placeholder="ex.: GTV 15183753D venceu em 05/12"></label>' +
        '<label>Senha de aprovação<input name="pin" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" required></label>' +
        '<p class="modal-erro" hidden></p>' +
        '<button class="btn btn-verde" type="submit">APROVAR ALTERAÇÃO</button><button class="btn btn-cinza" type="button" data-r="0">CANCELAR</button></form>';
      m.hidden = false;
      const form = m.querySelector('form'), erro = m.querySelector('.modal-erro');
      const fechar = v => { m.hidden = true; m.innerHTML = ''; m.onclick = null; ok(v); };
      m.onclick = e => { if (e.target.closest('[data-r="0"]')) fechar(null); };
      form.pin.focus();
      form.onsubmit = async e => {
        e.preventDefault();
        const pin = form.pin.value.trim();
        const motivo = form.motivo.value + (form.detalhe.value.trim() ? ' — ' + form.detalhe.value.trim() : '');
        if (!pin) return;
        const b = form.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Conferindo a senha…'; erro.hidden = true;
        try {
          const aprovador = await Nuvem.aprovarEdicao(pin, p.id, motivo);
          if (aprovador) { fechar({ aprovador, motivo }); return; }
          erro.textContent = 'Senha de aprovação incorreta. A tentativa ficou registrada.';
        } catch (x) { erro.textContent = x.codigo === 'rede' ? 'Sem internet: a senha só pode ser conferida com conexão.' : App.msgErro(x); }
        erro.hidden = false; form.pin.value = ''; form.pin.focus();
        b.disabled = false; b.textContent = 'APROVAR ALTERAÇÃO';
      };
    });
  }
  async function pedirAlteracao(id) {
    const p = Store.pedido(id);
    if (!p || p.status !== 'enviado') return;
    if (p.edicaoLiberada) { App.toast('Este pedido já está em alteração por ' + p.edicaoLiberada.solicitante + '.', 'alerta'); return; }
    const r = await formAprovacao(p);
    if (!r) return;
    const q = Store.pedido(id);
    if (q.edicaoLiberada) { App.toast('Este pedido já está em alteração por ' + q.edicaoLiberada.solicitante + '.', 'alerta'); App.render(); return; }
    q.edicaoLiberada = { aprovador: r.aprovador, solicitante: usuario(), motivo: r.motivo, em: Store.agora(), mudancas: [] };
    q.historico.push({ usuario: usuario(), acao: 'abriu alteração do pedido já enviado — aprovada por ' + r.aprovador + ' · motivo: ' + r.motivo, em: Store.agora() });
    App.salvarPedido(q);
    App.toast('✔ Alteração aprovada por ' + r.aprovador + '. Agora você pode trocar GTV, NF e os dados do caminhão.', 'ok');
    App.render();
  }
  async function encerrarAlteracao(id) {
    const p = Store.pedido(id);
    if (!p || !p.edicaoLiberada || p.edicaoLiberada.solicitante !== usuario()) return;
    const n = (p.edicaoLiberada.mudancas || []).length;
    if (!await App.confirmar(n ? 'Você fez ' + n + ' mudança(s) e ainda não reenviou para a fazenda. Encerrar mesmo assim? As mudanças ficam salvas e registradas.' : 'Encerrar a alteração sem mudar nada?', 'SIM, ENCERRAR', 'NÃO')) return;
    const q = Store.pedido(id);
    const lib = q.edicaoLiberada; if (!lib) return;
    (q.alteracoes = q.alteracoes || []).push(Object.assign({}, lib, { concluidaEm: Store.agora(), concluida: 'encerrada sem reenviar' }));
    delete q.edicaoLiberada;
    q.historico.push({ usuario: usuario(), acao: 'encerrou a alteração sem reenviar (' + n + ' mudança(s); aprovada por ' + lib.aprovador + ')', em: Store.agora() });
    App.salvarPedido(q); App.render();
  }

  function setColeta(id, v) { editar(id, p => { p.ordemColeta = !!v; }, v ? 'marcou: enviar ordem de coleta' : 'desmarcou: enviar ordem de coleta'); }
  async function verColeta(id) {
    try { const c = await Coleta.doPedido(Store.pedido(id), Store.diaISO(0)); Pdf.abrir(c.blob); }
    catch (e) { App.toast(e.message || 'Não consegui gerar a ordem de coleta.', 'erro'); }
  }
  async function cancelar(id) {
    const p = Store.pedido(id);
    if (!await App.confirmar('Cancelar o pedido #' + p.id + ' da fazenda ' + App.fazenda(p.fazendaId).nome + '?', 'SIM, CANCELAR', 'NÃO')) return;
    const q = Store.pedido(id);
    if (!Regras.podeCancelar(q, 'escritorio')) { App.toast('Este pedido não pode mais ser cancelado.', 'alerta'); App.render(); return; }
    q.status = 'cancelado'; q.historico.push({ usuario: usuario(), acao: 'cancelou o pedido', em: Store.agora() }); Store.salvar(q);
    App.toast('Pedido cancelado.'); App.render();
  }
  function excel() {
    if (!window.XLSX) { App.toast('O gerador de Excel ainda está carregando. Tente de novo em instantes.', 'alerta'); return; }
    const linhas = Regras.linhasExcel(filtrados(), DADOS.fazendas);
    if (!linhas.length) { App.toast('Nenhum pedido para exportar com estes filtros.', 'alerta'); return; }
    const ws = XLSX.utils.json_to_sheet(linhas);
    ws['!cols'] = Object.keys(linhas[0]).map(k => ({ wch: Math.max(12, k.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Fechamento Aberto');
    XLSX.writeFile(wb, 'Entrega CFF BBF - ' + Regras.dataBR(Store.diaISO(0)).replace(/\//g, '-') + '.xlsx');
    App.toast('✔ Excel gerado com ' + linhas.length + ' linha(s) (uma por caixa).', 'ok');
  }

  window.Esc = { entrar, alternarPrimeiro, sairUsuario, pedirAlteracao, encerrarAlteracao, setColeta, verColeta, novoDireto, setDireto, setCaixaDireto, criarDireto, cancelarDireto, filtrar, buscar, setCampo, setCaixa, setDoc, removerDoc, soltar, anexar, previa, disparar, cancelar, excel };
})();
