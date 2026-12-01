// Regras de negócio puras — Entrega de CFF BBF
(function () {
  const TON_POR_CAIXA = { acara: 14, concordia: 15 };
  const MAX_CAIXAS = 3; // decisão do gestor, 01/12/2026
  const DESTINOS = {
    acara: { nome: 'Tauá Acará', arquivo: 'Taua Acara', excel: 'Tauá - ACARÁ' },
    concordia: { nome: 'Tauá Concórdia', arquivo: 'Taua Concordia', excel: 'Tauá - Concórdia' }
  };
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

  function podeEnviar(p) {
    const falta = [];
    if (!p.nfs || !p.nfs.length) falta.push('NF');
    if (!p.gtvs || !p.gtvs.length) falta.push('GTV');
    const semNumero = l => (l || []).some(d => d && typeof d === 'object' && !String(d.numero || '').trim());
    if (semNumero(p.nfs)) falta.push('nº da NF');
    if (semNumero(p.gtvs)) falta.push('nº da GTV');
    if (!placaValida(p.placa)) falta.push('placa');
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

  function statusCalculado(p) {
    if (p.status === 'enviado' || p.status === 'cancelado') return p.status;
    if (podeEnviar(p).ok && p.emAtendimento) return 'pronto';
    return p.emAtendimento ? 'documentos' : 'aguardando';
  }

  function dataBR(iso) {
    if (!iso) return '';
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  function linhasExcel(pedidos, fazendas) {
    const linhas = [];
    (pedidos || []).forEach(p => {
      if (p.status === 'cancelado') return;
      const f = (fazendas || []).find(x => x.id === p.fazendaId) || {};
      const d = DESTINOS[p.destino] || { excel: p.destino || '' };
      // Peso NF (kg) por caixa = soma das toneladas das NFs ÷ nº de caixas. Sem NF com peso: vazio.
      const lista = p.caixasLista || [];
      const tonNF = (p.nfs || []).reduce((s, n) => s + (Number(n.toneladas) || 0), 0);
      const pesoCx = tonNF > 0 && lista.length ? Math.round(tonNF * 1000 / lista.length) : '';
      lista.forEach(cx => {
        {
          linhas.push({
            'Data Solic. Campo': dataBR(p.criadoEm),
            'Polo': f.polo || '',
            'Arrendatário': cx.arrendatario || '',
            'Fazenda': f.nome || '',
            'Caixa': cx.numero || '',
            'Data Cx Cheia': dataBR(p.data),
            'Destino': d.excel,
            'Transportador': p.transportador || '',
            'Placa': normalizaPlaca(p.placa),
            'Nº NF': (p.nfs || []).map(x => x.numero).filter(Boolean).join(', '),
            'Peso NF (kg)': pesoCx,
            'Data Envio': dataBR(p.enviadoEm),
            'GTV': (p.gtvs || []).map(x => x.numero).filter(Boolean).join(', '),
            'Status': STATUS[p.status] || p.status || ''
          });
        }
      });
    });
    return linhas;
  }

  // "VALMIR (2), CASTRO (1)" — na ordem em que aparecem
  function resumoArrendatarios(lista) {
    const c = {};
    (lista || []).forEach(x => { const a = x.arrendatario || '?'; c[a] = (c[a] || 0) + 1; });
    return Object.keys(c).map(a => a + ' (' + c[a] + ')').join(', ');
  }

  window.Regras = {
    MAX_CAIXAS, resumoArrendatarios, TON_POR_CAIXA, DESTINOS, STATUS, calcToneladas, normalizaPlaca, semAcento, nomeArquivo,
    podeCancelar, podeEnviar, pedidoDuplicado, confereTon, lerNomeNF, lerNomeGTV, ehPdf, dataBR, linhasExcel, statusCalculado, placaValida
  };
})();
