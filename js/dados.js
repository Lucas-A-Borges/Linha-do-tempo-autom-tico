/* ==========================================================================
   dados.js — Leitura de planilhas (XLSX/CSV), interpretação de datas e
   geração da lista de eventos. Não conhece coordenadas nem desenho.
   ========================================================================== */
(function (g) {
  'use strict';

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MESES_ABR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const ALIAS_EN = { feb: 1, apr: 3, may: 4, aug: 7, sep: 8, oct: 9, dec: 11 };
  const pad = n => String(n).padStart(2, '0');
  const semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /* ---------- Datas ---------- */
  function criarData(a, m, d) {
    if (a < 1000 || a > 2999) return null;
    const dt = new Date(Date.UTC(a, m, d));
    if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
    return dt.getTime();
  }

  function mesPorNome(txt) {
    const t = semAcento(txt.toLowerCase()).slice(0, 3);
    const i = MESES_ABR.indexOf(t);
    if (i >= 0) return i;
    return t in ALIAS_EN ? ALIAS_EN[t] : -1;
  }

  function resultado(ms, precisao) {
    return ms == null ? { ok: false, vazio: false } : { ok: true, ms, precisao };
  }

  /** Interpreta um valor de célula como data. Retorna {ok, ms, precisao:'dia'|'mes'|'ano'}. */
  function parseData(v) {
    if (v == null) return { ok: false, vazio: true };
    const s = String(v).trim();
    if (!s) return { ok: false, vazio: true };
    let m;

    if (/^\d{4}$/.test(s)) return resultado(criarData(+s, 0, 1), 'ano');

    if (/^\d+([.,]\d+)?$/.test(s)) { // número de série do Excel
      const n = parseFloat(s.replace(',', '.'));
      if (n >= 10000 && n < 2958466) return resultado(Math.round((Math.floor(n) - 25569) * 86400000), 'dia');
      return { ok: false, vazio: false };
    }
    if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:\D.*)?$/))) {
      let a = +m[3];
      if (m[3].length === 2) a += a < 70 ? 2000 : 1900;
      return resultado(criarData(a, +m[2] - 1, +m[1]), 'dia');
    }
    if ((m = s.match(/^(\d{4})[\/\-.](\d{1,2})(?:[\/\-.](\d{1,2}))?(?:[T\s].*)?$/))) {
      return m[3] ? resultado(criarData(+m[1], +m[2] - 1, +m[3]), 'dia') : resultado(criarData(+m[1], +m[2] - 1, 1), 'mes');
    }
    if ((m = s.match(/^(\d{1,2})[\/\-.](\d{4})$/))) return resultado(criarData(+m[2], +m[1] - 1, 1), 'mes');

    const t = semAcento(s.toLowerCase());
    if ((m = t.match(/^(?:(\d{1,2})\s*(?:de|\/|-|\s)?\s*)?([a-z]{3,9})\.?\s*(?:de|\/|-|,)?\s*(\d{4})$/))) {
      const mes = mesPorNome(m[2]);
      if (mes >= 0) return m[1] ? resultado(criarData(+m[3], mes, +m[1]), 'dia') : resultado(criarData(+m[3], mes, 1), 'mes');
    }
    return { ok: false, vazio: false };
  }

  const FORMATOS_DATA = [
    ['dd/mm/aaaa', '15/03/2024'],
    ['dd/mm/aa', '15/03/24'],
    ['mm/aaaa', '03/2024'],
    ['aaaa', '2024'],
    ['dd mmm aaaa', '15 mar 2024'],
    ['dd mmm', '15 mar'],
    ['mmm/aaaa', 'mar/2024'],
    ['dd de mmmm de aaaa', '15 de março de 2024'],
    ['original', 'Como está na planilha']
  ];

  function formatarData(ms, precisao, formato, textoOriginal) {
    if (formato === 'original') return textoOriginal || '';
    const d = new Date(ms);
    const a = d.getUTCFullYear(), m = d.getUTCMonth(), dia = d.getUTCDate();
    if (precisao === 'ano') return String(a);
    const soMes = precisao === 'mes';
    switch (formato) {
      case 'dd/mm/aaaa': return soMes ? `${pad(m + 1)}/${a}` : `${pad(dia)}/${pad(m + 1)}/${a}`;
      case 'dd/mm/aa': return soMes ? `${pad(m + 1)}/${String(a).slice(2)}` : `${pad(dia)}/${pad(m + 1)}/${String(a).slice(2)}`;
      case 'mm/aaaa': return `${pad(m + 1)}/${a}`;
      case 'aaaa': return String(a);
      case 'dd mmm aaaa': return soMes ? `${MESES_ABR[m]} ${a}` : `${dia} ${MESES_ABR[m]} ${a}`;
      case 'dd mmm': return soMes ? MESES_ABR[m] : `${dia} ${MESES_ABR[m]}`;
      case 'mmm/aaaa': return `${MESES_ABR[m]}/${a}`;
      case 'dd de mmmm de aaaa': return soMes ? `${MESES[m]} de ${a}` : `${dia} de ${MESES[m]} de ${a}`;
      default: return `${pad(dia)}/${pad(m + 1)}/${a}`;
    }
  }

  /** Texto curto para o intervalo entre duas datas (em ms). */
  function formatarIntervalo(msDif) {
    const dias = Math.round(Math.abs(msDif) / 86400000);
    if (dias === 0) return 'mesmo dia';
    if (dias < 45) return dias === 1 ? '1 dia' : dias + ' dias';
    if (dias < 700) { const mm = Math.round(dias / 30.44); return mm === 1 ? '1 mês' : mm + ' meses'; }
    const anos = Math.round(dias / 365.25 * 10) / 10;
    return String(anos).replace('.', ',') + ' anos';
  }

  /* ---------- Leitura de arquivos ---------- */
  function decodificar(buf) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { return new TextDecoder('windows-1252').decode(buf); }
  }

  function parseCSV(texto) {
    const t = texto.replace(/^\uFEFF/, '');
    const primeira = t.split(/\r?\n/).find(l => l.trim()) || '';
    const contar = d => { let n = 0, q = false; for (const ch of primeira) { if (ch === '"') q = !q; else if (!q && ch === d) n++; } return n; };
    const cand = [';', '\t', ','].map(d => [d, contar(d)]).sort((a, b) => b[1] - a[1])[0];
    const delim = cand[1] > 0 ? cand[0] : ',';
    const linhas = []; let linha = [], cel = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) {
        if (ch === '"') { if (t[i + 1] === '"') { cel += '"'; i++; } else q = false; } else cel += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { linha.push(cel); cel = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && t[i + 1] === '\n') i++;
        linha.push(cel); cel = ''; linhas.push(linha); linha = [];
      } else cel += ch;
    }
    if (cel !== '' || linha.length) { linha.push(cel); linhas.push(linha); }
    return linhas.filter(l => l.some(c => String(c).trim() !== ''));
  }

  function celulaParaTexto(c) {
    if (c instanceof Date) {
      const d = new Date(c.getTime() + 60000); // tolera pequenos desvios de fuso da biblioteca
      if (isNaN(d)) return '';
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    }
    return c == null ? '' : String(c);
  }

  /** Lê .xlsx/.xls/.csv. Retorna [{nome, linhas:[[texto,...],...]}] (uma entrada por planilha). */
  async function lerArquivo(file) {
    const buf = await file.arrayBuffer();
    if (/\.(csv|txt|tsv)$/i.test(file.name)) {
      return [{ nome: file.name, linhas: parseCSV(decodificar(buf)) }];
    }
    if (typeof XLSX === 'undefined') throw new Error('A biblioteca de leitura de Excel (lib/xlsx.full.min.js) não foi carregada.');
    const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
    return wb.SheetNames.map(n => {
      const raw = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: false });
      return { nome: n, linhas: raw.map(r => r.map(celulaParaTexto)) };
    }).filter(p => p.linhas.length);
  }

  /* ---------- Tabela e eventos ---------- */
  let proxId = 1;
  const novoId = () => proxId++;
  const ajustarProxId = n => { if (n >= proxId) proxId = n + 1; };

  function nomeColuna(i) { // A, B, ... Z, AA
    let s = '', n = i + 1;
    while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return 'Coluna ' + s;
  }

  /** Converte linhas brutas em tabela {colunas, linhas:[{id, v:[...]}]}. */
  function montarTabela(linhasBrutas, primeiraEhCabecalho) {
    const nCol = Math.max(1, ...linhasBrutas.map(l => l.length));
    let colunas, corpo;
    if (primeiraEhCabecalho && linhasBrutas.length) {
      colunas = Array.from({ length: nCol }, (_, i) => String(linhasBrutas[0][i] ?? '').trim() || nomeColuna(i));
      corpo = linhasBrutas.slice(1);
    } else {
      colunas = Array.from({ length: nCol }, (_, i) => nomeColuna(i));
      corpo = linhasBrutas;
    }
    const linhas = corpo.map(l => ({ id: novoId(), v: Array.from({ length: nCol }, (_, i) => String(l[i] ?? '')) }));
    return { colunas, linhas };
  }

  function detectarColunas(colunas) {
    const norm = colunas.map(c => semAcento(c.toLowerCase()));
    const achar = (re, excluir) => norm.findIndex((c, i) => !excluir.includes(i) && re.test(c));
    const usados = [];
    const data = achar(/^(data|date|dt\b|prazo|inicio|quando|dia)|\bdata\b/, usados); if (data >= 0) usados.push(data);
    const titulo = achar(/titulo|evento|marco|nome|title|atividade|assunto/, usados); if (titulo >= 0) usados.push(titulo);
    const descricao = achar(/descri|detalhe|resumo|description|texto|observ/, usados); if (descricao >= 0) usados.push(descricao);
    const categoria = achar(/categoria|tipo|grupo|area|status|fase|categ/, usados);
    const mapa = { data, titulo, descricao, categoria, extras: [] };
    const livres = () => colunas.map((_, i) => i).filter(i => ![mapa.data, mapa.titulo, mapa.descricao, mapa.categoria].includes(i));
    if (mapa.data < 0) mapa.data = 0;
    if (mapa.titulo < 0) mapa.titulo = livres()[0] ?? -1;
    if (mapa.descricao < 0) mapa.descricao = livres().find(i => i !== mapa.titulo) ?? -1;
    return mapa;
  }

  /**
   * Gera os eventos a partir da tabela.
   * Retorna {eventos (ordenados), ignorados:[{id, linha, motivo}], repetidas, categorias}
   */
  function gerarEventos(tabela, mapa) {
    const eventos = [], ignorados = [];
    tabela.linhas.forEach((lin, idx) => {
      if (lin.v.every(c => String(c).trim() === '')) return;
      const bruto = mapa.data >= 0 ? lin.v[mapa.data] : '';
      const r = parseData(bruto);
      if (!r.ok) {
        ignorados.push({ id: lin.id, linha: idx + 1, motivo: r.vazio ? 'Data vazia' : 'Data inválida: "' + String(bruto).slice(0, 30) + '"' });
        return;
      }
      const get = i => (i >= 0 && i < lin.v.length ? String(lin.v[i]).trim() : '');
      eventos.push({
        id: lin.id, linha: idx + 1, ms: r.ms, precisao: r.precisao, textoData: String(bruto).trim(),
        titulo: get(mapa.titulo), descricao: get(mapa.descricao), categoria: get(mapa.categoria),
        extras: (mapa.extras || []).filter(i => i < tabela.colunas.length).map(i => ({ rotulo: tabela.colunas[i], valor: get(i) }))
      });
    });
    eventos.sort((a, b) => a.ms - b.ms || a.linha - b.linha);
    let repetidas = 0;
    for (let i = 1; i < eventos.length; i++) if (eventos[i].ms === eventos[i - 1].ms) repetidas++;
    const categorias = [];
    eventos.forEach(e => { if (e.categoria && !categorias.includes(e.categoria)) categorias.push(e.categoria); });
    return { eventos, ignorados, repetidas, categorias };
  }

  /* ---------- Exemplo embutido (funciona sem arquivo) ---------- */
  const EXEMPLO = [
    ['Data', 'Marco', 'Descrição', 'Categoria', 'Responsável'],
    ['15/01/2024', 'Kick-off do projeto', 'Reunião inicial com patrocinadores e definição do escopo macro.', 'Gestão', 'Marina Costa'],
    ['02/02/2024', 'Levantamento de requisitos', 'Entrevistas com 12 áreas e consolidação do documento de requisitos funcionais e não funcionais.', 'Planejamento', 'Carlos Lima'],
    ['20/02/2024', 'Aprovação do escopo', 'Comitê executivo aprova o escopo, o cronograma e o orçamento.', 'Gestão', 'Marina Costa'],
    ['11/03/2024', 'Arquitetura definida', 'Desenho da arquitetura técnica e escolha das plataformas.', 'Tecnologia', 'Paulo Souza'],
    ['25/03/2024', 'Protótipo navegável', 'Protótipo de alta fidelidade validado com usuários-chave.', 'Design', 'Ana Beatriz'],
    ['25/03/2024', 'Contratação de fornecedor', 'Contrato assinado para infraestrutura em nuvem.', 'Gestão', 'Marina Costa'],
    ['22/04/2024', 'Início do desenvolvimento', 'Primeira sprint com a equipe completa.', 'Tecnologia', 'Paulo Souza'],
    ['17/06/2024', 'Entrega do módulo 1', 'Cadastros, autenticação e painel inicial entregues e homologados.', 'Tecnologia', 'Paulo Souza'],
    ['05/08/2024', 'Entrega do módulo 2', 'Relatórios, integrações com o ERP e rotinas de importação de dados legados, com validação cruzada das informações.', 'Tecnologia', 'Paulo Souza'],
    ['23/09/2024', 'Testes integrados', 'Testes de carga, segurança e aceite com usuários.', 'Qualidade', 'Renata Dias'],
    ['14/10/2024', 'Treinamento das equipes', 'Capacitação presencial em três unidades.', 'Planejamento', 'Carlos Lima'],
    ['18/11/2024', 'Go-live', 'Entrada em produção com suporte reforçado.', 'Gestão', 'Marina Costa'],
    ['02/12/2024', 'Estabilização', 'Correções e ajustes finos pós-implantação.', 'Qualidade', 'Renata Dias'],
    ['20/01/2025', 'Encerramento do projeto', 'Lições aprendidas e entrega formal à operação.', 'Gestão', 'Marina Costa']
  ];

  g.Dados = {
    MESES, MESES_ABR, FORMATOS_DATA, EXEMPLO,
    parseData, formatarData, formatarIntervalo, parseCSV, lerArquivo,
    montarTabela, detectarColunas, gerarEventos, novoId, ajustarProxId, nomeColuna
  };
})(typeof window !== 'undefined' ? window : globalThis);
