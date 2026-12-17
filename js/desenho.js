/* ==========================================================================
   desenho.js — Converte o resultado do layout em uma "cena" de primitivas
   (linhas, círculos, retângulos, textos) e a cena em SVG.
   A mesma cena alimenta a visualização, o SVG, o PNG e o PDF. Um futuro
   exportador de PowerPoint pode ler a mesma cena (ver Desenho.montarCena).
   ========================================================================== */
(function (g) {
  'use strict';

  const PALETA = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#0891b2', '#dc2626', '#ca8a04', '#db2777', '#4f46e5', '#0d9488'];
  const num = n => String(+(+n).toFixed(2));
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function montarCena(res, cfg, opc) {
    opc = opc || {};
    const prims = [];
    const medir = res.medir;
    const fonte = g.Layout.fonteCss(cfg.fonte);
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const ext = (x0, y0, x1, y1) => { b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1); };

    const cats = [];
    res.itens.forEach(it => { if (it.ev.categoria && !cats.includes(it.ev.categoria)) cats.push(it.ev.categoria); });
    const paleta = cfg.paleta && cfg.paleta.length ? cfg.paleta : PALETA;
    const corCat = c => (cfg.coresCategoria && cfg.coresCategoria[c]) || paleta[cats.indexOf(c) % paleta.length];
    const corDe = ev => (cfg.usarCategoria && ev.categoria ? corCat(ev.categoria) : cfg.corPonto);

    const raio = cfg.raioPonto, ey = res.eixo.y, esp = cfg.espessuraLinha;

    // Linha principal (e seta opcional)
    if (res.itens.length) {
      const seta = cfg.seta ? Math.max(8, esp * 2.4) : 0;
      const xFim = res.eixo.x2;
      prims.push({ t: 'linha', x1: res.eixo.x1, y1: ey, x2: xFim - seta * 0.6, y2: ey, cor: cfg.corLinha, larg: esp, cap: 'round', papel: 'eixo' });
      if (seta) prims.push({ t: 'poligono', pts: [[xFim, ey], [xFim - seta, ey - seta * 0.55], [xFim - seta, ey + seta * 0.55]], fill: cfg.corLinha, papel: 'eixo' });
      ext(res.eixo.x1 - esp / 2, ey - esp / 2, xFim + esp / 2, ey + esp / 2);
    }

    // Intervalos de tempo entre eventos consecutivos
    if (cfg.intervalos && res.itens.length > 1) {
      const tam = Math.max(9, cfg.tamDesc - 2);
      for (let i = 0; i < res.itens.length - 1; i++) {
        const a = res.itens[i], c = res.itens[i + 1];
        const txt = g.Dados.formatarIntervalo(c.ev.ms - a.ev.ms);
        const w = medir(txt, tam, false);
        const wd = cfg.dataNaLinha && cfg.mostrar.data ? (g.Layout.medirData(a.ev, cfg, medir) + g.Layout.medirData(c.ev, cfg, medir)) / 2 : 0;
        if (c.x - a.x >= w + 2 * raio + 10 + wd) {
          const x = (a.x + c.x) / 2, y = ey - esp / 2 - 5;
          prims.push({ t: 'texto', x, y, texto: txt, tam, neg: false, cor: cfg.corDesc, ancora: 'middle', fonte, papel: 'intervalo' });
          ext(x - w / 2, y - tam, x + w / 2, y + 3);
        }
      }
    }

    // Traços verticais
    res.itens.forEach(it => {
      const ev = it.ev, cor = corDe(ev);
      const y0 = it.lado === 'acima' ? ey - raio : ey + raio;
      const yEnd = it.lado === 'acima' ? -it.d : it.d;
      let pts = [[it.x, y0], [it.x, yEnd]];
      if (it.box) {
        const ex = Math.min(Math.max(it.x, it.box.x), it.box.x + it.box.w);
        if (Math.abs(ex - it.x) > 0.5) pts = [[it.x, y0], [it.x, yEnd], [ex, yEnd]];
      }
      prims.push({
        t: 'polilinha', pts, cor: cfg.tracoCorPonto ? cor : cfg.corTraco, larg: cfg.espessuraTraco,
        tracejado: cfg.tracejado, g: ev.id, papel: 'traco'
      });
      pts.forEach(p => ext(p[0], p[1], p[0], p[1]));
    });

    // Caixas de texto
    res.itens.forEach(it => {
      if (!it.box) return;
      const ev = it.ev, cor = corDe(ev), bx = it.box, c = it.caixa;
      const estilo = cfg.estiloCaixa;
      if (estilo === 'nenhuma') {
        prims.push({ t: 'retangulo', x: bx.x, y: bx.y, w: bx.w, h: bx.h, rx: 0, fill: it.conflito ? cfg.corFundo : null, stroke: null, sw: 0, g: ev.id, papel: 'caixa', hit: !it.conflito });
      } else {
        prims.push({ t: 'retangulo', x: bx.x, y: bx.y, w: bx.w, h: bx.h, rx: cfg.raioCaixa, fill: cfg.corCaixa, stroke: cfg.corBordaCaixa, sw: 1, g: ev.id, papel: 'caixa' });
      }
      if (c.barra) { // faixa de cor do lado voltado para a linha do tempo
        const yb = it.lado === 'acima' ? bx.y + bx.h - c.barra : bx.y;
        prims.push({ t: 'retangulo', x: bx.x + 0.5, y: yb, w: bx.w - 1, h: c.barra, rx: 0, fill: cor, stroke: null, sw: 0, g: ev.id, papel: 'caixa' });
      }
      const base = bx.y + (it.lado === 'abaixo' ? c.barra : 0);
      const al = cfg.alinhamento;
      const tx = al === 'centro' ? bx.x + bx.w / 2 : al === 'esquerda' ? bx.x + c.padX : bx.x + bx.w - c.padX;
      const anc = al === 'centro' ? 'middle' : al === 'esquerda' ? 'start' : 'end';
      c.linhas.forEach(l => {
        const corTxt = l.tipo === 'data' ? (cfg.dataCorPonto ? cor : cfg.corData) : l.tipo === 'titulo' ? cfg.corTitulo : cfg.corDesc;
        prims.push({
          t: 'texto', x: tx, y: base + l.yTop + l.alt / 2 + l.tam * 0.36, texto: l.texto, tam: l.tam, neg: l.neg,
          cor: corTxt, ancora: anc, fonte, g: ev.id, papel: 'caixa'
        });
      });
      ext(bx.x, bx.y, bx.x + bx.w, bx.y + bx.h);
      if (opc.selecionado === ev.id) {
        prims.push({ t: 'retangulo', x: bx.x - 4, y: bx.y - 4, w: bx.w + 8, h: bx.h + 8, rx: cfg.raioCaixa + 3, fill: null, stroke: '#f59e0b', sw: 2, tracejado: true, ui: true, papel: 'selecao' });
      }
    });

    // Datas sobre a linha do tempo (lado oposto ao da caixa), em até 3 fileiras para não se sobrepor
    if (cfg.dataNaLinha && cfg.mostrar.data) {
      const tam = cfg.tamData, ult = { acima: [], abaixo: [] };
      res.itens.forEach((it, i) => {
        const ev = it.ev;
        const txt = g.Dados.formatarData(ev.ms, ev.precisao, cfg.formatoData, ev.textoData);
        if (!txt) return;
        const lado = it.box ? (it.lado === 'acima' ? 'abaixo' : 'acima') : (i % 2 === 0 ? 'abaixo' : 'acima');
        const w = medir(txt, tam, true), x0 = it.x - w / 2, x1 = it.x + w / 2;
        let fil = 0;
        const usadas = ult[lado];
        while (fil < 2 && usadas.some(u => u.fil === fil && x0 < u.x1 + 6 && u.x0 < x1 + 6)) fil++;
        usadas.push({ x0, x1, fil });
        const desl = raio + esp / 2 + 5 + fil * (tam + 5);
        const y = lado === 'acima' ? ey - desl - 2 : ey + desl + tam * 0.8;
        prims.push({ t: 'retangulo', x: x0 - 3, y: y - tam, w: w + 6, h: tam + 5, rx: 3, fill: cfg.corFundo, stroke: null, sw: 0, mascara: true, papel: 'mascara' });
        prims.push({ t: 'texto', x: it.x, y, texto: txt, tam, neg: true, cor: cfg.dataCorPonto ? corDe(ev) : cfg.corData, ancora: 'middle', fonte, g: ev.id, papel: 'ponto' });
        ext(x0 - 3, y - tam, x1 + 3, y + 5);
      });
    }

    // Pontos
    res.itens.forEach(it => {
      const ev = it.ev, r = raio + cfg.espBordaPonto / 2;
      prims.push({ t: 'circulo', cx: it.x, cy: ey, r: raio, fill: corDe(ev), stroke: cfg.espBordaPonto > 0 ? cfg.corBordaPonto : null, sw: cfg.espBordaPonto, g: ev.id, papel: 'ponto' });
      ext(it.x - r, ey - r, it.x + r, ey + r);
      if (opc.selecionado === ev.id && !it.box) {
        prims.push({ t: 'circulo', cx: it.x, cy: ey, r: raio + 6, fill: null, stroke: '#f59e0b', sw: 2, ui: true, papel: 'selecao' });
      }
    });

    if (!isFinite(b.x0)) ext(0, 0, 400, 120);

    // Título do desenho
    if (cfg.tituloDesenho || cfg.subtituloDesenho) {
      const tt = cfg.tamTituloDesenho, ts = Math.max(11, Math.round(tt * 0.5));
      const alt = (cfg.tituloDesenho ? tt * 1.2 : 0) + (cfg.subtituloDesenho ? ts * 1.4 + 4 : 0);
      let y = b.y0 - 28 - alt;
      const x = b.x0;
      if (cfg.tituloDesenho) {
        prims.push({ t: 'texto', x, y: y + tt, texto: cfg.tituloDesenho, tam: tt, neg: true, cor: cfg.corTitulo, ancora: 'start', fonte, papel: 'titulo' });
        ext(x, y, x + medir(cfg.tituloDesenho, tt, true), y + tt * 1.2);
        y += tt * 1.2;
      }
      if (cfg.subtituloDesenho) {
        prims.push({ t: 'texto', x, y: y + ts + 4, texto: cfg.subtituloDesenho, tam: ts, neg: false, cor: cfg.corDesc, ancora: 'start', fonte, papel: 'titulo' });
        ext(x, y, x + medir(cfg.subtituloDesenho, ts, false), y + ts * 1.4 + 4);
      }
    }

    // Legenda de categorias
    if (cfg.usarCategoria && cfg.legenda && cats.length) {
      const tam = Math.max(11, cfg.tamDesc);
      const maxW = Math.max(b.x1 - b.x0, 520);
      let x = b.x0, y = b.y1 + 30;
      const x00 = b.x0;
      cats.forEach(c => {
        const w = 16 + medir(c, tam, false) + 22;
        if (x + w - x00 > maxW && x > x00) { x = x00; y += tam + 12; }
        prims.push({ t: 'circulo', cx: x + 6, cy: y, r: 6, fill: corCat(c), stroke: null, sw: 0, papel: 'legenda' });
        prims.push({ t: 'texto', x: x + 18, y: y + tam * 0.36, texto: c, tam, neg: false, cor: cfg.corDesc, ancora: 'start', fonte, papel: 'legenda' });
        ext(x, y - 6, x + w - 22 + 18, y + 6);
        x += w;
      });
    }

    const m = cfg.margem;
    const vb = { x: Math.floor(b.x0 - m), y: Math.floor(b.y0 - m), w: Math.ceil(b.x1 - b.x0 + 2 * m), h: Math.ceil(b.y1 - b.y0 + 2 * m) };
    return { prims, vb, bg: cfg.corFundo, fonte, categorias: cats };
  }

  /* ---------- Cena -> SVG ---------- */
  function atrFonte(p, o) {
    if (o.fontePdf) return o.fontePdf;
    return p.fonte;
  }

  function primParaSvg(p, o) {
    const dados = o.interativo && p.g != null ? ` data-ev="${p.g}" data-papel="${p.papel}"` : '';
    const traco = p.tracejado ? ` stroke-dasharray="${p.t === 'retangulo' ? '6 4' : '7 5'}"` : '';
    switch (p.t) {
      case 'linha':
        return `<line x1="${num(p.x1)}" y1="${num(p.y1)}" x2="${num(p.x2)}" y2="${num(p.y2)}" stroke="${p.cor}" stroke-width="${num(p.larg)}" stroke-linecap="${p.cap || 'butt'}"${traco}${dados}/>`;
      case 'polilinha':
        return `<polyline points="${p.pts.map(q => num(q[0]) + ',' + num(q[1])).join(' ')}" fill="none" stroke="${p.cor}" stroke-width="${num(p.larg)}" stroke-linecap="round" stroke-linejoin="round"${traco}${dados}/>`;
      case 'poligono':
        return `<polygon points="${p.pts.map(q => num(q[0]) + ',' + num(q[1])).join(' ')}" fill="${p.fill}"${dados}/>`;
      case 'circulo':
        return `<circle cx="${num(p.cx)}" cy="${num(p.cy)}" r="${num(p.r)}" fill="${p.fill || 'none'}"` +
          (p.stroke ? ` stroke="${p.stroke}" stroke-width="${num(p.sw)}"` : '') + `${traco}${dados}/>`;
      case 'retangulo': {
        if (p.hit && !o.interativo) return '';
        const fill = p.hit ? '#000" fill-opacity="0' : (p.fill || 'none');
        return `<rect x="${num(p.x)}" y="${num(p.y)}" width="${num(p.w)}" height="${num(p.h)}"` + (p.rx ? ` rx="${num(p.rx)}"` : '') +
          ` fill="${fill}"` + (p.stroke ? ` stroke="${p.stroke}" stroke-width="${num(p.sw)}"` : '') + `${traco}${dados}/>`;
      }
      case 'texto':
        return `<text x="${num(p.x)}" y="${num(p.y)}" font-family="${esc(atrFonte(p, o))}" font-size="${num(p.tam)}" font-weight="${p.neg ? 'bold' : 'normal'}" fill="${p.cor}" text-anchor="${p.ancora}"${dados}>${esc(p.texto)}</text>`;
    }
    return '';
  }

  /**
   * opções: escala (zoom/resolução), transparente, interativo (inclui data-ev e marcas de seleção),
   * fontePdf (substitui a família de fonte, usado na exportação PDF).
   */
  function paraSvg(cena, o) {
    o = o || {};
    const k = o.escala || 1, vb = cena.vb;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${num(vb.w * k)}" height="${num(vb.h * k)}" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}">`;
    if (!o.transparente) s += `<rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="${cena.bg}"/>`;
    for (const p of cena.prims) {
      if (p.ui && !o.interativo) continue;
      if (p.mascara && o.transparente) continue;
      s += primParaSvg(p, o);
    }
    return s + '</svg>';
  }

  g.Desenho = { PALETA, montarCena, paraSvg };
})(typeof window !== 'undefined' ? window : globalThis);
