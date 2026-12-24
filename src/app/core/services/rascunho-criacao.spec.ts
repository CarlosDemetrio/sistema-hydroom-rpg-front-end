import { beforeEach, describe, expect, it } from 'vitest';

import {
  apagarRascunhos,
  gravarRascunho,
  lerRascunho,
  reporMudancas,
  TelaDaCriacao,
} from './rascunho-criacao';

const nova: TelaDaCriacao = { jogo: 10, npc: false, fichaId: null };
const ficha7: TelaDaCriacao = { jogo: 10, npc: false, fichaId: 7 };
const guardar = (tela: TelaDaCriacao, usuario: number) =>
  gravarRascunho({ ...tela, usuario, passo: 1 });

describe('rascunho da criação', () => {
  beforeEach(() => sessionStorage.clear());

  it('sair da conta apaga todas as entradas e nada mais da aba', () => {
    guardar(nova, 1);
    guardar(ficha7, 1);
    sessionStorage.setItem('OUTRA_COISA', 'x');

    apagarRascunhos();

    expect(lerRascunho(nova)).toBeNull();
    expect(lerRascunho(ficha7)).toBeNull();
    expect(sessionStorage.getItem('OUTRA_COISA')).toBe('x');
  });

  it('outra conta apaga só o que não é dela', () => {
    guardar(nova, 1);
    guardar(ficha7, 2);

    apagarRascunhos(2);

    expect(lerRascunho(nova)).toBeNull();
    expect(lerRascunho(ficha7)).not.toBeNull();
  });

  it('junta campo a campo: meu onde só eu mudei, do servidor onde os dois mudaram', () => {
    const partida = { a: 1, b: 1, c: 1 };

    const r = reporMudancas({ a: 1, b: 3, c: 4 }, { a: 2, b: 1, c: 5 }, partida);

    expect(r.valor).toEqual({ a: 2, b: 3, c: 4 });
    expect(r.repostos).toEqual(['a']);
    expect(r.conflito).toBe(true);
  });

  it('sem o valor de partida vale o servidor', () => {
    expect(reporMudancas({ a: 1 }, { a: 2 }, undefined).valor).toEqual({ a: 1 });
  });
});
