import { describe, expect, it } from 'vitest';
import { detalheNivel } from './detalhe-nivel';
import { contexto, secoes } from './detalhe.testing';

describe('detalheNivel', () => {
  const nivel = { nivel: 5, xpNecessaria: 12000, pontosAtributo: 3, pontosAptidao: 2, limitadorAtributo: 50, permitirRenascimento: true };

  it('completo', () => {
    const d = detalheNivel(nivel as never, contexto());
    expect(d.nome).toBe('Nível 5');
    expect(secoes(d)).toEqual([
      ['Experiência', ['12.000 XP']],
      ['Pontos que dá', ['+3 de atributo', '+2 de aptidão']],
      ['Limite de atributo', ['50']],
      ['Renascimento', ['Permite renascer.']],
    ]);
  });

  it('sem pontos, sem renascer e com aptidões desligadas', () => {
    const d = detalheNivel({ ...nivel, pontosAtributo: 0, permitirRenascimento: false } as never,
      contexto({ ligada: () => false }));
    expect(d.secoes.map((s) => s.titulo)).toEqual(['Experiência', 'Limite de atributo']);
  });

  it('ponto negativo leva o sinal de menos', () => {
    const d = detalheNivel({ ...nivel, pontosAtributo: -1 } as never, contexto());
    expect(secoes(d)[1][1][0]).toBe('−1 de atributo');
  });

  const dados = {
    pontosVantagem: [{ nivel: 5, pontosGanhos: 3 }, { nivel: 6, pontosGanhos: 9 }],
    classes: [{ id: 1, nome: 'Guerreiro' }],
    racas: [{ id: 2, nome: 'Anão' }],
    classePontos: [{ classePersonagemId: 1, nivel: 5, pontosAtributo: 1, pontosVantagem: 2 },
      { classePersonagemId: 1, nivel: 6, pontosAtributo: 7, pontosVantagem: 0 }],
    racaPontos: [{ racaId: 2, nivel: 5, pontosAtributo: 0, pontosVantagem: 1 }],
  };

  it('junta os pontos de vantagem do nível e o que classe e raça dão a mais, com ligação', () => {
    const d = detalheNivel(nivel as never, contexto({ dados }));
    expect(secoes(d)[1]).toEqual(['Pontos que dá', ['+3 de atributo', '+2 de aptidão', '+3 de vantagem']]);
    expect(secoes(d)[2]).toEqual(['A mais, por classe ou raça',
      ['Guerreiro (classe): +1 de atributo, +2 de vantagem', 'Anão (raça): +1 de vantagem']]);
    expect(d.secoes[2].linhas!.map((l) => l.ligacao)).toEqual([{ tipo: 'classe', id: 1 }, { tipo: 'raca', id: 2 }]);
  });

  it('nível sem extra não abre a seção', () => {
    const d = detalheNivel({ ...nivel, nivel: 9 } as never, contexto({ dados }));
    expect(d.secoes.map((s) => s.titulo)).not.toContain('A mais, por classe ou raça');
  });
});
