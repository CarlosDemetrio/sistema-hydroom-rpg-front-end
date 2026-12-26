import { describe, expect, it } from 'vitest';
import { detalheTipoAptidao } from './detalhe-tipo-aptidao';
import { contexto } from './detalhe.testing';

describe('detalheTipoAptidao', () => {
  it('lista as aptidões deste tipo como ligações', () => {
    const dados = { aptidoes: [{ id: 4, nome: 'Furtividade', tipoAptidaoId: 1 }, { id: 5, nome: 'Lábia', tipoAptidaoId: 2 }] };
    const d = detalheTipoAptidao({ id: 1, nome: 'Física', descricao: 'Do corpo.' } as never, contexto({ dados }));
    expect(d.secoes).toEqual([{ titulo: 'Aptidões deste tipo',
      linhas: [{ texto: 'Furtividade', ligacao: { tipo: 'aptidao', id: 4 } }] }]);
  });

  it('só com nome', () => {
    const d = detalheTipoAptidao({ id: 1, nome: 'Física' } as never, contexto());
    expect([d.descricao, d.secoes]).toEqual(['Sem descrição ainda.', []]);
  });
});
