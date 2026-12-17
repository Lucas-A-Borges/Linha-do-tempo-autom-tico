/* ==========================================================================
   exportar.js — Exportação (SVG, PNG, PDF) a partir da MESMA cena exibida
   na tela, e gravação de arquivos. Para PowerPoint no futuro: criar aqui
   um Exportar.pptx(cena) que percorra cena.prims (linha, polilinha,
   poligono, circulo, retangulo, texto) e gere formas editáveis.
   ========================================================================== */
(function (g) {
  'use strict';

  function baixar(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function svgTexto(cena, opc) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + g.Desenho.paraSvg(cena, { transparente: !!(opc && opc.transparente) });
  }

  function svg(cena, nome, opc) {
    baixar(new Blob([svgTexto(cena, opc)], { type: 'image/svg+xml;charset=utf-8' }), nome + '.svg');
  }

  function carregarImagem(url) {
    return new Promise((ok, erro) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => erro(new Error('Não foi possível rasterizar o SVG.'));
      img.src = url;
    });
  }

  /** Retorna {escalaUsada, reduzida}. */
  async function png(cena, nome, opc) {
    opc = opc || {};
    const vb = cena.vb;
    let esc = opc.escala || 2;
    const LIM_LADO = 16000, LIM_AREA = 120e6;
    const max = Math.min(esc, LIM_LADO / Math.max(vb.w, vb.h), Math.sqrt(LIM_AREA / (vb.w * vb.h)));
    const reduzida = max < esc - 1e-6;
    esc = max;
    const svgStr = g.Desenho.paraSvg(cena, { escala: esc, transparente: !!opc.transparente });
    const img = await carregarImagem('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr));
    const cv = document.createElement('canvas');
    cv.width = Math.round(vb.w * esc); cv.height = Math.round(vb.h * esc);
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    if (!blob) throw new Error('O navegador não conseguiu gerar o PNG (imagem grande demais).');
    baixar(blob, nome + '.png');
    return { escalaUsada: esc, reduzida, largura: cv.width, altura: cv.height };
  }

  /** PDF vetorial (texto e formas permanecem vetoriais). Fontes: Helvetica/Times/Courier. */
  async function pdf(cena, nome, nomeFonte, opc) {
    opc = opc || {};
    if (!g.jspdf || !g.jspdf.jsPDF) throw new Error('A biblioteca de PDF (lib/jspdf.umd.min.js) não foi carregada.');
    const { jsPDF } = g.jspdf;
    const familia = (g.Layout.FONTES[nomeFonte] || g.Layout.FONTES.Arial).pdf;
    const vb = cena.vb;
    let k = 0.75; // 1 px = 0,75 pt
    const MAXPT = 14000;
    k = Math.min(k, MAXPT / Math.max(vb.w, vb.h));
    const wPt = vb.w * k, hPt = vb.h * k;
    const svgStr = g.Desenho.paraSvg(cena, { transparente: !!opc.transparente, fontePdf: familia });
    const doc = new jsPDF({ orientation: wPt >= hPt ? 'l' : 'p', unit: 'pt', format: [wPt, hPt], compress: true });
    const el = new DOMParser().parseFromString(svgStr, 'image/svg+xml').documentElement;
    const caixa = document.createElement('div');
    caixa.style.cssText = 'position:absolute;left:-100000px;top:0;width:10px;height:10px;overflow:hidden';
    caixa.appendChild(document.importNode(el, true));
    document.body.appendChild(caixa);
    try {
      const alvo = caixa.firstChild;
      if (typeof doc.svg === 'function') await doc.svg(alvo, { x: 0, y: 0, width: wPt, height: hPt });
      else if (g.svg2pdf && g.svg2pdf.svg2pdf) await g.svg2pdf.svg2pdf(alvo, doc, { x: 0, y: 0, width: wPt, height: hPt });
      else throw new Error('A biblioteca svg2pdf (lib/svg2pdf.umd.min.js) não foi carregada.');
    } finally { caixa.remove(); }
    doc.save(nome + '.pdf');
    return { reduzida: k < 0.75 };
  }

  g.Exportar = { baixar, svg, svgTexto, png, pdf };
})(typeof window !== 'undefined' ? window : globalThis);
