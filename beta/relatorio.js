// Relatório de GTVs (beta, 07/12/2026): escritório e arrendatário, no computador.
// Semana de segunda a domingo; fecha na segunda seguinte (data de emissão da GTV; sem ela, envio; sem ele, pedido).
// Fonte: os pedidos que este usuário já recebe do servidor (o arrendatário só recebe os das fazendas dele).
(function () {
  const E = s => App.esc(s);
  const filtro = { fechamentoDe: '', fechamentoAte: '', fazenda: '', arrendatario: '', polo: '' };
  const COLS = ['Fazenda', 'Polo', 'Arrendatário', 'Operação', 'GTV', 'Caixas', 'Toneladas', 'Solicitada em', 'Emitida em', 'Enviada em', 'Semana (seg)', 'Fechamento'];

  const separa = s => String(s || '').split(', ').filter(Boolean);
  const ordena = l => [...new Set(l)].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));

  // Regras dos filtros (testadas em testes-store.js). Campo vazio = não filtra.
  function filtrar(linhas, f) {
    f = f || {};
    return (linhas || []).filter(l =>
      (!f.fechamentoDe || l._fechamentoISO >= f.fechamentoDe) &&
      (!f.fechamentoAte || l._fechamentoISO <= f.fechamentoAte) &&
      (!f.fazenda || l['Fazenda'] === f.fazenda) &&
      (!f.polo || l['Polo'] === f.polo) &&
      (!f.arrendatario || separa(l['Arrendatário']).indexOf(f.arrendatario) >= 0));
  }
  const fechamentos = linhas => [...new Set((linhas || []).map(l => l._fechamentoISO).filter(Boolean))].sort();
  const arrendatarios = linhas => ordena([].concat(...(linhas || []).map(l => separa(l['Arrendatário']))));

  function todas() { return Regras.linhasRelatorio(Store.pedidos(), Store.fazendas()); }
  function ehEscritorio() { return App.modo() === 'escritorio'; }
  function nomesFazendas(linhas) {
    const s = App.sessao();
    if (s.arrendatario) return ordena((s.minhas || []).map(id => (App.fazenda(id) || {}).nome).filter(Boolean));
    return ordena(linhas.map(l => l['Fazenda']).filter(Boolean));
  }

  function tela() {
    const linhas = todas();
    const vis = filtrar(linhas, filtro);
    const sems = fechamentos(linhas);
    const opt = (v, txt, sel) => '<option value="' + E(v) + '"' + (sel ? ' selected' : '') + '>' + E(txt) + '</option>';
    const sel = (campo, rotulo, lista, txt) => '<label>' + rotulo + '<select onchange="Relatorio.setFiltro(\'' + campo + '\',this.value)">' + opt('', 'Todos', !filtro[campo]) +
      lista.map(v => opt(v, txt ? txt(v) : v, filtro[campo] === v)).join('') + '</select></label>';
    const totais = Regras.totaisPorSemana(vis);
    const porSemana = {};
    vis.forEach(l => { (porSemana[l._fechamentoISO] = porSemana[l._fechamentoISO] || []).push(l); });
    const fmtT = n => (Math.round(n * 100) / 100).toLocaleString('pt-BR');
    return '<header class="e-top"><div class="e-marca"><img src="logo-bbf.png" alt="Brasil BioFuels"><div>Entrega de CFF BBF <span>Relatório de GTVs</span></div></div>' +
      '<div class="e-acoes"><button class="btn-e btn-e-amarelo" onclick="Relatorio.excel()">⬇ Excel</button></div></header>' +
      '<main class="e-body rel"><button class="btn-voltar" onclick="Relatorio.voltar()">‹ VOLTAR</button>' +
      '<p class="e-dica">Semana de segunda a domingo, pela data de emissão da GTV. O fechamento é na segunda-feira seguinte.</p>' +
      '<div class="e-filtros rel-filtros">' +
      sel('fechamentoDe', 'Fechamento de', sems, Regras.dataBR) + sel('fechamentoAte', 'até', sems, Regras.dataBR) +
      sel('fazenda', 'Fazenda', nomesFazendas(linhas)) + sel('arrendatario', 'Arrendatário', arrendatarios(linhas)) +
      (ehEscritorio() ? sel('polo', 'Polo', ordena(linhas.map(l => l['Polo']).filter(Boolean))) : '') +
      '</div>' +
      (!vis.length ? '<p class="col-vazia">Nenhuma GTV com estes filtros.</p>' :
        '<div class="rel-tab"><table><thead><tr>' + COLS.map(c => '<th>' + E(c) + '</th>').join('') + '</tr></thead><tbody>' +
        totais.map(t => {
          const k = Object.keys(porSemana).find(x => (porSemana[x][0] || {})['Fechamento'] === t.fechamento);
          return porSemana[k].map(l => '<tr>' + COLS.map(c => '<td>' + E(c === 'Toneladas' ? fmtT(l[c]) : l[c]) + '</td>').join('') + '</tr>').join('') +
            '<tr class="rel-sub"><td colspan="4">Fechamento ' + E(t.fechamento || '—') + '</td><td>' + t.gtvs + ' GTV(s)</td><td>' + t.caixas + '</td><td>' + fmtT(t.toneladas) + '</td><td colspan="5"></td></tr>';
        }).join('') +
        '</tbody></table></div>' +
        '<p class="e-dica">Total: <b>' + vis.length + '</b> GTV(s) · <b>' + vis.reduce((s, l) => s + l['Caixas'], 0) + '</b> caixas · <b>' + fmtT(vis.reduce((s, l) => s + l['Toneladas'], 0)) + '</b> t</p>') +
      '</main>';
  }
  App.registrar('e_relatorio', tela);
  App.registrar('c_relatorio', tela);

  function abrir() { App.ir(ehEscritorio() ? 'e_relatorio' : 'c_relatorio'); }
  function voltar() { App.ir(ehEscritorio() ? 'e_fila' : 'c_inicio'); }
  function setFiltro(campo, v) { filtro[campo] = v; App.render(); }

  function excel() {
    if (!window.XLSX) { App.toast('O gerador de Excel ainda está carregando. Tente de novo em instantes.', 'alerta'); return; }
    const vis = filtrar(todas(), filtro);
    if (!vis.length) { App.toast('Nenhuma GTV para exportar com estes filtros.', 'alerta'); return; }
    const linhas = vis.map(l => { const o = {}; COLS.forEach(c => { o[c] = l[c]; }); return o; });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(linhas);
    ws['!cols'] = COLS.map(c => ({ wch: Math.max(12, c.length + 2) }));
    XLSX.utils.book_append_sheet(wb, ws, 'GTVs');
    const tot = XLSX.utils.json_to_sheet(Regras.totaisPorSemana(vis).map(t => ({ 'Fechamento': t.fechamento, 'GTVs': t.gtvs, 'Caixas': t.caixas, 'Toneladas': t.toneladas })));
    XLSX.utils.book_append_sheet(wb, tot, 'Totais por semana');
    XLSX.writeFile(wb, 'Relatorio GTVs - ' + Regras.dataBR(Store.diaISO(0)).replace(/\//g, '-') + '.xlsx');
    App.toast('✔ Excel gerado com ' + vis.length + ' GTV(s).', 'ok');
  }

  window.Relatorio = { abrir, voltar, setFiltro, excel, filtrar, fechamentos, arrendatarios };
})();
