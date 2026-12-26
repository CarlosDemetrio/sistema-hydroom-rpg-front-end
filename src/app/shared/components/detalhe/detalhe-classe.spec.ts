import { describe, expect, it } from 'vitest';

import { ClassePersonagem } from '@core/models/config.models';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { detalheClasse } from './detalhe-classe';
import { contexto, secoes } from './detalhe.testing';

const h = (id: number, nome: string, extra: Partial<HabilidadeConfig> = {}) =>
  ({ id, nome, descricao: null, danoEfeito: null, ordemExibicao: id, classeIds: [1], ...extra }) as HabilidadeConfig;
const classe = { id: 1, nome: 'Guerreiro', descricao: '' } as ClassePersonagem;
const habilidadesDe = (d: ReturnType<typeof detalheClasse>) => secoes(d).find(([t]) => t === 'Habilidades')?.[1];

describe('detalheClasse: habilidades', () => {
  const habilidades = [
    h(2, 'Fúria', { nivelMinimo: 5, custoEssencia: 3, danoEfeito: '2D6 de dano' }),
    h(1, 'Golpe', { nivelMinimo: 1 }),
    h(3, 'Grito'),
    h(4, 'Livre', { classeIds: [] }),
  ];

  it('agrupa por nível, com custo e efeito, e liga cada uma ao detalhe dela', () => {
    const d = detalheClasse(classe, contexto({ dados: { habilidades } }));

    expect(habilidadesDe(d)).toEqual([
      'Nível 1', 'Golpe', 'Nível 5', 'Fúria · 3 de essência · 2D6 de dano',
      'Sem nível: o Mestre entrega', 'Grito', '1 habilidade vale para qualquer classe.',
    ]);
    const linhas = d.secoes.find((s) => s.titulo === 'Habilidades')!.linhas!;
    expect(linhas[0].titulo).toBe(true);
    expect(linhas[1].ligacao).toEqual({ tipo: 'habilidade', id: 1 });
  });

  it('classe sem nenhuma diz isso', () => {
    const d = detalheClasse(classe, contexto({ dados: { habilidades: [] } }));
    expect(habilidadesDe(d)).toEqual(['Nenhuma habilidade só desta classe.']);
  });

  it('sem a lista carregada ou com a parte desligada não diz nada', () => {
    expect(habilidadesDe(detalheClasse(classe, contexto()))).toBeUndefined();
    const desligada = contexto({ dados: { habilidades }, ligada: (p: string) => p !== 'HABILIDADES' });
    expect(habilidadesDe(detalheClasse(classe, desligada))).toBeUndefined();
  });
});
