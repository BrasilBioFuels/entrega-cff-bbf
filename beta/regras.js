// Regras de negócio puras — Entrega de CFF BBF
(function () {
  const TON_POR_CAIXA = { acara: 14, concordia: 15, outro: 15 };   // outro (30% Livre): 15 t por caixa, decisão provisória 07/12
  const MAX_CAIXAS = 3; // decisão do gestor, 01/12/2026
  const DESTINOS = {
    // curto = como aparece na ordem de coleta (coluna Transportadora)
    acara: { nome: 'Tauá Acará', arquivo: 'Taua Acara', excel: 'Tauá - ACARÁ', curto: 'Acará' },
    concordia: { nome: 'Tauá Concórdia', arquivo: 'Taua Concordia', excel: 'Tauá - Concórdia', curto: 'Concórdia' }
  };
  const LOCAL_COLETA = 'Pátio industrial Moju'; // decisão do gestor, 02/12/2026: sempre o mesmo
  const STATUS = {
    aguardando: 'Aguardando', documentos: 'Faltam documentos', pronto: 'Pronto para enviar',
    enviado: 'Enviado', cancelado: 'Cancelado'
  };

  function calcToneladas(destino, caixas) {
    return (TON_POR_CAIXA[destino] || 0) * (Number(caixas) || 0);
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
  // fazenda (v2): o pacote decide se a NF é exigida (só GTV não exige). Sem fazenda: exige NF, como na v1.
  function podeEnviar(p, fazenda) {
    const falta = [];
    const exigeNF = !fazenda || !PACOTES[fazenda.pacote] || PACOTES[fazenda.pacote].nf;
    const industrias = p.destino !== 'outro';   // "Outro destino": não há indústria Tauá para conferir
    if (p.destino === 'outro' && !String(p.destinoOutro || '').trim()) falta.push('destino');
    if (exigeNF && (!p.nfs || !p.nfs.length)) falta.push('NF');
    if (!p.gtvs || !p.gtvs.length) falta.push('GTV');
    const semNumero = l => (l || []).some(d => d && typeof d === 'object' && !String(d.numero || '').trim());
    if (semNumero(p.nfs)) falta.push('nº da NF');
    if (semNumero(p.gtvs)) falta.push('nº da GTV');
    // Indústria de cada documento (decisão do gestor, 06/12/2026): GTV é lida do PDF; NF o funcionário marca.
    if (industrias) (p.nfs || []).forEach(d => { if (d && typeof d === 'object' && !d.destino) falta.push('indústria da NF ' + (d.numero || '')); });
    if (industrias) (p.gtvs || []).forEach(d => { if (d && typeof d === 'object' && !d.destino) falta.push('indústria da GTV ' + (d.numero || '')); });
    if (!placaValida(p.placa)) falta.push('placa');
    if (!String(p.transportador || '').trim()) falta.push('transportadora');   // decisão do gestor, 02/12
    return { ok: falta.length === 0, falta };
  }

  function pedidoDuplicado(novo, existentes) {
    return (existentes || []).some(e => e.status !== 'cancelado' && (novo.id == null || e.id !== novo.id) &&
      e.fazendaId === novo.fazendaId && e.destino === novo.destino &&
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

  function statusCalculado(p, fazenda) {
    if (p.status === 'enviado' || p.status === 'cancelado') return p.status;
    if (podeEnviar(p, fazenda).ok && p.emAtendimento) return 'pronto';
    return p.emAtendimento ? 'documentos' : 'aguardando';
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
      const f = (fazendas || []).find(x => x.id === p.fazendaId) || {};
      const d = p.destino === 'outro' ? { excel: 'Outro: ' + (p.destinoOutro || '') } : DESTINOS[p.destino] || { excel: p.destino || '' };
      const lista = p.caixasLista || [];
      const porCaixa = nfsPorCaixa(p.nfs, lista.length);
      lista.forEach((cx, i) => {
        const nfCx = porCaixa[i];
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
            'Status': STATUS[p.status] || p.status || '',
            'Operação': f.operacao || ''
          });
        }
      });
    });
    return linhas;
  }

  // Ordem de coleta (imagem enviada junto com NF + GTV): uma linha por caixa.
  // dataEnvioISO: usada enquanto o pedido ainda não foi enviado (momento do envio).
  function linhasOrdemColeta(p, fazenda, dataEnvioISO) {
    const d = DESTINOS[p.destino] || {};
    const curto = p.destino === 'outro' ? (String(p.destinoOutro || '').trim() || 'Outro') : (d.curto || d.nome || p.destino || '');
    const placa = normalizaPlaca(p.placa).replace('-', ' ');
    const transportadora = [curto, p.transportador, placa].filter(Boolean).join(' - ');
    const milhar = n => /^\d{4,}$/.test(String(n)) ? Number(n).toLocaleString('pt-BR') : String(n || '');
    const porCaixa = nfsPorCaixa(p.nfs, (p.caixasLista || []).length);   // igual ao Excel: uma NF por caixa
    const nfDaCaixa = i => String((porCaixa[i] || {}).numero || '').split(', ').map(milhar).filter(Boolean).join(', ');
    const gtv = (p.gtvs || []).map(x => x.numero ? 'GTV-' + String(x.numero).replace(/[^0-9A-Za-z]/g, '') : '').filter(Boolean).join(', ');
    const dataEnvio = dataBR(p.enviadoEm || dataEnvioISO);
    return (p.caixasLista || []).map((cx, i) => ({
      local: LOCAL_COLETA, arrendatario: cx.arrendatario || '', fazenda: (fazenda && fazenda.nome) || '', caixa: numeroCaixa(cx),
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
        (p.docsRemovidos || []).some(d => d && d.substituido && d.tipo === tipo && chave(d.numero) === k);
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
    return !!(p.edicaoLiberada && p.edicaoLiberada.solicitante === usuario);
  }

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
    const em = t.match(/DATA:(\d{2})\/(\d{2})\/(\d{4})VALIDOATE/);   // a GTV traz só a data de emissão (sem hora)
    if (em) r.emitidaEm = em[3] + '-' + em[2] + '-' + em[1];
    return r;
  }

  // O que não bate entre os documentos e a solicitação (indústria, placa, GTV vencida). Lista de frases.
  function divergenciasDocs(p, hojeISO) {
    const nome = d => DESTINOS[d] ? DESTINOS[d].nome : d === p.destino ? nomeDestino(p) : d;   // "outro": o nome escrito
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


  // ======================= v2 (beta, 07/12/2026) =======================
  // Pacote de documentos por fazenda (planilha "Projeto GTV´s BBF", decisão do gestor 04/12/2026).
  const PACOTES = {
    gtv: { nome: 'Só GTV', nf: false, ordem: 'nao' },
    gtv_nf_oc: { nome: 'GTV + NF + ordem de coleta', nf: true, ordem: 'sempre' },
    gtv_nf_oc_opcional: { nome: 'GTV + NF (ordem opcional)', nf: true, ordem: 'opcional' }
  };
  const pacoteDe = f => PACOTES[(f && f.pacote) || ''] || PACOTES.gtv_nf_oc_opcional;
  const ordemObrigatoria = f => pacoteDe(f).ordem === 'sempre';
  const ordemPermitida = f => pacoteDe(f).ordem !== 'nao';
  // Tela de entrada mostra todas as fazendas da beta (gestor, 07/12/2026); "só GTV" não tem PIN: entra por e-mail.
  const entraPorPin = f => !f || f.pacote !== 'gtv';
  // "Outro destino" (só nas fazendas 30% Livre): fora da lista DESTINOS para não aparecer nas demais.
  const DESTINO_OUTRO = { id: 'outro', nome: 'Outro destino', excel: 'Outro', curto: 'Outro' };
  function nomeDestino(p) {
    if (!p) return '';
    if (p.destino === 'outro') return String(p.destinoOutro || '').trim() || DESTINO_OUTRO.nome;
    return DESTINOS[p.destino] ? DESTINOS[p.destino].nome : (p.destino || '');
  }
  const dataArq = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
  const gtvArq = n => String(n == null ? '' : n).toUpperCase().replace(/^\s*GTV/, '').replace(/[^0-9A-Z]/g, '');
  // PLACA - FAZENDA - 45t - INDÚSTRIA - NF a e b (só se tiver) - GTV x - DD-MM-AAAA.pdf (planejamento v2, 3.5)
  function baseNomeV2({ placa, fazenda, toneladas, destino, destinoOutro, nfs, gtvs, emissaoISO }) {
    const nf = (nfs || []).map(n => limpaNome(n && typeof n === 'object' ? n.numero : n)).filter(Boolean);
    const gt = (gtvs || []).map(g => gtvArq(g && typeof g === 'object' ? g.numero : g)).filter(Boolean);
    const dest = destino === 'outro' ? limpaNome(destinoOutro || 'Outro destino') : (DESTINOS[destino] ? DESTINOS[destino].arquivo : limpaNome(destino));
    return [normalizaPlaca(placa) || 'SEM PLACA', limpaNome(fazenda), (Number(toneladas) || 0) + 't', dest,
      nf.length ? 'NF ' + nf.join(' e ') : '', gt.length ? 'GTV ' + gt.join(' e ') : '', dataArq(emissaoISO)].filter(Boolean).join(' - ');
  }
  const nomeArquivoV2 = a => baseNomeV2(a) + '.pdf';
  const nomeOrdemColetaV2 = a => 'Ordem de coleta - ' + baseNomeV2(a) + '.png';
  // Quando a GTV foi emitida (vai no nome do arquivo e no relatório). O PDF traz só a data:
  // emitida hoje = hora em que foi anexada; outro dia = meia-noite; sem data lida = agora.
  function emissaoGTV(emitidaEm, agoraISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(emitidaEm || ''))) return agoraISO;
    return String(agoraISO || '').slice(0, 10) === emitidaEm ? agoraISO : emitidaEm + 'T00:00:00';
  }

  // Semana do relatório: segunda a domingo; fechamento na segunda seguinte. Só a parte da data (sem fuso).
  function semanaDe(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    const seg = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5);
    const f = x => x.toISOString().slice(0, 10);
    return { inicio: f(seg), fim: f(new Date(seg.getTime() + 6 * 864e5)), fechamento: f(new Date(seg.getTime() + 7 * 864e5)) };
  }
  // Horário administrativo de emissão de GTV: seg a sex, 8h às 18h; sábado só sobreaviso (decisão do gestor, 04/12).
  function foraDoHorario(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!m) return { fora: false, sabado: false };
    const dia = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
    const min = +m[4] * 60 + +m[5];
    const util = dia >= 1 && dia <= 5 && min >= 8 * 60 && min < 18 * 60;
    return { fora: !util, sabado: dia === 6 };
  }
  const dataHoraBR = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/); return m ? m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' ' + m[4] + ':' + m[5] : '') : ''; };
  // Relatório de GTVs: uma linha por pedido não cancelado que tenha GTV. Semana pela emissão (ou envio).
  function linhasRelatorio(pedidos, fazendas) {
    const out = [];
    (pedidos || []).forEach(p => {
      if (!p || p.status === 'cancelado') return;
      const gt = (p.gtvs || []).map(g => g && g.numero).filter(Boolean);
      if (!gt.length) return;
      const f = (fazendas || []).find(x => x.id === p.fazendaId) || {};
      const base = p.gtvEmitidaEm || p.enviadoEm || p.criadoEm;
      const s = semanaDe(base) || {};
      const arr = [...new Set((p.caixasLista || []).map(c => c && c.arrendatario).filter(Boolean))].join(', ');
      out.push({
        'Fazenda': f.nome || '', 'Polo': f.polo || '', 'Arrendatário': arr, 'Operação': f.operacao || '', 'GTV': gt.join(', '),
        'Caixas': (p.caixasLista || []).length, 'Toneladas': Number(p.toneladas) || 0,
        'Solicitada em': dataHoraBR(p.criadoEm), 'Emitida em': dataHoraBR(p.gtvEmitidaEm), 'Enviada em': dataHoraBR(p.enviadoEm),
        'Semana (seg)': dataBR(s.inicio), 'Fechamento': dataBR(s.fechamento), _fechamentoISO: s.fechamento || '', _pedido: p.id
      });
    });
    return out.sort((a, b) => a._fechamentoISO.localeCompare(b._fechamentoISO) || a['Fazenda'].localeCompare(b['Fazenda']));
  }
  function totaisPorSemana(linhas) {
    const t = {};
    (linhas || []).forEach(l => {
      const k = l._fechamentoISO || '';
      t[k] = t[k] || { fechamento: l['Fechamento'], gtvs: 0, caixas: 0, toneladas: 0 };
      t[k].gtvs++; t[k].caixas += l['Caixas']; t[k].toneladas += l['Toneladas'];
    });
    return Object.keys(t).sort().map(k => t[k]);
  }

  window.Regras = {
    MAX_CAIXAS, LOCAL_COLETA, nfsPorCaixa, nfUsadaEm, gtvUsadaEm, podeAlterar, solicitacaoPendente, aguardandoAprovacao, interpretarGTV, divergenciasDocs, linhasOrdemColeta, nomeOrdemColeta, resumoArrendatarios, TON_POR_CAIXA, DESTINOS, STATUS, calcToneladas, normalizaPlaca, semAcento, nomeArquivo,
    PACOTES, ordemObrigatoria, ordemPermitida, entraPorPin, DESTINO_OUTRO, nomeDestino, nomeArquivoV2, nomeOrdemColetaV2, emissaoGTV, semanaDe, foraDoHorario, linhasRelatorio, totaisPorSemana, dataHoraBR,
    podeCancelar, podeEnviar, pedidoDuplicado, confereTon, lerNomeNF, lerNomeGTV, ehPdf, dataBR, linhasExcel, statusCalculado, placaValida
  };
})();
