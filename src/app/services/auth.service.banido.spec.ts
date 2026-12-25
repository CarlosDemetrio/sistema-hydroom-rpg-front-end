import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from './auth.service';

/** localStorage de mentira: o do Node 26 não existe no jsdom */
function armazenamento(): Storage {
  const dados = new Map<string, string>();
  return {
    get length() { return dados.size; },
    key: (i: number) => [...dados.keys()][i] ?? null,
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, String(v)),
    removeItem: (k: string) => void dados.delete(k),
    clear: () => dados.clear(),
  };
}

const PESSOA = { id: 3, nome: 'Ana', email: 'ana@x.test' };

describe('AuthService · conta banida', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', armazenamento());
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    for (const k of ['sessao:3:7', 'sessao:3:7:acao:a', 'sessao:4:7:acao:b']) localStorage.setItem(k, '{}');
  });
  afterEach(() => vi.unstubAllGlobals());

  const restantes = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    .filter((k) => k!.startsWith('sessao:'));

  it('encerra a sessão local e apaga a fila só de quem foi bloqueado; entrar de novo libera', () => {
    const auth = TestBed.inject(AuthService);
    auth.setCurrentUser(PESSOA);
    auth.bloquear();

    expect(auth.currentUser()).toBeNull();
    expect(auth.bloqueada()).toBe(true);
    expect(restantes()).toEqual(['sessao:4:7:acao:b']);

    auth.setCurrentUser(PESSOA);
    expect(auth.bloqueada()).toBe(false);
  });

  it('app reaberto, ainda sem usuário carregado: vale quem usava o aparelho', () => {
    TestBed.inject(AuthService).setCurrentUser(PESSOA);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });

    TestBed.inject(AuthService).bloquear();

    expect(restantes()).toEqual(['sessao:4:7:acao:b']);
  });
});
