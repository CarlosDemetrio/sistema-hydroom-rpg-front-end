import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Rolagem } from '@core/calculo/sorteio';
import { AuthService } from '@services/auth.service';
import { RolagensService } from './rolagens.service';

const rolagem = (total: number): Rolagem => ({ dados: [{ faces: 20, valor: total, fora: false }], soma: 0, total });

function criar() {
  localStorage.clear();
  const currentUser = signal<{ id: number } | null>({ id: 1 });
  const saiu = signal(false);
  TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { currentUser, saiu } }] });
  const servico = TestBed.inject(RolagensService);
  TestBed.tick();
  servico.mao.set({ grupos: [{ faces: 20, quantos: 1 }], soma: 0, vale: 'todos' });
  servico.registrar('1d20', rolagem(7));
  return { servico, currentUser, saiu };
}

describe('RolagensService', () => {
  it('guarda a última e até 10, a mais nova primeiro, sem rolagem no aparelho', () => {
    localStorage.clear();
    const { servico } = criar();
    for (let i = 1; i <= 11; i++) servico.registrar('1d20', rolagem(i));

    expect(servico.ultima()?.rolagem.total).toBe(11);
    expect(servico.ultimas()).toHaveLength(10);
    expect(servico.ultimas()[0].rolagem.total).toBe(11);
    expect(Object.keys(localStorage).some((c) => (localStorage.getItem(c) ?? '').includes('total'))).toBe(false);
  });

  it.each([
    ['sair', (c: ReturnType<typeof criar>) => { c.currentUser.set(null); c.saiu.set(true); }],
    ['trocar de usuário', (c: ReturnType<typeof criar>) => c.currentUser.set({ id: 2 })],
  ])('%s limpa', (_caso, fazer) => {
    const c = criar();
    fazer(c);
    TestBed.tick();

    expect(c.servico.ultimas()).toEqual([]);
    expect(c.servico.ultima()).toBeNull();
    expect(c.servico.mao().grupos).toEqual([]);
  });

  it('sessão vencida, sem sair, não limpa', () => {
    const c = criar();
    c.currentUser.set(null);
    TestBed.tick();
    c.currentUser.set({ id: 1 });
    TestBed.tick();

    expect(c.servico.ultimas()).toHaveLength(1);
  });

  describe('(FE-245) a mão fica no aparelho', () => {
    const MAO = { grupos: [{ faces: 6, quantos: 2 }], soma: 3, vale: 'todos' as const };

    function abrir(id = 1) {
      TestBed.resetTestingModule();
      const currentUser = signal<{ id: number } | null>({ id });
      const saiu = signal(false);
      TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { currentUser, saiu } }] });
      const servico = TestBed.inject(RolagensService);
      TestBed.tick();
      return { servico, currentUser, saiu };
    }
    const montar = (mao = MAO) => {
      const app = abrir();
      app.servico.mao.set(mao);
      TestBed.tick();
      return app;
    };

    beforeEach(() => localStorage.clear());

    it('recarregar traz a mão; limpar fica limpo', () => {
      montar();
      const depois = abrir();
      expect(depois.servico.mao()).toEqual(MAO);

      depois.servico.mao.set({ grupos: [], soma: 0, vale: 'todos' });
      TestBed.tick();
      expect(abrir().servico.mao().grupos).toEqual([]);
    });

    it('trocar de conta não mostra a de outra; voltar traz a minha', () => {
      const app = montar();
      app.servico.guardarComNome('Espada', MAO);
      app.currentUser.set({ id: 2 });
      TestBed.tick();
      expect(app.servico.mao().grupos).toEqual([]);
      expect(app.servico.comNome()).toEqual([]);

      app.currentUser.set({ id: 1 });
      TestBed.tick();
      expect(app.servico.mao()).toEqual(MAO);
      expect(app.servico.comNome().map((m) => m.nome)).toEqual(['Espada']);
    });

    it('sair limpa a memória e não o aparelho', () => {
      const app = montar();
      app.currentUser.set(null);
      app.saiu.set(true);
      TestBed.tick();

      expect(app.servico.mao().grupos).toEqual([]);
      expect(abrir().servico.mao()).toEqual(MAO);
    });

    it('registro estragado: a mão inválida sai e as outras ficam', () => {
      localStorage.setItem('dados-maos:1', JSON.stringify({
        ultima: { grupos: [{ faces: 6, quantos: 31 }], soma: 0, vale: 'todos' },
        comNome: [
          { nome: 'Boa', mao: MAO },
          { nome: 'Lados', mao: { grupos: [{ faces: 1, quantos: 1 }], soma: 0, vale: 'todos' } },
          { nome: 'Soma', mao: { ...MAO, soma: 1000 } },
          { nome: 'Vale', mao: { ...MAO, vale: 'nada' } },
          { nome: 'Total', mao: { grupos: [{ faces: 6, quantos: 20 }, { faces: 8, quantos: 11 }], soma: 0, vale: 'todos' } },
          null,
        ],
      }));
      const app = abrir();

      expect(app.servico.mao().grupos).toEqual([]);
      expect(app.servico.comNome().map((m) => m.nome)).toEqual(['Boa']);
    });

    it('nome repetido troca a antiga; a 13ª não entra', () => {
      const app = abrir();
      for (let i = 1; i <= 12; i++) expect(app.servico.guardarComNome(`Mão ${i}`, MAO)).toBe(true);
      expect(app.servico.guardarComNome('Mão 1', { ...MAO, soma: 5 })).toBe(true);
      expect(app.servico.guardarComNome('Mão 13', MAO)).toBe(false);

      expect(app.servico.comNome()).toHaveLength(12);
      expect(app.servico.comNome()[0].mao.soma).toBe(5);
    });
  });
});
