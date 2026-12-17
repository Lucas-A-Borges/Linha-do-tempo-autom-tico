/* ==========================================================================
   script.js — Interface: estado, painéis, interação (arrastar, zoom),
   projetos JSON e exportação. A lógica de cálculo está em js/*.js.
   ========================================================================== */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const clonar = o => JSON.parse(JSON.stringify(o));

  /* ------------------------------------------------------------------
     Configuração padrão
     ------------------------------------------------------------------ */
  const PADRAO = {
    modoEscala: 'proporcional', comprimento: 1600, extEsq: 50, extDir: 90, seta: true,
    espessuraLinha: 4, corLinha: '#1f2a44', intervalos: false,
    raioPonto: 9, corPonto: '#0b6e99', corBordaPonto: '#ffffff', espBordaPonto: 3,
    tracoBase: 44, espessuraTraco: 1.5, corTraco: '#8a97ad', tracoCorPonto: true, tracejado: false,
    posicao: 'auto', deslocarCaixas: true, alinhamento: 'centro', larguraTexto: 170, larguraFixa: false, espacamento: 10,
    fonte: 'Arial', tamData: 12, tamTitulo: 14, tamDesc: 12, maxLinhasDesc: 5, espBloco: 3,
    corData: '#0b6e99', dataCorPonto: true, corTitulo: '#14213d', corDesc: '#4a5568',
    estiloCaixa: 'cartao', corCaixa: '#ffffff', corBordaCaixa: '#d3d9e3', raioCaixa: 6, padX: 10, padY: 8,
    formatoData: 'dd/mm/aaaa',
    mostrar: { data: true, titulo: true, descricao: true, extras: true }, rotuloExtras: true, dataNaLinha: false,
    corFundo: '#ffffff', margem: 40, tituloDesenho: '', subtituloDesenho: '', tamTituloDesenho: 28, legenda: true,
    coresCategoria: {}, paleta: Desenho.PALETA.slice()
  };

  const TEMAS = {
    'Corporativo': { corLinha: '#1f2a44', corPonto: '#0b6e99', corBordaPonto: '#ffffff', espBordaPonto: 3, raioPonto: 9, espessuraLinha: 4, tracoCorPonto: true, corTraco: '#8a97ad',
      estiloCaixa: 'cartao', corCaixa: '#ffffff', corBordaCaixa: '#d3d9e3', raioCaixa: 6, corFundo: '#ffffff', corTitulo: '#14213d', corDesc: '#4a5568', corData: '#0b6e99', alinhamento: 'centro', paleta: Desenho.PALETA.slice() },
    'Escuro': { corLinha: '#94a3b8', corPonto: '#38bdf8', corBordaPonto: '#0f172a', espBordaPonto: 3, raioPonto: 9, espessuraLinha: 4, tracoCorPonto: true, corTraco: '#64748b',
      estiloCaixa: 'cartao', corCaixa: '#1e293b', corBordaCaixa: '#334155', raioCaixa: 6, corFundo: '#0f172a', corTitulo: '#f1f5f9', corDesc: '#a9b6ca', corData: '#38bdf8', alinhamento: 'centro',
      paleta: ['#38bdf8', '#4ade80', '#fb923c', '#c084fc', '#22d3ee', '#f87171', '#facc15', '#f472b6', '#818cf8', '#2dd4bf'] },
    'Minimalista': { corLinha: '#475569', corPonto: '#334155', corBordaPonto: '#ffffff', espBordaPonto: 2, raioPonto: 6, espessuraLinha: 2, tracoCorPonto: false, corTraco: '#cbd5e1',
      estiloCaixa: 'nenhuma', corFundo: '#ffffff', corTitulo: '#0f172a', corDesc: '#64748b', corData: '#334155', dataCorPonto: false, alinhamento: 'esquerda',
      paleta: ['#334155', '#0f766e', '#b45309', '#6d28d9', '#0369a1', '#b91c1c', '#4d7c0f', '#be185d', '#4338ca', '#115e59'] },
    'Vibrante': { corLinha: '#111827', corPonto: '#ef4444', corBordaPonto: '#ffffff', espBordaPonto: 4, raioPonto: 11, espessuraLinha: 6, tracoCorPonto: true, corTraco: '#9ca3af',
      estiloCaixa: 'cartao', corCaixa: '#ffffff', corBordaCaixa: '#e5e7eb', raioCaixa: 12, corFundo: '#fffbeb', corTitulo: '#111827', corDesc: '#4b5563', corData: '#ef4444', alinhamento: 'centro',
      paleta: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16'] }
  };

  /* ------------------------------------------------------------------
     Estado
     ------------------------------------------------------------------ */
  const E = {
    tabela: { colunas: [], linhas: [] },
    mapa: { data: 0, titulo: -1, descricao: -1, categoria: -1, extras: [] },
    cfg: clonar(PADRAO),
    ajustes: {},          // { idEvento: { dx, dd, lado } }
    sel: null,
    zoom: 0.5,
    planilhas: null, planilhaIdx: 0, cabecalho: true, nomeBase: 'linha-do-tempo',
    dados: { eventos: [], ignorados: [], repetidas: 0, categorias: [] },
    res: null, cena: null
  };

  /* ------------------------------------------------------------------
     Utilidades de interface
     ------------------------------------------------------------------ */
  function aviso(msg, tipo) {
    const d = document.createElement('div');
    d.className = 'aviso' + (tipo === 'erro' ? ' erro' : '');
    d.textContent = msg;
    $('avisos').appendChild(d);
    setTimeout(() => d.remove(), tipo === 'erro' ? 8000 : 4500);
  }

  function criar(tag, attrs, filhos) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'texto') e.textContent = v; else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v); });
    (filhos || []).forEach(f => e.appendChild(f));
    return e;
  }

  const obter = k => k.split('.').reduce((o, p) => o[p], E.cfg);
  const definir = (k, v) => { const ps = k.split('.'); const u = ps.pop(); ps.reduce((o, p) => o[p], E.cfg)[u] = v; };

  let pendente = false;
  function agendar() {
    if (pendente) return;
    pendente = true;
    requestAnimationFrame(() => { pendente = false; renderizar(); });
  }

  /* ------------------------------------------------------------------
     Painel de configurações (gerado a partir de um esquema)
     ------------------------------------------------------------------ */
  const OP_FONTES = Object.keys(Layout.FONTES).map(f => [f, f]);
  const SECOES = [
    { id: 'linha', titulo: 'Linha do tempo', aberto: true, campos: [
      { k: 'modoEscala', r: 'Distribuição dos pontos', t: 'sel', largo: true, op: [['proporcional', 'Proporcional às datas'], ['uniforme', 'Espaçamento uniforme']] },
      { k: 'comprimento', r: 'Comprimento da linha (px)', t: 'num', min: 300, max: 20000, passo: 50, largo: true },
      { t: 'botao', r: 'Sugerir comprimento para os dados', acao: 'sugerir', largo: true },
      { k: 'extEsq', r: 'Folga no início (px)', t: 'num', min: 0, max: 600, passo: 5 },
      { k: 'extDir', r: 'Folga no fim (px)', t: 'num', min: 0, max: 600, passo: 5 },
      { k: 'espessuraLinha', r: 'Espessura da linha', t: 'num', min: 1, max: 20, passo: 0.5 },
      { k: 'corLinha', r: 'Cor da linha', t: 'cor' },
      { k: 'seta', r: 'Seta no final da linha', t: 'check', largo: true },
      { k: 'intervalos', r: 'Mostrar o intervalo de tempo entre eventos', t: 'check', largo: true }
    ] },
    { id: 'pontos', titulo: 'Pontos', campos: [
      { k: 'raioPonto', r: 'Raio do ponto (px)', t: 'num', min: 3, max: 30, passo: 0.5 },
      { k: 'corPonto', r: 'Cor do ponto', t: 'cor' },
      { k: 'espBordaPonto', r: 'Espessura do contorno', t: 'num', min: 0, max: 10, passo: 0.5 },
      { k: 'corBordaPonto', r: 'Cor do contorno', t: 'cor' }
    ] },
    { id: 'tracos', titulo: 'Traços verticais', campos: [
      { k: 'tracoBase', r: 'Comprimento mínimo do traço (px)', t: 'num', min: 10, max: 500, passo: 2, largo: true },
      { k: 'espessuraTraco', r: 'Espessura', t: 'num', min: 0.5, max: 10, passo: 0.5 },
      { k: 'corTraco', r: 'Cor', t: 'cor' },
      { k: 'tracoCorPonto', r: 'Usar a cor do ponto (ou da categoria)', t: 'check', largo: true },
      { k: 'tracejado', r: 'Traço pontilhado', t: 'check', largo: true }
    ] },
    { id: 'textos', titulo: 'Posição e fonte dos textos', campos: [
      { k: 'posicao', r: 'Posição dos textos', t: 'sel', largo: true, op: [['auto', 'Automática (acima e abaixo, mais compacta)'], ['alternado', 'Alternada (acima / abaixo)'], ['acima', 'Somente acima'], ['abaixo', 'Somente abaixo']] },
      { k: 'alinhamento', r: 'Alinhamento do texto', t: 'sel', largo: true, op: [['centro', 'Centralizado no ponto'], ['esquerda', 'À esquerda do traço'], ['direita', 'À direita do traço']] },
      { k: 'deslocarCaixas', r: 'Deslocar caixas na horizontal para evitar sobreposição', t: 'check', largo: true },
      { k: 'larguraTexto', r: 'Largura máxima do texto (px)', t: 'num', min: 80, max: 600, passo: 5, largo: true },
      { k: 'larguraFixa', r: 'Todas as caixas com a mesma largura', t: 'check', largo: true },
      { k: 'espacamento', r: 'Espaço mínimo entre caixas (px)', t: 'num', min: 0, max: 80, passo: 1, largo: true },
      { k: 'fonte', r: 'Fonte', t: 'sel', largo: true, op: OP_FONTES },
      { k: 'tamData', r: 'Tamanho da data', t: 'num', min: 7, max: 40, passo: 0.5 },
      { k: 'tamTitulo', r: 'Tamanho do título', t: 'num', min: 7, max: 40, passo: 0.5 },
      { k: 'tamDesc', r: 'Tamanho da descrição', t: 'num', min: 7, max: 40, passo: 0.5 },
      { k: 'maxLinhasDesc', r: 'Máx. de linhas (0 = todas)', t: 'num', min: 0, max: 40, passo: 1 },
      { k: 'corData', r: 'Cor da data', t: 'cor' },
      { k: 'corTitulo', r: 'Cor do título', t: 'cor' },
      { k: 'corDesc', r: 'Cor da descrição', t: 'cor' },
      { k: 'dataCorPonto', r: 'Data na cor do ponto', t: 'check', largo: true }
    ] },
    { id: 'info', titulo: 'Informações exibidas', campos: [
      { k: 'mostrar.data', r: 'Data', t: 'check' },
      { k: 'mostrar.titulo', r: 'Título', t: 'check' },
      { k: 'mostrar.descricao', r: 'Descrição', t: 'check' },
      { k: 'mostrar.extras', r: 'Outros campos', t: 'check' },
      { k: 'dataNaLinha', r: 'Mostrar a data sobre a linha do tempo (fora da caixa)', t: 'check', largo: true },
      { k: 'rotuloExtras', r: 'Mostrar o nome da coluna nos outros campos', t: 'check', largo: true },
      { k: 'formatoData', r: 'Formato da data', t: 'sel', largo: true, op: Dados.FORMATOS_DATA.map(f => [f[0], f[0] === 'original' ? f[1] : f[0] + '  (' + f[1] + ')']) }
    ] },
    { id: 'caixa', titulo: 'Caixas de texto', campos: [
      { k: 'estiloCaixa', r: 'Estilo', t: 'sel', largo: true, op: [['cartao', 'Cartão com faixa de cor'], ['borda', 'Caixa com borda'], ['nenhuma', 'Somente texto']] },
      { k: 'corCaixa', r: 'Cor de fundo', t: 'cor' },
      { k: 'corBordaCaixa', r: 'Cor da borda', t: 'cor' },
      { k: 'raioCaixa', r: 'Arredondamento', t: 'num', min: 0, max: 30, passo: 1 },
      { k: 'padX', r: 'Margem interna horizontal', t: 'num', min: 0, max: 40, passo: 1 },
      { k: 'padY', r: 'Margem interna vertical', t: 'num', min: 0, max: 40, passo: 1 },
      { k: 'espBloco', r: 'Espaço entre data, título e descrição', t: 'num', min: 0, max: 20, passo: 1 }
    ] },
    { id: 'cores', titulo: 'Cores por categoria', custom: 'categorias' },
    { id: 'pagina', titulo: 'Página e título', campos: [
      { k: 'corFundo', r: 'Cor de fundo', t: 'cor' },
      { k: 'margem', r: 'Margem externa (px)', t: 'num', min: 0, max: 300, passo: 5 },
      { k: 'tituloDesenho', r: 'Título do desenho', t: 'texto', largo: true },
      { k: 'subtituloDesenho', r: 'Subtítulo', t: 'texto', largo: true },
      { k: 'tamTituloDesenho', r: 'Tamanho do título', t: 'num', min: 12, max: 90, passo: 1 },
      { k: 'legenda', r: 'Mostrar legenda das categorias', t: 'check' }
    ] }
  ];

  const CAMPOS = []; // {k, t, entrada, extra}

  function construirControles() {
    const raiz = $('controles');
    raiz.innerHTML = '';
    SECOES.forEach(sec => {
      const det = criar('details', { class: 'secao' });
      if (sec.aberto) det.open = true;
      det.appendChild(criar('summary', { texto: sec.titulo }));
      const corpo = criar('div', { class: 'secao-corpo' });
      det.appendChild(corpo);
      if (sec.custom === 'categorias') {
        corpo.appendChild(criar('div', { id: 'catCores' }));
      } else {
        const grade = criar('div', { class: 'grade' });
        sec.campos.forEach(c => grade.appendChild(criarCampo(c)));
        corpo.appendChild(grade);
      }
      raiz.appendChild(det);
    });
    sincronizarControles();
  }

  function criarCampo(c) {
    const wrap = criar('div', { class: c.largo ? 'largo' : '' });
    if (c.t === 'botao') {
      const b = criar('button', { class: 'btn pequeno', type: 'button', texto: c.r });
      b.style.margin = '6px 0';
      b.addEventListener('click', () => {
        if (c.acao === 'sugerir') {
          E.cfg.comprimento = Layout.sugerirComprimento(E.dados.eventos, cfgRender(), medidor(E.cfg.fonte));
          sincronizarControles(); renderizar(); ajustarLargura();
        }
      });
      wrap.appendChild(b);
      return wrap;
    }
    if (c.t === 'check') {
      const inp = criar('input', { type: 'checkbox' });
      inp.addEventListener('change', () => { definir(c.k, inp.checked); agendar(); });
      wrap.appendChild(criar('label', { class: 'check' }, [inp, criar('span', { texto: c.r })]));
      CAMPOS.push({ k: c.k, t: c.t, entrada: inp });
      return wrap;
    }
    const lab = criar('label', { class: 'campo' });
    lab.appendChild(criar('span', { texto: c.r }));
    if (c.t === 'sel') {
      const s = criar('select');
      c.op.forEach(o => s.appendChild(criar('option', { value: o[0], texto: o[1] })));
      s.addEventListener('change', () => { definir(c.k, s.value); agendar(); });
      lab.appendChild(s);
      CAMPOS.push({ k: c.k, t: c.t, entrada: s });
    } else if (c.t === 'cor') {
      const i = criar('input', { type: 'color' });
      i.addEventListener('input', () => { definir(c.k, i.value); agendar(); });
      lab.appendChild(criar('div', { class: 'cor-linha' }, [i]));
      CAMPOS.push({ k: c.k, t: c.t, entrada: i });
    } else if (c.t === 'texto') {
      const i = criar('input', { type: 'text' });
      i.addEventListener('input', () => { definir(c.k, i.value); agendar(); });
      lab.appendChild(i);
      CAMPOS.push({ k: c.k, t: c.t, entrada: i });
    } else if (c.t === 'num') {
      const r = criar('input', { type: 'range', min: c.min, max: c.max, step: c.passo });
      const n = criar('input', { type: 'number', min: c.min, max: c.max, step: c.passo });
      const aplicar = (v, origem) => {
        if (!isFinite(v)) return;
        v = Math.min(c.max, Math.max(c.min, v));
        definir(c.k, v);
        if (origem !== r) r.value = v;
        if (origem !== n) n.value = v;
        agendar();
      };
      r.addEventListener('input', () => aplicar(parseFloat(r.value), r));
      n.addEventListener('input', () => aplicar(parseFloat(n.value), n));
      n.addEventListener('change', () => { n.value = obter(c.k); });
      lab.appendChild(criar('div', { class: 'num-linha' }, [r, n]));
      CAMPOS.push({ k: c.k, t: c.t, entrada: r, extra: n });
    }
    wrap.appendChild(lab);
    return wrap;
  }

  function sincronizarControles() {
    CAMPOS.forEach(c => {
      const v = obter(c.k);
      if (c.t === 'check') c.entrada.checked = !!v;
      else { c.entrada.value = v; if (c.extra) c.extra.value = v; }
    });
  }

  function construirTemas() {
    const box = $('temas');
    Object.keys(TEMAS).forEach(nome => {
      const b = criar('button', { class: 'btn', type: 'button', texto: nome });
      b.addEventListener('click', () => {
        Object.assign(E.cfg, clonar(TEMAS[nome]));
        E.cfg.coresCategoria = {};
        sincronizarControles(); renderizar();
      });
      box.appendChild(b);
    });
  }

  /* ---------- Cores por categoria ---------- */
  let chaveCategorias = null;
  function atualizarCategorias() {
    const cats = E.dados.categorias;
    const usar = E.mapa.categoria >= 0;
    const chave = (usar ? '1' : '0') + '|' + cats.join('|') + '|' + E.cfg.paleta.join();
    if (chave === chaveCategorias) return;
    chaveCategorias = chave;
    const box = $('catCores');
    if (!box) return;
    box.innerHTML = '';
    if (!usar) { box.appendChild(criar('p', { class: 'nota', texto: 'Escolha uma coluna em "Categoria (define a cor)", no painel de dados, para colorir os eventos por grupo.' })); return; }
    if (!cats.length) { box.appendChild(criar('p', { class: 'nota', texto: 'A coluna escolhida não possui valores.' })); return; }
    cats.forEach((c, i) => {
      const atual = E.cfg.coresCategoria[c] || E.cfg.paleta[i % E.cfg.paleta.length];
      const inp = criar('input', { type: 'color', value: atual });
      inp.addEventListener('input', () => { E.cfg.coresCategoria[c] = inp.value; agendarSemCategorias(); });
      box.appendChild(criar('label', { class: 'campo' }, [criar('span', { texto: c }), criar('div', { class: 'cor-linha' }, [inp])]));
    });
  }
  function agendarSemCategorias() { agendar(); }

  /* ------------------------------------------------------------------
     Importação
     ------------------------------------------------------------------ */
  async function importar(arquivo) {
    try {
      const pl = await Dados.lerArquivo(arquivo);
      if (!pl.length || !pl.some(p => p.linhas.length)) throw new Error('O arquivo não contém dados.');
      E.cfg.tituloDesenho = ''; E.cfg.subtituloDesenho = '';
      E.planilhas = pl; E.nomeBase = arquivo.name.replace(/\.[^.]+$/, '') || 'linha-do-tempo';
      const s = $('selPlanilha'); s.innerHTML = '';
      pl.forEach((p, i) => s.appendChild(criar('option', { value: i, texto: p.nome + ' (' + p.linhas.length + ' linhas)' })));
      $('blocoPlanilha').hidden = pl.length < 2;
      aplicarPlanilha(0);
      aviso('Arquivo importado: ' + arquivo.name);
    } catch (e) {
      aviso('Não foi possível ler o arquivo. ' + (e.message || e), 'erro');
    }
  }

  function aplicarPlanilha(i) {
    E.planilhaIdx = i;
    definirTabela(Dados.montarTabela(E.planilhas[i].linhas, E.cabecalho));
  }

  function definirTabela(tabela, mapa) {
    E.tabela = tabela;
    E.mapa = mapa || Dados.detectarColunas(tabela.colunas);
    E.ajustes = {}; E.sel = null;
    E.cfg.comprimento = Layout.sugerirComprimento(Dados.gerarEventos(E.tabela, E.mapa).eventos, cfgRender(), medidor(E.cfg.fonte));
    sincronizarControles();
    renderMapa(); renderTabela(); renderizar(); ajustarLargura();
  }

  function carregarExemplo() {
    E.planilhas = null; $('blocoPlanilha').hidden = true; E.nomeBase = 'exemplo';
    E.cabecalho = true; $('chkCabecalho').checked = true;
    const t = Dados.montarTabela(Dados.EXEMPLO, true);
    const m = Dados.detectarColunas(t.colunas);
    m.extras = t.colunas.length > 4 ? [4] : [];
    E.cfg.tituloDesenho = 'Projeto Aurora — cronograma de marcos';
    E.cfg.subtituloDesenho = 'Janeiro de 2024 a janeiro de 2025';
    definirTabela(t, m);
  }

  function tabelaEmBranco() {
    E.planilhas = null; $('blocoPlanilha').hidden = true;
    E.cfg.tituloDesenho = ''; E.cfg.subtituloDesenho = '';
    definirTabela({ colunas: ['Data', 'Título', 'Descrição'], linhas: [{ id: Dados.novoId(), v: ['', '', ''] }] }, { data: 0, titulo: 1, descricao: 2, categoria: -1, extras: [] });
  }

  /* ------------------------------------------------------------------
     Colunas e tabela editável
     ------------------------------------------------------------------ */
  function renderMapa() {
    const cols = E.tabela.colunas, m = E.mapa, box = $('mapaColunas');
    box.innerHTML = '';
    const seletor = (rot, chave, opcional) => {
      const s = criar('select');
      if (opcional) s.appendChild(criar('option', { value: -1, texto: '(nenhuma)' }));
      cols.forEach((c, i) => s.appendChild(criar('option', { value: i, texto: c })));
      s.value = m[chave];
      s.addEventListener('change', () => {
        m[chave] = +s.value;
        m.extras = m.extras.filter(i => ![m.data, m.titulo, m.descricao, m.categoria].includes(i));
        renderMapa(); renderizar();
      });
      return criar('label', { class: 'campo' }, [criar('span', { texto: rot }), s]);
    };
    box.appendChild(seletor('Data', 'data', false));
    box.appendChild(seletor('Título', 'titulo', true));
    box.appendChild(seletor('Descrição', 'descricao', true));
    box.appendChild(seletor('Categoria (define a cor)', 'categoria', true));
    const livres = cols.map((c, i) => i).filter(i => ![m.data, m.titulo, m.descricao, m.categoria].includes(i));
    if (livres.length) {
      box.appendChild(criar('div', { class: 'nota', texto: 'Outros campos exibidos:' }));
      livres.forEach(i => {
        const c = criar('input', { type: 'checkbox' });
        c.checked = m.extras.includes(i);
        c.addEventListener('change', () => {
          m.extras = m.extras.filter(x => x !== i);
          if (c.checked) m.extras.push(i);
          m.extras.sort((a, b) => a - b);
          renderizar();
        });
        box.appendChild(criar('label', { class: 'check' }, [c, criar('span', { texto: cols[i] })]));
      });
    }
  }

  function renderTabela() {
    const t = $('tabela'), cols = E.tabela.colunas;
    t.innerHTML = '';
    const thead = criar('thead'), trh = criar('tr');
    trh.appendChild(criar('th', { class: 'n', texto: '#' }));
    cols.forEach((c, i) => {
      const inp = criar('input', { type: 'text', 'data-h': i, 'aria-label': 'Nome da coluna ' + (i + 1) });
      inp.value = c;
      trh.appendChild(criar('th', {}, [inp]));
    });
    trh.appendChild(criar('th', { class: 'n' }));
    thead.appendChild(trh); t.appendChild(thead);
    const tb = criar('tbody');
    E.tabela.linhas.forEach((l, idx) => tb.appendChild(criarLinha(l, idx)));
    t.appendChild(tb);
  }

  function criarLinha(l, idx) {
    const tr = criar('tr', { 'data-id': l.id });
    tr.appendChild(criar('td', { class: 'n', texto: idx + 1 }));
    l.v.forEach((v, c) => {
      const inp = criar('input', { type: 'text', 'data-c': c, 'aria-label': 'Linha ' + (idx + 1) + ', coluna ' + (c + 1) });
      inp.value = v;
      tr.appendChild(criar('td', {}, [inp]));
    });
    const b = criar('button', { type: 'button', 'data-del': l.id, title: 'Remover linha', 'aria-label': 'Remover linha ' + (idx + 1), texto: '×' });
    tr.appendChild(criar('td', { class: 'x' }, [b]));
    return tr;
  }

  function configurarTabela() {
    const t = $('tabela');
    t.addEventListener('input', e => {
      const inp = e.target;
      if (inp.dataset.h != null) { E.tabela.colunas[+inp.dataset.h] = inp.value; agendarMapa(); return; }
      if (inp.dataset.c != null) {
        const id = +inp.closest('tr').dataset.id;
        const lin = E.tabela.linhas.find(l => l.id === id);
        if (lin) { lin.v[+inp.dataset.c] = inp.value; agendar(); }
      }
    });
    t.addEventListener('focusin', e => {
      const tr = e.target.closest && e.target.closest('tbody tr');
      if (!tr) return;
      const id = +tr.dataset.id;
      if (E.sel !== id && E.dados.eventos.some(ev => ev.id === id)) { E.sel = id; renderizar(); centralizar(id); }
    });
    t.addEventListener('click', e => {
      const id = e.target.dataset && e.target.dataset.del;
      if (!id) return;
      E.tabela.linhas = E.tabela.linhas.filter(l => l.id !== +id);
      delete E.ajustes[+id];
      if (E.sel === +id) E.sel = null;
      renderTabela(); renderizar();
    });
  }
  let mapaPend = false;
  function agendarMapa() {
    if (mapaPend) return; mapaPend = true;
    setTimeout(() => { mapaPend = false; renderMapa(); renderizar(); }, 350);
  }

  function adicionarLinha() {
    const l = { id: Dados.novoId(), v: E.tabela.colunas.map(() => '') };
    E.tabela.linhas.push(l);
    const tb = $('tabela').tBodies[0];
    const tr = criarLinha(l, E.tabela.linhas.length - 1);
    tb.appendChild(tr);
    const inp = tr.querySelector('input[data-c]');
    if (inp) { inp.focus(); tr.scrollIntoView({ block: 'nearest' }); }
    renderizar();
  }

  /* ------------------------------------------------------------------
     Cálculo e desenho
     ------------------------------------------------------------------ */
  const medidores = {};
  const medidor = f => medidores[f] || (medidores[f] = Layout.criarMedidor(f));
  const cfgRender = () => Object.assign({}, E.cfg, { usarCategoria: E.mapa.categoria >= 0 });

  function calcularCena() {
    const cfg = cfgRender();
    E.res = Layout.calcular(E.dados.eventos, cfg, E.ajustes, medidor(cfg.fonte));
    E.cena = Desenho.montarCena(E.res, cfg, { selecionado: E.sel });
  }

  function renderizar() {
    E.dados = Dados.gerarEventos(E.tabela, E.mapa);
    if (E.sel != null && !E.dados.eventos.some(e => e.id === E.sel)) E.sel = null;
    calcularCena();
    pintar();
    atualizarResumo(); atualizarMarcasTabela(); atualizarCategorias(); atualizarPainelSel();
  }

  function renderLeve() {
    calcularCena(); pintar(); atualizarValoresSel();
  }

  function pintar() {
    const v = $('viewer'), sl = v.scrollLeft, st = v.scrollTop;
    if (!E.dados.eventos.length) {
      v.innerHTML = '<div class="vazio-msg"><div><strong>Nenhum evento para desenhar</strong>Importe uma planilha, carregue o exemplo ou preencha a tabela com datas válidas (por exemplo 15/03/2024).</div></div>';
      $('infoDesenho').textContent = '';
      return;
    }
    v.innerHTML = '<div class="folha">' + Desenho.paraSvg(E.cena, { interativo: true, escala: E.zoom }) + '</div>';
    v.scrollLeft = sl; v.scrollTop = st;
    const vb = E.cena.vb;
    $('infoDesenho').textContent = `Desenho: ${vb.w} × ${vb.h} px  ·  ${E.dados.eventos.length} eventos  ·  zoom ${Math.round(E.zoom * 100)}%`;
  }

  function atualizarResumo() {
    const d = E.dados, box = $('resumo');
    const fmt = e => Dados.formatarData(e.ms, e.precisao, 'dd/mm/aaaa', e.textoData);
    let h = '';
    if (d.eventos.length) {
      const a = d.eventos[0], z = d.eventos[d.eventos.length - 1];
      h += `<div class="ok"><b>${d.eventos.length}</b> evento(s) válido(s), de ${fmt(a)} a ${fmt(z)}` +
        (d.eventos.length > 1 ? ` (${Dados.formatarIntervalo(z.ms - a.ms)})` : '') + '.</div>';
    } else h += '<div class="ok">Nenhum evento válido ainda.</div>';
    if (d.ignorados.length) {
      const lista = d.ignorados.slice(0, 4).map(i => `<button type="button" data-foco="${i.id}">linha ${i.linha}: ${i.motivo.replace(/</g, '&lt;')}</button>`).join('; ');
      h += `<div class="alerta"><b>${d.ignorados.length} linha(s) fora do desenho.</b> ${lista}${d.ignorados.length > 4 ? '…' : ''}</div>`;
    }
    if (d.repetidas) h += `<div class="info">${d.repetidas} evento(s) com data repetida: os pontos são afastados e os textos ficam em alturas diferentes.</div>`;
    if (E.res && E.res.aviso.conflitos) h += `<div class="info">${E.res.aviso.conflitos} caixa(s) sem espaço livre; algum traço pode cruzar um texto. Aumente o comprimento da linha, reduza a largura do texto ou ajuste à mão.</div>`;
    if (E.res && E.res.aviso.estendida) h += '<div class="info">Pontos muito próximos foram afastados para não se sobrepor; a linha ficou um pouco maior que o comprimento configurado.</div>';
    box.innerHTML = h;
  }

  function atualizarMarcasTabela() {
    const inval = new Map(E.dados.ignorados.map(i => [i.id, i.motivo]));
    $('tabela').querySelectorAll('tbody tr').forEach(tr => {
      const id = +tr.dataset.id;
      tr.classList.toggle('invalida', inval.has(id));
      tr.classList.toggle('sel', id === E.sel);
      tr.title = inval.get(id) || '';
    });
  }

  function itemPorId(id) { return E.res && E.res.itens.find(i => i.ev.id === id); }

  function centralizar(id) {
    const it = itemPorId(id), v = $('viewer');
    if (!it) return;
    const cx = it.box ? it.box.x + it.box.w / 2 : it.x, cy = it.box ? it.box.y + it.box.h / 2 : 0;
    const vb = E.cena.vb, z = E.zoom;
    v.scrollTo({ left: (cx - vb.x) * z + 18 - v.clientWidth / 2, top: (cy - vb.y) * z + 18 - v.clientHeight / 2, behavior: 'smooth' });
  }

  /* ---------- Evento selecionado ---------- */
  function selecionar(id) { E.sel = id; renderizar(); }

  function atualizarPainelSel() {
    const box = $('painelSel');
    const it = E.sel != null ? itemPorId(E.sel) : null;
    if (!it) {
      box.className = 'sel-evento vazio';
      box.dataset.id = '';
      box.textContent = 'Clique em um evento no desenho ou na tabela para ajustar sua posição. Arrastar a caixa muda o comprimento do traço e a posição do texto.';
      return;
    }
    if (box.dataset.id !== String(E.sel)) {
      box.className = 'sel-evento';
      box.dataset.id = String(E.sel);
      box.innerHTML = '';
      box.appendChild(criar('h3', { texto: 'Evento selecionado' }));
      box.appendChild(criar('div', { class: 'sub', id: 'selTitulo' }));
      const sl = criar('select', { id: 'selLado' });
      [['auto', 'Automático'], ['acima', 'Acima da linha'], ['abaixo', 'Abaixo da linha']].forEach(o => sl.appendChild(criar('option', { value: o[0], texto: o[1] })));
      sl.addEventListener('change', () => {
        const aj = (E.ajustes[E.sel] = E.ajustes[E.sel] || {});
        if (sl.value === 'auto') delete aj.lado; else aj.lado = sl.value;
        renderizar();
      });
      box.appendChild(criar('label', { class: 'campo' }, [criar('span', { texto: 'Lado do texto' }), sl]));
      const mk = (id, rot, min, max, chave) => {
        const r = criar('input', { type: 'range', id, min, max, step: 1 });
        const n = criar('input', { type: 'number', id: id + 'N', min, max, step: 1 });
        const ap = v => {
          if (!isFinite(v)) return;
          const aj = (E.ajustes[E.sel] = E.ajustes[E.sel] || {});
          aj[chave] = v; r.value = v; n.value = v; renderLeve();
        };
        r.addEventListener('input', () => ap(parseFloat(r.value)));
        n.addEventListener('input', () => ap(parseFloat(n.value)));
        return criar('label', { class: 'campo' }, [criar('span', { texto: rot }), criar('div', { class: 'num-linha' }, [r, n])]);
      };
      box.appendChild(mk('selDx', 'Deslocar o texto na horizontal (px)', -800, 800, 'dx'));
      box.appendChild(mk('selDd', 'Alongar ou encurtar o traço (px)', -300, 900, 'dd'));
      const linha = criar('div', { class: 'botoes-linha' });
      const b1 = criar('button', { class: 'btn pequeno', type: 'button', texto: 'Restaurar posição automática' });
      b1.addEventListener('click', () => { delete E.ajustes[E.sel]; renderizar(); });
      const b2 = criar('button', { class: 'btn pequeno', type: 'button', texto: 'Desmarcar' });
      b2.addEventListener('click', () => selecionar(null));
      linha.appendChild(b1); linha.appendChild(b2);
      box.appendChild(linha);
    }
    atualizarValoresSel();
  }

  function atualizarValoresSel() {
    const box = $('painelSel');
    if (!box.dataset.id || E.sel == null) return;
    const it = itemPorId(E.sel); if (!it) return;
    const aj = E.ajustes[E.sel] || {};
    const f = Dados.formatarData(it.ev.ms, it.ev.precisao, E.cfg.formatoData, it.ev.textoData);
    const tit = $('selTitulo'); if (tit) tit.textContent = f + (it.ev.titulo ? ' — ' + it.ev.titulo : '');
    $('selLado').value = aj.lado || 'auto';
    const dx = Math.round(aj.dx || 0), dd = Math.round(aj.dd || 0);
    $('selDx').value = dx; $('selDxN').value = dx;
    $('selDd').value = dd; $('selDdN').value = dd;
  }

  /* ------------------------------------------------------------------
     Zoom e interação com o desenho
     ------------------------------------------------------------------ */
  function atualizarRotuloZoom() {
    const p = Math.round(E.zoom * 100);
    $('zRot').textContent = p + '%';
    $('zRange').value = Math.min(400, Math.max(5, p));
  }

  function definirZoom(z, cx, cy) {
    const v = $('viewer');
    z = Math.min(4, Math.max(0.05, z));
    const antes = E.zoom;
    if (cx == null) { cx = v.clientWidth / 2; cy = v.clientHeight / 2; }
    const ax = v.scrollLeft + cx - 18, ay = v.scrollTop + cy - 18;
    E.zoom = z;
    atualizarRotuloZoom();
    if (E.cena && E.dados.eventos.length) {
      pintar();
      v.scrollLeft = ax * (z / antes) - cx + 18;
      v.scrollTop = ay * (z / antes) - cy + 18;
    }
  }

  function ajustarLargura() {
    if (!E.cena || !E.dados.eventos.length) return;
    const z = ($('viewer').clientWidth - 40) / E.cena.vb.w;
    E.zoom = Math.min(1, Math.max(0.05, z));
    atualizarRotuloZoom(); pintar();
    $('viewer').scrollLeft = 0; $('viewer').scrollTop = 0;
  }

  let arraste = null, rafArraste = false;

  function configurarVisualizacao() {
    const v = $('viewer');

    v.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const alvo = e.target.closest && e.target.closest('[data-ev]');
      if (alvo && alvo.dataset.papel !== 'eixo') {
        const id = +alvo.dataset.ev, papel = alvo.dataset.papel;
        const it = itemPorId(id), aj = E.ajustes[id] || {};
        const mudou = E.sel !== id;
        E.sel = id;
        if (it && it.box && (papel === 'caixa' || papel === 'traco')) {
          arraste = { tipo: 'item', id, x: e.clientX, y: e.clientY, dx0: aj.dx || 0, dd0: aj.dd || 0, lado: it.lado, min: -(it.dAuto - E.cfg.raioPonto - 6), moveu: false };
        }
        if (mudou) renderizar();
      } else {
        arraste = { tipo: 'pan', x: e.clientX, y: e.clientY, sl: v.scrollLeft, st: v.scrollTop, moveu: false };
        v.classList.add('pan');
      }
      e.preventDefault();
    });

    document.addEventListener('pointermove', e => {
      if (!arraste) return;
      const dx = e.clientX - arraste.x, dy = e.clientY - arraste.y;
      if (!arraste.moveu && Math.hypot(dx, dy) < 3) return;
      arraste.moveu = true;
      if (arraste.tipo === 'pan') { v.scrollLeft = arraste.sl - dx; v.scrollTop = arraste.st - dy; return; }
      const z = E.zoom, aj = (E.ajustes[arraste.id] = E.ajustes[arraste.id] || {});
      aj.dx = Math.round((arraste.dx0 + dx / z) * 10) / 10;
      aj.dd = Math.max(arraste.min, Math.round((arraste.dd0 + (arraste.lado === 'acima' ? -dy : dy) / z) * 10) / 10);
      if (!rafArraste) { rafArraste = true; requestAnimationFrame(() => { rafArraste = false; if (arraste) renderLeve(); }); }
    });

    const fim = () => {
      if (!arraste) return;
      const a = arraste; arraste = null;
      v.classList.remove('pan');
      if (a.tipo === 'pan' && !a.moveu) { if (E.sel != null) selecionar(null); }
      else if (a.tipo === 'item') { renderizar(); }
      if (a.tipo === 'item' && a.moveu && E.sel != null) {
        const tr = $('tabela').querySelector(`tr[data-id="${E.sel}"]`); if (tr) tr.scrollIntoView({ block: 'nearest' });
      }
    };
    document.addEventListener('pointerup', fim);
    document.addEventListener('pointercancel', fim);

    v.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = v.getBoundingClientRect();
      definirZoom(E.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    document.addEventListener('keydown', e => {
      const t = e.target;
      if (E.sel == null || (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) || !/^Arrow/.test(e.key)) return;
      const it = itemPorId(E.sel); if (!it || !it.box) return;
      const passo = e.shiftKey ? 10 : 1;
      const aj = (E.ajustes[E.sel] = E.ajustes[E.sel] || {});
      if (e.key === 'ArrowLeft') aj.dx = (aj.dx || 0) - passo;
      if (e.key === 'ArrowRight') aj.dx = (aj.dx || 0) + passo;
      if (e.key === 'ArrowUp') aj.dd = (aj.dd || 0) + (it.lado === 'acima' ? passo : -passo);
      if (e.key === 'ArrowDown') aj.dd = (aj.dd || 0) + (it.lado === 'acima' ? -passo : passo);
      aj.dd = Math.max(-(it.dAuto - E.cfg.raioPonto - 6), aj.dd || 0);
      e.preventDefault(); renderizar();
    });

    $('zMenos').addEventListener('click', () => definirZoom(E.zoom / 1.25));
    $('zMais').addEventListener('click', () => definirZoom(E.zoom * 1.25));
    $('zRange').addEventListener('input', e => definirZoom(+e.target.value / 100));
    $('z100').addEventListener('click', () => definirZoom(1));
    $('zAjustar').addEventListener('click', ajustarLargura);
    $('btnResetTodos').addEventListener('click', () => {
      if (!Object.keys(E.ajustes).length) { aviso('Não há ajustes manuais para descartar.'); return; }
      if (confirm('Descartar todos os ajustes manuais e refazer o posicionamento automático?')) { E.ajustes = {}; renderizar(); }
    });
    $('btnTogDados').addEventListener('click', () => $('app').classList.toggle('sem-dados'));
    $('btnTogConfig').addEventListener('click', () => $('app').classList.toggle('sem-config'));

    $('resumo').addEventListener('click', e => {
      const id = e.target.dataset && e.target.dataset.foco;
      if (!id) return;
      const tr = $('tabela').querySelector(`tr[data-id="${id}"]`);
      if (tr) { tr.scrollIntoView({ block: 'center' }); const inp = tr.querySelector(`input[data-c="${E.mapa.data}"]`); if (inp) inp.focus(); }
    });
  }

  /* ------------------------------------------------------------------
     Projeto (JSON)
     ------------------------------------------------------------------ */
  function mesclarCfg(base, entrada) {
    const r = {};
    Object.keys(base).forEach(k => {
      const b = base[k], e = entrada ? entrada[k] : undefined;
      if (k === 'coresCategoria') r[k] = (e && typeof e === 'object') ? e : {};
      else if (Array.isArray(b)) r[k] = Array.isArray(e) && e.length ? e : b.slice();
      else if (b && typeof b === 'object') r[k] = mesclarCfg(b, e);
      else r[k] = typeof e === typeof b ? e : b;
    });
    return r;
  }

  function salvarProjeto() {
    const proj = {
      app: 'linhas-do-tempo', versao: 1,
      dados: E.tabela, mapa: E.mapa, config: E.cfg, ajustes: E.ajustes, zoom: E.zoom, nomeBase: E.nomeBase
    };
    Exportar.baixar(new Blob([JSON.stringify(proj, null, 1)], { type: 'application/json' }), (E.nomeBase || 'linha-do-tempo') + '.projeto.json');
    aviso('Projeto salvo.');
  }

  function abrirProjeto(arquivo) {
    const leitor = new FileReader();
    leitor.onload = () => {
      try {
        const p = JSON.parse(leitor.result);
        if (!p || p.app !== 'linhas-do-tempo' || !p.dados || !Array.isArray(p.dados.colunas) || !Array.isArray(p.dados.linhas)) throw new Error('Este arquivo não é um projeto deste aplicativo.');
        const nCol = p.dados.colunas.length;
        const linhas = p.dados.linhas.map(l => ({ id: +l.id, v: Array.from({ length: nCol }, (_, i) => String((l.v || [])[i] ?? '')) }));
        const ids = new Set();
        linhas.forEach(l => { if (!isFinite(l.id) || ids.has(l.id)) l.id = Dados.novoId(); ids.add(l.id); Dados.ajustarProxId(l.id); });
        E.tabela = { colunas: p.dados.colunas.map(String), linhas };
        const m = p.mapa || {};
        const ok = i => Number.isInteger(i) && i >= -1 && i < nCol;
        E.mapa = { data: ok(m.data) && m.data >= 0 ? m.data : 0, titulo: ok(m.titulo) ? m.titulo : -1, descricao: ok(m.descricao) ? m.descricao : -1, categoria: ok(m.categoria) ? m.categoria : -1, extras: (m.extras || []).filter(i => ok(i) && i >= 0) };
        E.cfg = mesclarCfg(PADRAO, p.config);
        E.ajustes = {};
        Object.keys(p.ajustes || {}).forEach(k => { if (ids.has(+k)) E.ajustes[k] = p.ajustes[k]; });
        E.sel = null; E.planilhas = null; $('blocoPlanilha').hidden = true;
        E.nomeBase = p.nomeBase || 'linha-do-tempo';
        sincronizarControles(); renderMapa(); renderTabela(); renderizar();
        E.zoom = isFinite(p.zoom) ? Math.min(4, Math.max(0.05, p.zoom)) : 0.5;
        atualizarRotuloZoom(); pintar();
        aviso('Projeto aberto: dados, configurações e ajustes manuais restaurados.');
      } catch (e) { aviso('Não foi possível abrir o projeto. ' + e.message, 'erro'); }
    };
    leitor.onerror = () => aviso('Não foi possível ler o arquivo.', 'erro');
    leitor.readAsText(arquivo);
  }

  /* ------------------------------------------------------------------
     Exportação
     ------------------------------------------------------------------ */
  function configurarExportacao() {
    const dlg = $('dlgExportar');
    const atualizarNota = () => {
      const f = document.querySelector('input[name=fmt]:checked').value;
      $('expEscalaBloco').style.display = f === 'png' ? '' : 'none';
      $('expNota').textContent = f === 'pdf'
        ? 'O PDF é vetorial e usa as fontes padrão Helvetica, Times ou Courier. Com Arial, Georgia/Times New Roman ou Courier New a correspondência com a tela é exata; outras fontes podem variar levemente.'
        : f === 'png' ? 'Resoluções muito altas são reduzidas automaticamente se ultrapassarem o limite do navegador.'
        : 'O SVG usa a fonte escolhida; abra-o em um computador que tenha essa fonte instalada.';
    };
    document.querySelectorAll('input[name=fmt]').forEach(r => r.addEventListener('change', atualizarNota));
    $('btnExportar').addEventListener('click', () => {
      if (!E.dados.eventos.length) { aviso('Não há eventos válidos para exportar.', 'erro'); return; }
      $('expNome').value = (E.nomeBase || 'linha-do-tempo').replace(/[\\/:*?"<>|]+/g, '-');
      atualizarNota(); dlg.showModal();
    });
    $('btnConfExport').addEventListener('click', async () => {
      const fmt = document.querySelector('input[name=fmt]:checked').value;
      const nome = ($('expNome').value.trim() || 'linha-do-tempo').replace(/[\\/:*?"<>|]+/g, '-');
      const transp = $('expTransp').checked;
      dlg.close();
      try {
        calcularCena();
        if (fmt === 'svg') { Exportar.svg(E.cena, nome, { transparente: transp }); aviso('SVG exportado.'); }
        else if (fmt === 'png') {
          const r = await Exportar.png(E.cena, nome, { escala: +$('expEscala').value, transparente: transp });
          aviso('PNG exportado (' + r.largura + ' × ' + r.altura + ' px).' + (r.reduzida ? ' A resolução foi reduzida para caber no limite do navegador.' : ''));
        } else {
          const r = await Exportar.pdf(E.cena, nome, E.cfg.fonte, { transparente: transp });
          aviso('PDF exportado.' + (r.reduzida ? ' O desenho foi reduzido para caber no tamanho máximo de página do PDF.' : ''));
        }
      } catch (e) { aviso('Falha na exportação: ' + (e.message || e), 'erro'); }
    });
  }

  /* ------------------------------------------------------------------
     Inicialização
     ------------------------------------------------------------------ */
  function iniciar() {
    construirTemas();
    construirControles();
    configurarTabela();
    configurarVisualizacao();
    configurarExportacao();

    $('arqPlanilha').addEventListener('change', e => { if (e.target.files[0]) importar(e.target.files[0]); e.target.value = ''; });
    $('selPlanilha').addEventListener('change', e => aplicarPlanilha(+e.target.value));
    $('chkCabecalho').addEventListener('change', e => {
      E.cabecalho = e.target.checked;
      if (E.planilhas) aplicarPlanilha(E.planilhaIdx);
      else aviso('A opção vale para o próximo arquivo importado.');
    });
    $('btnExemplo').addEventListener('click', carregarExemplo);
    $('btnVazia').addEventListener('click', tabelaEmBranco);
    $('btnAddLinha').addEventListener('click', adicionarLinha);
    $('btnSalvarProj').addEventListener('click', salvarProjeto);
    $('btnAbrirProj').addEventListener('click', () => $('arqProjeto').click());
    $('arqProjeto').addEventListener('change', e => { if (e.target.files[0]) abrirProjeto(e.target.files[0]); e.target.value = ''; });

    const zona = $('areaSoltar'), painel = $('pDados');
    ['dragenter', 'dragover'].forEach(n => painel.addEventListener(n, e => { e.preventDefault(); zona.classList.add('sobre'); }));
    ['dragleave', 'drop'].forEach(n => painel.addEventListener(n, e => { e.preventDefault(); zona.classList.remove('sobre'); }));
    painel.addEventListener('drop', e => {
      const f = e.dataTransfer && e.dataTransfer.files[0];
      if (!f) return;
      if (/\.json$/i.test(f.name)) abrirProjeto(f); else importar(f);
    });
    window.addEventListener('resize', () => { /* a área rolável se ajusta sozinha */ });

    carregarExemplo();
  }

  // Interface para testes automatizados
  window.__app = { E, renderizar, importar, abrirProjeto, definirZoom, ajustarLargura };

  iniciar();
})();
