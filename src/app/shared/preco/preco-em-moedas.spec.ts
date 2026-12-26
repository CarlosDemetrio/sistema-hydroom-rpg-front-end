import { describe, expect, it } from 'vitest';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { precoEmMoedas } from './preco-em-moedas';

const moeda = (nome: string, valorBase: number | null, precoCatalogo = false) =>
  ({ nome, valorBase, precoCatalogo }) as MoedaConfig;

/** Prata = 1, Ouro = 100 pratas, Joia = 1000 ouros */
const jogo = (marcada: string) =>
  [moeda('Prata', 1), moeda('Ouro', 100), moeda('Joia', 100_000)].map((m) => ({
    ...m,
    precoCatalogo: m.nome === marcada,
  }));

describe('precoEmMoedas', () => {
  it('1250 com Prata marcada: 12 Ouro e 50 Prata', () => {
    expect(precoEmMoedas(1250, jogo('Prata'))).toBe('12 Ouro e 50 Prata');
  });

  it('5000 com Ouro marcado: 5 Joia', () => {
    expect(precoEmMoedas(5000, jogo('Ouro'))).toBe('5 Joia');
  });

  it('três parcelas, com vírgula e "e"', () => {
    expect(precoEmMoedas(102005, jogo('Prata'))).toBe('1 Joia, 20 Ouro e 5 Prata');
  });

  it('zero é dito na moeda do catálogo', () => {
    expect(precoEmMoedas(0, jogo('Prata'))).toBe('0 Prata');
  });

  it('sem moeda marcada, como era: só o número', () => {
    expect(precoEmMoedas(1250, jogo('nenhuma'))).toBe('1250');
    expect(precoEmMoedas(1250, [])).toBe('1250');
  });

  it('moeda marcada sem valor fixo: número e nome', () => {
    expect(precoEmMoedas(1250, [moeda('Ficha', null, true), moeda('Ouro', 100)])).toBe('1250 Ficha');
  });

  it('moeda sem valor fixo fica fora da divisão', () => {
    expect(precoEmMoedas(1250, [...jogo('Prata'), moeda('Favor', null)])).toBe('12 Ouro e 50 Prata');
  });

  it('nomes como o Mestre cadastrou, sem plural inventado', () => {
    expect(precoEmMoedas(203, [moeda('Tostão', 1, true), moeda('Real do Rei', 100)])).toBe('2 Real do Rei e 3 Tostão');
  });

  it('o que sobra abaixo da menor moeda fica nela, com vírgula', () => {
    expect(precoEmMoedas(100.5, jogo('Prata'))).toBe('1 Ouro e 0,5 Prata');
  });

  it('é exata até o limite do servidor, mesmo com relações de mil', () => {
    const moedas = [moeda('Bronze', 1), moeda('Prata', 1000), moeda('Ouro', 1_000_000), moeda('Joia', 1_000_000_000, true)];
    expect(precoEmMoedas(2_145_383_710, moedas)).toBe('2145383710 Joia');
    expect(precoEmMoedas(2_147_483_647, moedas)).toBe('2147483647 Joia');
  });
});
