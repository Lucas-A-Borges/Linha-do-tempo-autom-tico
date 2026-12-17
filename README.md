# GERADOR DE LINHAS DO TEMPO
==========================

COMO USAR
1. Extraia o ZIP em qualquer pasta.
2. Dê dois cliques em index.html (Chrome ou Edge). Não precisa instalar nada nem ter internet.
3. Clique em "Importar planilha" e escolha um .xlsx ou .csv (há exemplos na pasta), ou use "Carregar exemplo".

ESTRUTURA
index.html, style.css, script.js   interface
js/dados.js      leitura de XLSX/CSV, datas e eventos
js/layout.js     cálculo das coordenadas e posicionamento
js/desenho.js    cena de primitivas -> SVG
js/exportar.js   SVG, PNG e PDF (a mesma cena exibida na tela)
lib/             SheetJS (xlsx), jsPDF e svg2pdf (locais, offline)

LIMITAÇÕES
- Exportação para PowerPoint ainda NÃO existe. A arquitetura está pronta: um exportador pode
  ler Desenho.montarCena (linhas, círculos, retângulos, textos) em js/exportar.js.
  O SVG exportado já pode ser aberto no PowerPoint (Inserir > Imagem; "Converter em forma").
- PDF vetorial usa fontes padrão (Helvetica/Times/Courier). Com Arial, Georgia/Times New Roman
  ou Courier New a correspondência com a tela é exata; outras fontes variam levemente.
- Datas aceitas: dd/mm/aaaa, aaaa-mm-dd, mm/aaaa, aaaa, "mar/2024", "15 de março de 2024".
  Linhas com data vazia/inválida são marcadas em vermelho e não entram no desenho.
- Imagens PNG muito grandes são reduzidas automaticamente ao limite do navegador.
- Não há desfazer (Ctrl+Z); use "Restaurar posição automática" por evento ou "Refazer posições".
- Testado em Chrome headless (Chromium); não foi testado em Edge/Windows real.
