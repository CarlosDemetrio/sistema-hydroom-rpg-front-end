/** A folha de papel. Usa só as cores --papel-*, tiradas do par claro do tema, e nunca as da tela. */
export const ESTILO_DA_FOLHA = `
  .papel {
    --papel-meio: color-mix(in srgb, var(--papel-linha) 45%, #fff);
    color: var(--papel-texto);
    font-family: var(--app-fonte, system-ui, sans-serif);
    font-size: 11pt;
    line-height: 1.38;
    color-scheme: light;
    -webkit-text-size-adjust: 100%;
    text-size-adjust: 100%;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
    font-variant-numeric: tabular-nums;
  }
  .papel.tinta { --papel-meio: #fff; }
  .papel *, .papel *::before, .papel *::after { box-sizing: border-box; }
  .papel :is(h1, h2, h3, p, ul, dl, dd) { margin: 0; padding: 0; list-style: none; }
  .papel p { line-height: inherit; }
  .papel :is(h1, h2, h3) { color: inherit; line-height: 1.15; }

  .papel .a4 {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 210mm;
    height: 297mm;
    overflow: hidden;
    background: #fff;
  }
  .papel .corpo { flex: 1; min-height: 0; margin: 0 11mm; padding-top: 4mm; }
  .papel .rodape {
    flex: none;
    display: flex;
    justify-content: space-between;
    gap: 6mm;
    margin: 2mm 11mm 6mm;
    padding-top: 1.5mm;
    border-top: 1px solid var(--papel-linha);
    font-size: 10pt;
    color: var(--papel-apoio);
  }
  .papel .rodape span:first-child { min-width: 0; overflow-wrap: anywhere; }
  .papel .rodape span:last-child { flex: none; }
  /* O número só entra depois de medir: sem isto o rodapé vazio mediria menos do que ocupa */
  .papel .rodape span:last-child::before { content: '\\200b'; }

  /* Topo da primeira folha e das outras */
  .papel .topo { flex: none; background: var(--papel-faixa); color: var(--papel-faixa-texto); }
  .papel .topo.capa { padding: 8mm 11mm 4mm; display: flex; align-items: center; gap: 6mm; }
  .papel .topo.curto { padding: 5mm 11mm 1.5mm; font: var(--app-peso-titulo, 700) 15pt/1.2 var(--app-fonte-titulo, serif); }
  .papel .retrato { flex: none; width: 27mm; height: 27mm; }
  .papel .retrato .quadro { position: relative; width: 64px; height: 64px; transform: scale(1.594); transform-origin: 0 0; }
  .papel .retrato svg, .papel .retrato img { position: absolute; inset: 0; display: block; width: 64px; height: 64px; object-fit: cover; }
  .papel .retrato path { fill: var(--papel-traco); stroke: var(--papel-contorno); stroke-width: 1.5; }
  .papel .retrato text { fill: var(--papel-faixa); font: var(--app-peso-titulo, 700) 32px var(--app-fonte-titulo, serif); }
  .papel .capa .quem { flex: 1; min-width: 0; }
  .papel .capa h1 { font: var(--app-peso-titulo, 700) 33pt/1.05 var(--app-fonte-titulo, serif); overflow-wrap: anywhere; }
  .papel .capa .apelido { font-size: 14pt; line-height: 1.25; color: var(--papel-faixa-apoio); }
  .papel .capa .origem { margin-top: 1mm; font-size: 13pt; font-weight: 600; }
  .papel .capa .nivel { flex: none; text-align: center; line-height: 1; }
  .papel .capa .nivel b { display: block; font-size: 38pt; font-weight: 600; }
  .papel .capa .nivel span { font-size: 11pt; color: var(--papel-faixa-apoio); }
  .papel.tinta .topo.capa { border-bottom: 2.5px solid #000; }
  .papel.tinta .topo.curto { border-bottom: 1.5px solid #000; }
  .papel.tinta .retrato text { fill: #000; }
  .papel.tinta app-beira { display: none !important; }

  /* Blocos */
  .papel .bloco + .bloco, .papel .bloco + .anotar { margin-top: 4.2mm; }
  .papel .bloco h2 { font: var(--app-peso-titulo, 700) 17pt/1.15 var(--app-fonte-titulo, serif); }
  .papel .bloco h2 small { font: 400 10.5pt var(--app-fonte, sans-serif); color: var(--papel-apoio); }
  .papel .bloco > app-traco-titulo { display: block; max-width: 400px; margin: .3mm 0 1.6mm; }
  .papel.tinta .bloco > app-traco-titulo { max-width: none; height: 0 !important; margin: 1mm 0 2mm; border-top: 1.5px solid #000; overflow: hidden; }
  .papel .bloco h3 { font-size: 11.5pt; font-weight: 600; }
  .papel .apoio { color: var(--papel-apoio); font-size: 10.5pt; }

  .papel .identidade { display: flex; flex-wrap: wrap; gap: 1.5mm 7mm; }
  .papel .identidade div { min-width: 0; overflow-wrap: anywhere; }
  .papel .identidade dt { display: inline; color: var(--papel-apoio); font-size: 10.5pt; }
  .papel .identidade dd { display: inline; font-weight: 600; margin-left: 1mm !important; }
  .papel .condicoes { margin-top: 2.5mm !important; padding: 1.5mm 3mm !important; border: 1.5px solid var(--papel-vida); border-radius: 1.5mm; font-weight: 600; }

  /* Atributos: o número dentro do emblema do tema */
  .papel .atributos { display: grid; grid-template-columns: repeat(auto-fit, minmax(24mm, 1fr)); gap: 3mm 1mm; }
  .papel .atributos > li { text-align: center; min-width: 0; }
  .papel .atributos svg { display: block; width: 23mm; height: 23mm; margin: 0 auto .8mm; }
  .papel .atributos path { fill: var(--papel-emblema); stroke: var(--papel-contorno); stroke-width: 1.8; }
  .papel .atributos text { fill: var(--papel-emblema-texto); font-weight: 600; text-anchor: middle; font-family: var(--app-fonte, sans-serif); }
  .papel .atributos .nome { display: block; font-size: 11pt; font-weight: 600; line-height: 1.15; overflow-wrap: anywhere; }
  .papel .atributos .impeto { display: block; font-size: 10.5pt; line-height: 1.3; }
  .papel .atributos .impeto b { font-size: 12.5pt; font-weight: 600; }

  /* Vida, essência e as partes do corpo */
  .papel .saude { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 5mm; }
  .papel .saude.com-partes { grid-template-columns: auto minmax(0, 1.25fr) minmax(0, 1fr); }
  .papel .saude.com-partes.sem-desenho { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
  .papel .saude .medidas { display: grid; gap: 4mm; align-content: start; }
  .papel .saude > .medidas:only-child { grid-column: 1 / -1; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .papel .medida { --cor: var(--papel-vida); border: 1.5px solid var(--cor); border-radius: 2mm; padding: 2mm 3mm 3mm; }
  .papel .medida.essencia { --cor: var(--papel-essencia); }
  .papel .medida .total { display: flex; align-items: baseline; justify-content: space-between; gap: 3mm; }
  .papel .medida h2 { color: var(--cor); }
  .papel .medida b { font-size: 30pt; line-height: 1.05; font-weight: 600; }
  .papel .lapis { border: 1px dashed var(--papel-apoio); border-radius: 1.2mm; background: #fff; }
  .papel .medida .lapis { height: 14mm; margin-top: 1mm; padding: .5mm 1.5mm; font-size: 10pt; line-height: 1.2; color: var(--papel-apoio); }
  .papel .corpo-desenho { width: 43mm; height: 69mm; }
  .papel .corpo-desenho path { fill: var(--papel-meio); stroke: var(--papel-texto); stroke-width: 1.6; }
  .papel .corpo-desenho text { fill: var(--papel-texto); font-family: var(--app-fonte, sans-serif); font-weight: 600; text-anchor: middle; }
  .papel .partes { width: 100%; border-collapse: collapse; }
  .papel .partes td { height: 6.6mm; padding: .3mm 0 .6mm 2mm; border-bottom: 1px solid var(--papel-linha); line-height: 1.15; }
  .papel .partes td:first-child { padding-left: 0; overflow-wrap: anywhere; }
  .papel .partes td.n { font-size: 13pt; }
  .papel .partes .lapis-celula { width: 19mm; }
  .papel .partes .lapis { height: 5.5mm; }
  .papel .partes th { font-size: 10pt; padding: 0 0 .5mm 2mm; }
  .papel .partes th:first-child { padding-left: 0; }

  /* Bônus: três por linha, número grande */
  .papel .bonus { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 7mm; }
  .papel .bonus > li { display: flex; align-items: baseline; justify-content: space-between; gap: 2mm; padding: .8mm 0; border-bottom: 1px solid var(--papel-linha); line-height: 1.2; }
  .papel .bonus span { min-width: 0; overflow-wrap: anywhere; }
  .papel .bonus b { font-size: 17pt; font-weight: 600; white-space: nowrap; }

  /* Tabelas */
  .papel table { width: 100%; border-collapse: collapse; }
  .papel table th { text-align: left; font-weight: 600; color: var(--papel-apoio); font-size: 10.5pt; }
  .papel .tabela th { padding: 0 2mm 1mm 0; border-bottom: 1.5px solid var(--papel-texto); vertical-align: bottom; }
  .papel .tabela td { padding: 1.3mm 2mm 1.3mm 0; border-bottom: 1px solid var(--papel-linha); vertical-align: top; overflow-wrap: anywhere; }
  .papel table .n { text-align: right; white-space: nowrap; width: 1%; padding-left: 2mm; }
  .papel .total { font-weight: 600; }
  .papel .tabela .nome { font-weight: 600; }
  .papel .armas .dado { font-size: 15pt; font-weight: 600; line-height: 1.15; white-space: nowrap; width: 1%; padding-right: 6mm; }
  .papel .armas .nome { font-size: 12pt; }

  /* Equipado sem dado, e o que se gasta: dois por linha */
  .papel .pares { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 7mm; }
  .papel .pares > li { min-width: 0; padding: 1.2mm 0; border-bottom: 1px solid var(--papel-linha); overflow-wrap: anywhere; }
  .papel .pares strong { font-size: 12pt; font-weight: 600; }
  .papel .gastar > li { display: grid; grid-template-columns: minmax(0, 1fr) auto 32mm; align-items: center; gap: 3mm; min-height: 9.5mm; padding: .8mm 0; line-height: 1.2; }
  .papel .gastar.moedas { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .papel .gastar.moedas > li { grid-template-columns: minmax(0, 1fr) auto 24mm; gap: 2mm; }
  .papel .gastar b { font-size: 14pt; font-weight: 600; }
  .papel .gastar .lapis { height: 7.5mm; }

  .papel .peso { margin-bottom: 2mm; }
  .papel .tabela .onde { width: 26mm; padding-left: 5mm; }
  .papel .tabela .bonus-nome { width: 52mm; }

  /* Aptidões */
  .papel .aptidoes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 7mm; }
  .papel .aptidoes > li { display: flex; align-items: baseline; justify-content: space-between; gap: 2mm; padding: .7mm 0; border-bottom: 1px solid var(--papel-linha); line-height: 1.25; }
  .papel .aptidoes > li span { min-width: 0; overflow-wrap: anywhere; }
  .papel .aptidoes > li b { font-size: 13pt; font-weight: 600; }
  .papel .aptidoes > li.tipo { grid-column: 1 / -1; border-bottom: 1.5px solid var(--papel-texto); padding-top: 2.5mm; font-size: 12pt; font-weight: 600; }
  .papel .aptidoes > li.tipo:first-child { padding-top: 0; }

  /* Vantagens, habilidades, títulos: nome de um lado, o que faz do outro */
  .papel .verbetes > li { display: grid; grid-template-columns: 50mm minmax(0, 1fr); gap: 0 5mm; padding: 2mm 0; border-bottom: 1px solid var(--papel-linha); }
  .papel .verbetes > li:first-child { padding-top: 0; }
  .papel .verbetes .cabeca { grid-column: 1; min-width: 0; overflow-wrap: anywhere; }
  .papel .verbetes .cabeca strong { font-size: 12pt; font-weight: 600; line-height: 1.2; }
  .papel .verbetes .cabeca .apoio { white-space: nowrap; }
  /* O nome do item é comprido: quebra em vez de passar para a coluna do texto */
  .papel .verbetes .cabeca .apoio.pelo { white-space: normal; }
  .papel .verbetes .faz { grid-column: 2; min-width: 0; overflow-wrap: anywhere; }
  .papel .verbetes .faz p { white-space: pre-line; }
  .papel .verbetes .destaque { font-weight: 600; }

  .papel .texto { overflow-wrap: anywhere; }
  .papel .texto > * { margin-bottom: 2mm !important; }
  .papel .texto p { white-space: pre-line; }
  .papel .texto :is(ul, ol) { padding-left: 6mm; }
  .papel .texto ul { list-style: disc; }
  .papel .texto ol { list-style: decimal; }
  .papel .texto li { list-style: inherit; }
  .papel .texto blockquote { margin: 0; padding-left: 4mm; border-left: 2px solid var(--papel-linha); }
  .papel .texto :is(h1, h2, h3) { font: 600 11.5pt/1.3 var(--app-fonte, sans-serif); }
  .papel .nota { padding-bottom: 3mm; }
  .papel .nota .cabeca { margin-bottom: 1mm; }
  .papel .nota .cabeca strong { font-size: 13pt; font-weight: 600; }

  .papel .anotar h2 { font: var(--app-peso-titulo, 700) 17pt/1.15 var(--app-fonte-titulo, serif); }
`;
