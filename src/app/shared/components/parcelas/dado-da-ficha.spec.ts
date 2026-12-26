import { describe, expect, it } from 'vitest';

import { FichaResumo, Renascimento } from '@core/models/ficha.model';
import { dadoDaFicha } from './dado-da-ficha';

const d = (faces: number) => ({ id: faces, nome: `d${faces}`, faces });
const renascimento = (extra: Partial<Renascimento> = {}): Renascimento => ({
  renascimentos: 5, ascensoes: 1, limiteRenascimentos: 5, limiteAscensoes: 5,
  dadoProspeccao: d(12), dadoAscensao: d(4), ...extra,
});
const resumo = (r: Partial<FichaResumo>) => r as FichaResumo;

describe('dadoDaFicha', () => {
  it('servidor antigo, campos nulos e renascimento sem ascensão não acrescentam nada', () => {
    expect(dadoDaFicha(null, true)).toBeNull();
    expect(dadoDaFicha(resumo({}), true)).toBeNull();
    expect(dadoDaFicha(resumo({ renascimento: null, numeroSorte: null }), true)).toBeNull();
    expect(dadoDaFicha(resumo({ renascimento: renascimento({ dadoAscensao: null }) }), true)).toBeNull();
  });

  it('ascensão traz o dado e, com prospecção ligada, o que anula o erro', () => {
    const r = resumo({ renascimento: renascimento() });
    expect(dadoDaFicha(r, true)).toEqual({ ascensao: { nome: 'd4', faces: 4 }, anulaCom: 'd12', sorte: null });
    expect(dadoDaFicha(r, false)!.anulaCom).toBeNull();
  });

  it('só o número da sorte', () => {
    expect(dadoDaFicha(resumo({ numeroSorte: 8 }), true)).toEqual({ ascensao: null, anulaCom: null, sorte: 8 });
  });
});
