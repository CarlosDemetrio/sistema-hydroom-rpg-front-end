/** Só o que a Completa acrescenta. Casa de escrever: 7 mm de altura ou mais; o que muda em jogo é maior. */
export const ESTILO_DA_COMPLETA = `
  .papel.completa .bloco + .bloco { margin-top: 2.4mm; }
  .papel .contas { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .papel .contas + .contas { margin-top: 4mm; }
  .papel .contas .formula { display: block; font: 400 8.5pt/1.15 var(--app-fonte, sans-serif); color: var(--papel-apoio); overflow-wrap: anywhere; }
  .papel .contas tbody tr:nth-child(odd) :is(th, td) { background: color-mix(in srgb, var(--papel-linha) 28%, #fff); }
  .papel.tinta .contas tbody tr:nth-child(odd) :is(th, td) { background: none; }
  .papel .contas tbody td {
    height: 7.2mm; padding: 0; border: 1px solid var(--papel-linha); text-align: center; vertical-align: middle;
    font-size: 11pt; line-height: 1; white-space: nowrap;
  }
  .papel .contas tbody th { padding: 0 2mm 0 1mm; border-bottom: 1px solid var(--papel-linha); font-size: 9pt; line-height: 1.1; vertical-align: middle; overflow-wrap: anywhere; }

  /* Preenchida: capa e títulos mais baixos e armas em duas colunas, para a folha de jogar caber inteira na frente */
  .papel.completa:not(.vazia) .topo.capa { padding: 4mm 11mm 2mm; }
  .papel.completa:not(.vazia) .capa h1 { font-size: 26pt; }
  .papel.completa:not(.vazia) .capa .nivel b { font-size: 30pt; }
  .papel.completa:not(.vazia) .retrato { width: 20mm; height: 20mm; }
  .papel.completa:not(.vazia) .retrato .quadro { transform: scale(1.18); }
  .papel.completa:not(.vazia) .bloco:has(> app-traco-titulo) > h2 { float: left; margin-right: 4mm; }
  .papel.completa:not(.vazia) .bloco > app-traco-titulo { max-width: none; overflow: hidden; margin: 0; position: relative; top: 1.6mm; }
  .papel.completa.tinta:not(.vazia) .bloco > app-traco-titulo { margin: 0; top: 3.6mm; }
  .papel.completa:not(.vazia) .bloco > app-traco-titulo + * { clear: both; padding-top: .6mm; }
  .papel.completa .armas tbody { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 6mm; }
  .papel.completa .armas tr { display: flex; border-bottom: 1px solid var(--papel-linha); }
  .papel.completa .armas td { border: 0; }
  .papel.completa .armas .dado { width: auto; }

  /* Uma coluna por atributo: o emblema de sempre, com as origens embaixo */
  .papel .de-atributos thead th { padding: 0 .5mm 1.2mm; text-align: center; vertical-align: top; font-weight: 400; line-height: 1.15; }
  .papel .de-atributos thead th:first-child { width: 24mm; padding: 0 2mm 1mm 0; text-align: left; vertical-align: bottom; font-size: 8.5pt; }
  .papel .de-atributos svg { display: block; width: 18mm; height: 18mm; margin: 0 auto .3mm; }
  .papel.vazia .de-atributos svg { width: 16mm; height: 16mm; }
  .papel.vazia .de-atributos thead th { padding-bottom: .8mm; }
  .papel .de-atributos path { fill: var(--papel-emblema); stroke: var(--papel-contorno); stroke-width: 1.8; }
  .papel .de-atributos text { fill: var(--papel-emblema-texto); font-weight: 600; text-anchor: middle; font-family: var(--app-fonte, sans-serif); }
  .papel .de-atributos .nome { display: block; font-size: 10.5pt; font-weight: 600; color: var(--papel-texto); overflow-wrap: anywhere; }
  .papel .de-atributos .impeto { display: block; font-size: 9pt; }
  .papel .de-atributos thead b { font-size: 12.5pt; font-weight: 600; color: var(--papel-texto); }
  .papel .de-atributos .lapis { height: 7.2mm; margin: .4mm 1.5mm 0; }
  .papel.vazia .de-atributos path { fill: #fff; stroke: var(--papel-emblema); stroke-width: 2.6; }
  .papel.vazia.tinta .de-atributos path { stroke: #000; }

  /* Vida e essência com a conta dentro do quadro */
  .papel.completa .saude, .papel.completa .saude.com-partes { grid-template-columns: minmax(0, 1fr) minmax(0, 1.75fr); gap: 4mm; }
  .papel.completa .saude:not(.com-partes) { grid-template-columns: minmax(0, 1fr); }
  .papel.completa .saude .medidas, .papel.completa .saude > .medidas:only-child { grid-column: auto; grid-template-columns: repeat(auto-fit, minmax(40mm, 1fr)); gap: 3mm; align-content: stretch; }
  .papel.completa .medida { padding: 1mm 2mm 2mm; }
  .papel .medida .agora { display: grid; grid-template-columns: 1fr 1.3fr; gap: 1.5mm; align-items: center; }
  .papel .medida .agora b { text-align: center; }
  .papel.completa .medida .agora .lapis { height: 12.5mm; margin: 0; }
  .papel .parcelas { display: grid; grid-template-columns: minmax(0, 15fr) minmax(0, 16.5fr) minmax(0, 19.5fr); gap: .8mm; margin-top: .8mm !important; }
  .papel .parcelas > div:first-child { grid-column: span 2; }
  .papel .parcelas > div { display: flex; flex-direction: column; justify-content: flex-end; min-width: 0; }
  .papel .parcelas dt { font-size: 8pt; line-height: 1.1; color: var(--papel-apoio); overflow-wrap: anywhere; }
  .papel .parcelas dd { height: 7.2mm; border: 1px solid var(--papel-linha); border-radius: 1mm; text-align: center; font-size: 11pt; line-height: 6.8mm; }
  .papel.completa .partes td { height: 7.5mm; padding: 0 0 .2mm 1.5mm; line-height: 1.05; }
  .papel.completa .partes td:first-child { padding-left: 0; font-size: 10pt; }
  .papel.completa .partes td.n:not(.total) { font-size: 9.5pt; color: var(--papel-apoio); }
  .papel.completa .partes th { font-size: 8.5pt; line-height: 1.1; vertical-align: bottom; padding-left: 1.5mm; }
  .papel.completa .partes th:first-child { padding-left: 0; }
  .papel.completa .partes th div { font-size: 8pt; font-weight: 400; white-space: nowrap; }
  .papel.completa .partes .lapis-celula { width: 13mm; }
  .papel.completa .partes .lapis-celula.agora { width: 17mm; }
  .papel.completa .partes .lapis { height: 7.2mm; }

  /* As contas dos bônus */
  .papel .de-bonus thead th { padding: 0 .3mm .8mm; text-align: center; font-size: 8pt; line-height: 1.1; vertical-align: bottom; }
  .papel .de-bonus thead th:first-child { width: 37mm; text-align: left; padding-left: 1mm; }
  .papel .de-bonus thead th:last-child { width: 18mm; font-size: 10pt; }
  .papel .de-bonus tbody td { height: 8.6mm; }
  .papel .de-bonus tbody th { font-size: 10.5pt; color: var(--papel-texto); }
  .papel .contas tbody td.total { border: 1.5px solid var(--papel-texto); background: #fff !important; font-size: 14pt; font-weight: 600; }
  .papel .legenda { margin-bottom: 1.5mm; font-size: 9.5pt; color: var(--papel-apoio); }

  /* Aptidões: duas por linha, a sorte com lugar para apagar e reescrever */
  .papel .contas-de-aptidao { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 6mm; }
  .papel .contas-de-aptidao .linha { display: grid; grid-template-columns: minmax(0, 1fr) 9.5mm 14mm 9.5mm 9.5mm 13mm; align-items: center; gap: 0 .8mm; min-height: 8.8mm; border-bottom: 1px solid var(--papel-linha); }
  .papel .contas-de-aptidao .cabecalho { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; padding-top: 2mm; }
  .papel .contas-de-aptidao .cabecalho .linha { min-height: 0; padding-bottom: .6mm; align-items: end; border-bottom: 1.5px solid var(--papel-texto); }
  .papel .contas-de-aptidao .cabecalho span { text-align: center; font-size: 8pt; line-height: 1.1; color: var(--papel-apoio); }
  .papel .contas-de-aptidao .cabecalho .total { font-weight: 600; color: var(--papel-texto); }
  .papel .contas-de-aptidao .nome { font-size: 10.5pt; line-height: 1.1; overflow-wrap: anywhere; min-width: 0; padding: .3mm 0; }
  .papel .contas-de-aptidao .casa { height: 7.4mm; border: 1px solid var(--papel-linha); border-radius: 1mm; text-align: center; font-size: 11pt; line-height: 7mm; white-space: nowrap; }
  .papel .contas-de-aptidao .casa.sorte { border: 1px dashed var(--papel-apoio); }
  .papel .contas-de-aptidao .casa.total { border: 1.5px solid var(--papel-texto); font-size: 13pt; font-weight: 600; }

  /* Texto com linhas altas */
  .papel.completa .verbetes > li { min-height: 17mm; }
  .papel.completa .de-itens td { height: 14mm; }
  .papel.completa .de-itens :is(th, td):first-child { width: 48mm; }
  .papel.completa .tabela.alta td { height: 17mm; }
  .papel.completa .tabela.alta td:last-child {
    background: repeating-linear-gradient(90deg, var(--papel-linha) 0 1mm, transparent 1mm 2mm) 0 50% / 100% 1px no-repeat;
  }
  .papel.vazia.completa .arma td { height: 7.1mm; }
  .papel.vazia.completa .bloco { margin-top: 1.9mm; }
  .papel.vazia.completa .partes td { height: 7.3mm; padding-bottom: 0; }
  .papel.vazia.completa .item td { height: 7.6mm; }
  .papel.vazia.completa [data-bloco="identidade"] { margin-top: 1mm; }
  .papel.vazia.completa [data-bloco="identidade"] .campo { height: 7.2mm; }
  .papel.vazia.completa .bonus > li { min-height: 7.3mm; padding: 0; }
  .papel.vazia.completa .bonus .lapis { height: 7.2mm; }
  .papel.vazia.completa .vantagem th:first-child { width: 48mm; }
  .papel.vazia.completa .vantagem th:is(:nth-child(2), :nth-child(3)) { width: 15mm; }
  .papel.vazia.completa .item th:nth-child(1) { width: 46mm; }
  .papel.vazia.completa .item th:nth-child(2) { width: 24mm; }
  .papel.vazia.completa .item th:nth-child(3) { width: 16mm; }
  .papel.vazia.completa .item th:nth-child(4) { width: 28mm; }
  .papel.vazia.completa .item.sem-peso th:nth-child(3) { width: 28mm; }
  .papel.vazia.completa .item.sem-peso th:nth-child(4) { width: auto; }
  .papel.vazia.completa .item th:last-child { width: auto; }
  .papel.vazia.completa .topo.capa { padding: 3.5mm 11mm 1mm; }
  .papel.vazia.completa .caixas { gap: 1.5mm 3mm; }
  .papel.vazia.completa .caixa { min-height: 10mm; }
  .papel.vazia.completa .caixa.nome { min-height: 11.5mm; }
  .papel.vazia.completa .corpo { padding-top: 2mm; }
`;
