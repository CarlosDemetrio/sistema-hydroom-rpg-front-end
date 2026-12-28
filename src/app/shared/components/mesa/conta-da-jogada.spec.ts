import { describe, expect, it } from 'vitest';

import type { DadoDaJogada, JogadaAVista } from '@core/models/mesa.model';
import { somaDaJogada } from './conta-da-jogada';

const soma = (dados: DadoDaJogada[], bonus = 0, ajuste = 0) =>
  somaDaJogada({ dados, bonus, ajuste } as JogadaAVista);
const d = (faces: number, valor: number, nome?: string): DadoDaJogada => ({ faces, valor, nome });

describe('somaDaJogada', () => {
  it('dados iguais e sem nome se juntam', () => {
    expect(soma([d(10, 7), d(10, 6), d(10, 1), d(10, 8)], 5)).toBe('4d10 (7 + 6 + 1 + 8) + 5');
  });

  it('um dado só fica como antes', () => {
    expect(soma([d(20, 17)], 6, -2)).toBe('d20 17 + 6 − 2');
  });

  it('cada tipo junta os seus, na ordem em que o tipo aparece', () => {
    expect(soma([d(20, 3), d(6, 6), d(8, 4), d(6, 2)])).toBe('d20 3 + 2d6 (6 + 2) + d8 4');
  });

  it('dado com nome não entra no grupo', () => {
    expect(soma([d(10, 4), d(10, 9, 'Ascensão'), d(10, 5)], 9)).toBe('2d10 (4 + 5) + d10 9 (Ascensão) + 9');
  });

  it('nome igual ao próprio tipo conta como sem nome', () => {
    expect(soma([d(10, 4, 'd10'), d(10, 5, 'D10')])).toBe('2d10 (4 + 5)');
  });
});
