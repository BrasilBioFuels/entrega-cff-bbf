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

  window.Pdf = { juntarPdfs, compartilhar, baixar, abrir };
})();
