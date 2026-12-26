import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { parteGuard, vigiarParteDaRota } from './parte.guard';

@Component({ template: '' })
class Vazio {}

describe('parteGuard', () => {
  async function ir(para: string, ligada: boolean, de?: string, falhaNaLeitura = false, guardada = false) {
    const toast = { warning: vi.fn() };
    const reler = vi.fn();
    const carregar = vi.fn(() => (falhaNaLeitura ? throwError(() => new Error('rede')) : of(undefined)));
    const prospeccao = { canActivate: [parteGuard], data: { parte: 'PROSPECCAO' }, component: Vazio };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'mestre/dashboard', component: Vazio },
          { path: 'mestre/npcs', component: Vazio },
          { path: 'jogador/fichas', component: Vazio },
          { path: 'mestre/prospeccao-pendentes', ...prospeccao },
          { path: 'jogador/prospeccao', ...prospeccao },
        ]),
        { provide: CurrentGameService, useValue: { currentGameId: () => 1 } },
        {
          provide: PartesJogoService,
          useValue: {
            carregar,
            ligada: () => ligada,
            guardada: () => guardada,
            reler,
          },
        },
        { provide: ToastService, useValue: toast },
      ],
    });
    const router = TestBed.inject(Router);
    if (de) await router.navigateByUrl(de);
    await router.navigateByUrl(para);
    return { url: router.url, toast, reler, carregar };
  }

  it('parte ligada passa', async () => {
    const { url, toast } = await ir('/mestre/prospeccao-pendentes', true);
    expect(url).toBe('/mestre/prospeccao-pendentes');
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('desligada: fica na tela anterior do mesmo papel, com a frase do servidor', async () => {
    const { url, toast } = await ir('/mestre/prospeccao-pendentes', false, '/mestre/npcs');
    expect(url).toBe('/mestre/npcs');
    expect(toast.warning).toHaveBeenCalledWith('A prospecção está desligada neste jogo.');
  });

  it('link direto desligado vai para o começo do papel, mesmo sem conseguir reler', async () => {
    expect((await ir('/jogador/prospeccao', false, undefined, true)).url).toBe('/jogador/fichas');
  });

  it('/dados desligado volta para o começo, que leva cada papel ao seu lugar', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'dashboard', component: Vazio },
          { path: 'dados', canActivate: [parteGuard], data: { parte: 'ROLAR_DADOS' }, component: Vazio },
        ]),
        { provide: CurrentGameService, useValue: { currentGameId: () => 1 } },
        { provide: PartesJogoService, useValue: { carregar: () => of(undefined), ligada: () => false, guardada: () => false } },
        { provide: ToastService, useValue: { warning: vi.fn() } },
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/dados');

    expect(router.url).toBe('/dashboard');
  });

  it('guardado como ligada: abre sem esperar o servidor e confere por trás', async () => {
    const { url, reler, carregar } = await ir('/mestre/prospeccao-pendentes', true, undefined, false, true);
    expect(url).toBe('/mestre/prospeccao-pendentes');
    expect(carregar).not.toHaveBeenCalled();
    expect(reler).toHaveBeenCalledWith(1);
  });
});

describe('vigiarParteDaRota', () => {
  it.each([
    ['/jogador/habilidades', 'HABILIDADES', '/jogador/fichas'],
    ['/mestre/prospeccao-pendentes', 'PROSPECCAO', '/mestre/dashboard'],
    ['/mestre/config/aptidoes', 'APTIDOES', '/mestre/config/regras'],
  ])('trocar para um jogo sem a parte tira de %s', async (tela, parte, destino) => {
    const jogo = signal(1);
    const toast = { warning: vi.fn() };
    const reler = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: tela.slice(1), data: { parte }, component: Vazio },
          { path: destino.slice(1), component: Vazio },
        ]),
        { provide: CurrentGameService, useValue: { currentGameId: jogo } },
        { provide: PartesJogoService, useValue: { ligada: (_: string, id: number) => id === 1, reler } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const router = TestBed.inject(Router);
    TestBed.runInInjectionContext(() => vigiarParteDaRota());
    await router.navigateByUrl(tela);
    TestBed.tick();
    expect(router.url).toBe(tela);

    jogo.set(2);
    TestBed.tick();
    await new Promise((r) => setTimeout(r));

    expect(router.url).toBe(destino);
    expect(reler).toHaveBeenCalledWith(2);
    expect(toast.warning).toHaveBeenCalledTimes(1);
  });

  it('troca de papel em andamento: decide pela rota que ficar, sem sequestrar o destino', async () => {
    const jogo = signal(1);
    const toast = { warning: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'jogador/habilidades', data: { parte: 'HABILIDADES' }, component: Vazio },
          { path: 'jogador/fichas', component: Vazio },
          { path: 'mestre/dashboard', component: Vazio },
        ]),
        { provide: CurrentGameService, useValue: { currentGameId: jogo } },
        { provide: PartesJogoService, useValue: { ligada: (_: string, id: number) => id === 1, reler: vi.fn() } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const router = TestBed.inject(Router);
    TestBed.runInInjectionContext(() => vigiarParteDaRota());
    await router.navigateByUrl('/jogador/habilidades');
    TestBed.tick();

    // Como o ContextService.ativar: troca o jogo e navega em seguida
    jogo.set(2);
    const navegacao = router.navigateByUrl('/mestre/dashboard');
    TestBed.tick();
    await navegacao;
    TestBed.tick();
    await new Promise((r) => setTimeout(r));

    expect(router.url).toBe('/mestre/dashboard');
    expect(toast.warning).not.toHaveBeenCalled();
  });
});
