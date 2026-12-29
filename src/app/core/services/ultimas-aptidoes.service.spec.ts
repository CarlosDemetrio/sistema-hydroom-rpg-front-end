import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '@services/auth.service';
import { UltimasAptidoesService } from './ultimas-aptidoes.service';

const [A, B, C, D, E] = [1, 2, 3, 4, 5];
const TODAS = [A, B, C, D, E];

describe('UltimasAptidoesService', () => {
  const usuario = signal<{ id: number } | null>({ id: 3 });
  let agora = 0;

  function armazenamento(falha = false): Storage {
    const dados = new Map<string, string>();
    const tentar = <T>(f: () => T) => {
      if (falha) throw new Error('bloqueado');
      return f();
    };
    return {
      get length() { return dados.size; },
      key: (i: number) => [...dados.keys()][i] ?? null,
      getItem: (k: string) => tentar(() => dados.get(k) ?? null),
      setItem: (k: string, v: string) => tentar(() => void dados.set(k, v)),
      removeItem: (k: string) => void dados.delete(k),
      clear: () => dados.clear(),
    };
  }

  const servico = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { currentUser: usuario } }] });
    return TestBed.inject(UltimasAptidoesService);
  };
  const usar = (s: UltimasAptidoesService, id: number, ficha = 7) => {
    vi.setSystemTime(++agora * 1000);
    s.usar(ficha, id, TODAS);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', armazenamento());
    usuario.set({ id: 3 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('sem uso, as quatro de maior total', () => {
    expect(servico().ids(7, TODAS)).toEqual([A, B, C, D]);
  });

  it('a nova ocupa o lugar da mais antiga, e usar de novo não move nada', () => {
    const s = servico();
    for (const id of [A, B, C, D]) usar(s, id);
    usar(s, E);
    expect(s.ids(7, TODAS)).toEqual([E, B, C, D]);
    usar(s, C);
    expect(s.ids(7, TODAS)).toEqual([E, B, C, D]);
    expect(JSON.parse(localStorage.getItem('testes:3:7')!).map((u: { id: number }) => u.id)).toEqual([E, B, C, D]);
  });

  it('a primeira usada toma o lugar de uma das de maior total, a menor delas', () => {
    const s = servico();
    usar(s, E);
    expect(s.ids(7, TODAS)).toEqual([A, B, C, E]);
    usar(s, D);
    expect(s.ids(7, TODAS)).toEqual([A, B, D, E]);
  });

  it('com dois lugares a nova ocupa o da mais antiga, e as outras guardadas ficam', () => {
    const s = servico();
    for (const id of [A, B, C, D]) usar(s, id);
    expect(s.ids(7, TODAS, 2)).toEqual([A, B]);
    vi.setSystemTime(++agora * 1000);
    s.usar(7, E, TODAS, 2);
    expect(s.ids(7, TODAS, 2)).toEqual([E, B]);
    expect(s.ids(7, TODAS)).toEqual([E, B, C, D]);
  });

  it('(FE-239) favoritas primeiro, sem repetir, e o resto pelas últimas usadas', () => {
    const s = servico();
    expect(s.ids(7, TODAS, 4, [E, B])).toEqual([E, B, A, C]);
    for (const id of [A, B, C, D]) usar(s, id);
    // Sobra um lugar para quem não é favorita: a usada há menos tempo
    expect(s.ids(7, TODAS, 2, [E])).toEqual([E, B]);
    expect(s.ids(7, TODAS, 2, [A])).toEqual([A, B]);
    expect(s.ids(7, TODAS, 4, [E])).toEqual([E, B, C, D]);
  });

  it('(FE-239) favorita que saiu do jogo é ignorada, e não passa dos lugares', () => {
    expect(servico().ids(7, TODAS, 2, [99, D, C, B])).toEqual([D, C]);
  });

  it('outra ficha e outro usuário têm listas próprias', () => {
    const s = servico();
    usar(s, E);
    expect(s.ids(8, TODAS)).toEqual([A, B, C, D]);
    usuario.set({ id: 4 });
    expect(s.ids(7, TODAS)).toEqual([A, B, C, D]);
  });

  it('aptidão que não existe mais é ignorada', () => {
    const s = servico();
    usar(s, E);
    expect(s.ids(7, [A, B, C, D])).toEqual([A, B, C, D]);
  });

  it.each(['{', '{"id":1}', '[null,3]'])('com lixo guardado (%s) vale a lista de sempre', (lixo) => {
    localStorage.setItem('testes:3:7', lixo);
    expect(servico().ids(7, TODAS)).toEqual([A, B, C, D]);
  });

  it('com o armazenamento bloqueado vale a memória', () => {
    vi.stubGlobal('localStorage', armazenamento(true));
    const s = servico();
    usar(s, E);
    expect(s.ids(7, TODAS)).toEqual([A, B, C, E]);
  });
});
