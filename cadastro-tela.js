// Aba Cadastros do painel (21/12/2026): fazendas, senhas, transportadoras e equipe.
// Head e Gestor Operações alteram fazendas e transportadoras; só o Head altera a equipe, os cargos e quem recebe avisos. O servidor confere.
(function () {
  const E = App.esc;
  let busca = '', equipe = null, erroEquipe = '';
  const gestor = () => Cadastro.gestor();
  const minusc = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function abrir() { equipe = null; erroEquipe = ''; App.ir('e_cadastros'); recarregar(); }
  async function recarregar() {
    try { await Cadastro.atualizar(); equipe = await Nuvem.cad('cad_equipe'); erroEquipe = ''; }
    catch (e) { erroEquipe = App.msgErro(e); }
    if (App.estado.tela === 'e_cadastros') App.renderSuave();
  }

  App.registrar('e_cadastros', () => {
    if (!Nuvem.logado()) { setTimeout(() => App.ir('e_fila')); return ''; }
    if (!equipe && !erroEquipe && !recarregar.ja) { recarregar.ja = true; setTimeout(recarregar); }   // tela reaberta direto
    const g = gestor(), pronto = Cadastro.doServidor();
    return Esc.cab() + '<main class="e-body"><div class="e-det-top"><button class="btn-voltar" onclick="App.ir(\'e_fila\')">‹ VOLTAR AOS PEDIDOS</button><h2>📋 Cadastros</h2>' +
      '<div class="e-dica">' + (!pronto ? '' : g ? 'O que você mudar aqui chega aos celulares em até 10 minutos, ou ao abrir o app de novo.' : 'Somente consulta. Para mudar algum cadastro, fale com o Gustavo ou o Izael.') + '</div></div>' +
      (pronto ? '' : '<div class="falta">⚠ Não consegui ler os cadastros do servidor. A lista abaixo é a cópia deste aparelho e não pode ser alterada agora. <button class="link" onclick="Cad.recarregar()">Tentar de novo</button></div>') +
      '<div class="cad">' + blocoFazendas(g) + '<div>' + blocoTransportadoras(g) + blocoEquipe(Cadastro.head()) + '</div></div></main>';
  });

  // ---------- FAZENDAS
  function blocoFazendas(g) {
    const b = minusc(busca.trim());
    const l = DADOS.fazendas.filter(f => !b || minusc([f.nome, f.polo, f.contato].concat(f.arrendatarios || []).join(' ')).includes(b));
    const ativas = l.filter(f => f.ativa !== false), fora = l.filter(f => f.ativa === false);
    const linha = f => '<tr class="' + (f.ativa === false ? 'cad-fora' : '') + '"><td><b>' + E(f.nome) + '</b>' + (f.temSenha === false ? '<span class="cad-tag cad-alerta">sem senha</span>' : '') +
      '<small>' + E(f.polo) + (Regras.DESTINOS[f.destinoPadrao] ? ' · já vem marcado ' + E(Regras.DESTINOS[f.destinoPadrao].nome) : '') + '</small></td>' +
      '<td>' + E(f.contato || '—') + '<small>' + (f.whatsapp ? E(Cadastro.foneTela(f.whatsapp)) : 'sem WhatsApp') + '</small></td>' +
      '<td class="cad-arr">' + (f.arrendatarios || []).map(E).join('<br>') + '</td>' +
      (g ? '<td class="cad-bts">' + (f.ativa === false
        ? '<button class="link" onclick="Cad.ativarFazenda(\'' + f.id + '\',true)">Recolocar</button>'
        : '<button class="link" onclick="Cad.fazenda(\'' + f.id + '\')">Editar</button><button class="link" onclick="Cad.senha(\'' + f.id + '\')">Senha</button><button class="link cad-verm" onclick="Cad.ativarFazenda(\'' + f.id + '\',false)">Tirar</button>') + '</td>' : '') + '</tr>';
    const tab = x => '<table class="cad-tab"><thead><tr><th>Fazenda</th><th>Contato</th><th>Arrendatários</th>' + (g ? '<th></th>' : '') + '</tr></thead><tbody>' + x.map(linha).join('') + '</tbody></table>';
    return '<section class="cad-box"><div class="cad-tit"><h3>Fazendas e arrendatários <span>' + ativas.length + '</span></h3>' + (g ? '<button class="btn-e btn-e-verde" onclick="Cad.fazenda()">＋ Fazenda</button>' : '') + '</div>' +
      '<input type="search" class="cad-busca" data-k="cad-busca" placeholder="Buscar fazenda, polo, contato ou arrendatário…" value="' + E(busca) + '" oninput="Cad.buscar(this.value)">' +
      (ativas.length ? tab(ativas) : '<div class="col-vazia">Nenhuma fazenda encontrada</div>') +
      (fora.length ? '<details class="cancelados"' + (b ? ' open' : '') + '><summary>Fora da lista (' + fora.length + ')</summary>' + tab(fora) + '</details>' : '') + '</section>';
  }
  function buscar(v) { busca = v; App.renderSuave(); }

  const LARGA = 'modal-cad';
  const opc = (v, t, sel) => '<option value="' + E(v) + '"' + (sel ? ' selected' : '') + '>' + E(t) + '</option>';
  const SENHA = '<input name="pin4" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 números" oninput="this.value=this.value.replace(/\\D/g,\'\')">';
  async function fazenda(id) {
    const f = id ? App.fazenda(id) : { nome: '', polo: '', whatsapp: '', contato: '', destinoPadrao: '', arrendatarios: [] };
    if (!f) return;
    const polos = [...new Set(DADOS.fazendas.map(x => x.polo))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    let criada = id || '';   // se a fazenda foi criada e só a senha falhou, tentar de novo não cria outra
    const ok = await Esc.janela(id ? 'Editar ' + E(f.nome) : 'Nova fazenda',
      '<label>Nome da fazenda<input name="nome" maxlength="60" value="' + E(f.nome) + '"></label>' +
      '<div class="cad-2"><label>Polo<input name="polo" list="cad-polos" maxlength="40" value="' + E(f.polo) + '"><datalist id="cad-polos">' + polos.map(p => '<option value="' + E(p) + '">').join('') + '</datalist></label>' +
      '<label>Indústria que já vem marcada<select name="dest">' + opc('', 'Nenhuma', !f.destinoPadrao) + Object.keys(Regras.DESTINOS).map(d => opc(d, Regras.DESTINOS[d].nome, f.destinoPadrao === d)).join('') + '</select></label></div>' +
      '<label>Arrendatários (um por linha)<textarea name="arr" rows="6">' + E((f.arrendatarios || []).join('\n')) + '</textarea></label>' +
      '<div class="cad-2"><label>Quem recebe os documentos<input name="contato" maxlength="60" value="' + E(f.contato || '') + '"></label>' +
      '<label>WhatsApp (com DDD)<input name="fone" inputmode="tel" maxlength="20" placeholder="(91) 90000-0000" value="' + E(Cadastro.foneTela(f.whatsapp)) + '"></label></div>' +
      (id ? '' : '<label>Senha da fazenda' + SENHA + '</label>'),
      'SALVAR', async form => {
        const v = n => form.elements[n].value.trim(), arr = Cadastro.nomes(v('arr')), fone = Cadastro.fone(v('fone'));
        if (v('nome').length < 2) return 'Informe o nome da fazenda.';
        if (!v('polo')) return 'Informe o polo.';
        if (!arr.length) return 'Informe ao menos um arrendatário.';
        if (fone === null) return 'Confira o WhatsApp: DDD + 9 números, ou deixe em branco.';
        if (!id && !/^\d{4}$/.test(v('pin4'))) return 'A senha precisa ter 4 números.';
        criada = await Nuvem.cad('cad_salvar_fazenda', { p_id: criada, p_dados: { nome: v('nome'), polo: v('polo'), contato: v('contato'), whatsapp: fone, destinoPadrao: v('dest'), arrendatarios: arr } });
        if (!id) {
          try { await Nuvem.cad('cad_senha_fazenda', { p_id: criada, p_pin: v('pin4') }); }
          catch (e) { return 'A fazenda foi criada, mas a senha não foi gravada (' + App.msgErro(e) + '). Toque em SALVAR de novo.'; }
        }
      }, LARGA);
    if (ok) App.toast(id ? '✔ Cadastro salvo.' : '✔ Fazenda criada. Ela já pode entrar com a senha.', 'ok');
    if (ok || (!id && criada)) recarregar();
  }
  async function senha(id) {
    const f = App.fazenda(id); if (!f) return;
    const ok = await Esc.janela('Senha da fazenda ' + E(f.nome),
      '<p class="e-dica">A senha atual deixa de valer e os celulares desta fazenda vão pedir a nova em até 1 hora. Depois de salva, ninguém consegue ver a senha: anote e passe para a fazenda.</p><label>Nova senha' + SENHA + '</label>',
      'TROCAR SENHA', async form => {
        const p = form.elements.pin4.value;
        if (!/^\d{4}$/.test(p)) return 'A senha precisa ter 4 números.';
        await Nuvem.cad('cad_senha_fazenda', { p_id: id, p_pin: p });
      });
    if (ok) { App.toast('✔ Senha da fazenda ' + f.nome + ' trocada.', 'ok'); recarregar(); }
  }
  // Ação com confirmação; mostra o motivo se o servidor recusar.
  async function agir(pergunta, sim, rpc, dados, feito) {
    if (pergunta && !await App.confirmar(pergunta, sim, 'NÃO')) return;
    try { await Nuvem.cad(rpc, dados); App.toast('✔ ' + feito, 'ok'); }
    catch (e) { App.toast('Não deu: ' + App.msgErro(e), 'erro'); }
    recarregar();
  }
  function ativarFazenda(id, ativa) {
    const f = App.fazenda(id); if (!f) return;
    const n = Store.pedidos().filter(p => p.fazendaId === id && p.status !== 'enviado' && p.status !== 'cancelado').length;
    return agir(ativa ? 'Recolocar ' + f.nome + ' na lista? Ela volta a entrar com a mesma senha.'
      : 'Tirar ' + f.nome + ' da lista?\n\nEla some da tela de entrada e perde o acesso ao app. Os pedidos dela continuam no painel e no Excel.' + (n ? '\n\n⚠ Há ' + n + (n > 1 ? ' pedidos' : ' pedido') + ' em aberto desta fazenda.' : ''),
      ativa ? 'SIM, RECOLOCAR' : 'SIM, TIRAR', 'cad_ativar_fazenda', { p_id: id, p_ativa: ativa }, f.nome + (ativa ? ' voltou para a lista.' : ' saiu da lista.'));
  }

  // ---------- TRANSPORTADORAS
  function blocoTransportadoras(g) {
    const l = Cadastro.doServidor() ? Cadastro.transportadores() : DADOS.transportadores.map(nome => ({ nome, ativo: true }));
    return '<section class="cad-box"><div class="cad-tit"><h3>Transportadoras <span>' + l.filter(t => t.ativo).length + '</span></h3>' + (g ? '<button class="btn-e btn-e-verde" onclick="Cad.transportadora()">＋ Transportadora</button>' : '') + '</div>' +
      l.slice().sort((a, b) => b.ativo - a.ativo).map(t => '<div class="cad-item' + (t.ativo ? '' : ' cad-fora') + '"><b>' + E(t.nome) + '</b>' + (t.ativo ? '' : '<span class="cad-tag">fora da lista</span>') +
        (g ? '<span class="cad-bts">' + (t.ativo ? '<button class="link" onclick="Cad.transportadora(' + t.id + ')">Editar</button><button class="link cad-verm" onclick="Cad.ativarTransportadora(' + t.id + ',false)">Tirar</button>'
          : '<button class="link" onclick="Cad.ativarTransportadora(' + t.id + ',true)">Recolocar</button>') + '</span>' : '') + '</div>').join('') + '</section>';
  }
  const achaTransp = id => Cadastro.transportadores().find(t => t.id === id);
  async function transportadora(id) {
    const t = id ? achaTransp(id) : { nome: '' }; if (!t) return;
    const ok = await Esc.janela(id ? 'Editar transportadora' : 'Nova transportadora',
      '<label>Nome<input name="nome" maxlength="60" value="' + E(t.nome) + '"></label>' + (id ? '<p class="e-dica">Os pedidos já atendidos continuam com o nome antigo.</p>' : ''),
      'SALVAR', async form => {
        const nome = form.elements.nome.value.trim();
        if (nome.length < 2) return 'Informe o nome da transportadora.';
        await Nuvem.cad('cad_salvar_transportador', { p_id: id || null, p_nome: nome });
      });
    if (ok) { App.toast('✔ Transportadora salva.', 'ok'); recarregar(); }
  }
  function ativarTransportadora(id, ativo) {
    const t = achaTransp(id); if (!t) return;
    return agir(ativo ? '' : 'Tirar ' + t.nome + ' da lista? Os pedidos que já usam essa transportadora não mudam.', 'SIM, TIRAR', 'cad_ativar_transportador', { p_id: id, p_ativo: ativo }, t.nome + (ativo ? ' voltou para a lista.' : ' saiu da lista.'));
  }

  // ---------- EQUIPE
  function blocoEquipe(g) {
    const corpo = !equipe ? '<div class="col-vazia">' + (erroEquipe ? E(erroEquipe) + ' <button class="link" onclick="Cad.recarregar()">Tentar de novo</button>' : 'Carregando…') + '</div>'
      : equipe.map((p, i) => '<div class="cad-item' + (p.ativo ? '' : ' cad-fora') + '"><div><b>' + E(p.nome) + '</b>' +
        '<span class="cad-tag cad-cargo">' + E((Cadastro.CARGOS[p.cargo] || { nome: "sem cargo" }).nome) + '</span>' +
        (p.avisos ? '<span class="cad-tag' + (p.aparelhos ? "" : " cad-alerta") + '" title="' + (p.aparelhos ? "Recebe notificação em " + p.aparelhos + (p.aparelhos > 1 ? " aparelhos" : " aparelho") : "Marcado para receber, mas ainda não tocou em Avisar neste celular") + '">🔔 ' + (p.aparelhos ? "recebe avisos" : "falta ligar no celular") + '</span>' : "") +
        '<span class="cad-tag' + (p.ativo && !p.entrou ? ' cad-alerta' : '') + '">' + (!p.ativo ? 'sem acesso' : p.entrou ? 'senha criada' : 'ainda não entrou') + '</span><small>' + E(p.email) + '</small></div>' +
        (g ? '<span class="cad-bts">' + (p.ativo
          ? '<button class="link" onclick="Cad.pessoa(' + i + ')">Editar</button>' + (p.cargo === 'head' ? '' : (p.entrou ? '<button class="link" onclick="Cad.novaSenha(' + i + ')">Nova senha</button>' : '') + '<button class="link cad-verm" onclick="Cad.ativarPessoa(' + i + ',false)">Desativar</button>')
          : '<button class="link" onclick="Cad.ativarPessoa(' + i + ',true)">Reativar</button>') + '</span>' : '') + '</div>').join('');
    return '<section class="cad-box"><div class="cad-tit"><h3>Equipe do escritório' + (equipe ? ' <span>' + equipe.filter(p => p.ativo).length + '</span>' : '') + '</h3>' + (g && equipe ? '<button class="btn-e btn-e-verde" onclick="Cad.pessoa()">＋ Pessoa</button>' : '') + '</div>' + corpo + '</section>';
  }
  async function pessoa(i) {
    const nova = i == null, p = nova ? { nome: '', email: '', cargo: "analista", avisos: false } : equipe && equipe[i]; if (!p) return;
    const ok = await Esc.janela(nova ? 'Nova pessoa no escritório' : 'Editar ' + E(p.nome),
      '<label>Nome<input name="nome" maxlength="60" value="' + E(p.nome) + '"></label>' +
      '<label>E-mail da empresa<input name="email" type="email" value="' + E(p.email) + '"' + (nova ? '' : ' disabled') + '></label>' +
      '<label>Cargo<select name="cargo" onchange="Cad.dicaCargo(this)"' + (p.eu ? " disabled" : "") + '>' + Object.keys(Cadastro.CARGOS).map(c => opc(c, Cadastro.CARGOS[c].nome, p.cargo === c)).join("") + '</select></label>' +
      '<p class="e-dica" id="cad-dica-cargo">' + E(p.eu ? "Você não pode tirar o seu próprio cargo de Head." : (Cadastro.CARGOS[p.cargo] || { pode: "" }).pode) + '</p>' +
      '<label class="cad-check"><input type="checkbox" name="avisos"' + (p.avisos ? " checked" : "") + '> 🔔 Recebe notificação quando uma fazenda lança solicitação nova</label>' +
      '<p class="e-dica">Depois de marcar, a pessoa abre o app no celular dela e toca em "🔔 Avisar neste celular".</p>' +
      (nova ? '<p class="e-dica">A pessoa abre o app, toca em "Sou do escritório" e depois em "Primeiro acesso" para criar a própria senha.</p>' : ''),
      'SALVAR', async form => {
        const nome = form.elements.nome.value.trim(), email = nova ? form.elements.email.value.trim().toLowerCase() : p.email;
        if (nome.length < 2) return 'Informe o nome da pessoa.';
        if (!/^\S+@\S+\.\S+$/.test(email)) return 'Confira o e-mail.';
        await Nuvem.cad('cad_salvar_pessoa', { p_email: email, p_nome: nome, p_cargo: form.elements.cargo.value, p_avisos: form.elements.avisos.checked, p_nova: nova });
      });
    if (ok) { App.toast('✔ Pessoa salva.', 'ok'); recarregar(); }
  }
  function dicaCargo(sel) { document.getElementById("cad-dica-cargo").textContent = Cadastro.CARGOS[sel.value].pode; }
  function ativarPessoa(i, ativa) {
    const p = equipe && equipe[i]; if (!p) return;
    return agir(ativa ? 'Devolver o acesso de ' + p.nome + '?' : 'Desativar o acesso de ' + p.nome + '? A pessoa deixa de ver os pedidos na hora. O que ela já fez continua registrado.',
      ativa ? 'SIM, REATIVAR' : 'SIM, DESATIVAR', 'cad_ativar_pessoa', { p_email: p.email, p_ativa: ativa }, p.nome + (ativa ? ' voltou a ter acesso.' : ' está sem acesso.'));
  }
  function novaSenha(i) {
    const p = equipe && equipe[i]; if (!p) return;
    return agir(p.nome + ' esqueceu a senha? A senha atual é apagada e a pessoa cria outra em "Primeiro acesso".', 'SIM, APAGAR A SENHA', 'cad_refazer_senha', { p_email: p.email }, 'Pronto: ' + p.nome + ' já pode criar outra senha em "Primeiro acesso".');
  }

  window.Cad = { abrir, recarregar, buscar, fazenda, senha, ativarFazenda, transportadora, ativarTransportadora, pessoa, dicaCargo, ativarPessoa, novaSenha };
})();
