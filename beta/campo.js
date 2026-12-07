// Telas da fazenda (celular). Uma pergunta por tela, botões grandes, quase nada digitado.
(function () {
  const E = App.esc;
  const MAX_CAIXAS = Regras.MAX_CAIXAS;
  let rascunho = null;      // pedido em montagem
  let pin = '';             // senha sendo digitada
  let fazendaEscolhida = null;
  let enviando = false;

  const icStatus = { aguardando: '⏳', documentos: '📎', pronto: '📎', enviado: '✔', cancelado: '✖' };
  const txtStatus = { aguardando: 'AGUARDANDO', documentos: 'EM ANDAMENTO', pronto: 'EM ANDAMENTO', enviado: 'DOCUMENTO PRONTO', cancelado: 'CANCELADO' };
  const clsStatus = { aguardando: 'p-esp', documentos: 'p-and', pronto: 'p-and', enviado: 'p-ok', cancelado: 'p-can' };

  function fz() { return App.fazenda(App.sessao().fazendaId); }
  function suporte() { return /^Suporte/.test(App.sessao().usuario || ''); }
  function doEscritorio() { return !!App.sessao().escritorio; }
  function arrend() { return !!App.sessao().arrendatario; }   // beta: arrendatário/subarrendatário (pede GTV)
  function titPedir() { return arrend() ? 'Pedir GTV' : 'Pedir caminhão'; }
  function autor() { const f = fz(); if (arrend()) return 'Arrendatário: ' + App.sessao().usuario + ' (Fazenda ' + f.nome + ')'; return doEscritorio() ? 'Escritório: ' + App.sessao().usuario + ' (Fazenda ' + f.nome + ')' : suporte() ? 'Suporte BBF (Fazenda ' + f.nome + ')' : 'Fazenda ' + f.nome; }
  // Faixa fixa quando alguém do escritório está vendo como fazenda.
  function faixaEscritorio() {
    if (!doEscritorio()) return '';
    const f = fz();
    return '<div class="faixa-esc"><span>👤 ' + E(App.sessao().usuario) + (f ? ' · vendo como <b>Fazenda ' + E(f.nome) + '</b>' : ' · escolha uma fazenda') + '</span>' +
      (f ? '<button onclick="App.entrarComoFazenda(null)">Trocar fazenda</button>' : '') + '<button onclick="App.voltarAoPainel()">‹ Voltar ao painel</button></div>';
  }
  function meus() { const f = fz(); return Store.pedidos().filter(p => f && p.fazendaId === f.id).sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || '')); }
  function novosDocs() { return meus().filter(p => p.status === 'enviado' && !p.avisoLido); }
  function topo(titulo, sub, voltar) {
    return faixaEscritorio() + '<header class="c-top">' + (voltar ? '<button class="c-voltar" onclick="' + voltar + '" aria-label="Voltar">‹</button>' : '') +
      '<div><div class="c-tit">' + E(titulo) + '</div>' + (sub ? '<div class="c-sub">' + E(sub) + '</div>' : '') + '</div><img class="c-logo" src="logo-bbf.png" alt="Brasil BioFuels"></header>';
  }
  function pill(p) {
    const s = p.pendenteSinal || Store.ehTemp(p.id) ? '<span class="pill p-sinal">📶 ' + (navigator.onLine ? 'ENVIANDO…' : 'ESPERANDO SINAL') + '</span>' : '';
    return s + '<span class="pill ' + clsStatus[p.status] + '">' + icStatus[p.status] + ' ' + txtStatus[p.status] + '</span>';
  }
  function destinoNome(d) { return Regras.DESTINOS[d] ? Regras.DESTINOS[d].nome : d; }
  const nomeP = p => Regras.nomeDestino(p);   // inclui "Outro destino" (30% Livre)
  const docsTxt = p => ((p.nfs || []).length ? 'NF ' + p.nfs.map(n => E(n.numero)).join(', ') + ' + ' : '') + 'GTV ' + (p.gtvs || []).map(n => E(n.numero)).join(', ');

  // ---------- LOGIN
  App.registrar('c_inicio', () => {
    const f = fz();
    if (!f) return telaLogin();
    const n = novosDocs().length;
    const s = App.sessao();
    return topo(arrend() ? 'Olá, ' + s.usuario : 'Olá, Fazenda ' + f.nome, (arrend() ? 'Fazenda ' + f.nome + ' · ' : '') + 'Polo ' + f.polo + (doEscritorio() ? ' · ESCRITÓRIO' : suporte() ? ' · SUPORTE BBF' : '')) +
      '<main class="c-body">' +
      (n ? '<button class="aviso" onclick="Campo.irDocs()">🔔 ' + (n === 1 ? 'Chegou 1 documento novo!' : 'Chegaram ' + n + ' documentos novos!') + ' <b>Toque para ver</b></button>' : '') +
      (arrend() ? '<button class="btn btn-xl btn-verde" onclick="Campo.novoPedido()"><span class="ico">🧾</span>PEDIR GTV</button>' : '<button class="btn btn-xl btn-verde" onclick="Campo.novoPedido()"><span class="ico">🚛</span>PEDIR CAMINHÃO</button>') +
      '<button class="btn btn-xl btn-amarelo" onclick="Campo.irDocs()"><span class="ico">📄</span>MEUS DOCUMENTOS' + (n ? '<span class="badge">' + n + ' novo' + (n > 1 ? 's' : '') + '</span>' : '') + '</button>' +
      '<button class="btn btn-xl btn-borda" onclick="App.ir(\'c_pedidos\')"><span class="ico">🕑</span>MEUS PEDIDOS</button>' +
      (arrend() && s.minhas.length > 1 ? '<button class="btn btn-borda btn-m" onclick="App.escolherFazendaArr(null)">🔁 Trocar de fazenda</button>' : '') +
      (arrend() && window.innerWidth >= 900 && window.Relatorio ? '<button class="btn btn-borda btn-m" onclick="Relatorio.abrir()">📊 Relatório de GTVs</button>' : '') +
      '<button class="link-sair" onclick="Campo.sair()">' + (doEscritorio() ? 'Voltar ao painel do escritório' : arrend() ? 'Sair' : 'Sair desta fazenda') + '</button>' +
      '</main>';
  });
  App.registrar('c_inicio:depois', () => { if (fz()) checarAviso(); });

  function telaLogin() {
    if (arrend()) {   // arrendatário logado escolhe uma das suas fazendas
      const l = App.sessao().minhas.map(id => App.fazenda(id)).filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      return '<header class="c-top c-top-logo"><img class="logo-g" src="logo-bbf.png" alt="Brasil BioFuels"><div><div class="c-tit">Olá, ' + E(App.sessao().usuario) + '</div><div class="c-sub">Escolha a fazenda</div></div></header>' +
        '<main class="c-body lista-faz">' + (l.length ? l.map(f => '<button class="btn btn-lista" onclick="App.escolherFazendaArr(\'' + f.id + '\')"><b>' + E(f.nome) + '</b><small>Polo ' + E(f.polo) + '</small></button>').join('')
          : '<div class="vazio">Nenhuma fazenda ligada ao seu acesso. Fale com a Logística BBF.</div>') +
        '<button class="link-sair" onclick="Campo.sair()">Sair</button></main>';
    }
    if (!fazendaEscolhida) {
      if (!doEscritorio()) atualizarListaLogin();
      return faixaEscritorio() + '<header class="c-top c-top-logo"><img class="logo-g" src="logo-bbf.png" alt="Brasil BioFuels"><div><div class="c-tit">Entrega de CFF BBF</div><div class="c-sub">' + (doEscritorio() ? 'Escolha a fazenda (sem senha: você já entrou pelo escritório)' : 'Toque no nome da sua fazenda') + '</div></div></header>' +
        '<main class="c-body lista-faz">' +
        listaLogin().map(f => '<button class="btn btn-lista" onclick="Campo.escolherFazenda(\'' + f.id + '\')"><b>' + E(f.nome) + '</b><small>Polo ' + E(f.polo) + (Regras.entraPorPin(f) ? '' : ' · arrendatário') + '</small></button>').join('') +
        (doEscritorio() ? '' : '<button class="btn btn-borda btn-m" onclick="App.setModo(\'escritorio\')">👤 Sou arrendatário ou do escritório (e-mail e senha)</button>') +
        '</main>';
    }
    const f = App.fazenda(fazendaEscolhida) || listaLogin().find(x => x.id === fazendaEscolhida);
    let dots = ''; for (let i = 0; i < 4; i++) dots += '<i class="' + (i < pin.length ? 'on' : '') + '"></i>';
    let teclas = ''; ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'apagar', '0', ''].forEach(k => {
      if (k === '') teclas += '<span></span>';
      else if (k === 'apagar') teclas += '<button class="tecla tecla-apagar" onclick="Campo.tecla(\'x\')" aria-label="Apagar">⌫</button>';
      else teclas += '<button class="tecla" onclick="Campo.tecla(\'' + k + '\')">' + k + '</button>';
    });
    return topo('Fazenda ' + f.nome, 'Digite a senha de 4 números', 'Campo.trocarFazenda()') +
      '<main class="c-body"><div id="pin" class="pin">' + dots + '</div><div id="pin-msg" class="pin-msg"></div><div class="teclado">' + teclas + '</div>' +
      '<button class="link-sair" onclick="Campo.trocarFazenda()">Não é esta fazenda? Trocar</button></main>';
  }
  // Lista da tela de entrada: vem do servidor (só fazendas da beta) e fica guardada para abrir sem sinal.
  // Todas as fazendas da beta (gestor, 07/12/2026). As "só GTV" não têm PIN: tocar nelas leva ao login por e-mail.
  function listaLogin() { return Store.fazendasLoginGuardadas() || App.fazendas(); }
  let listaPedida = false;
  function atualizarListaLogin() {
    if (listaPedida || !Nuvem.fazendasLogin) return; listaPedida = true;
    Store.fazendasLogin().then(l => { if (l && l.length && !fz() && App.modo() === 'fazenda') App.renderSuave(); }).catch(() => { });
  }
  async function escolherFazenda(id) {
    if (doEscritorio()) { App.entrarComoFazenda(id); return; }
    const f = listaLogin().find(x => x.id === id) || App.fazenda(id);
    if (!Regras.entraPorPin(f)) {
      if (await App.confirmar('Na fazenda ' + f.nome + ' quem pede a GTV é o arrendatário ou o subarrendatário, com e-mail e senha.', 'ENTRAR COM E-MAIL E SENHA', 'VOLTAR')) App.setModo('escritorio');
      return;
    }
    fazendaEscolhida = id; pin = ''; App.render();
  }
  function trocarFazenda() { fazendaEscolhida = null; pin = ''; App.render(); }
  let conferindo = false;
  async function tecla(k) {
    if (conferindo) return;
    if (k === 'x') pin = pin.slice(0, -1);
    else if (pin.length < 4) pin += k;
    if (pin.length === 4) {
      const f = App.fazenda(fazendaEscolhida) || listaLogin().find(x => x.id === fazendaEscolhida);
      App.render();
      conferindo = true;
      document.getElementById('pin-msg').textContent = 'Conferindo a senha…';
      try {
        await Nuvem.entrarFazenda(f.id, pin);
        fazendaEscolhida = null; pin = ''; conferindo = false;
        if ('Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) { } }
        App.entrou(); return;
      } catch (e) {
        conferindo = false; pin = ''; App.render();
        const el = document.getElementById('pin'); if (el) el.classList.add('treme');
        const msg = e.codigo === 'senha' || e.status === 400 ? 'Senha errada. Tente de novo.' : App.msgErro(e);
        const m = document.getElementById('pin-msg'); if (m) m.textContent = msg;
        if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(200);
        return;
      }
    }
    App.render();
  }
  async function sair() {
    if (doEscritorio()) { App.voltarAoPainel(); return; }
    if (arrend()) { if (await App.confirmar('Sair do app? Vai precisar do e-mail e da senha para entrar de novo.', 'SIM, SAIR', 'NÃO')) App.sair(); return; }
    if (await App.confirmar('Sair da fazenda ' + fz().nome + '? Vai precisar da senha para entrar de novo.', 'SIM, SAIR', 'NÃO')) App.sair();
  }

  // ---------- AVISO DE DOCUMENTO PRONTO
  function checarAviso() {
    if (App.modo() !== 'fazenda' || !fz() || doEscritorio()) return;
    const novos = novosDocs();
    const jaAvisados = JSON.parse(sessionStorage.getItem('cffb_avisados') || '[]');
    const ineditos = novos.filter(p => jaAvisados.indexOf(p.id) < 0);
    if (!ineditos.length) return;
    sessionStorage.setItem('cffb_avisados', JSON.stringify(jaAvisados.concat(ineditos.map(p => p.id))));
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([200, 100, 200]);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Entrega de CFF BBF', { body: 'Documento pronto: ' + ineditos.map(p => (p.placa || '') + ' ' + nomeP(p)).join(', '), icon: 'icone-bbf-192.png' }); } catch (e) { }
    }
  }

  // ---------- PEDIDO
  function novoPedido() {
    const f = fz();
    rascunho = { destino: null, destinoOutro: '', data: null, caixasLista: [], toneladas: 0, tonManual: false, placa: '', outroDia: false };
    enviando = false;
    App.ir('c_p1');
  }
  function total() { return rascunho.caixasLista.length; }
  function caixasProntas() { return total() >= 1 && rascunho.caixasLista.every(c => c.arrendatario); }
  function listaCaixasHtml(lista, varios) {
    return lista.map((c, i) => '<div class="cx-res"><b>Caixa ' + (i + 1) + '</b>' + (varios ? ' · ' + E(c.arrendatario) : '') + (c.numero ? ' · nº ' + E(c.numero) : '') + '</div>').join('');
  }
  function dots(n) { let s = '<div class="dots">'; for (let i = 1; i <= 4; i++) s += '<i class="' + (i <= n ? 'on' : '') + '"></i>'; return s + '</div>'; }
  function guard() { if (!rascunho) { App.ir('c_inicio'); return true; } return false; }

  App.registrar('c_p1', () => {
    if (!rascunho) { setTimeout(() => App.ir('c_inicio')); return ''; }
    const r = rascunho;
    const dia = (iso, rot) => '<button class="btn btn-dia ' + (r.data === iso ? 'sel' : '') + '" onclick="Campo.setData(\'' + iso + '\')">' + rot + '</button>';
    let outros = '';
    if (r.outroDia) { for (let i = 2; i <= 7; i++) { const iso = Store.diaISO(i); outros += dia(iso, App.dataCurta(iso)); } }
    const outroSel = r.data && r.data !== Store.diaISO(0) && r.data !== Store.diaISO(1);
    const livre = (fz() || {}).operacao === '30% Livre';
    const destOk = r.destino && (r.destino !== 'outro' || String(r.destinoOutro || '').trim());
    return topo(titPedir(), 'Passo 1 de 4', 'Campo.cancelarRascunho()') + '<main class="c-body">' + dots(1) +
      '<div class="pergunta">Para onde vai?</div>' +
      Object.keys(Regras.DESTINOS).map(d => '<button class="btn btn-xl btn-opcao ' + (r.destino === d ? 'sel' : '') + '" onclick="Campo.setDestino(\'' + d + '\')"><span class="ico">🏭</span>' + destinoNome(d).toUpperCase() + (r.destino === d ? '<span class="check">✔</span>' : '') + '</button>').join('') +
      (livre ? '<button class="btn btn-xl btn-opcao ' + (r.destino === 'outro' ? 'sel' : '') + '" onclick="Campo.setDestino(\'outro\')"><span class="ico">🏭</span>OUTRO DESTINO' + (r.destino === 'outro' ? '<span class="check">✔</span>' : '') + '</button>' +
        (r.destino === 'outro' ? '<input class="inp-outro" data-k="outro" maxlength="60" placeholder="Escreva para onde vai" value="' + E(r.destinoOutro) + '" oninput="Campo.setOutro(this.value)">' : '') : '') +
      '<div class="pergunta">Quando?</div><div class="dias">' + dia(Store.diaISO(0), 'HOJE') + dia(Store.diaISO(1), 'AMANHÃ') +
      '<button class="btn btn-dia ' + (outroSel || r.outroDia ? 'sel-leve' : '') + '" onclick="Campo.outroDia()">OUTRO DIA</button></div>' +
      (outros ? '<div class="dias dias-outros">' + outros + '</div>' : '') +
      '<button id="p1-seguir" class="btn btn-verde btn-seguir" ' + (destOk && r.data ? '' : 'disabled') + ' onclick="App.ir(\'c_p2\')">CONTINUAR ➜</button>' +
      (destOk && r.data ? '' : '<div class="dica">' + (r.destino === 'outro' && r.data ? 'Escreva o destino para continuar' : 'Escolha o destino e o dia para continuar') + '</div>') + '</main>';
  });
  function setDestino(d) { rascunho.destino = d; if (!rascunho.tonManual) rascunho.toneladas = Regras.calcToneladas(d, total()); App.render(); }
  function setOutro(v) {
    rascunho.destinoOutro = String(v).slice(0, 60);
    const b = document.getElementById('p1-seguir'); if (b) b.disabled = !(rascunho.data && rascunho.destinoOutro.trim());
  }
  function setData(iso) { rascunho.data = iso; App.render(); }
  function outroDia() { rascunho.outroDia = !rascunho.outroDia; App.render(); }
  async function cancelarRascunho() {
    if (total() === 0 && !rascunho.destino) { rascunho = null; App.ir('c_inicio'); return; }
    if (await App.confirmar('Desistir deste pedido? Nada será enviado.', 'SIM, DESISTIR', 'NÃO, CONTINUAR')) { rascunho = null; App.ir('c_inicio'); }
  }

  App.registrar('c_p2', () => {
    if (!rascunho) { setTimeout(() => App.ir('c_inicio')); return ''; }
    const f = fz(), r = rascunho, t = total();
    const varios = f.arrendatarios.length > 1;
    let qtd = '<div class="qtd">';
    for (let n = 1; n <= MAX_CAIXAS; n++) qtd += '<button class="btn btn-qtd ' + (t === n ? 'sel' : '') + '" onclick="Campo.setQtd(' + n + ')">' + n + '<small>caixa' + (n > 1 ? 's' : '') + '</small></button>';
    qtd += '</div>';
    const cards = r.caixasLista.map((c, i) => '<div class="cx-card"><div class="cx-tit">📦 CAIXA ' + (i + 1) + '</div>' +
      (varios ? '<label class="cx-lbl"><span>De quem é?</span><select class="cx-sel' + (c.arrendatario ? '' : ' vazio') + '" onchange="Campo.setArr(' + i + ',this.value)"><option value="">— toque para escolher —</option>' +
        f.arrendatarios.map(a => '<option' + (c.arrendatario === a ? ' selected' : '') + '>' + E(a) + '</option>').join('') + '</select></label>' : '') +
      '<label class="cx-lbl"><span>Número da caixa <span class="opc opc-imp">coloque o número</span></span><input class="cx-num" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="ex.: 112388" value="' + E(c.numero) + '" oninput="Campo.setNum(' + i + ',this.value)"></label></div>').join('');
    const falta = t && !caixasProntas();
    return topo(titPedir(), 'Passo 2 de 4', 'App.ir(\'c_p1\')') + '<main class="c-body">' + dots(2) +
      '<div class="pergunta">Quais caixas vão neste caminhão?</div><div class="dica-sub">Escolha de 1 a ' + MAX_CAIXAS + ' caixas' + (varios ? ', de quem é cada uma' : '') + ' e coloque o <b>número de cada caixa</b>.</div>' + qtd + cards +
      (!varios && t ? '<div class="dica-sub" style="text-align:center">Arrendatário: ' + E(f.arrendatarios[0]) + '</div>' : '') +
      '<button id="p2-seguir" class="btn btn-verde btn-seguir" ' + (caixasProntas() ? '' : 'disabled') + ' onclick="Campo.p2Seguir()">' + (!t ? 'ESCOLHA AS CAIXAS' : falta ? 'ESCOLHA DE QUEM É CADA CAIXA' : 'CONTINUAR ➜') + '</button></main>';
  });
  function setQtd(n) {
    const f = fz(), l = rascunho.caixasLista;
    while (l.length < n) l.push({ arrendatario: f.arrendatarios.length === 1 ? f.arrendatarios[0] : '', numero: '' });
    l.length = Math.min(n, MAX_CAIXAS);
    rascunho.tonManual = false;
    rascunho.toneladas = Regras.calcToneladas(rascunho.destino, total());
    App.render();
  }
  function setArr(i, v) { rascunho.caixasLista[i].arrendatario = v; App.render(); }
  function setNum(i, v) { rascunho.caixasLista[i].numero = String(v).trim(); }
  function p2Seguir() {
    if (!caixasProntas()) { App.toast(total() ? 'Escolha de quem é cada caixa.' : 'Escolha quantas caixas.', 'alerta'); return; }
    App.ir('c_p3');
  }

  App.registrar('c_p3', () => {
    if (!rascunho) { setTimeout(() => App.ir('c_inicio')); return ''; }
    const r = rascunho, t = total(), tpc = Regras.TON_POR_CAIXA[r.destino];
    return topo(titPedir(), 'Passo 3 de 4', 'App.ir(\'c_p2\')') + '<main class="c-body">' + dots(3) +
      '<div class="pergunta">Quantas toneladas?</div>' +
      '<div class="contador contador-g"><span class="cont-ctrl"><button class="cbtn" onclick="Campo.ton(-1)" ' + (r.toneladas > 1 ? '' : 'disabled') + ' aria-label="Menos">−</button><b class="cont-n">' + r.toneladas + ' t</b><button class="cbtn" onclick="Campo.ton(1)" aria-label="Mais">+</button></span></div>' +
      '<div class="dica-sub" style="text-align:center">' + (r.tonManual ? 'Você ajustou. Padrão: ' + Regras.calcToneladas(r.destino, t) + ' t <button class="link" onclick="Campo.tonPadrao()">voltar ao padrão</button>' : t + ' caixa' + (t > 1 ? 's' : '') + ' × ' + tpc + ' t (' + E(nomeP(r)) + '). Ajuste se precisar.') + '</div>' +
      '<div class="pergunta">Placa do caminhão <span class="obrig">obrigatória</span></div>' +
      '<input id="placa" class="inp-placa" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC-1D23" value="' + E(r.placa) + '" oninput="Campo.setPlaca(this.value)" onkeydown="if(event.key===\'Enter\')Campo.p3Seguir()">' +
      '<div id="placa-msg" class="placa-msg">' + msgPlaca(r.placa) + '</div>' +
      '<button id="p3-seguir" class="btn btn-verde btn-seguir" ' + (Regras.placaValida(r.placa) ? '' : 'disabled') + ' onclick="Campo.p3Seguir()">CONTINUAR ➜</button></main>';
  });
  function msgPlaca(v) {
    const n = Regras.normalizaPlaca(v);
    if (!n) return 'A placa é necessária para emitir a GTV. Ex.: ABC-1D23 ou ABC-1234';
    if (Regras.placaValida(n)) return '<span class="ok-txt-v">✔ Placa ' + E(n) + '</span>';
    return 'Confira a placa: 3 letras e 4 números/letras. Ex.: ABC-1D23';
  }
  function ton(d) { rascunho.toneladas = Math.max(1, rascunho.toneladas + d); rascunho.tonManual = rascunho.toneladas !== Regras.calcToneladas(rascunho.destino, total()); App.render(); }
  function tonPadrao() { rascunho.tonManual = false; rascunho.toneladas = Regras.calcToneladas(rascunho.destino, total()); App.render(); }
  function setPlaca(v) {
    rascunho.placa = v.toUpperCase();
    const b = document.getElementById('p3-seguir'); if (b) b.disabled = !Regras.placaValida(rascunho.placa);
    const m = document.getElementById('placa-msg'); if (m) m.innerHTML = msgPlaca(rascunho.placa);
  }
  function p3Seguir() {
    if (!Regras.placaValida(rascunho.placa)) { App.toast('Digite a placa do caminhão para continuar.', 'alerta'); return; }
    rascunho.placa = Regras.normalizaPlaca(rascunho.placa);
    App.ir('c_p4');
  }

  App.registrar('c_p4', () => {
    if (!rascunho) { setTimeout(() => App.ir('c_inicio')); return ''; }
    const r = rascunho, t = total();
    const varios = fz().arrendatarios.length > 1;
    const placa = Regras.normalizaPlaca(r.placa);
    const linha = (rot, val, volta) => '<button class="conf-linha" onclick="App.ir(\'' + volta + '\')"><span>' + rot + '</span><b>' + val + '</b><i>✎</i></button>';
    return topo('Confira o pedido', 'Passo 4 de 4', 'App.ir(\'c_p3\')') + '<main class="c-body">' + dots(4) +
      '<div class="conf">' + linha('Destino', E(nomeP(r)), 'c_p1') + linha('Dia', App.dataCurta(r.data), 'c_p1') +
      linha(t + (t > 1 ? ' caixas' : ' caixa'), listaCaixasHtml(r.caixasLista, varios) + (varios ? '' : E(fz().arrendatarios[0])), 'c_p2') +
      linha('Toneladas', r.toneladas + ' t', 'c_p3') + linha('Placa', E(placa), 'c_p3') + '</div>' +
      '<div class="dica-sub" style="text-align:center">Algo errado? Toque na linha para corrigir.</div>' +
      (arrend() && Regras.foraDoHorario(Store.agora()).fora ? '<div class="aviso-horario">🕗 A BBF emite GTVs só em horário administrativo (seg a sex, 8h às 18h). Seu pedido será atendido no próximo horário administrativo.</div>' : '') +
      '<button id="btn-enviar" class="btn btn-xl btn-verde" onclick="Campo.enviar()"><span class="ico">✔</span>ENVIAR PEDIDO</button></main>';
  });

  async function enviar() {
    if (enviando || !rascunho) return;
    if (!Regras.placaValida(rascunho.placa)) { App.toast('Falta a placa do caminhão.', 'alerta'); App.ir('c_p3'); return; }
    enviando = true;
    const b = document.getElementById('btn-enviar'); if (b) { b.disabled = true; b.innerHTML = 'ENVIANDO…'; }
    const f = fz(), r = rascunho;
    if (!caixasProntas()) { enviando = false; App.toast('Confira as caixas.', 'alerta'); App.ir('c_p2'); return; }
    const caixasLista = r.caixasLista.slice(0, MAX_CAIXAS).map(c => ({ arrendatario: c.arrendatario, numero: String(c.numero || '').trim() }));
    const novo = { fazendaId: f.id, destino: r.destino, data: r.data, caixasLista, caixas: caixasLista.length, toneladas: r.toneladas };
    if (r.destino === 'outro') novo.destinoOutro = String(r.destinoOutro || '').trim();
    const h = Regras.foraDoHorario(Store.agora());
    if (arrend() && h.fora) {   // decisão do gestor (04/12/2026): avisa, não bloqueia
      const ok = await App.confirmar('A BBF emite GTVs só em horário administrativo: segunda a sexta, das 8h às 18h.' + (h.sabado ? ' Hoje há só equipe de sobreaviso.' : '') +
        ' Seu pedido será atendido no próximo horário administrativo. Emergência: fale com a Logística BBF.', 'ENTENDI, ENVIAR', 'VOLTAR');
      if (!ok) { enviando = false; const bb = document.getElementById('btn-enviar'); if (bb) { bb.disabled = false; bb.innerHTML = '<span class="ico">✔</span>ENVIAR PEDIDO'; } return; }
    }
    if (Regras.pedidoDuplicado(novo, Store.pedidos())) {
      const sim = await App.confirmar('Você já fez um pedido igual para ' + App.dataCurta(r.data) + ' (' + nomeP(novo) + ', ' + novo.caixas + ' caixas). Pedir OUTRO caminhão?', arrend() ? 'SIM, É OUTRA GTV' : 'SIM, É OUTRO CAMINHÃO', 'NÃO, FOI ENGANO');
      if (!sim) { enviando = false; rascunho = null; App.ir('c_pedidos'); return; }
    }
    const agora = Store.agora();
    const p = Object.assign(novo, {
      id: Store.novoId(), placa: Regras.normalizaPlaca(r.placa), transportador: '', nfs: [], gtvs: [],
      tipo: arrend() ? 'gtv' : 'caminhao', origem: arrend() ? 'arrendatario' : doEscritorio() ? 'escritorio' : 'fazenda', solicitante: arrend() ? App.sessao().usuario : autor(),
      status: 'aguardando', emAtendimento: false, criadoEm: agora, avisoLido: true, pendenteSinal: !navigator.onLine,
      historico: [{ usuario: autor(), acao: 'fez o pedido', em: agora }]
    });
    Store.salvar(p);
    rascunho = null; enviando = false;
    App.ir('c_ok', { id: p.id });
  }

  App.registrar('c_ok', ({ id }) => {
    const p = Store.pedido(id); if (!p) return '';
    const sinal = p.pendenteSinal;
    return faixaEscritorio() + '<main id="c-ok" class="c-body c-ok trava"><div class="ok-ico ' + (sinal ? 'ok-sinal' : '') + '">' + (sinal ? '📶' : '✔') + '</div>' +
      '<div class="ok-tit">' + (sinal ? 'Pedido guardado!' : 'Pedido enviado!') + '</div>' +
      '<p class="ok-txt">' + (sinal ? 'Você está sem sinal. O pedido vai sozinho assim que o sinal voltar. Não precisa pedir de novo.' : (p.tipo === 'gtv' ? 'O escritório já recebeu. Quando a GTV ficar pronta, ela aparece em Meus documentos.' : 'O escritório já recebeu. Quando a nota e a GTV ficarem prontas, você recebe um aviso.')) + '</p>' +
      '<div class="ok-res">' + E(nomeP(p)) + ' · ' + App.dataCurta(p.data) + ' · ' + p.caixas + ' caixa' + (p.caixas > 1 ? 's' : '') + ' · ' + p.toneladas + ' t</div>' +
      '<button class="btn btn-xl btn-verde" onclick="App.ir(\'c_inicio\')"><span class="ico">🏠</span>VOLTAR AO INÍCIO</button>' +
      '<button class="btn btn-borda btn-m" onclick="Campo.novoPedido()">' + (arrend() ? '🧾 Pedir outra GTV' : '🚛 Pedir outro caminhão') + '</button></main>';
  });

  App.registrar('c_ok:depois', () => { setTimeout(() => { const m = document.getElementById('c-ok'); if (m) m.classList.remove('trava'); }, 800); });

  // ---------- MEUS PEDIDOS
  App.registrar('c_pedidos', () => {
    const ps = meus();
    return topo('Meus pedidos', ps.length + ' pedido' + (ps.length === 1 ? '' : 's'), 'App.ir(\'c_inicio\')') + '<main class="c-body">' +
      (ps.length ? ps.map(p => '<button class="cartao st-' + p.status + '" onclick="App.ir(\'c_pedido\',{id:\'' + p.id + '\'})">' +
        '<div class="cartao-l1"><b>' + (p.tipo === 'gtv' ? '🧾 ' : '') + E(nomeP(p)) + ' · ' + p.toneladas + ' t</b></div><div class="cartao-pills">' + pill(p) + '</div>' +
        '<div class="cartao-l2">' + App.dataCurta(p.data) + ' · ' + p.caixas + ' caixa' + (p.caixas > 1 ? 's' : '') + ' · ' + (p.placa ? E(p.placa) : 'placa a definir') + '</div></button>').join('')
        : '<div class="vazio">Nenhum pedido ainda.<br><br><button class="btn btn-verde" onclick="Campo.novoPedido()">' + (arrend() ? '🧾 PEDIR GTV' : '🚛 PEDIR CAMINHÃO') + '</button></div>') + '</main>';
  });

  App.registrar('c_pedido', ({ id }) => {
    const p = Store.pedido(id); if (!p) { return topo('Pedido', '', 'App.ir(\'c_pedidos\')') + '<main class="c-body"><div class="vazio">Pedido não encontrado.</div></main>'; }
    const varios = (App.fazenda(p.fazendaId) || { arrendatarios: [] }).arrendatarios.length > 1;
    const pode = Regras.podeCancelar(p, 'fazenda');
    const linha = (r, v) => '<div class="conf-linha estatica"><span>' + r + '</span><b>' + v + '</b></div>';
    return topo(Store.ehTemp(p.id) ? 'Pedido (enviando…)' : 'Pedido nº ' + p.id, '','App.ir(\'c_pedidos\')') + '<main class="c-body"><div class="cartao-pills grande">' + pill(p) + '</div>' +
      '<div class="conf">' + linha('Destino', E(nomeP(p))) + (p.solicitante && p.origem === 'arrendatario' ? linha('Pedido por', E(p.solicitante)) : '') + linha('Dia', App.dataCurta(p.data)) + linha(p.caixas + (p.caixas > 1 ? ' caixas' : ' caixa'), listaCaixasHtml(p.caixasLista || [], varios) + (varios ? '' : E((p.caixasLista[0] || {}).arrendatario || ''))) +
      linha('Toneladas', p.toneladas + ' t') + linha('Placa', p.placa ? E(p.placa) : 'a definir') + (p.nfs.length ? linha('Nota fiscal', p.nfs.map(n => E(n.numero)).join(', ')) : '') + '</div>' +
      (p.status === 'enviado' ? '<button class="btn btn-xl btn-amarelo" onclick="App.ir(\'c_doc\',{id:\'' + p.id + '\'})"><span class="ico">📄</span>VER DOCUMENTO</button>' : '') +
      (p.status === 'aguardando' || p.status === 'documentos' || p.status === 'pronto' ? '<div class="dica-sub" style="text-align:center">' + (p.status === 'aguardando' ? 'O escritório ainda não começou este pedido.' : p.tipo === 'gtv' ? 'O escritório já está preparando a GTV.' : 'O escritório já está preparando a nota e a GTV.') + '</div>' : '') +
      (pode ? '<button class="btn btn-vermelho-borda btn-m" onclick="Campo.cancelar(\'' + p.id + '\')">✖ CANCELAR ESTE PEDIDO</button>' : '') +
      (!pode && (p.status === 'documentos' || p.status === 'pronto') ? '<div class="dica-sub" style="text-align:center">Para cancelar agora, fale com o escritório.</div>' : '') +
      '</main>';
  });
  async function cancelar(id) {
    const p = Store.pedido(id);
    if (!Regras.podeCancelar(p, 'fazenda')) { App.toast('Este pedido já está com o escritório. Fale com eles para cancelar.', 'alerta'); App.render(); return; }
    if (await App.confirmar('Cancelar o pedido de ' + p.caixas + ' caixa(s) para ' + nomeP(p) + '?', 'SIM, CANCELAR', 'NÃO')) {
      const q = Store.pedido(id);
      if (!Regras.podeCancelar(q, 'fazenda')) { App.toast('O escritório começou este pedido agora. Fale com eles.', 'alerta'); App.render(); return; }
      q.status = 'cancelado'; q.historico.push({ usuario: autor(), acao: 'cancelou o pedido', em: Store.agora() }); Store.salvar(q);
      App.toast('Pedido cancelado.'); App.ir('c_pedidos');
    }
  }

  // ---------- DOCUMENTOS
  function irDocs() { App.ir('c_docs'); }
  App.registrar('c_docs', () => {
    const ps = meus().filter(p => p.status === 'enviado');
    return topo('Meus documentos', arrend() ? 'GTV de cada pedido' : 'Nota + GTV de cada caminhão', 'App.ir(\'c_inicio\')') + '<main class="c-body">' +
      (ps.length ? ps.map(p => '<button class="cartao doc ' + (p.avisoLido ? '' : 'novo') + '" onclick="App.ir(\'c_doc\',{id:\'' + p.id + '\'})">' +
        '<div class="cartao-l1"><b>📄 ' + E(p.placa) + ' · ' + E(nomeP(p)) + '</b>' + (p.avisoLido ? '' : '<span class="pill p-novo">NOVO</span>') + '</div>' +
        '<div class="cartao-l2">' + p.toneladas + ' t · ' + docsTxt(p) + ' · ' + App.dataCurta(p.enviadoEm) + '</div></button>').join('')
        : '<div class="vazio">Nenhum documento ainda.<br>' + (arrend() ? 'Quando o escritório enviar a GTV, ela aparece aqui.' : 'Quando o escritório enviar a nota e a GTV, elas aparecem aqui.') + '</div>') + '</main>';
  });

  App.registrar('c_doc', ({ id }) => {
    const p = Store.pedido(id);
    if (!p || p.status !== 'enviado') return topo('Documento', '', 'App.ir(\'c_docs\')') + '<main class="c-body"><div class="vazio">Documento não disponível.</div></main>';
    if (!p.avisoLido && !doEscritorio()) { p.avisoLido = true; Store.salvar(p); }   // escritório olhando não "lê" pela fazenda
    const f = App.fazenda(p.fazendaId);
    return topo('Documento do caminhão', p.placa, 'App.ir(\'c_docs\')') + '<main class="c-body">' +
      '<div class="doc-card"><b>📄 ' + docsTxt(p) + '</b><br>' + E(f.nome) + ' → ' + E(nomeP(p)) + ' · ' + p.toneladas + ' t<div class="doc-nome">' + E(App.nomeArquivoDe(p)) + '</div></div>' +
      '<button class="btn btn-xl btn-verde" onclick="Campo.doc(\'' + p.id + '\',\'abrir\')"><span class="ico">👁</span>ABRIR</button>' +
      '<button class="btn btn-xl btn-amarelo" onclick="Campo.doc(\'' + p.id + '\',\'whats\')"><span class="ico">💬</span>MANDAR NO WHATSAPP</button>' +
      (p.ordemColeta ? '<button class="btn btn-borda btn-m" onclick="Campo.doc(\'' + p.id + '\',\'coleta\')">📋 VER ORDEM DE COLETA</button>' : '') +
      '<button class="btn btn-borda btn-m" onclick="Campo.doc(\'' + p.id + '\',\'salvar\')">⬇ SALVAR NO CELULAR</button></main>';
  });
  async function doc(id, acao) {
    const p = Store.pedido(id);
    App.toast('Preparando o documento…');
    try {
      const coleta = p.ordemColeta ? await Coleta.doPedido(p) : null;
      if (acao === 'coleta') { Pdf.abrir(coleta.blob); return; }
      const blob = await Pdf.juntarPdfs(p.nfs, p.gtvs);
      const nome = App.nomeArquivoDe(p);
      const todos = [{ blob, nome }].concat(coleta ? [coleta] : []);
      if (acao === 'abrir') Pdf.abrir(blob);
      else if (acao === 'salvar') { todos.forEach((a, i) => setTimeout(() => Pdf.baixar(a.blob, a.nome), i * 400)); App.toast('✔ Salvo em Downloads: ' + todos.map(a => a.nome).join(' e '), 'ok'); }
      else {
        const arquivos = todos.map(a => new File([a.blob], a.nome, { type: a.blob.type }));
        if (navigator.canShare && navigator.canShare({ files: arquivos })) {
          try { await navigator.share({ files: arquivos, text: nome.replace(/\.pdf$/, '') }); } catch (e) { }
        } else { todos.forEach((a, i) => setTimeout(() => Pdf.baixar(a.blob, a.nome), i * 400)); App.toast((coleta ? 'Arquivos salvos' : 'PDF salvo') + '. Abra o WhatsApp e anexe: ' + todos.map(a => a.nome).join(' e '), 'alerta'); }
      }
    } catch (e) { App.toast(e.message || 'Não foi possível abrir o documento.', 'erro'); }
  }

  window.Campo = { setOutro, escolherFazenda, trocarFazenda, tecla, sair, novoPedido, setDestino, setData, outroDia, cancelarRascunho, setQtd, setArr, setNum, p2Seguir, ton, tonPadrao, setPlaca, p3Seguir, enviar, cancelar, irDocs, doc, checarAviso };
})();
