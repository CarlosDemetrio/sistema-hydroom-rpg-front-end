import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import type { Rolagem } from '@core/calculo/sorteio';
import { AuthService } from '@services/auth.service';
import { RolagensService } from './rolagens.service';

const rolagem = (total: number): Rolagem => ({ dados: [{ faces: 20, valor: total, fora: false }], soma: 0, total });

function criar() {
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
  it('guarda a última e até 10, a mais nova primeiro, sem nada no aparelho', () => {
    localStorage.clear();
    const { servico } = criar();
    for (let i = 1; i <= 11; i++) servico.registrar('1d20', rolagem(i));

    expect(servico.ultima()?.rolagem.total).toBe(11);
    expect(servico.ultimas()).toHaveLength(10);
    expect(servico.ultimas()[0].rolagem.total).toBe(11);
    expect(localStorage.length).toBe(0);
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
});
