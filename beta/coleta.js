// Ordem de coleta: gera uma imagem PNG (tabela igual à planilha de coleta do pátio de Moju),
// uma linha por caixa, a partir dos dados do pedido. Não precisa de internet.
(function () {
  const COLS = [
    { k: 'local', t: ['Local Coleta'], w: 220 },
    { k: 'arrendatario', t: ['ARRENDATÁRIO PRODUTOR CFF'], w: 330, esq: true },
    { k: 'fazenda', t: ['FAZENDA', 'ORIGEM'], w: 150 },
    { k: 'caixa', t: ['Nº CAIXA'], w: 110 },
    { k: 'dataCx', t: ['DATA CX', 'CHEIA'], w: 130 },
    { k: 'transportadora', t: ['Transportadora'], w: 420 },
    { k: 'nf', t: ['Nº NF'], w: 120 },
    { k: 'dataEnvio', t: ['Data Envio', 'BBF x Tauá'], w: 140 },
    { k: 'gtv', t: ['GTV'], w: 190 }
  ];
  const FONTE = '"Calibri", "Segoe UI", Arial, sans-serif';
  const VERDE = '#3f5f2c';

  // Escreve o texto cabendo na largura: diminui a letra até 13px; se ainda não couber, corta com "…".
  function texto(ctx, s, x, y, largura, tam, peso, alinhar) {
    s = String(s == null ? '' : s);
    let t = tam;
    ctx.font = peso + ' ' + t + 'px ' + FONTE;
    while (ctx.measureText(s).width > largura && t > 13) { t--; ctx.font = peso + ' ' + t + 'px ' + FONTE; }
    let out = s;
    if (ctx.measureText(out).width > largura) {
      while (out.length > 1 && ctx.measureText(out + '…').width > largura) out = out.slice(0, -1);
      out += '…';
    }
    ctx.textAlign = alinhar; ctx.fillText(out, alinhar === 'left' ? x : alinhar === 'right' ? x + largura : x + largura / 2, y);
  }

  async function gerarImagem(linhas) {
    const esc = 2, cabH = 64, linH = 36, pad = 10;
    const W = COLS.reduce((s, c) => s + c.w, 0), H = cabH + linH * Math.max(1, linhas.length) + 2;
    const cv = document.createElement('canvas');
    cv.width = W * esc; cv.height = H * esc;
    const ctx = cv.getContext('2d');
    ctx.scale(esc, esc);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    // cabeçalho
    ctx.fillStyle = VERDE; ctx.fillRect(0, 0, W, cabH);
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
    let x = 0;
    COLS.forEach(c => {
      const n = c.t.length;
      c.t.forEach((t, i) => texto(ctx, t, x + pad, cabH / 2 + (i - (n - 1) / 2) * 24, c.w - 2 * pad, 21, 'bold', 'center'));
      x += c.w;
    });
    // linhas
    linhas.forEach((l, i) => {
      const y = cabH + i * linH;
      ctx.fillStyle = '#111'; x = 0;
      COLS.forEach(c => {
        if (c.k === 'transportadora') {
          // destino em negrito, como na planilha
          const partes = String(l.transportadora || '').split(' - ');
          const destino = partes.shift() || '', resto = partes.length ? ' - ' + partes.join(' - ') : '';
          ctx.font = 'bold 20px ' + FONTE; const wd = ctx.measureText(destino).width;
          ctx.font = '20px ' + FONTE; const wr = ctx.measureText(resto).width;
          let x0 = x + c.w / 2 - (wd + wr) / 2; if (x0 < x + pad) x0 = x + pad;
          ctx.textAlign = 'left';
          ctx.font = 'bold 20px ' + FONTE; ctx.fillText(destino, x0, y + linH / 2);
          texto(ctx, resto, x0 + wd, y + linH / 2, x + c.w - pad - (x0 + wd), 20, '', 'left');
        } else texto(ctx, l[c.k], x + pad, y + linH / 2, c.w - 2 * pad, 20, '', c.esq ? 'left' : 'center');
        x += c.w;
      });
      // linha pontilhada entre as linhas da tabela
      ctx.strokeStyle = '#555'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(0, y + linH - 0.5); ctx.lineTo(W, y + linH - 0.5); ctx.stroke(); ctx.setLineDash([]);
    });
    return new Promise((ok, erro) => cv.toBlob(b => b ? ok(b) : erro(new Error('Não consegui gerar a imagem da ordem de coleta.')), 'image/png'));
  }

  // Imagem + nome do arquivo de um pedido. dataEnvioISO: data a usar se o pedido ainda não foi enviado.
  async function doPedido(p, dataEnvioISO) {
    const f = App.fazenda(p.fazendaId) || {};
    const blob = await gerarImagem(Regras.linhasOrdemColeta(p, f, dataEnvioISO || Store.diaISO(0)));
    return { blob, nome: App.nomeColetaDe(p) };   // v2: mesmo nome do PDF, com "Ordem de coleta - " na frente
  }

  window.Coleta = { gerarImagem, doPedido };
})();
