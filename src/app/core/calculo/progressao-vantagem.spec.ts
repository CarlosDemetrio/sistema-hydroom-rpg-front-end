import { describe, expect, it } from 'vitest';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { VantagemEfeito } from '@core/models/vantagem-efeito.model';
import { custoProximoNivel, RegrasCalculo, SnapshotFicha } from './calculo-ficha';
import { DadosDoJogo, escada, mudancasDoNivel, valorDoEfeito } from './progressao-vantagem';

const efeito = (e: Partial<VantagemEfeito>): VantagemEfeito =>
  ({ id: 1, vantagemConfigId: 1, tipoEfeito: 'BONUS_DERIVADO', dataCriacao: '', ...e }) as VantagemEfeito;

const config = (efeitos: VantagemEfeito[], extra: Partial<VantagemConfig> = {}) =>
  ({ id: 1, nome: 'Vantagem', nivelMaximo: 10, formulaCusto: '4', efeitos, ...extra }) as VantagemConfig;

const bba = (extra: Partial<VantagemEfeito> = {}) =>
  efeito({ tipoEfeito: 'BONUS_DERIVADO', bonusAlvoId: 10, bonusAlvoNome: 'B.B.A', ...extra });

const regras: RegrasCalculo = {
  atributoVidaId: 2,
  atributoEssenciaId: null,
  formulasImpeto: {},
  formulasBonus: { 10: '(FOR + AGI) / 3' },
  porcentagensMembros: { 5: 0.5 },
};

const atributo = (id: number, abreviacao: string, nome: string, total: number) => ({
  fichaAtributoId: id, atributoConfigId: id, nome, abreviacao, base: total, nivel: 0, outros: 0, total, impeto: 0,
});

const base = (vida: { bruta?: number; vidaTotal?: number } = {}): SnapshotFicha => ({
  fichaId: 1,
  nivel: 3,
  xp: 0,
  atributos: [atributo(1, 'FOR', 'Força', 9), atributo(2, 'VIG', 'Vigor', 10), atributo(3, 'AGI', 'Agilidade', 9)],
  aptidoes: [],
  bonus: [{ fichaBonusId: 1, bonusConfigId: 10, nome: 'B.B.A', sigla: 'BBA', base: 6, vantagens: 6, classe: 0, itens: 0, gloria: 0, outros: 0, total: 12 }],
  vida: {
    vt: 0, outros: 0, vidaTotal: vida.vidaTotal ?? 20, bruta: vida.bruta ?? vida.vidaTotal ?? 20,
    membros: [{ fichaVidaMembroId: 1, membroConfigId: 5, nome: 'Cabeça', vida: 10 }],
  },
  essencia: { vantagens: 0, outros: 0, total: 5 },
  ameaca: null,
});

const semPartes: DadosDoJogo = { dadosProspeccao: [], ligada: () => true };
const d = (n: number) => ({ numeroFaces: n, ordemExibicao: n });
const dados: DadosDoJogo = { dadosProspeccao: [d(3), d(4), d(5), d(6), d(8), d(10)], ligada: () => true };

const mudancas = (
  c: VantagemConfig, de: number, para: number,
  extra: Partial<Parameters<typeof mudancasDoNivel>[0]> = {},
) => mudancasDoNivel({ config: c, de, para, base: base(), regras, outras: [], dadosDoJogo: semPartes, ...extra });

describe('valorDoEfeito', () => {
  it('nível 0 é quem não tem; arredonda o total', () => {
    const e = efeito({ valorFixo: 2, valorPorNivel: 0.5 });
    expect([0, 1, 2, 3].map((n) => valorDoEfeito(e, n))).toEqual([0, 3, 3, 4]);
  });
});

describe('mudancasDoNivel', () => {
  it('soma no bônus: 12 → 13, também a partir do nível 0', () => {
    const c = config([bba({ valorPorNivel: 1 })]);
    expect(mudancas(c, 1, 2)).toEqual([{ nome: 'B.B.A', de: 12, para: 13, piora: false }]);
    expect(mudancas(c, 0, 1)).toEqual([{ nome: 'B.B.A', de: 12, para: 13, piora: false }]);
  });

  it('meio ponto por nível só muda quando o arredondado muda', () => {
    const c = config([bba({ valorPorNivel: 0.5 })]);
    expect(mudancas(c, 1, 2)).toEqual([]);
    expect(mudancas(c, 2, 3)).toEqual([{ nome: 'B.B.A', de: 12, para: 13, piora: false }]);
  });

  it('o atributo leva junto o bônus que o usa', () => {
    const c = config([efeito({ tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoId: 1, atributoAlvoNome: 'Força', valorFixo: 3 })]);
    expect(mudancas(c, 0, 1)).toEqual([
      { nome: 'Força', de: 9, para: 12, piora: false },
      { nome: 'B.B.A', de: 12, para: 13, piora: false },
    ]);
  });

  it('vida que diminui é piora, e a cortada em zero usa a bruta', () => {
    const menos = config([efeito({ tipoEfeito: 'BONUS_VIDA', valorPorNivel: -5 })]);
    expect(mudancas(menos, 0, 1)[0]).toEqual({ nome: 'Vida', de: 20, para: 15, piora: true });

    const mais = config([efeito({ tipoEfeito: 'BONUS_VIDA', valorFixo: 5 })]);
    expect(mudancas(mais, 0, 1, { base: base({ vidaTotal: 0, bruta: -3 }) })[0])
      .toEqual({ nome: 'Vida', de: 0, para: 2, piora: false });
  });

  it('membro só ganha linha se for alvo direto', () => {
    const c = config([efeito({ tipoEfeito: 'BONUS_VIDA_MEMBRO', membroAlvoId: 5, membroAlvoNome: 'Cabeça', valorFixo: 2 })]);
    expect(mudancas(c, 0, 1)).toEqual([{ nome: 'Cabeça', de: 10, para: 12, piora: false }]);
    const vida = config([efeito({ tipoEfeito: 'BONUS_VIDA', valorFixo: 4 })]);
    expect(mudancas(vida, 0, 1).map((m) => m.nome)).toEqual(['Vida']);
  });

  it('parte desligada no jogo não tem linha', () => {
    const c = config([efeito({ tipoEfeito: 'BONUS_ESSENCIA', valorFixo: 2 })]);
    expect(mudancas(c, 0, 1)).toEqual([{ nome: 'Essência', de: 5, para: 7, piora: false }]);
    expect(mudancas(c, 0, 1, { dadosDoJogo: { dadosProspeccao: [], ligada: (p) => p !== 'ESSENCIA' } })).toEqual([]);
  });

  it('vantagens com o mesmo dado formam um dado só: vale o de maior soma', () => {
    const up = efeito({ tipoEfeito: 'DADO_UP', dadoNome: 'Dano ofensivo' });
    const dominio = config([up], { nome: 'Domínio de Força' });
    const maxima = { config: config([{ ...up, dadoNome: 'dano OFENSIVO' }], { id: 2, nome: 'Força Máxima' }), nivel: 1 };
    expect(mudancas(dominio, 1, 2, { dadosDoJogo: dados }))
      .toEqual([{ nome: 'Dano ofensivo', de: '1D3', para: '1D4', piora: false }]);
    expect(mudancas(dominio, 0, 1, { dadosDoJogo: dados, outras: [maxima] })).toEqual([]);
    expect(mudancas(dominio, 1, 2, { dadosDoJogo: dados, outras: [maxima] }))
      .toEqual([{ nome: 'Dano ofensivo', de: '1D3', para: '1D4', piora: false }]);
  });

  it('dado que reinicia: nível 9 é 1D10 + 1D3', () => {
    const c = config([efeito({ tipoEfeito: 'DADO_UP', dadoNome: 'Dano', dadoReinicia: true, dadoFaces: '3,4,5,10' })]);
    expect(mudancas(c, 4, 5)).toEqual([{ nome: 'Dano', de: '1D10', para: '1D10 + 1D3', piora: false }]);
    const seis = config([efeito({ tipoEfeito: 'DADO_UP', dadoNome: 'Dano', dadoReinicia: true })]);
    expect(mudancas(seis, 8, 9, { dadosDoJogo: { ...dados, dadosProspeccao: [d(3), d(10)] } })[0].para).toBe('4D10 + 1D3');
  });

  it('fórmula com bônus: nivel é o do personagem e nivel_vantagem o da vantagem', () => {
    const c = config([efeito({ tipoEfeito: 'FORMULA_CUSTOMIZADA', bonusAlvoId: 10, bonusAlvoNome: 'B.B.A', formula: 'nivel * nivel_vantagem' })]);
    expect(mudancas(c, 0, 1)).toEqual([{ nome: 'B.B.A', de: 12, para: 15, piora: false }]);
    expect(mudancas(c, 1, 2)).toEqual([{ nome: 'B.B.A', de: 12, para: 15, piora: false }]);
  });

  it('a fórmula arredonda como o servidor, não para cima como o custo', () => {
    const c = config([efeito({ tipoEfeito: 'FORMULA_CUSTOMIZADA', bonusAlvoId: 10, bonusAlvoNome: 'B.B.A', formula: 'FOR * nivel_vantagem / 4' })]);
    // FOR 9 no nível 1: 2,25, que o servidor soma como 2
    expect(mudancas(c, 0, 1)).toEqual([{ nome: 'B.B.A', de: 12, para: 14, piora: false }]);
  });

  it('fórmula sem alvo ou com alvo em atributo não gera número', () => {
    const semAlvo = config([efeito({ tipoEfeito: 'FORMULA_CUSTOMIZADA', formula: 'nivel_vantagem * 2' })]);
    const noAtributo = config([efeito({ tipoEfeito: 'FORMULA_CUSTOMIZADA', atributoAlvoId: 1, formula: '2' })]);
    expect(mudancas(semAlvo, 0, 1)).toEqual([]);
    expect(mudancas(noAtributo, 0, 1)).toEqual([]);
  });

  it('sem a ficha lida, mostra só o que o nível soma', () => {
    const c = config([bba({ valorPorNivel: 1 })]);
    expect(mudancas(c, 1, 2, { base: null })).toEqual([{ nome: 'B.B.A', de: null, para: '+1', piora: false }]);
  });
});

describe('escada', () => {
  const sobe = (c: VantagemConfig, nivelAtual: number, custoPago: number, modo: 'TOTAL' | 'POR_NIVEL') =>
    escada({ config: c, nivelAtual, custoPago, modo, dadosDoJogo: semPartes });
  const tres = config([bba({ valorPorNivel: 3 })], { nivelMaximo: 3 });

  it('fórmula fixa: por nível paga sempre; no total, cada nível a mais custa ao menos 1', () => {
    expect(sobe(tres, 0, 0, 'POR_NIVEL').map((g) => g.paga)).toEqual([4, 4, 4]);
    expect(sobe(tres, 0, 0, 'POR_NIVEL').map((g) => g.total)).toEqual([4, 8, 12]);
    expect(sobe(tres, 0, 0, 'TOTAL').map((g) => g.paga)).toEqual([4, 1, 1]);
  });

  it('vantagem dada: o próximo nível paga o custo todo, e o atual não tem custo', () => {
    const [um, dois] = sobe(tres, 1, 0, 'TOTAL');
    expect(um).toEqual({ nivel: 1, paga: null, total: null, da: ['+3 B.B.A'] });
    expect(dois.paga).toBe(4);
    expect(dois.da).toEqual(['+6 B.B.A']);
    expect(dois.paga).toBe(custoProximoNivel({ formula: '4', custoBase: 0, nivelAtual: 1, custoPago: 0, modo: 'TOTAL' }));
  });

  it('o que dá no nível: dado e texto da fórmula', () => {
    const c = config([
      efeito({ tipoEfeito: 'DADO_UP', dadoNome: 'Dano ofensivo' }),
      efeito({ tipoEfeito: 'FORMULA_CUSTOMIZADA', atributoAlvoId: 1, atributoAlvoNome: 'Força', formula: 'nivel_vantagem' }),
    ], { nivelMaximo: 3 });
    expect(escada({ config: c, nivelAtual: 0, custoPago: 0, modo: 'TOTAL', dadosDoJogo: dados })[2].da)
      .toEqual(['Dano ofensivo 1D5', 'Soma nivel_vantagem em Força']);
  });
});
