import { describe, expect, it } from 'vitest';
import { detalheTipoItem } from './detalhe-tipo-item';
import { secoes } from './detalhe.testing';
import { CATEGORIA_LABELS, SUBCATEGORIA_LABELS } from '@core/models/tipo-item-config.model';
describe('detalheTipoItem', () => {
  it('categoria, subcategoria e duas mãos', () => {
    const d = detalheTipoItem({ nome: 'Montante', categoria: 'ARMA', subcategoria: 'ESPADA', requerDuasMaos: true, descricao: 'Grande.' } as never);
    expect(d.apoio).toEqual([CATEGORIA_LABELS.ARMA, SUBCATEGORIA_LABELS.ESPADA]);
    expect(secoes(d)).toEqual([['Uso', ['Usa as duas mãos']]]);
  });

  it('só com nome', () => {
    const d = detalheTipoItem({ nome: 'Poção', categoria: 'CONSUMIVEL' } as never);
    expect([d.descricao, d.secoes]).toEqual(['Sem descrição ainda.', []]);
  });
});
