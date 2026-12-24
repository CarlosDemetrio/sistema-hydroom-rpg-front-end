import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { parteGuard } from './parte.guard';

@Component({ template: '' })
class Vazio {}

describe('parteGuard', () => {
  async function ir(para: string, ligada: boolean, de?: string, falhaNaLeitura = false) {
    const toast = { warning: vi.fn() };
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
            carregar: () => (falhaNaLeitura ? throwError(() => new Error('rede')) : of(undefined)),
            ligada: () => ligada,
          },
        },
        { provide: ToastService, useValue: toast },
      ],
    });
    const router = TestBed.inject(Router);
    if (de) await router.navigateByUrl(de);
    await router.navigateByUrl(para);
    return { url: router.url, toast };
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
});
