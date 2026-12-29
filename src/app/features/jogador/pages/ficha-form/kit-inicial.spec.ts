import { textoDoQueFalta } from './kit-inicial';
import { itemDoKit, kitDeGuerreiro, SEM_KIT } from './kit-inicial.testing';

const grupo = (numero: number, ...categorias: (string | undefined)[]) => ({
  origem: 'CLASSE' as const,
  origemNome: 'Guerreiro',
  grupo: numero,
  escolhidoId: null,
  opcoes: categorias.map((categoria, i) => itemDoKit(numero * 10 + i, `Item ${i}`, { categoria })),
});
const kit = (...grupos: ReturnType<typeof grupo>[]) => kitDeGuerreiro({ grupos });

describe('textoDoQueFalta (FE-244)', () => {
  it.each([
    ['ARMA', 'a arma'],
    ['ARMADURA', 'a armadura'],
    ['ACESSORIO', 'o acessório'],
  ])('grupo só de %s diz "%s"', (categoria, nome) => {
    expect(textoDoQueFalta(kit(grupo(1, categoria, categoria)))).toBe(`Falta escolher: ${nome}.`);
  });

  it.each([
    ['misto', ['ARMA', 'ARMADURA']],
    ['de categoria desconhecida', ['CONSUMIVEL', 'CONSUMIVEL']],
    ['sem categoria', [undefined, undefined]],
  ])('grupo %s mantém o número e a origem', (_caso, categorias) => {
    expect(textoDoQueFalta(kit(grupo(1, ...categorias)))).toBe('Falta escolher: grupo 1 de Guerreiro.');
  });

  it('dois grupos de arma não se confundem', () => {
    expect(textoDoQueFalta(kit(grupo(1, 'ARMA'), grupo(2, 'ARMA'), grupo(3, 'ARMADURA')))).toBe(
      'Falta escolher: a arma (grupo 1), a arma (grupo 2) e a armadura.',
    );
  });

  it('nada em falta, pulado ou sem kit: vazio', () => {
    expect(textoDoQueFalta(kit({ ...grupo(1, 'ARMA'), escolhidoId: 10 } as never))).toBe('');
    expect(textoDoQueFalta(kitDeGuerreiro({ pulado: true }))).toBe('');
    expect(textoDoQueFalta(SEM_KIT)).toBe('');
  });
});
