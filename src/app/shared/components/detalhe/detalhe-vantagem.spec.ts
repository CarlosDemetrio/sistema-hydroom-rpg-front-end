import { VantagemConfig } from '@core/models/vantagem-config.model';
import { VantagemEfeito } from '@core/models/vantagem-efeito.model';
import { detalheVantagem } from './detalhe-vantagem';
import { ContextoDetalhe, DadosDetalhe } from './detalhe.model';

const vantagem = (extra: Partial<VantagemConfig> = {}) =>
  ({
    id: 1, jogoId: 1, nome: 'Visão Élfica', sigla: 'VEL', descricao: 'Enxerga no escuro.',
    categoriaVantagemId: 1, categoriaNome: 'Sentidos', nivelMaximo: 3, formulaCusto: '2',
    descricaoEfeito: null, preRequisitos: [], efeitos: [], tipoVantagem: 'VANTAGEM', ...extra,
  }) as unknown as VantagemConfig;

const efeito = (extra: Partial<VantagemEfeito>) => ({ id: 1, vantagemConfigId: 1, ...extra }) as VantagemEfeito;

const contexto = (extra: Partial<ContextoDetalhe> = {}): ContextoDetalhe => ({
  dados: null, porNivel: true, ligada: () => true, podeEditar: true, ...extra,
});

const secao = (v: VantagemConfig, titulo: string, c = contexto()) =>
  detalheVantagem(v, c).secoes.find((s) => s.titulo === titulo);
const textos = (v: VantagemConfig, titulo: string, c = contexto()) =>
  secao(v, titulo, c)?.linhas?.map((l) => l.texto);

const dados = {
  racas: [{ id: 7, nome: 'Elfo' }],
  classes: [{ id: 8, nome: 'Mago' }],
  racaVantagens: [{ racaId: 7, vantagemConfigId: 1, nivel: 1 }],
  classeVantagens: [{ classePersonagemId: 8, vantagemConfigId: 1, nivel: 3 }],
  dadosProspeccao: [{ numeroFaces: 6, ordemExibicao: 2 }, { numeroFaces: 3, ordemExibicao: 1 }],
} as unknown as DadosDetalhe;

describe('detalheVantagem', () => {
  it('requisito de bônus sai com o nome e o mínimo; sem nome, "(excluído)"', () => {
    const v = vantagem({ preRequisitos: [
      { id: 1, vantagemId: 1, tipo: 'BONUS', bonusId: 8, bonusNome: 'Raciocínio', bonusSigla: 'RAC', valorMinimo: 5 },
      { id: 2, vantagemId: 1, tipo: 'BONUS', valorMinimo: 7 },
    ] });
    expect(textos(v, 'Requisitos')).toEqual(['Raciocínio ≥ 5', '(excluído) ≥ 7']);
  });

  it('põe as seções na ordem do pacote', () => {
    const v = vantagem({
      efeitos: [efeito({ tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoNome: 'Força', valorPorNivel: 1 })],
      preRequisitos: [{ id: 1, vantagemId: 1, tipo: 'NIVEL', valorMinimo: 5 }],
    });
    const d = detalheVantagem(v, contexto({ dados }));
    expect(d.secoes.map((s) => s.titulo)).toEqual(['O que faz', 'Custo', 'Quem pode ter', 'Requisitos', 'Quem já recebe']);
    expect(d.apoio).toEqual(['Sentidos', 'até nível 3', 'VEL']);
    expect(d.descricao).toBe('Enxerga no escuro.');
  });

  it('campo vazio não gera seção', () => {
    const d = detalheVantagem(vantagem({ formulaCusto: null, sigla: null }), contexto());
    expect(d.secoes.map((s) => s.titulo)).toEqual(['Quem pode ter']);
    expect(d.apoio).toEqual(['Sentidos', 'até nível 3']);
  });

  it('custo que varia em tabela; igual ou de um nível em uma frase; fórmula que não fecha aparece escrita', () => {
    expect(secao(vantagem({ formulaCusto: 'nivel * 2' }), 'Custo')?.tabela).toEqual({
      colunas: ['Nível', 'Paga', 'No total'],
      valores: [['1', '2', '2'], ['2', '4', '6'], ['3', '6', '12']],
    });
    expect(textos(vantagem(), 'Custo')).toEqual(['2 pontos por nível, até o nível 3; 6 no total.']);
    expect(textos(vantagem({ nivelMaximo: 1 }), 'Custo')).toEqual(['Custa 2.']);
    expect(textos(vantagem({ formulaCusto: 'custo_base' }), 'Custo')).toEqual(['custo_base']);
  });

  it('Insólitus, Título e Desvantagem não têm tabela', () => {
    expect(secao(vantagem({ tipoVantagem: 'INSOLITUS' }), 'Custo')).toEqual({
      titulo: 'Custo', linhas: [{ texto: 'Sem custo. Só o Mestre concede.' }],
    });
    expect(textos(vantagem({ tipoVantagem: 'TITULO' }), 'Custo')).toEqual(['Sem custo. Só o Mestre dá.']);
    expect(textos(vantagem({ tipoVantagem: 'DESVANTAGEM', pontosDevolvidos: 2 }), 'Custo')).toEqual(['Devolve 2 por nível.']);
    expect(secao(vantagem({ tipoVantagem: 'DESVANTAGEM', pontosDevolvidos: 0 }), 'Custo')).toBeUndefined();
  });

  it('dado por nível, com e sem recomeço', () => {
    const dado = (reinicia: boolean) =>
      vantagem({ efeitos: [efeito({ tipoEfeito: 'DADO_UP', dadoNome: 'Ataque', dadoFaces: '3,4', dadoReinicia: reinicia })] });
    expect(textos(dado(false), 'O que faz')).toEqual(['Ataque: 1D3, 1D4, 1D4']);
    expect(textos(dado(true), 'O que faz')).toEqual(['Ataque: 1D3, 1D4, 1D4 + 1D3']);
  });

  it('dado sem sequência própria usa os dados do jogo, em ordem', () => {
    const v = vantagem({ nivelMaximo: 2, efeitos: [efeito({ tipoEfeito: 'DADO_UP', dadoNome: 'Dano' })] });
    expect(textos(v, 'O que faz', contexto({ dados }))).toEqual(['Dano: 1D3, 1D6']);
  });

  it('fórmula customizada, alvo excluído e parte desligada', () => {
    const v = vantagem({
      efeitos: [
        efeito({ tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'nivel * 2', bonusAlvoId: 1, bonusAlvoNome: 'Defesa' }),
        efeito({ tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'x', descricaoEfeito: 'Brilha.' }),
        efeito({ tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoId: 9, valorFixo: 2 }),
        efeito({ tipoEfeito: 'BONUS_APTIDAO', aptidaoAlvoId: 3, aptidaoAlvoNome: 'Furtividade', valorFixo: 1 }),
      ],
    });
    expect(textos(v, 'O que faz', contexto({ ligada: (p) => p !== 'APTIDOES' }))).toEqual([
      'Soma nivel * 2 em Defesa', 'Brilha.', '+2 (excluído)', '+1 Furtividade (sem efeito: aptidões desligadas)',
    ]);
  });

  it('requisitos por extenso, com ligação na vantagem; raça e classe ficam em "Quem pode ter"', () => {
    const v = vantagem({
      preRequisitos: [
        { id: 1, vantagemId: 1, tipo: 'VANTAGEM', requisitoId: 5, requisitoNome: 'Fúria', nivelMinimo: 2 },
        { id: 2, vantagemId: 1, tipo: 'RACA', racaId: 7, racaNome: 'Elfo' },
      ],
    });
    expect(secao(v, 'Requisitos')?.linhas).toEqual([
      { texto: 'Vantagem: Fúria (nível 2)', ligacao: { tipo: 'vantagem', id: 5 } },
    ]);
    expect(secao(v, 'Quem pode ter')?.linhas).toEqual([
      { texto: 'Só Elfo.' }, { texto: 'Elfo', ligacao: { tipo: 'raca', id: 7 } },
    ]);
  });

  it('quem já recebe: raças e classes com o nível', () => {
    expect(secao(vantagem(), 'Quem já recebe', contexto({ dados }))?.linhas).toEqual([
      { texto: 'Elfo, no nível 1', ligacao: { tipo: 'raca', id: 7 } },
      { texto: 'Mago, no nível 3', ligacao: { tipo: 'classe', id: 8 } },
    ]);
  });
});
