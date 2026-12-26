import { TestBed } from '@angular/core/testing';
import { Component, Injector, inject, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EMPTY, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { comGuardado, peloPacote } from '@core/services/regras/regras-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { SidebarComponent } from '@shared/layout/sidebar.component';
import { ConfigInicioComponent } from './config-inicio.component';
import { ConfigLayoutComponent } from './config-layout.component';
import { ConfigSidebarComponent } from './config-sidebar.component';

// A entrada do computador com o preparar de verdade: o que a tela de Regras recebe ao nascer

const recebidos: unknown[] = [];
const rota = vi.fn(() => of({ da: 'rota' }));

/** Lê como a tela de Regras: no construtor, o guardado e depois o conferido */
@Component({ template: '' })
class TelaRegras {
  constructor() {
    const injetor = inject(Injector);
    comGuardado<unknown>(injetor, 7, 'regras', peloPacote<unknown>(injetor, 7, 'regras', rota))
      .subscribe((regras) => recebidos.push(regras));
  }
}

@Component({ selector: 'app-sidebar', template: '' })
class MenuDoJogoStub {}
@Component({ selector: 'app-config-sidebar', template: '' })
class MenuStub {}
@Component({ template: '' })
class Fora {}

describe('ConfigLayoutComponent: entrada do computador (FE-174)', () => {
  beforeEach(() => {
    localStorage.clear();
    recebidos.length = 0;
    rota.mockClear();
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterEach(() => vi.unstubAllGlobals());

  async function entrar() {
    TestBed.overrideComponent(ConfigLayoutComponent, {
      remove: { imports: [ConfigSidebarComponent, SidebarComponent] },
      add: { imports: [MenuStub, MenuDoJogoStub] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'mestre/config', component: ConfigLayoutComponent,
            children: [
              { path: '', pathMatch: 'full', component: ConfigInicioComponent },
              { path: 'regras', loadComponent: () => Promise.resolve(TelaRegras) },
            ],
          },
          { path: 'mestre/npcs', component: Fora },
        ]),
        { provide: ContextService, useValue: {
          contextOptions: signal([]), activeContext: () => null, isAdminInAlternateContext: () => false,
          ehMestreAtivo: () => true,
        } },
        { provide: AuthService, useValue: {
          isAuthenticated: signal(true), currentUser: signal({ id: 3, nome: 'Ana', role: 'MESTRE' }),
        } },
        { provide: TempoRealService, useValue: { versoesDasRegras: () => EMPTY } },
        { provide: PartesJogoService, useValue: { ligada: () => true, reler: vi.fn() } },
        { provide: ToastService, useValue: { warning: vi.fn(), error: vi.fn() } },
        { provide: JogoBusinessService, useValue: { loadJogos: () => of([]) } },
        { provide: CurrentGameService, useValue: {
          currentGameId: signal(7), currentGame: () => ({ id: 7, nome: 'Campanha' }), reconcileSelection: vi.fn(),
        } },
      ],
    });
    const harness = await RouterTestingHarness.create('/mestre/npcs');
    await TestBed.inject(Router).navigateByUrl('/mestre/config');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/mestre/config/regras');
    return TestBed.inject(HttpTestingController).match((r) => r.url.endsWith('/pacote-regras'));
  }

  it('com o pacote guardado, a tela o recebe antes da resposta, e o pedido é um só', async () => {
    localStorage.setItem('regras:3:7', JSON.stringify(
      { esquema: 3, versao: 1, papel: 'MESTRE', selo: 's1', dados: { regras: { da: 'guardado' }, atributos: [] } }));
    const pedidos = await entrar();
    expect(recebidos).toEqual([{ da: 'guardado' }]);
    expect(pedidos).toHaveLength(1);
    expect(rota).not.toHaveBeenCalled();
  });

  it('sem guardado, a tela espera o mesmo pedido, sem ir pela rota', async () => {
    const pedidos = await entrar();
    expect(pedidos).toHaveLength(1);
    expect(rota).not.toHaveBeenCalled();
    expect(recebidos).toEqual([]);
  });
});
