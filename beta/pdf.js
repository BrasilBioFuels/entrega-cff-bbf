// União de NF + GTV num PDF único e envio pelo WhatsApp.
(function () {
  async function paginaExemplo(saida, tipo, numero) {
    const { StandardFonts, rgb } = PDFLib;
    const pg = saida.addPage([595, 842]);
    const f = await saida.embedFont(StandardFonts.HelveticaBold);
    const g = await saida.embedFont(StandardFonts.Helvetica);
    pg.drawRectangle({ x: 40, y: 700, width: 515, height: 100, borderColor: rgb(0.11, 0.37, 0.21), borderWidth: 2 });
    pg.drawText(tipo + ' ' + (numero || ''), { x: 60, y: 750, size: 28, font: f, color: rgb(0.11, 0.37, 0.21) });
    pg.drawText('Documento de exemplo do prototipo (sem arquivo anexado)', { x: 60, y: 718, size: 12, font: g, color: rgb(0.35, 0.4, 0.37) });
  }

  // nfs/gtvs: [{pdfId, numero}] — ordem final: todas as NFs, depois todas as GTVs
  async function juntarPdfs(nfs, gtvs) {
    const saida = await PDFLib.PDFDocument.create();
    const itens = (nfs || []).map(d => ['NF', d]).concat((gtvs || []).map(d => ['GTV', d]));
    for (const [tipo, d] of itens) {
      if (!d.pdfId) { await paginaExemplo(saida, tipo, d.numero); continue; }
      let origem;
      try {
        const buf = await Store.lerPdf(d.pdfId);
        if (!buf) throw new Error('arquivo não encontrado');
        origem = await PDFLib.PDFDocument.load(buf, { ignoreEncryption: true });
      } catch (e) {
        throw new Error('Não consegui abrir o PDF da ' + tipo + ' ' + (d.numero || '') + '. Anexe o arquivo de novo.');
      }
      const pags = await saida.copyPages(origem, origem.getPageIndices());
      pags.forEach(p => saida.addPage(p));
    }
    saida.setTitle('Entrega de CFF BBF');
    const bytes = await saida.save();
    return new Blob([bytes], { type: 'application/pdf' });
  }

  function baixar(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // Retorna 'compartilhado' (folha de compartilhar do Android) ou 'baixado' (computador: baixa + abre WhatsApp Web)
  // extras: outros arquivos que vão junto, ex. a ordem de coleta [{ blob, nome }]
  async function compartilhar(blob, nome, telefone, texto, extras) {
    const lista = [{ blob, nome }].concat(extras || []);
    const arquivos = lista.map(a => new File([a.blob], a.nome, { type: a.blob.type || 'application/pdf' }));
    if (navigator.canShare && navigator.canShare({ files: arquivos })) {
      try { await navigator.share({ files: arquivos, text: texto }); return 'compartilhado'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelado'; }
    }
    lista.forEach((a, i) => setTimeout(() => baixar(a.blob, a.nome), i * 400));
    const fone = String(telefone || '').replace(/\D/g, '');
    window.open('https://wa.me/' + fone + '?text=' + encodeURIComponent(texto), '_blank');
    return 'baixado';
  }

  function abrir(blob) {
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank');
    if (!w) location.href = url;
  }

  // ---------- Texto de dentro do PDF (para conferir a GTV: destino, placa, validade).
  // Só funciona em PDF com texto de verdade (a GTV da ADEPARÁ tem; a NF de amostra não tem — as letras são desenhos).
  // Lê página por página, usando a tabela de letras (ToUnicode) de cada fonte. Retorna '' se não achar texto.
  function utf16(hex) {
    let s = '';
    for (let i = 0; i + 4 <= hex.length; i += 4) s += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    return s;
  }
  function lerCMap(txt) {
    const map = {}; let larg = 0;
    for (const m of txt.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
      for (const x of m[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) { map[x[1].toUpperCase()] = utf16(x[2]); larg = larg || x[1].length; }
    for (const m of txt.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      for (const x of m[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g)) {
        const a = parseInt(x[1], 16), b = parseInt(x[2], 16), w = x[1].length; larg = larg || w;
        const arr = x[5] ? [...x[5].matchAll(/<([0-9A-Fa-f]+)>/g)].map(y => y[1]) : null;
        for (let c = a; c <= b && c - a < 5000; c++) {
          const k = c.toString(16).toUpperCase().padStart(w, '0');
          if (arr) { if (arr[c - a]) map[k] = utf16(arr[c - a]); }
          else { const base = x[4]; map[k] = utf16(base.slice(0, -4) + (parseInt(base.slice(-4), 16) + c - a).toString(16).padStart(4, '0')); }
        }
      }
    }
    return { map, larg: larg || 4 };
  }
  function literal(s) {
    return s.slice(1, -1).replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (m, c) => /[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ({ n: '\n', r: '', t: ' ', b: '', f: '' }[c] ?? c));
  }
  async function textoDoPdf(buf) {
    const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream } = PDFLib;
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    const ctx = doc.context;
    const bytes = s => new TextDecoder('latin1').decode(decodePDFRawStream(s).decode());
    const partes = [];
    for (const pg of doc.getPages()) {
      const fontes = {};
      try {
        const res = pg.node.Resources();
        const fd = res && res.lookup(PDFName.of('Font'), PDFDict);
        if (fd) for (const [nome, ref] of fd.entries()) {
          const f = ctx.lookup(ref, PDFDict);
          const tu = f && f.lookup(PDFName.of('ToUnicode'));
          fontes[nome.decodeText ? nome.decodeText() : String(nome).replace(/^\//, '')] = tu instanceof PDFRawStream ? lerCMap(bytes(tu)) : null;
        }
      } catch (e) { }
      let conteudos = [];
      try {
        const c = pg.node.Contents();
        conteudos = c instanceof PDFArray ? c.asArray().map(r => ctx.lookup(r)) : [c];
      } catch (e) { }
      for (const s of conteudos) {
        if (!(s instanceof PDFRawStream)) continue;
        let t; try { t = bytes(s); } catch (e) { continue; }
        let atual = null;
        for (const m of t.matchAll(/\/([^\s\/\[\]()<>]+)\s+[-\d.]+\s+Tf|<([0-9A-Fa-f\s]+)>|\((?:\\.|[^\\)])*\)|\b(ET|T\*|Td|TD|Tm)\b/g)) {
          if (m[1]) { atual = fontes[m[1]] || null; continue; }
          if (m[3]) { partes.push(' '); continue; }
          if (m[2] != null) {
            const h = m[2].replace(/\s/g, '').toUpperCase();
            if (atual) { for (let i = 0; i < h.length; i += atual.larg) partes.push(atual.map[h.slice(i, i + atual.larg)] || ''); }
            else partes.push(utf16(h.length % 4 ? h.padEnd(h.length + 2, '0') : h));
          } else partes.push(literal(m[0]));
        }
      }
      partes.push('\n');
    }
    return partes.join('').replace(/[ \t]+/g, ' ');
  }

  window.Pdf = { juntarPdfs, compartilhar, baixar, abrir, textoDoPdf };
})();
