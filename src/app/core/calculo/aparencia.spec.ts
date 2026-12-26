import { Aparencia } from '@core/models/aparencia.model';
import {
  APARENCIA_VAZIA,
  faixaEmTexto,
  resumoDaAparencia,
  sugerirAparencia,
  violacoes,
} from './aparencia';

const ikaruz = {
  nome: 'Ikarúz',
  alturaMin: 100,
  alturaMax: 140,
  idadeMin: 18,
  idadeMax: 150,
  pesoMin: 25,
  pesoMax: 50,
  coresOlhos: ['azul-celeste', 'âmbar'],
  coresCabelo: ['branco', 'prateado'],
  coresPele: ['pálida'],
};

const com = (parte: Partial<Aparencia>): Aparencia => ({ ...APARENCIA_VAZIA, ...parte });
const mensagens = (raca: object | null, parte: Partial<Aparencia>) =>
  violacoes(raca as never, com(parte)).map((v) => `${v.campo}: ${v.mensagem}`);

describe('violações da aparência (espelho do AvaliadorAparencia)', () => {
  it('raça sem limite, sem raça ou valor vazio: nada', () => {
    expect(mensagens({ nome: 'Livre' }, { altura: 900, olhos: 'xadrez' })).toEqual([]);
    expect(mensagens(null, { altura: 900 })).toEqual([]);
    expect(mensagens(ikaruz, { olhos: '  ' })).toEqual([]);
  });

  it('com limite: o texto do servidor', () => {
    expect(mensagens(ikaruz, { altura: 190, peso: 30.5, cabelo: 'preto' })).toEqual([
      'altura: Altura 1,90 m fora da faixa de Ikarúz: de 1,00 a 1,40 m',
      'cabelo: Cabelo "preto" não existe em Ikarúz. Opções: branco, prateado',
    ]);
    expect(mensagens(ikaruz, { idade: 17, peso: 50.5 })).toEqual([
      'idade: Idade 17 anos fora da faixa de Ikarúz: de 18 a 150 anos',
      'peso: Peso 50,5 kg fora da faixa de Ikarúz: de 25 a 50 kg',
    ]);
  });

  it('só um dos limites', () => {
    expect(mensagens({ nome: 'A', alturaMax: 140 }, { altura: 190 })).toEqual([
      'altura: Altura 1,90 m fora da faixa de A: até 1,40 m',
    ]);
    expect(mensagens({ nome: 'A', alturaMin: 100 }, { altura: 90 })).toEqual([
      'altura: Altura 0,90 m fora da faixa de A: a partir de 1,00 m',
    ]);
  });

  it('cor compara sem caixa e sem acento', () => {
    expect(mensagens(ikaruz, { olhos: ' Ambar ', pele: 'PALIDA' })).toEqual([]);
  });

  it('faixa em texto', () => {
    expect(faixaEmTexto(100, 140, 'm')).toBe('de 1,00 a 1,40 m');
    expect(faixaEmTexto(null, 150, 'anos')).toBe('até 150 anos');
    expect(faixaEmTexto(25, null, 'kg')).toBe('a partir de 25 kg');
    expect(faixaEmTexto(null, null, 'kg')).toBe('');
  });

  it('resumo em uma linha omite o vazio', () => {
    expect(
      resumoDaAparencia(com({ altura: 172, idade: 25, peso: 70, olhos: 'verdes', cabelo: 'preto', pele: 'clara' })),
    ).toBe('1,72 m · 25 anos · 70 kg · olhos verdes · cabelo preto · pele clara');
    expect(resumoDaAparencia(com({ idade: 1 }))).toBe('1 ano');
    expect(resumoDaAparencia(APARENCIA_VAZIA)).toBe('');
  });
});

describe('sugerirAparencia (FE-122)', () => {
  const sugerir = (parte: Partial<Aparencia>, sorteio: number, raca: object | null = ikaruz) =>
    sugerirAparencia(raca as never, com(parte), () => sorteio);

  it.each([
    [0, { altura: 100, idade: 18, olhos: 'azul-celeste', cabelo: 'branco' }],
    [0.999, { altura: 140, idade: 150, olhos: 'âmbar', cabelo: 'prateado' }],
  ])('sorteio em %d fica dentro da faixa e não acusa violação', (sorteio, esperado) => {
    const novo = sugerir({}, sorteio);

    expect(novo).toMatchObject(esperado);
    expect(violacoes(ikaruz as never, novo)).toEqual([]);
    // peso, pele e origem são opcionais
    expect(novo).toMatchObject({ peso: null, pele: null, origem: null, foraDaRacaLiberado: false });
  });

  it('só com mínimo (ou só máximo) não preenche o número', () => {
    const novo = sugerir({}, 0, { nome: 'Meia', alturaMin: 100, idadeMax: 50 });

    expect(novo).toEqual(APARENCIA_VAZIA);
  });

  it('o que está preenchido não muda, mesmo fora da raça, nem a exceção', () => {
    const atual = { altura: 300, olhos: 'verdes', cabelo: '  ', foraDaRacaLiberado: true };

    expect(sugerir(atual, 0)).toMatchObject({
      altura: 300,
      olhos: 'verdes',
      cabelo: 'branco',
      idade: 18,
      foraDaRacaLiberado: true,
    });
  });

  it('sem raça, nada muda', () => {
    expect(sugerir({}, 0, null)).toEqual(APARENCIA_VAZIA);
  });
});
