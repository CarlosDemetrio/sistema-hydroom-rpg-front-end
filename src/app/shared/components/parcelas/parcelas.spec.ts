import { configDaParcela, parcelasDe } from './parcelas';
import { OrigemValor } from '@core/models/ficha.model';

const o = (origem: OrigemValor['origem'], nome: string, valor: number, extra: Partial<OrigemValor> = {}): OrigemValor => ({
  origem, nome, valor, insolitus: false, formula: null, atributos: null, ...extra,
});

describe('parcelasDe', () => {
  it('troca os pontos gravados pelos que estão na tela', () => {
    const lista = parcelasDe({ origens: [o('PONTOS', 'Pontos', 2), o('RACA', 'Anão', -3)], pontos: 5, total: 2 });

    expect(lista?.map((p) => [p.rotulo, p.valor])).toEqual([['Seus pontos', 5], ['Raça: Anão', -3]]);
  });

  it('insólitus aparece com nome próprio, fora de Vantagens', () => {
    const lista = parcelasDe({ origens: [o('VANTAGEM', 'Olho da Alma', 2, { insolitus: true })], pontos: 0, total: 2 });

    expect(lista?.[0].rotulo).toBe('Insólitus: Olho da Alma');
  });

  it('condição, ajuste e glória dizem o que são', () => {
    const lista = parcelasDe({
      origens: [o('CONDICAO', 'Excesso de peso', -2), o('AJUSTE', 'Veneno', -1), o('GLORIA', 'Torneio', 1)],
      total: -2,
    });

    expect(lista?.map((p) => p.rotulo)).toEqual([
      'Condição: Excesso de peso', 'Ajuste do Mestre: Veneno', 'Glória: Torneio',
    ]);
  });

  it('origem desconhecida aparece pelo nome', () => {
    const lista = parcelasDe({ origens: [o('NOVA' as 'OUTROS', 'Algo', 1)], total: 1 });

    expect(lista?.map((p) => p.rotulo)).toEqual(['Algo']);
  });

  it('a fórmula mostra o valor calculado na tela e a conta', () => {
    const lista = parcelasDe({
      origens: [o('FORMULA', 'Bloqueio', 2, { formula: 'VIG / 3', atributos: { VIG: 6 } })],
      formula: { base: 3, valores: { VIG: 9 } },
      total: 3,
    });

    expect(lista?.[0]).toMatchObject({ rotulo: 'Atributos', valor: 3, conta: 'VIG / 3, com VIG 9' });
  });

  it('origens vazias com total diferente de zero: não inventa a origem', () => {
    expect(parcelasDe({ origens: [], total: 7 })).toBeNull();
  });

  it('sem origens no servidor: pontos, nível e o resto como Outros', () => {
    const lista = parcelasDe({ pontos: 3, nivel: 1, total: 9 });

    expect(lista?.map((p) => [p.rotulo, p.valor])).toEqual([['Seus pontos', 3], ['Nível', 1], ['Outros', 5]]);
  });
});

describe('parcela de desvantagem', () => {
  it('mostra o nome e o valor negativo', () => {
    const lista = parcelasDe({ origens: [o('VANTAGEM', 'Desajeitado', -2)], total: -2 });

    expect(lista).toEqual([{ rotulo: 'Vantagem: Desajeitado', valor: -2, conta: undefined, origem: 'VANTAGEM', nomeDaOrigem: 'Desajeitado' }]);
  });
});

describe('configDaParcela', () => {
  const de = (origem: OrigemValor['origem'], nome = 'Serra', numero = 'Defesa') => {
    const [p] = parcelasDe({ origens: [o(origem, nome, 2)], total: 2 })!;
    return configDaParcela(p, numero);
  };

  it.each<[OrigemValor['origem'], string]>([
    ['RACA', 'racas'], ['CLASSE', 'classes'], ['VANTAGEM', 'vantagens'], ['ITEM', 'itens'], ['CONDICAO', 'condicoes'],
  ])('%s leva a %s, buscando o nome', (origem, tela) => {
    expect(de(origem)).toEqual({ tela, busca: 'Serra' });
  });

  it('a fórmula de um bônus leva ao bônus; a da vida e a da essência, às regras', () => {
    expect(de('FORMULA', 'Fórmula')).toEqual({ tela: 'bonus', busca: 'Defesa' });
    expect(de('FORMULA', 'Fórmula', 'Vida')).toEqual({ tela: 'regras', busca: null });
    expect(de('FORMULA', 'Fórmula', 'Essência')).toEqual({ tela: 'regras', busca: null });
  });

  it('a fórmula calculada na tela também leva ao bônus', () => {
    const [p] = parcelasDe({ origens: [], total: 3, formula: { base: 3, valores: { VIG: 9 } } })!;
    expect(configDaParcela(p, 'Bloqueio')).toEqual({ tela: 'bonus', busca: 'Bloqueio' });
  });

  it('o nível leva aos níveis, sem busca', () => {
    expect(de('NIVEL')).toEqual({ tela: 'niveis', busca: null });
  });

  it.each<OrigemValor['origem']>(['PONTOS', 'GLORIA', 'AJUSTE', 'OUTROS'])('%s não tem para onde ir', (origem) => {
    expect(de(origem)).toBeNull();
  });

  it('servidor que não diz as origens: nenhuma parcela tem ligação', () => {
    const lista = parcelasDe({ total: 5, pontos: 1, nivel: 2 })!;
    expect(lista.map((p) => configDaParcela(p, 'Defesa'))).toEqual(lista.map(() => null));
  });
});
