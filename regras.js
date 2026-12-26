// Regras de negócio puras — Entrega de CFF BBF
(function () {
  const TON_POR_CAIXA = { acara: 14, concordia: 15 };
  const MAX_CAIXAS = 3; // decisão do gestor, 01/12/2026
  const DESTINOS = {
    // curto = como aparece na ordem de coleta (coluna Transportadora)
    acara: { nome: 'Tauá Acará', arquivo: 'Taua Acara', excel: 'Tauá - ACARÁ', curto: 'Acará' },
    concordia: { nome: 'Tauá Concórdia', arquivo: 'Taua Concordia', excel: 'Tauá - Concórdia', curto: 'Concórdia' }
  };
  const LOCAL_COLETA = 'Pátio industrial Moju'; // local antigo. Gestor, 26/12/2026: toda ordem de coleta sai com o nome da fazenda ("Faz. Nippak"), nunca com o pátio
  // Atendimento direto (gestor, 24/12/2026): cada caixa tem a sua fazenda (caixa.fazendaId) e o seu local de recolha
  // (caixa.local). Já vem preenchido com "Faz. Nome" (gestor: "Faz. Amanda", "Faz. Kakuri", "Faz. Muniz Bucaia"). Se apagarem, o app pede.
  function localPadrao(fazendaId, fazendas) {
    const nome = ((fazendas || []).find(f => f.id === fazendaId) || {}).nome || fazendaId || '';
    const t = String(nome).replace(/\//g, ' ').trim().split(/\s+/).map((w, i) => {
      const m = w.toLocaleLowerCase('pt-BR');
      return i && /^(d[aeo]s?|e)$/.test(m) ? m : m.charAt(0).toLocaleUpperCase('pt-BR') + m.slice(1);
    }).join(' ');
    return t ? 'Faz. ' + t : '';
  }
  const fazendaDaCaixa = (p, cx) => (cx && cx.fazendaId) || (p && p.fazendaId) || '';
  // Fazendas do caminhão, sem repetir, na ordem das caixas. Pedido comum = só a fazenda do pedido.
  function fazendasDo(p) {
    const l = ((p && p.caixasLista) || []).map(c => fazendaDaCaixa(p, c)).filter(Boolean);
    return l.length ? [...new Set(l)] : [p && p.fazendaId].filter(Boolean);
  }
  const nomeFazendas = (p, fazendas) => fazendasDo(p).map(id => ((fazendas || []).find(f => f.id === id) || {}).nome || id).join(' + ');
  function localDaCaixa(p, cx, fazendas) {
    // Só o atendimento direto aponta outro local; o pátio antigo que tenha ficado gravado vira o nome da fazenda.
    if (p.atendimentoDireto && cx && cx.local !== undefined && cx.local !== LOCAL_COLETA) return String(cx.local || '').trim();   // vazio = alguém apagou: precisa apontar
    return localPadrao(fazendaDaCaixa(p, cx), fazendas);
  }
  // Posições (0, 1, 2) das caixas ainda sem local de recolha.
  const caixasSemLocal = p => ((p && p.caixasLista) || []).map((c, i) => localDaCaixa(p, c) ? -1 : i).filter(i => i >= 0);
  const STATUS = {
    aguardando: 'Aguardando', documentos: 'Faltam documentos', pronto: 'Pronto para enviar',
    enviado: 'Enviado', cancelado: 'Cancelado'
  };

  function calcToneladas(destino, caixas) {
    return (TON_POR_CAIXA[destino] || 0) * (Number(caixas) || 0);
  }

  // Edição de pedido ainda não atendido (gestor, 10/12/2026): o que mudou, em frases para o histórico.
  function mudancasPedido(a, b) {
    const m = [], dest = d => DESTINOS[d] ? DESTINOS[d].nome : (d || '(nenhum)');
    if ((a.destino || '') !== (b.destino || '')) m.push('destino de ' + dest(a.destino) + ' para ' + dest(b.destino));
    if ((a.data || '') !== (b.data || '')) m.push('dia de ' + dataBR(a.data) + ' para ' + dataBR(b.data));
    const ca = a.caixasLista || [], cb = b.caixasLista || [];
    const desc = c => (String(c.numero || '').trim() ? 'nº ' + String(c.numero).trim() : 'sem nº') + (c.arrendatario ? ' (' + c.arrendatario + ')' : '');
    for (let i = 0; i < Math.max(ca.length, cb.length); i++) {
      const x = ca[i], y = cb[i];
      if (!x) m.push('incluiu a caixa ' + (i + 1) + ': ' + desc(y));
      else if (!y) m.push('excluiu a caixa ' + (i + 1) + ': ' + desc(x));
      else if (desc(x) !== desc(y)) m.push('caixa ' + (i + 1) + ' de ' + desc(x) + ' para ' + desc(y));
    }
    if (Number(a.toneladas) !== Number(b.toneladas)) m.push('toneladas de ' + a.toneladas + ' para ' + b.toneladas);
    const pa = normalizaPlaca(a.placa), pb = normalizaPlaca(b.placa);
    if (pa !== pb) m.push('placa de ' + (pa || '(vazia)') + ' para ' + (pb || '(vazia)'));
    return m;
  }
  // Ao mudar a quantidade de caixas: se as toneladas estavam no padrão, seguem o padrão; se alguém ajustou, ficam.
  function tonAposCaixas(destino, tonAtual, nAntes, nDepois) {
    return Number(tonAtual) === calcToneladas(destino, nAntes) ? calcToneladas(destino, nDepois) : Number(tonAtual);
  }

  function normalizaPlaca(s) {
    const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!c) return '';
    if (c.length === 7) return c.slice(0, 3) + '-' + c.slice(3);
    return c;
  }

  function semAcento(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function limpaNome(s) {
    return semAcento(s).replace(/[\/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function nomeArquivo({ placa, fazenda, destino, nfs, toneladas }) {
    const pl = normalizaPlaca(placa) || 'SEM PLACA';
    const nf = (nfs || []).map(limpaNome).filter(Boolean);
    const dest = DESTINOS[destino] ? DESTINOS[destino].arquivo : limpaNome(destino);
    return [pl, limpaNome(fazenda), dest, ('NF ' + nf.join(', ')).trim(), (Number(toneladas) || 0) + 't'].join(' - ') + '.pdf';
  }

  function placaValida(s) {
    return /^[A-Z]{3}-[0-9][A-Z0-9][0-9]{2}$/.test(normalizaPlaca(s));
  }

  function podeCancelar(pedido, perfil) {
    const s = pedido && pedido.status;
    if (perfil === 'fazenda') return s === 'aguardando';
    return s === 'aguardando' || s === 'documentos' || s === 'pronto';
  }

  // Nº da caixa não é obrigatório; sem número, sai como TBD no Excel e na ordem de coleta (decisão do gestor, 02/12).
  const numeroCaixa = cx => String((cx && cx.numero) || '').trim() || 'TBD';
  function podeEnviar(p) {
    const falta = [];
    if (!p.nfs || !p.nfs.length) falta.push('NF');
    if (!p.gtvs || !p.gtvs.length) falta.push('GTV');
    const semNumero = l => (l || []).some(d => d && typeof d === 'object' && !String(d.numero || '').trim());
    if (semNumero(p.nfs)) falta.push('nº da NF');
    if (semNumero(p.gtvs)) falta.push('nº da GTV');
    // Indústria de cada documento (decisão do gestor, 06/12/2026): GTV é lida do PDF; NF o funcionário marca.
    (p.nfs || []).forEach(d => { if (d && typeof d === 'object' && !d.destino) falta.push('indústria da NF ' + (d.numero || '')); });
    (p.gtvs || []).forEach(d => { if (d && typeof d === 'object' && !d.destino) falta.push('indústria da GTV ' + (d.numero || '')); });
    if (!placaValida(p.placa)) falta.push('placa');
    (p.caixasLista || []).forEach((c, i) => { if (c && !c.arrendatario) falta.push('de quem é a caixa ' + (i + 1)); });   // caixa incluída pelo escritório
    if (!String(p.transportador || '').trim()) falta.push('transportadora');   // decisão do gestor, 02/12
    return { ok: falta.length === 0, falta };
  }

  function pedidoDuplicado(novo, existentes) {
    return (existentes || []).some(e => e.status !== 'cancelado' && (novo.id == null || e.id !== novo.id) &&
      fazendasDo(e).sort().join() === fazendasDo(novo).sort().join() && e.destino === novo.destino &&
      e.data === novo.data && Number(e.caixas) === Number(novo.caixas));
  }

  function confereTon(pedidoTon, nfTon) {
    return Math.abs(Number(pedidoTon) - Number(nfTon)) < 0.001 ? 'ok' : 'diverge';
  }

  function lerNomeNF(nome) {
    const r = {};
    const s = String(nome || '');
    const n = s.match(/NF[\s\-_]*0*(\d{3,9})/i);
    if (n) r.numero = n[1];
    const t = s.match(/(\d+(?:[.,]\d+)?)\s*(?:ton|t)\b/i);
    if (t && n) r.toneladas = Number(t[1].replace(',', '.'));
    return r;
  }

  function lerNomeGTV(nome) {
    const m = String(nome || '').match(/GTV[\s\-_]*(\d{6,10})[\s\-_]*([A-Z])?/i);
    if (!m) return {};
    return { numero: m[1] + (m[2] ? '-' + m[2].toUpperCase() : '') };
  }

  function ehPdf(nome, mime) {
    if (mime === 'application/pdf') return true;
    if (mime && mime !== 'application/octet-stream' && mime !== '') return false;
    return /\.pdf$/i.test(String(nome || ''));
  }

  function statusCalculado(p) {
    if (p.status === 'enviado' || p.status === 'cancelado') return p.status;
    if (podeEnviar(p).ok && p.emAtendimento) return 'pronto';
    return p.emAtendimento ? 'documentos' : 'aguardando';
  }

  // E-mail da documentação (pedido do gestor, 16/12/2026): o endereço é digitado a cada envio; abre no Outlook.
  // Assunto "Atendimento da solicitação de GTV e nota fiscal nº <id> - Caminhão placa <arquivo>" (o arquivo começa pela placa; 16/12); saudação pela hora de quem envia.
  function saudacao(hora) { return hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'; }
  function emailDocumentacao(p, nomeArquivo, hora, comColeta) {
    const doc = String(nomeArquivo || '').replace(/\.pdf$/i, '');
    const dia = dataBR(p.criadoEm || p.data);
    return {
      assunto: 'Atendimento da solicitação de GTV e nota fiscal nº ' + p.id + ' - Caminhão placa ' + doc,
      corpo: saudacao(hora) + ',\n\nSegue em anexo o envio da documentação ' + doc + (comColeta ? ' (com a ordem de coleta)' : '') +
        ', referente à solicitação nº ' + p.id + (dia ? ', enviada dia ' + dia : '') + '.\n'
    };
  }
  function emailValido(s) { return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(s || '').trim()); }
  // Mensagem pronta (.eml) com os anexos dentro (16/12/2026): o link mailto não leva anexo, então o app baixa um
  // arquivo .eml com "X-Unsent: 1" — o Outlook abre como e-mail NOVO, com Para, assunto, texto e o PDF já anexado.
  function b64Texto(s) { return btoa(unescape(encodeURIComponent(String(s)))); }
  function quebrar76(b64) { return String(b64).replace(/(.{76})(?=.)/g, '$1\r\n'); }
  function cabUtf8(s) {   // cabeçalho com acento: partes de até 30 letras (cada parte codificada fica abaixo de 75 caracteres)
    if (/^[\x20-\x7e]*$/.test(s)) return s;
    const partes = Array.from(String(s)).reduce((a, c, i) => { if (i % 30 === 0) a.push(''); a[a.length - 1] += c; return a; }, []);
    return partes.map(p => '=?UTF-8?B?' + b64Texto(p) + '?=').join('\r\n ');
  }
  function montarEml(o) {
    const fronteira = '----=_BBF_' + (o.fronteira || Date.now().toString(36));
    const linhas = [
      'X-Unsent: 1',
      o.para ? 'To: ' + o.para : null,
      'Subject: ' + cabUtf8(o.assunto),
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="' + fronteira + '"',
      '',
      '--' + fronteira,
      'Content-Type: text/plain; charset="utf-8"',
      'Content-Transfer-Encoding: base64',
      '',
      quebrar76(b64Texto(String(o.corpo).replace(/\r?\n/g, '\r\n')))
    ].filter(x => x !== null);
    (o.anexos || []).forEach(a => {
      const nome = cabUtf8(a.nome).replace(/"/g, '');
      linhas.push('--' + fronteira,
        'Content-Type: ' + (a.tipo || 'application/octet-stream') + '; name="' + nome + '"',
        'Content-Transfer-Encoding: base64',
        'Content-Disposition: attachment; filename="' + nome + '"',
        '', quebrar76(a.base64));
    });
    linhas.push('--' + fronteira + '--', '');
    return linhas.join('\r\n');
  }
  function dataBR(iso) {
    if (!iso) return '';
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  // Qual NF vai em cada caixa (decisão do gestor, 02/12/2026), na ordem em que as NFs foram anexadas:
  // - caixa 1 = NF 1, caixa 2 = NF 2 ...;
  // - menos NFs que caixas: a última NF cobre as caixas que sobram, com o peso dela dividido entre elas
  //   (1 NF e 3 caixas = mesma NF nas 3, peso ÷ 3 — regra de 01/12);
  // - mais NFs que caixas: as NFs que sobram vão juntas na última caixa, pesos somados.
  // Retorna [{ numero: '71781' | '2, 3' | '', pesoKg: 15000 | '' }] — um item por caixa.
  function nfsPorCaixa(nfs, nCaixas) {
    const l = (nfs || []).filter(n => n && (n.numero || n.toneladas));
    const out = [];
    if (!nCaixas) return out;
    if (!l.length) { for (let i = 0; i < nCaixas; i++) out.push({ numero: '', pesoKg: '' }); return out; }
    const grupo = (arr, divisor) => {
      const ton = arr.reduce((s, n) => s + (Number(n.toneladas) || 0), 0);
      const temPeso = arr.length && arr.every(n => Number(n.toneladas) > 0);
      return { numero: arr.map(n => n.numero).filter(Boolean).join(', '), pesoKg: temPeso ? Math.round(ton * 1000 / divisor) : '' };
    };
    for (let i = 0; i < nCaixas; i++) {
      if (l.length <= nCaixas) {
        if (i < l.length - 1) out.push(grupo([l[i]], 1));
        else out.push(grupo([l[l.length - 1]], nCaixas - l.length + 1));
      } else {
        out.push(i < nCaixas - 1 ? grupo([l[i]], 1) : grupo(l.slice(nCaixas - 1), 1));
      }
    }
    return out;
  }

  function linhasExcel(pedidos, fazendas) {
    const linhas = [];
    (pedidos || []).forEach(p => {
      if (p.status === 'cancelado') return;
      const d = DESTINOS[p.destino] || { excel: p.destino || '' };
      const lista = p.caixasLista || [];
      const porCaixa = nfsPorCaixa(p.nfs, lista.length);
      lista.forEach((cx, i) => {
        const nfCx = porCaixa[i];
        const f = (fazendas || []).find(x => x.id === fazendaDaCaixa(p, cx)) || {};   // fazenda da caixa
        {
          linhas.push({
            'Data Solic. Campo': dataBR(p.criadoEm),
            'Polo': f.polo || '',
            'Arrendatário': cx.arrendatario || '',
            'Fazenda': f.nome || '',
            'Caixa': numeroCaixa(cx),
            'Data Cx Cheia': dataBR(p.data),
            'Destino': d.excel,
            'Transportador': p.transportador || '',
            'Placa': normalizaPlaca(p.placa),
            'Nº NF': nfCx.numero,
            'Peso NF (kg)': nfCx.pesoKg,
            'Data Envio': dataBR(p.enviadoEm),
            'GTV': (p.gtvs || []).map(x => x.numero).filter(Boolean).join(', '),
            'Status': STATUS[p.status] || p.status || ''
          });
        }
      });
    });
    return linhas;
  }

  // Ordem de coleta (imagem enviada junto com NF + GTV): uma linha por caixa.
  // dataEnvioISO: usada enquanto o pedido ainda não foi enviado (momento do envio).
  function linhasOrdemColeta(p, fazenda, dataEnvioISO, fazendas) {
    const nomeFaz = cx => (cx.fazendaId && ((fazendas || []).find(f => f.id === cx.fazendaId) || {}).nome) || (fazenda && fazenda.nome) || '';
    const fazs = (fazendas || []).concat(fazenda ? [{ id: p.fazendaId, nome: fazenda.nome }] : []);   // fazenda fora da lista ainda sai com o nome
    const d = DESTINOS[p.destino] || {};
    const curto = d.curto || d.nome || p.destino || '';
    const placa = normalizaPlaca(p.placa).replace('-', ' ');
    const transportadora = [curto, p.transportador, placa].filter(Boolean).join(' - ');
    const milhar = n => /^\d{4,}$/.test(String(n)) ? Number(n).toLocaleString('pt-BR') : String(n || '');
    const porCaixa = nfsPorCaixa(p.nfs, (p.caixasLista || []).length);   // igual ao Excel: uma NF por caixa
    const nfDaCaixa = i => String((porCaixa[i] || {}).numero || '').split(', ').map(milhar).filter(Boolean).join(', ');
    const gtv = (p.gtvs || []).map(x => x.numero ? 'GTV-' + String(x.numero).replace(/[^0-9A-Za-z]/g, '') : '').filter(Boolean).join(', ');
    const dataEnvio = dataBR(p.enviadoEm || dataEnvioISO);
    return (p.caixasLista || []).map((cx, i) => ({
      local: localDaCaixa(p, cx, fazs), arrendatario: cx.arrendatario || '', fazenda: nomeFaz(cx), caixa: numeroCaixa(cx),
      dataCx: dataBR(p.data), transportadora, nf: nfDaCaixa(i), dataEnvio, gtv
    }));
  }
  function nomeOrdemColeta(p, fazenda) {
    const nfs = (p.nfs || []).map(n => limpaNome(n.numero)).filter(Boolean);
    return ['Ordem de coleta', normalizaPlaca(p.placa) || 'SEM PLACA', limpaNome((fazenda && fazenda.nome) || '')].filter(Boolean).join(' - ') +
      (nfs.length ? ' - NF ' + nfs.join(' e ') : '') + '.png';
  }

  // NF já usada (decisão do gestor, 03/12/2026): o mesmo número não pode estar em dois pedidos.
  // Compara só os dígitos, sem zeros à esquerda ("071.585" = "71585"). Pedido cancelado libera a NF.
  // pedidoId/idx: a linha que está sendo editada (não conta contra ela mesma). Retorna o pedido onde já está, ou null.
  // GTV já usada (decisão do gestor, 06/12/2026): mesma regra. Compara letras e números ("GTV-015183753-d" = "15183753D").
  // Documento trocado numa alteração de pedido já enviado (GTV vencida, NF de outra indústria) continua "usado".
  const chaveNF = n => String(n == null ? '' : n).replace(/\D/g, '').replace(/^0+/, '');
  const chaveGTV = n => String(n == null ? '' : n).toUpperCase().replace(/^\s*GTV/, '').replace(/[^0-9A-Z]/g, '').replace(/^0+/, '');
  function docUsadoEm(tipo, numero, pedidos, pedidoId, idx) {
    const chave = tipo === 'NF' ? chaveNF : chaveGTV;
    const k = chave(numero);
    if (!k) return null;
    for (const p of pedidos || []) {
      if (!p || p.status === 'cancelado') continue;
      const atuais = tipo === 'NF' ? p.nfs : p.gtvs;
      const achou = (atuais || []).some((n, i) => !(p.id === pedidoId && i === idx) && chave(n && n.numero) === k) ||
        // trocado numa alteração: continua usado para os OUTROS pedidos; o próprio pedido pode voltar para ele (24/12/2026)
        (p.id !== pedidoId && (p.docsRemovidos || []).some(d => d && d.substituido && d.tipo === tipo && chave(d.numero) === k));
      if (achou) return p;
    }
    return null;
  }
  const nfUsadaEm = (numero, pedidos, pedidoId, idx) => docUsadoEm('NF', numero, pedidos, pedidoId, idx);
  const gtvUsadaEm = (numero, pedidos, pedidoId, idx) => docUsadoEm('GTV', numero, pedidos, pedidoId, idx);

  // Pedido enviado só pode ser alterado com aprovação (Gustavo ou Izael, pelo app),
  // e só pela pessoa do escritório que pediu a aprovação, até reenviar ou encerrar.
  function podeAlterar(p, usuario) {
    if (!p || p.status === 'cancelado') return false;
    if (p.status !== 'enviado') return true;
    return !!(p.edicaoLiberada && p.edicaoLiberada.solicitante === usuario && !ehCancelamento(p.edicaoLiberada));
  }
  // Cancelar pedido já atendido (16/12/2026): pede-se pelo mesmo caminho da alteração, com este motivo.
  // Aprovado pelo Gustavo ou pelo Izael, só quem pediu cancela; a liberação não abre edição.
  // Cancelado, o pedido sai do Excel e a NF/GTV volta a ficar livre (nfUsadaEm/linhasExcel ignoram cancelado).
  const MOTIVO_CANCELAR = 'Cancelar o pedido (já atendido)';
  const ehCancelamento = lib => !!lib && String(lib.motivo || '').indexOf(MOTIVO_CANCELAR) === 0;
  const liberadoParaCancelar = (p, usuario) => !!(p && p.status === 'enviado' && p.edicaoLiberada && p.edicaoLiberada.solicitante === usuario && ehCancelamento(p.edicaoLiberada));

  // Pedido de alteração aguardando o Gustavo ou o Izael (aprovação pelo app, 06/12/2026).
  const solicitacaoPendente = p => !!(p && p.status === 'enviado' && p.solicitacaoAlteracao && p.solicitacaoAlteracao.status === 'pendente');
  const aguardandoAprovacao = pedidos => (pedidos || []).filter(solicitacaoPendente)
    .sort((a, b) => String(a.solicitacaoAlteracao.em || '').localeCompare(String(b.solicitacaoAlteracao.em || '')));

  // Lê o texto da GTV da ADEPARÁ (extraído do PDF). O PDF traz espaços no meio das palavras ("P AR Á"),
  // então tudo é comparado sem espaços e sem acento. Retorna só o que conseguiu achar.
  const CNPJ_DESTINO = { '04719951000508': 'acara', '04719951000257': 'concordia' };
  function interpretarGTV(texto) {
    const t = String(texto || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, '');
    const r = {};
    const n = t.match(/VEGETAL-N[^:0-9]{0,3}:?0*([0-9]{6,10})([A-Z])?/);
    if (n) r.numero = n[1] + (n[2] ? '-' + n[2] : '');
    const i = t.indexOf('CACAODODESTINO');   // "Identificação" vem com a ligadura "fi" duplicada em alguns PDFs
    if (i >= 0) {
      const seg = t.slice(i, i + 600);
      const m = seg.match(/MUNICIPIO:(.*?)UF:/);
      if (m) r.municipio = m[1];
      const c = seg.match(/CNPJ:([0-9]{14})/);
      const porMun = m ? (/CONCORDIA/.test(m[1]) ? 'concordia' : /ACARA/.test(m[1]) ? 'acara' : null) : null;
      const porCnpj = c ? CNPJ_DESTINO[c[1]] || null : null;
      if (porMun && porCnpj && porMun !== porCnpj) r.destino = null;   // não bate: o funcionário marca
      else r.destino = porMun || porCnpj || null;
    }
    const pl = t.match(/CACAODOVEICULO:([A-Z]{3}[0-9][A-Z0-9][0-9]{2})/);
    if (pl) r.placa = normalizaPlaca(pl[1]);
    const v = t.match(/VALIDOATE:(\d{2})\/(\d{2})\/(\d{4})/);
    if (v) r.validoAte = v[3] + '-' + v[2] + '-' + v[1];
    return r;
  }

  // O que não bate entre os documentos e a solicitação (indústria, placa, GTV vencida). Lista de frases.
  function divergenciasDocs(p, hojeISO) {
    const nome = d => DESTINOS[d] ? DESTINOS[d].nome : d;
    const out = [];
    (p.nfs || []).forEach(d => {
      if (d && d.destino && p.destino && d.destino !== p.destino)
        out.push('A NF ' + (d.numero || '') + ' vai para ' + nome(d.destino) + ', mas a solicitação é para ' + nome(p.destino) + '.');
    });
    (p.gtvs || []).forEach(d => {
      if (!d) return;
      if (d.destino && p.destino && d.destino !== p.destino)
        out.push('A GTV ' + (d.numero || '') + ' vai para ' + nome(d.destino) + ', mas a solicitação é para ' + nome(p.destino) + '.');
      if (d.placaLida && normalizaPlaca(d.placaLida) !== normalizaPlaca(p.placa))
        out.push('A GTV ' + (d.numero || '') + ' é da placa ' + normalizaPlaca(d.placaLida) + ', mas a solicitação é da placa ' + (normalizaPlaca(p.placa) || '(sem placa)') + '.');
      if (d.validoAte && hojeISO && d.validoAte < hojeISO)
        out.push('A GTV ' + (d.numero || '') + ' venceu em ' + dataBR(d.validoAte) + '.');
    });
    return out;
  }

  // "VALMIR (2), CASTRO (1)" — na ordem em que aparecem
  function resumoArrendatarios(lista) {
    const c = {};
    (lista || []).forEach(x => { const a = x.arrendatario || '?'; c[a] = (c[a] || 0) + 1; });
    return Object.keys(c).map(a => a + ' (' + c[a] + ')').join(', ');
  }

  // ---- Resumo do escritório (KPIs, 08/12/2026) ----
  // Período pela data do pedido (criadoEm, hora local "AAAA-MM-DDTHH:MM:SS").
  const z2 = n => String(n).padStart(2, '0');
  const isoDia = d => d.getFullYear() + '-' + z2(d.getMonth() + 1) + '-' + z2(d.getDate());
  function periodoResumo(periodo, hoje) {
    const [a, m, d] = String(hoje).split('-').map(Number);
    if (periodo === 'hoje') return { de: hoje, ate: hoje };
    if (periodo === '7dias') return { de: isoDia(new Date(a, m - 1, d - 6)), ate: hoje };
    if (periodo === 'mesAnterior') return { de: isoDia(new Date(a, m - 2, 1)), ate: isoDia(new Date(a, m - 1, 0)) };
    return { de: isoDia(new Date(a, m - 1, 1)), ate: isoDia(new Date(a, m, 0)) };
  }
  const minutosEntre = (ini, fim) => {
    const a = new Date(ini).getTime(), b = new Date(fim).getTime();
    return isNaN(a) || isNaN(b) || b < a ? null : Math.round((b - a) / 60000);
  };
  const hist = p => Array.isArray(p.historico) ? p.historico : [];
  const media = l => l.length ? Math.round(l.reduce((s, x) => s + x, 0) / l.length) : null;
  const pct = (n, t) => t ? Math.round(n * 100 / t) : 0;
  // Quem atendeu = primeiro registro "enviou…"/"liberou…" (reenvio não conta).
  function atendente(p) {
    const h = hist(p).find(x => /^(enviou|liberou)/.test(x.acao || ''));
    return h ? h.usuario : '(sem registro)';
  }
  function resumoOperacao(pedidos, fazendas, opc) {
    opc = opc || {};
    const { de, ate } = periodoResumo(opc.periodo || 'mes', opc.hoje);
    const nomeDe = id => ((fazendas || []).find(f => f.id === id) || {}).nome || id;
    const ps = (pedidos || []).filter(p => { const dia = String(p.criadoEm || '').slice(0, 10); return dia >= de && dia <= ate && (!opc.filtro || opc.filtro(p)); });
    const atend = ps.filter(p => p.status === 'enviado');
    const canc = ps.filter(p => p.status === 'cancelado');
    const tempo = p => p.enviadoEm ? minutosEntre(p.criadoEm, p.enviadoEm) : null;
    const pessoas = {};
    atend.forEach(p => { const n = atendente(p), t = tempo(p); const x = pessoas[n] = pessoas[n] || { nome: n, n: 0, t: [] }; x.n++; if (t != null) x.t.push(t); });
    const faz = {};
    // Caminhão com caixas de mais de uma fazenda: conta em cada uma, com as toneladas divididas pelas caixas.
    ps.filter(p => p.status !== 'cancelado').forEach(p => fazendasDo(p).forEach(id => {
      const x = faz[id] = faz[id] || { id, nome: nomeDe(id), n: 0, toneladas: 0 }, cxs = p.caixasLista || [];
      const parte = cxs.length ? cxs.filter(c => fazendaDaCaixa(p, c) === id).length / cxs.length : 1;
      x.n++; if (p.status === 'enviado') x.toneladas = Math.round((x.toneladas + (Number(p.toneladas) || 0) * parte) * 100) / 100;
    }));
    const porNome = (a, b) => b.n - a.n || String(a.nome).localeCompare(String(b.nome), 'pt-BR');
    return {
      de, ate, total: ps.length, atendidas: atend.length, canceladas: canc.length,
      abertas: ps.filter(p => ['aguardando', 'documentos', 'pronto'].indexOf(p.status) >= 0).length,
      pctAtendidas: pct(atend.length, ps.length), pctCanceladas: pct(canc.length, ps.length),
      toneladas: atend.reduce((s, p) => s + (Number(p.toneladas) || 0), 0),
      tempoMedioMin: media(atend.map(tempo).filter(t => t != null)),
      porPessoa: Object.values(pessoas).sort(porNome).map(x => ({ nome: x.nome, n: x.n, tempoMedioMin: media(x.t) })),
      fazendas: Object.values(faz).sort(porNome).slice(0, 10),
      cancelados: canc.map(p => { const h = hist(p).filter(x => /^cancelou/.test(x.acao || '')).pop() || {}; return { id: p.id, fazenda: nomeFazendas(p, fazendas), por: h.usuario || '—', em: h.em || p.criadoEm }; })
        .sort((a, b) => String(b.em).localeCompare(String(a.em))).slice(0, 8)
    };
  }
  function duracaoCurta(min) {
    if (min == null) return '—';
    if (min < 60) return min + ' min';
    if (min < 1440) return Math.floor(min / 60) + 'h' + z2(min % 60);
    return Math.floor(min / 1440) + 'd ' + Math.floor((min % 1440) / 60) + 'h';
  }

  window.Regras = {
    resumoOperacao, duracaoCurta, localPadrao, fazendaDaCaixa, fazendasDo, nomeFazendas, localDaCaixa, caixasSemLocal,
    MAX_CAIXAS, LOCAL_COLETA, mudancasPedido, tonAposCaixas, nfsPorCaixa, nfUsadaEm, gtvUsadaEm, podeAlterar, MOTIVO_CANCELAR, ehCancelamento, liberadoParaCancelar, solicitacaoPendente, aguardandoAprovacao, interpretarGTV, divergenciasDocs, linhasOrdemColeta, nomeOrdemColeta, resumoArrendatarios, TON_POR_CAIXA, DESTINOS, STATUS, calcToneladas, normalizaPlaca, semAcento, nomeArquivo,
    podeCancelar, podeEnviar, pedidoDuplicado, confereTon, lerNomeNF, lerNomeGTV, ehPdf, dataBR, saudacao, emailDocumentacao, emailValido, montarEml, linhasExcel, statusCalculado, placaValida
  };
})();
