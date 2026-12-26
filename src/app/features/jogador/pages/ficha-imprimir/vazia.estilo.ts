/** O que muda na folha quando ela vai ser escrita à mão: linha de 8 mm ou mais e fundo branco sob a caneta. */
export const ESTILO_DA_VAZIA = `
  .papel.vazia .topo.capa { align-items: stretch; gap: 3mm; padding: 7mm 11mm 3mm; }
  .papel.vazia .caixas { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 2.5mm 3mm; }
  .papel.vazia .caixa {
    min-height: 12mm; padding: .6mm 2mm; border-radius: 1.5mm; background: #fff;
    font: 400 9.5pt/1.2 var(--app-fonte, sans-serif); color: var(--papel-apoio);
  }
  .papel.vazia .caixa.nome { grid-column: 1 / -1; min-height: 13mm; }
  .papel.vazia .nivel-vazio { flex: none; width: 25mm; text-align: center; }
  .papel.vazia .topo.curto { padding: 4mm 11mm 1.5mm; }
  .papel.vazia .topo.curto .caixa { width: 95mm; }
  .papel.vazia.tinta .caixa { border: 1px solid #000; }

  .papel.vazia .bloco + .bloco { margin-top: 2.8mm; }
  .papel.vazia .titulo { display: flex; align-items: center; gap: 4mm; margin-bottom: 1mm; }
  .papel.vazia .titulo h2 { flex: none; }
  .papel.vazia .titulo app-traco-titulo { flex: 1; overflow: hidden; }
  .papel.vazia.tinta .titulo app-traco-titulo { height: 0 !important; border-top: 1.5px solid #000; }
  .papel.vazia .campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(40mm, 1fr)); gap: 0 7mm; }
  .papel.vazia [data-bloco="dinheiro"] .campos { grid-template-columns: repeat(auto-fit, minmax(30mm, 1fr)); gap: 0 5mm; align-items: end; }
  .papel.vazia .campo {
    display: flex; align-items: flex-end; height: 9mm; padding-bottom: .8mm; border-bottom: 1px solid var(--papel-apoio);
    font-size: 10.5pt; line-height: 1.1; color: var(--papel-apoio);
  }

  .papel.vazia [data-bloco="quem"] .campo:last-child { grid-column: span 3; }

  .papel.vazia .atributos svg { width: 21mm; height: 21mm; margin-bottom: .4mm; }
  .papel.vazia .atributos path { fill: #fff; stroke: var(--papel-emblema); stroke-width: 2.6; }
  .papel.vazia.tinta .atributos path { stroke: #000; }
  .papel.vazia .atributos .lapis { width: 20mm; height: 8mm; margin: .6mm auto 0; }
  .papel.vazia .corpo-desenho { width: 41mm; height: 66mm; align-self: center; }
  .papel.vazia .corpo-desenho path { fill: #fff; }
  .papel.vazia .partes td { height: 8.6mm; padding-top: 0; padding-bottom: .3mm; }
  .papel.vazia .partes .lapis { height: 8mm; }
  .papel.vazia .medida { padding: 1.5mm 3mm 2.5mm; }
  .papel.vazia .medida .lapis { height: 11mm; }

  .papel.vazia :is(.bonus, .aptidoes) > li { align-items: center; padding: .5mm 0; min-height: 9.2mm; }
  .papel.vazia :is(.bonus, .aptidoes) .lapis { flex: none; width: 17mm; height: 8mm; }
  .papel.vazia .formula { display: block; font-size: 9.5pt; line-height: 1.1; color: var(--papel-apoio); }
  .papel.vazia .aptidoes > li.tipo { min-height: 0; }
  .papel.vazia .tabela { table-layout: fixed; }
  .papel.vazia .tabela td { height: 9mm; padding: 0; }
  .papel.vazia .tabela td + td { border-left: 1px solid var(--papel-linha); }
  .papel.vazia .tabela th + th { padding-left: 2mm; }
  .papel.vazia .arma th:nth-child(2) { width: 30mm; }
  .papel.vazia .arma th:first-child { width: 62mm; }
  .papel.vazia .vantagem th:first-child { width: 58mm; }
  .papel.vazia .vantagem th:nth-child(2) { width: 16mm; }
  .papel.vazia .habilidade th:first-child { width: 50mm; }
  .papel.vazia .habilidade th:is(:nth-child(2), :nth-child(3)) { width: 20mm; }
  .papel.vazia .habilidade.sem-custo th:nth-child(3) { width: auto; }
  .papel.vazia .item th:is(:nth-child(2), :nth-child(3)) { width: 20mm; }
  .papel.vazia .item th:last-child { width: 45mm; }
`;
