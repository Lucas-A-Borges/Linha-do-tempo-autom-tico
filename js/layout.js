/* ==========================================================================
   layout.js — Cálculo matemático das coordenadas.
   Entrada: eventos + configuração + ajustes manuais.
   Saída: posição dos pontos, caixas de texto e traços (sem gerar desenho).
   Sistema de coordenadas: eixo da linha do tempo em y = 0; acima < 0.
   ========================================================================== */
(function (g) {
  'use strict';

  const FONTES = {
    'Arial': { css: "Arial, Helvetica, sans-serif", pdf: 'helvetica' },
    'Segoe UI': { css: "'Segoe UI', Arial, sans-serif", pdf: 'helvetica' },
    'Calibri': { css: "Calibri, Arial, sans-serif", pdf: 'helvetica' },
    'Verdana': { css: "Verdana, Arial, sans-serif", pdf: 'helvetica' },
    'Trebuchet MS': { css: "'Trebuchet MS', Arial, sans-serif", pdf: 'helvetica' },
    'Georgia': { css: "Georgia, 'Times New Roman', serif", pdf: 'times' },
    'Times New Roman': { css: "'Times New Roman', Times, serif", pdf: 'times' },
    'Courier New': { css: "'Courier New', Courier, monospace", pdf: 'courier' }
  };
  const fonteCss = nome => (FONTES[nome] || FONTES.Arial).css;

  /* ---------- Medição de texto ---------- */
  function criarMedidor(nomeFonte) {
    let ctx = null;
    if (typeof document !== 'undefined') {
      try { ctx = document.createElement('canvas').getContext('2d'); } catch (e) { ctx = null; }
    }
    const css = fonteCss(nomeFonte);
    const cache = new Map();
    const estimar = (t, tam, neg) => { // usado apenas fora do navegador (testes)
      let w = 0;
      for (const ch of t) {
        if ('ilj.,;:!|\'tfI '.includes(ch)) w += 0.3;
        else if ('mwMW@%'.includes(ch)) w += 0.85;
        else if (/[A-Z]/.test(ch)) w += 0.68;
        else if (/\d/.test(ch)) w += 0.556;
        else w += 0.52;
      }
      return w * tam * (neg ? 1.06 : 1);
    };
    return function medir(txt, tam, neg) {
      const k = tam + '|' + (neg ? 1 : 0) + '|' + txt;
      let w = cache.get(k);
      if (w === undefined) {
        if (ctx) { ctx.font = (neg ? 'bold ' : '') + tam + 'px ' + css; w = ctx.measureText(txt).width; }
        else w = estimar(txt, tam, neg);
        cache.set(k, w);
      }
      return w;
    };
  }

  /** Quebra o texto em linhas respeitando a largura máxima; trunca com "…" se passar de maxLinhas (0 = sem limite). */
  function quebrar(texto, larguraMax, medir, tam, neg, maxLinhas) {
    const linhas = [];
    String(texto).split(/\r?\n/).forEach(par => {
      const palavras = par.split(/\s+/).filter(Boolean);
      if (!palavras.length) return;
      let atual = '';
      const empurrar = () => { if (atual) linhas.push(atual); atual = ''; };
      palavras.forEach(p => {
        let pedaco = p;
        while (medir(pedaco, tam, neg) > larguraMax && pedaco.length > 1) { // palavra maior que a caixa
          let i = pedaco.length - 1;
          while (i > 1 && medir(pedaco.slice(0, i), tam, neg) > larguraMax) i--;
          empurrar(); linhas.push(pedaco.slice(0, i)); pedaco = pedaco.slice(i);
        }
        const tentativa = atual ? atual + ' ' + pedaco : pedaco;
        if (!atual || medir(tentativa, tam, neg) <= larguraMax) atual = tentativa;
        else { empurrar(); atual = pedaco; }
      });
      empurrar();
    });
    if (maxLinhas > 0 && linhas.length > maxLinhas) {
      linhas.length = maxLinhas;
      let u = linhas[maxLinhas - 1];
      while (u.length > 1 && medir(u + '…', tam, neg) > larguraMax) u = u.slice(0, -1);
      linhas[maxLinhas - 1] = u.replace(/[\s.,;:]+$/, '') + '…';
    }
    return linhas;
  }

  /* ---------- Conteúdo e dimensões da caixa de texto de um evento ---------- */
  function montarCaixa(ev, cfg, medir) {
    const wmax = Math.max(40, cfg.larguraTexto);
    const L = [];
    const add = (arr, tam, neg, tipo) => arr.forEach((t, i) => L.push({ texto: t, tam, neg, tipo, inicio: i === 0 }));
    if (cfg.mostrar.data && !cfg.dataNaLinha) {
      const t = g.Dados.formatarData(ev.ms, ev.precisao, cfg.formatoData, ev.textoData);
      if (t) add(quebrar(t, wmax, medir, cfg.tamData, true, 0), cfg.tamData, true, 'data');
    }
    if (cfg.mostrar.titulo && ev.titulo) add(quebrar(ev.titulo, wmax, medir, cfg.tamTitulo, true, 0), cfg.tamTitulo, true, 'titulo');
    if (cfg.mostrar.descricao && ev.descricao) add(quebrar(ev.descricao, wmax, medir, cfg.tamDesc, false, cfg.maxLinhasDesc), cfg.tamDesc, false, 'desc');
    if (cfg.mostrar.extras) {
      ev.extras.forEach(x => {
        if (!x.valor) return;
        const t = (cfg.rotuloExtras && x.rotulo ? x.rotulo + ': ' : '') + x.valor;
        add(quebrar(t, wmax, medir, cfg.tamDesc, false, cfg.maxLinhasDesc), cfg.tamDesc, false, 'extra');
      });
    }
    if (!L.length) return null;

    const semCaixa = cfg.estiloCaixa === 'nenhuma';
    const padX = semCaixa ? Math.min(cfg.padX, 3) : cfg.padX;
    const padY = semCaixa ? Math.min(cfg.padY, 2) : cfg.padY;
    const barra = cfg.estiloCaixa === 'cartao' ? 4 : 0;
    let y = padY, larg = 0;
    L.forEach((l, i) => {
      if (i > 0 && l.inicio) y += cfg.espBloco;
      l.larg = medir(l.texto, l.tam, l.neg);
      l.yTop = y; l.alt = l.tam * 1.3;
      y += l.alt; larg = Math.max(larg, l.larg);
    });
    const w = Math.max(30, (cfg.larguraFixa ? wmax : larg) + padX * 2);
    return { linhas: L, w, h: y + padY + barra, padX, padY, barra };
  }

  /* ---------- Cálculo principal ---------- */
  const memo = { chave: null, valor: null };
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function calcular(eventos, cfg, ajustes, medir) {
    ajustes = ajustes || {};
    const n = eventos.length;
    const raio = cfg.raioPonto;
    const itens = eventos.map(ev => ({ ev, caixa: montarCaixa(ev, cfg, medir), x: 0 }));
    const aviso = { conflitos: 0, estendida: false };
    if (!n) return { itens, eixo: { x1: 0, x2: 0, y: 0 }, aviso, medir };

    // 1) Posição horizontal dos pontos
    const L = Math.max(0, cfg.comprimento);
    const t0 = eventos[0].ms, t1 = eventos[n - 1].ms;
    const prop = cfg.modoEscala === 'proporcional' && t1 > t0;
    itens.forEach((it, i) => {
      it.x = n === 1 ? 0 : prop ? (eventos[i].ms - t0) / (t1 - t0) * L : i * L / (n - 1);
    });
    const minGap = Math.max(2 * raio + 4, 4); // pontos nunca se sobrepõem
    for (let i = 1; i < n; i++) {
      if (itens[i].x < itens[i - 1].x + minGap) itens[i].x = itens[i - 1].x + minGap;
    }

    if (n > 1 && itens[n - 1].x > L + 0.5) aviso.estendida = true;

    // 2) Posição das caixas (acima/abaixo e altura), evitando sobreposições
    const gap = cfg.espacamento, cm = Math.min(6, gap);
    const d0 = Math.max(cfg.tracoBase, raio + 8);

    const xRange = (x, w) => {
      const inset = Math.min(w / 2, 14);
      if (cfg.alinhamento === 'esquerda') return [x - inset, x - inset + w];
      if (cfg.alinhamento === 'direita') return [x - w + inset, x + inset];
      return [x - w / 2, x + w / 2];
    };
    itens.forEach(it => {
      if (!it.caixa) return;
      const r = xRange(it.x, it.caixa.w);
      it.bx0 = r[0]; it.bx1 = r[1];
      // Deslocamentos horizontais permitidos (o ponto precisa continuar dentro da caixa)
      const m = Math.min(14, it.caixa.w / 2);
      const smin = it.x - it.bx1 + m, smax = it.x - it.bx0 - m;
      const c = [0];
      if (cfg.deslocarCaixas !== false) [smin / 2, smax / 2, smin, smax].forEach(v => { if (Math.abs(v) > 4 && !c.some(q => Math.abs(q - v) < 3)) c.push(v); });
      it.shifts = c.sort((p, q) => Math.abs(p) - Math.abs(q));
      it.shiftsEsq = it.shifts.filter(v => v <= 0);
      it.shiftMin = [smin < -4 ? smin : 0]; // caixa totalmente voltada para a esquerda: sempre viável em escada
    });

    function viavelEm(lista, it, x0, x1, d) {
      const h = it.caixa.h;
      for (const k of lista) {
        const sobrepoeX = x0 < k.x1 + gap && k.x0 < x1 + gap;
        if (sobrepoeX && !(d >= k.d + k.h + gap || d + h + gap <= k.d)) return false;
        if (k.d < d && it.x > k.x0 - cm && it.x < k.x1 + cm) return false; // meu traço cruza a caixa k
        if (d < k.d && k.x > x0 - cm && k.x < x1 + cm) return false;       // traço de k cruza minha caixa
      }
      return true;
    }

    // Melhor altura (e deslocamento horizontal) para o evento em um dos lados.
    function procurar(colocados, lado, it, modo, ruido, rnd) {
      const lista = colocados[lado], h = it.caixa.h;
      const cand = [d0];
      lista.forEach(k => { cand.push(k.d + k.h + gap); if (k.d - h - gap >= d0) cand.push(k.d - h - gap); });
      cand.sort((p, q) => p - q);
      let melhor = null;
      const lista_s = modo === 2 ? it.shiftMin : modo === 1 ? it.shiftsEsq : it.shifts;
      for (const s of lista_s) {
        const x0 = it.bx0 + s, x1 = it.bx1 + s;
        let r = null;
        for (const d of cand) if (viavelEm(lista, it, x0, x1, d)) { r = { d, conflito: false }; break; }
        if (!r) r = { d: Math.max(d0, ...lista.map(k => k.d + k.h + gap)), conflito: true };
        const custo = r.d + Math.abs(s) * 0.5 + (r.conflito ? 1e6 : 0) + (ruido ? rnd() * ruido * 0.5 : 0);
        if (!melhor || custo < melhor.custo) melhor = { d: r.d, conflito: r.conflito, s, x0, x1, custo };
      }
      return melhor;
    }

    // Uma tentativa de posicionamento (gulosa, em ordem cronológica).
    function tentar(paridade, ruido, rnd, modo) {
      const colocados = { acima: [], abaixo: [] };
      const out = new Array(n);
      let ultimo = null, conflitos = 0, somaD = 0;
      for (let i = 0; i < n; i++) {
        const it = itens[i];
        if (!it.caixa) { out[i] = { lado: ((i + paridade) % 2 === 0) ? 'acima' : 'abaixo', d: d0, conflito: false, s: 0 }; continue; }
        const aj = ajustes[it.ev.id] || {};
        const pref = ((i + paridade) % 2 === 0) ? 'acima' : 'abaixo';
        const outro = pref === 'acima' ? 'abaixo' : 'acima';
        let m;
        if (aj.lado === 'acima' || aj.lado === 'abaixo') m = { lado: aj.lado, ...procurar(colocados, aj.lado, it, modo, ruido, rnd) };
        else if (cfg.posicao === 'acima' || cfg.posicao === 'abaixo') m = { lado: cfg.posicao, ...procurar(colocados, cfg.posicao, it, modo, ruido, rnd) };
        else if (cfg.posicao === 'alternado') {
          const a = procurar(colocados, pref, it, modo, ruido, rnd);
          m = !a.conflito ? { lado: pref, ...a } : { lado: outro, ...procurar(colocados, outro, it, modo, ruido, rnd) };
        } else {
          const a = procurar(colocados, pref, it, modo, ruido, rnd), c = procurar(colocados, outro, it, modo, ruido, rnd);
          const pa = a.custo + (pref === ultimo ? 14 : 0) + (ruido ? rnd() * ruido : 0);
          const pc = c.custo + (outro === ultimo ? 14 : 0) + (ruido ? rnd() * ruido : 0);
          m = pa <= pc ? { lado: pref, ...a } : { lado: outro, ...c };
        }
        ultimo = m.lado;
        if (m.conflito) conflitos++;
        somaD += m.d;
        colocados[m.lado].push({ x: it.x, x0: m.x0, x1: m.x1, d: m.d, h: it.caixa.h });
        out[i] = m;
      }
      const ext = l => colocados[l].reduce((mx, k) => Math.max(mx, k.d + k.h), 0);
      return { out, conflitos, score: conflitos * 1e6 + ext('acima') + ext('abaixo') + somaD * 0.05 };
    }

    function otimizar() {
      let melhor = tentar(0, 0, null, 0);
      const testar = r => { if (r.score < melhor.score - 1e-6) melhor = r; };
      testar(tentar(1, 0, null, 0));
      testar(tentar(0, 0, null, 1)); testar(tentar(1, 0, null, 1));
      testar(tentar(0, 0, null, 2)); testar(tentar(1, 0, null, 2));
      if (cfg.posicao === 'auto') {
        const rnd = mulberry32(12345);
        const tentativas = n <= 40 ? 40 : n <= 120 ? 10 : n <= 250 ? 4 : 2;
        for (let t = 0; t < tentativas; t++) testar(tentar(t % 2, 20 + (t % 5) * 18, rnd, t % 4 === 3 ? 1 : 0));
      }
      return melhor;
    }

    // O resultado do posicionamento automático é reaproveitado enquanto só os ajustes manuais mudam (arrastar).
    const chave = JSON.stringify([cfg.posicao, cfg.alinhamento, cfg.deslocarCaixas, gap, d0, raio,
      itens.map(it => [it.x.toFixed(1), it.caixa ? it.caixa.w.toFixed(1) + 'x' + it.caixa.h.toFixed(1) : 0, (ajustes[it.ev.id] || {}).lado || ''])]);
    let melhorTentativa;
    if (memo.chave === chave) melhorTentativa = memo.valor;
    else { melhorTentativa = otimizar(); memo.chave = chave; memo.valor = melhorTentativa; }

    itens.forEach((it, i) => {
      const m = melhorTentativa.out[i];
      it.lado = m.lado; it.d = m.d; it.conflito = m.conflito; it.dxAuto = m.s || 0;
      if (m.conflito) aviso.conflitos++;
    });

    // 3) Geometria final, já com os ajustes manuais (arrastar / comprimento do traço)
    itens.forEach(it => {
      const aj = ajustes[it.ev.id] || {};
      it.dAuto = it.d;
      it.d = Math.max(raio + 6, it.d + (aj.dd || 0));
      if (!it.caixa) return;
      const dx = aj.dx || 0, h = it.caixa.h;
      it.box = { x: it.bx0 + (it.dxAuto || 0) + dx, y: it.lado === 'acima' ? -(it.d + h) : it.d, w: it.caixa.w, h };
    });

    const xs = itens.map(i => i.x);
    const alturaMax = l => itens.reduce((mx, i) => (i.caixa && i.lado === l ? Math.max(mx, i.d + i.caixa.h) : mx), 0);
    return {
      itens, medir, aviso, extensao: { acima: alturaMax('acima'), abaixo: alturaMax('abaixo') },
      eixo: { x1: Math.min(...xs) - cfg.extEsq, x2: Math.max(...xs) + cfg.extDir, y: 0 }
    };
  }

  /**
   * Comprimento sugerido: procura o menor comprimento (em passos de ~8%) em que não há conflitos
   * e os textos ocupam no máximo dois níveis de cada lado.
   */
  function sugerirComprimento(eventos, cfg, medir) {
    const n = eventos.length;
    if (n < 2) return 600;
    const base = Math.max(900, Math.round(((n - 1) * (cfg.larguraTexto + 2 * cfg.padX + cfg.espacamento) * 0.45) / 50) * 50);
    const trabalho = Object.assign({}, cfg);
    let L = base, ultimo = base;
    for (let i = 0; i < 18; i++) {
      trabalho.comprimento = L;
      const r = calcular(eventos, trabalho, {}, medir);
      const hs = r.itens.filter(it => it.caixa).map(it => it.caixa.h).sort((a, b) => a - b);
      const hm = hs.length ? hs[Math.floor(hs.length / 2)] : 80;
      const limite = Math.max(cfg.tracoBase, cfg.raioPonto + 8) + 2 * (hm + cfg.espacamento);
      ultimo = L;
      if (!r.aviso.conflitos && r.extensao.acima <= limite && r.extensao.abaixo <= limite) break;
      L = Math.round(L * 1.12 / 50) * 50;
      if (L > base * 2.2) break;
    }
    return ultimo;
  }

  function medirData(ev, cfg, medir) {
    return medir(g.Dados.formatarData(ev.ms, ev.precisao, cfg.formatoData, ev.textoData) || '', cfg.tamData, true);
  }

  g.Layout = { medirData, FONTES, fonteCss, criarMedidor, quebrar, montarCaixa, calcular, sugerirComprimento };
})(typeof window !== 'undefined' ? window : globalThis);
