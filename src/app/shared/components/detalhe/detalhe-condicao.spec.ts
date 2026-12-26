import { describe, expect, it } from 'vitest';
import { detalheCondicao } from './detalhe-condicao';
import { contexto, secoes } from './detalhe.testing';

describe('detalheCondicao', () => {
  const listas = { ATRIBUTO: [{ id: 1, nome: 'Força' }], APTIDAO: [], BONUS: [] };
  const veneno = { nome: 'Envenenado', cor: '#00ff00', descricao: 'Corre pelo corpo.', duracaoTipo: 'RODADAS',
    duracaoRodadas: 3, acumula: true, jogadorPodeAplicar: false, danoPorRodada: 3,
    efeitos: [{ alvo: 'ATRIBUTO', alvoConfigId: 1, valor: -2 }] };

  it('completa, com número negativo', () => {
    const d = detalheCondicao(veneno as never, contexto({ tela: { listas } }));
    expect([d.cor, d.apoio]).toEqual(['#00ff00', ['3 rodadas']]);
    expect(secoes(d)).toEqual([
      ['O que muda', ['Força −2', '3 de dano por rodada']],
      ['Acumula', ['Sim, os efeitos somam.']],
      ['Quem aplica', ['Só o Mestre']],
    ]);
  });

  it('só com nome e duração', () => {
    const d = detalheCondicao({ nome: 'Caído', duracaoTipo: 'ATE_RETIRAR', efeitos: [], jogadorPodeAplicar: true } as never, contexto());
    expect(d.apoio).toEqual(['Até retirar']);
    expect(secoes(d)).toEqual([['Quem aplica', ['Também o jogador']]]);
  });
});
