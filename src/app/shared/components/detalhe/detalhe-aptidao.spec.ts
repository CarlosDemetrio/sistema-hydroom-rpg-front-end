import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { detalheAptidao } from './detalhe-aptidao';

const aptidao = (requisitos: AptidaoConfig['requisitos']) =>
  ({ id: 1, nome: 'Prestidigitação', tipoAptidaoNome: 'Física', requisitos }) as AptidaoConfig;

describe('detalheAptidao', () => {
  it('uma linha por exigência, com ligação só quando há uma opção que abre detalhe', () => {
    const [secao] = detalheAptidao(
      aptidao([
        { grupo: 1, tipo: 'VANTAGEM', requisitoId: 3, requisitoNome: 'Mãos Leves', nivelMinimo: 1 },
        { grupo: 2, tipo: 'ATRIBUTO', atributoId: 1, atributoNome: 'Agilidade', valorMinimo: 10 },
        { grupo: 2, tipo: 'APTIDAO', aptidaoId: 4, aptidaoNome: 'Furtividade', valorMinimo: 3 },
      ]),
    ).secoes!;

    expect(secao.titulo).toBe('Exige');
    expect(secao.linhas).toHaveLength(2);
    expect(secao.linhas![0].ligacao).toEqual({ tipo: 'vantagem', id: 3 });
    expect(secao.linhas![1].ligacao).toBeUndefined();
  });

  it('sem exigência não há seção', () => {
    expect(detalheAptidao(aptidao([])).secoes ?? []).toEqual([]);
  });
});
