import { TestBed } from '@angular/core/testing';
import { Component, Injector, inject, signal } from '@angular/core';
import { HttpInterceptorFn, HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EMPTY, from, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { IaApiService } from '@core/services/api/ia-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { comGuardado, peloPacote } from '@core/services/regras/regras-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { MessageService } from 'primeng/api';
import { SidebarComponent } from '@shared/layout/sidebar.component';
import { ConfigInicioComponent } from './config-inicio.component';
import { ConfigLayoutComponent } from './config-layout.component';
import { ConfigSidebarComponent } from './config-sidebar.component';

// A entrada do computador com o preparar de verdade: o que a tela de Regras recebe ao nascer

const recebidos: unknown[] = [];
const rota = vi.fn(() => of({ da: 'rota' }));

let telaCalada = false;
let naHora = 0;
/** O servidor que confere o guardado responde antes do ciclo seguinte da tela (numa microtarefa) */
const confereNaHora: HttpInterceptorFn = (req, next) => {
  if (!naHora || !req.url.endsWith('/pacote-regras')) return next(req);
  naHora++;
  return from(Promise.resolve(new HttpResponse({ status: 200, body: null, headers: req.headers.set('X-Selo', 's1') })));
};

/** Lê como a tela de Regras: no construtor, o guardado e depois o conferido */
@Component({ template: '' })
class TelaRegras {
  constructor() {
    if (telaCalada) return;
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
    telaCalada = false;
    naHora = 0;
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterEach(() => vi.unstubAllGlobals());

  const GUARDADO = JSON.stringify(
    { esquema: 3, versao: 1, papel: 'MESTRE', selo: 's1', dados: { regras: { da: 'guardado' }, atributos: [] } });

  /** Com `deVerdade`, o menu, as contagens e as partes são os do app. */
  async function abrir(deVerdade = false, jogoCarregado = false) {
    TestBed.overrideComponent(ConfigLayoutComponent, {
      remove: { imports: deVerdade ? [SidebarComponent] : [ConfigSidebarComponent, SidebarComponent] },
      add: { imports: deVerdade ? [MenuDoJogoStub] : [MenuStub, MenuDoJogoStub] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([confereNaHora])),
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
        ...(deVerdade
          ? [MessageService, { provide: IaApiService, useValue: { ligada: signal(false) } }]
          : [{ provide: PartesJogoService, useValue: { ligada: () => true, reler: vi.fn() } }]),
        { provide: ToastService, useValue: { warning: vi.fn(), error: vi.fn() } },
        { provide: JogoBusinessService, useValue: { loadJogos: () => of([]) } },
        { provide: CurrentGameService, useValue: {
          currentGameId: signal(7), currentGame: () => ({ id: 7, nome: 'Campanha' }), reconcileSelection: vi.fn(),
        } },
      ],
    });
    const harness = await RouterTestingHarness.create('/mestre/npcs');
    // Vindo de uma tela do jogo (menu ou botão dele), o ConfigStore já o tem
    if (jogoCarregado) TestBed.inject(ConfigStore).iniciarRegras(7);
    await TestBed.inject(Router).navigateByUrl('/mestre/config');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/mestre/config/regras');
    return { harness, rede: TestBed.inject(HttpTestingController) };
  }

  async function entrar() {
    const { rede } = await abrir();
    return rede.match((r) => r.url.endsWith('/pacote-regras'));
  }

  /** Todos os pedidos da entrada, respondendo o pacote para soltar quem esperava por ele. */
  async function pedidosDaEntrada(jogoCarregado: boolean) {
    const { harness, rede } = await abrir(true, jogoCarregado);
    const caminhos: string[] = [];
    const listas = Object.fromEntries([
      'aptidoes', 'atributos', 'badalares', 'bonus', 'categoriasVantagem', 'classes', 'condicoes', 'dadosProspeccao', 'generos',
      'habilidades', 'indoles', 'itens', 'membrosCorpo', 'moedas', 'niveis', 'npcDificuldades', 'pontosVantagem',
      'presencas', 'racas', 'raridadesItem', 'tiposAptidao', 'tiposItem', 'vantagens',
    ].map((nome) => [nome, [{ id: 1 }]]));
    for (let volta = 0; volta < 3; volta++) {
      for (const pedido of rede.match(() => true)) {
        const caminho = pedido.request.url.replace(/^.*\/api(\/v\d+)?/, '');
        caminhos.push(caminho);
        if (caminho.endsWith('/pacote-regras')) {
          pedido.flush({ versao: 1, papel: 'MESTRE', regras: {}, ...listas }, { headers: { 'X-Selo': 's2' } });
        }
      }
      await harness.fixture.whenStable();
      harness.detectChanges();
    }
    return { caminhos: caminhos.sort(), harness };
  }

  it('com o pacote conferido na hora, as contagens não o pedem de novo', async () => {
    localStorage.setItem('regras:3:7', GUARDADO);
    telaCalada = true;
    naHora = 1;
    await abrir(true);
    expect(naHora - 1).toBe(1);
  });

  describe.each([
    ['pelo endereço', false],
    ['vindo de uma tela do jogo', true],
  ])('todos os pedidos, %s', (_, jogoCarregado) => {
    it.each([['com', true], ['sem', false]])('%s guardado: um do pacote e nenhuma lista que ele traz', async (_2, comPacote) => {
      if (comPacote) localStorage.setItem('regras:3:7', GUARDADO);

      const { caminhos, harness } = await pedidosDaEntrada(jogoCarregado);

      // Fora do pacote: as partes ligadas, os modelos de companheiro e os kits
      expect(caminhos).toEqual(['/configuracoes/companheiro-modelos', '/configuracoes/kits', '/jogos/7/pacote-regras', '/jogos/7/regras']);
      // As contagens saem do pacote
      expect(harness.routeNativeElement?.querySelector('a[href="/mestre/config/racas"] .total')?.textContent?.trim())
        .toBe('1');
    });
  });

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
