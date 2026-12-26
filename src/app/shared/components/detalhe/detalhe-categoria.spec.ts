import { describe, expect, it } from 'vitest';
import { detalheCategoria } from './detalhe-categoria';
import { contexto } from './detalhe.testing';

describe('detalheCategoria', () => {
  it('cor, descrição e as vantagens como ligações', () => {
    const dados = { vantagens: [{ id: 9, nome: 'Fúria', categoriaVantagemId: 2 }, { id: 8, nome: 'Calma', categoriaVantagemId: 3 }] };
    const d = detalheCategoria({ id: 2, nome: 'Combate', cor: '#ff0000', descricao: 'Luta.' } as never, contexto({ dados }));
    expect([d.cor, d.descricao]).toEqual(['#ff0000', 'Luta.']);
    expect(d.secoes[0].linhas).toEqual([{ texto: 'Fúria', ligacao: { tipo: 'vantagem', id: 9 } }]);
  });

  it('só com nome', () => {
    expect(detalheCategoria({ id: 2, nome: 'Combate' } as never, contexto()).descricao).toBe('Sem descrição ainda.');
  });
});
