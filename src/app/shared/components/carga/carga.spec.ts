import { describe, expect, it } from 'vitest';

import { Carga } from '@core/models/carga.model';
import { avisoDaCarga, linhaDoPeso } from './carga';

const faixa = (aPartirDe: number, ...quedas: [string, number][]) => ({
  aPartirDe,
  penalidades: quedas.map(([alvoNome, valor]) => ({ alvo: 'ATRIBUTO' as const, alvoConfigId: 1, alvoNome, valor })),
});

const carga = (p: Partial<Carga> = {}): Carga =>
  ({ peso: 42, limite: 32, temFaixas: true, faixa: faixa(100, ['Agilidade', 2]), aliviar: 10, ...p });

describe('avisoDaCarga', () => {
  it('diz o peso, o que caiu e quanto aliviar', () => {
    expect(avisoDaCarga(carga())).toBe('Peso 42 de 32 kg. Agilidade −2. Alivie 10 kg para voltar ao normal.');
  });

  it('numa faixa acima da primeira, promete só sair da penalidade', () => {
    const aviso = avisoDaCarga(carga({ peso: 50.5, faixa: faixa(150, ['Agilidade', 5], ['Força', 1]), aliviar: 2.5 }));

    expect(aviso).toBe('Peso 50,5 de 32 kg. Agilidade −5, Força −1. Alivie 2,5 kg para sair desta penalidade.');
  });

  it('acima do limite sem faixa no jogo diz que não há penalidade', () => {
    expect(avisoDaCarga(carga({ temFaixas: false, faixa: null, aliviar: null })))
      .toBe('Peso 42 de 32 kg. Sem penalidade neste jogo.');
  });

  it('acima do limite, mas abaixo da primeira faixa, avisa sem inventar queda', () => {
    expect(avisoDaCarga(carga({ faixa: null, aliviar: null }))).toBe('Peso 42 de 32 kg. Acima do limite, ainda sem penalidade.');
  });

  it('faixa que só tinha partes desligadas não cita queda', () => {
    expect(avisoDaCarga(carga({ faixa: faixa(100) }))).toBe('Peso 42 de 32 kg. Acima do limite, ainda sem penalidade.');
  });

  it('no limite, abaixo dele ou sem limite não há aviso', () => {
    for (const p of [{ peso: 32 }, { peso: 1 }, { limite: 0 }]) {
      expect(avisoDaCarga(carga({ faixa: null, aliviar: null, ...p }))).toBeNull();
    }
  });

  it('a linha do peso omite o limite quando não há', () => {
    expect(linhaDoPeso(carga({ peso: 12 }))).toBe('Peso 12 de 32 kg');
    expect(linhaDoPeso(carga({ peso: 12, limite: 0 }))).toBe('Peso 12 kg');
  });
});
