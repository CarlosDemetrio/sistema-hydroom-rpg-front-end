import { describe, expect, it } from 'vitest';

import { contaDoNumero, parcelasDe } from './parcelas';

const formula = (texto: string, atributos: Record<string, number>) => ({
  origem: 'FORMULA' as const, nome: 'Fórmula', valor: 6, insolitus: false, formula: texto, atributos,
});

describe('parcelasDe com os valores trocados', () => {
  it('troca cada sigla pelo valor, sem confundir nomes parecidos', () => {
    const [p] = parcelasDe({ origens: [formula('(FOR + FORT + nivel) / 3', { FOR: 10, FORT: -2, nivel: 1 })], total: 3, trocar: true })!;
    expect(p.conta).toBe('(FOR + FORT + nivel) / 3 = (10 + (-2) + 1) / 3');
  });

  it('sem pedir, a conta continua como era', () => {
    const [p] = parcelasDe({ origens: [formula('FOR / 2', { FOR: 8 })], total: 4 })!;
    expect(p.conta).toBe('FOR / 2, com FOR 8');
  });
});

describe('contaDoNumero com atributo que dá zero (FE-145)', () => {
  const defesa = (total: number, origens: object[] = []) => ({ id: 1, configId: 3, nome: 'Defesa', total, origens: origens as never });
  const regra = () => ({ formula: '(VIG + SAB) / 5', valores: { VIG: 1, SAB: 0, FOR: 9 } });
  const item = { origem: 'ITEM', nome: 'Gibão', valor: 1, insolitus: false, formula: null, atributos: null };

  it('mostra a fórmula com os valores, também ao lado do item', () => {
    expect(contaDoNumero(defesa(0), regra).parcelas).toEqual([
      { rotulo: 'Atributos', valor: 0, conta: '(VIG + SAB) / 5 = (1 + 0) / 5', origem: 'FORMULA', nomeDaOrigem: 'Fórmula' },
    ]);
    expect(contaDoNumero(defesa(1, [item]), regra).parcelas!.map((p) => p.rotulo)).toEqual(['Atributos', 'Equipamento: Gibão']);
  });

  it('se a fórmula não dá zero e o servidor não a mandou, não inventa a linha', () => {
    const outra = () => ({ formula: 'VIG * 5', valores: { VIG: 1 } });
    expect(contaDoNumero(defesa(0), outra).parcelas).toEqual([]);
  });
});
