import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../services/auth.service';
import { GuiaService } from './guia.service';

describe('GuiaService', () => {
  const usuario = signal<{ id: string } | null>({ id: '7' });
  const router = { url: '/dashboard' };
  let guardado: Map<string, string>;

  function criar(): GuiaService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: usuario } },
        { provide: Router, useValue: router },
      ],
    });
    return TestBed.inject(GuiaService);
  }

  beforeEach(() => {
    usuario.set({ id: '7' });
    router.url = '/dashboard';
    guardado = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('abre sozinho na primeira vez e grava na hora em que abre', () => {
    const guia = criar();

    guia.abrirSeForAPrimeiraVez('jogador');

    expect(guia.visivel()).toBe(true);
    expect(guia.papel()).toBe('jogador');
    expect(guardado.has('guia-visto-7-jogador')).toBe(true);
  });

  it('não abre de novo, nem depois de um F5, mas abre para o outro papel', () => {
    criar().abrirSeForAPrimeiraVez('jogador');
    const guia = criar();

    guia.abrirSeForAPrimeiraVez('jogador');
    expect(guia.visivel()).toBe(false);

    guia.abrirSeForAPrimeiraVez('mestre');
    expect(guia.visivel()).toBe(true);
  });

  it('abrir() reabre sempre e fechar() fecha', () => {
    const guia = criar();
    guia.abrirSeForAPrimeiraVez('mestre');
    guia.fechar();
    expect(guia.visivel()).toBe(false);

    guia.abrir('mestre');

    expect(guia.visivel()).toBe(true);
  });

  it.each([
    '/jogador/fichas/3',
    '/mestre/dashboard',
    '/dashboard?aba=sessao',
    '/jogador/jogos',
  ])('não abre sozinho em %s', (url) => {
    router.url = url;
    const guia = criar();

    guia.abrirSeForAPrimeiraVez('jogador');

    expect(guia.visivel()).toBe(false);
    expect(guardado.size).toBe(0);
  });

  it('não abre sozinho sem usuário carregado', () => {
    usuario.set(null);
    const guia = criar();

    guia.abrirSeForAPrimeiraVez('jogador');

    expect(guia.visivel()).toBe(false);
  });

  it('localStorage que lança erro não quebra: não abre sozinho, mas abrir() funciona', () => {
    const falha = () => {
      throw new Error('bloqueado');
    };
    vi.stubGlobal('localStorage', { getItem: falha, setItem: falha });
    const guia = criar();

    guia.abrirSeForAPrimeiraVez('jogador');
    expect(guia.visivel()).toBe(false);

    guia.abrir('jogador');
    expect(guia.visivel()).toBe(true);
  });
});
