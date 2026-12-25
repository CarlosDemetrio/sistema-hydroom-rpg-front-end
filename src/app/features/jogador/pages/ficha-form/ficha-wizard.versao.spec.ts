/** Versão nova publicada no meio da criação: grava o que está na tela e só então recarrega */
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { provideLocationMocks, SpyLocation } from '@angular/common/testing';
import { Component, NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { NavigationError } from '@angular/router';
import { FichaWizardComponent } from './ficha-wizard.component';
import { SEM_KIT } from './kit-inicial.testing';
import { RECARREGAR, SERVIDOR_RESPONDE, VersaoNovaService } from '@core/services/versao-nova.service';
import { sairDaCriacaoGuard } from './sair-da-criacao.guard';
import { errorInterceptor } from '../../../../interceptors/error.interceptor';
import { ToastService } from '@services/toast.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { ConfigStore, RegrasDoJogo } from '@core/stores/config.store';

@Component({ template: '' })
class Outra {}

const ficha = {
  id: 42, jogoId: 10, nome: 'Aria', racaId: 1, classeId: 1, generoId: 1,
  indoleId: 1, presencaId: 1, nivel: 1, isNpc: false, descricao: null, status: 'RASCUNHO',
};
const atributo = {
  id: 51, atributoConfigId: 5, atributoNome: 'Vigor', atributoAbreviacao: 'VIG',
  base: 3, nivel: 0, outros: 0,
};

const recarregar = vi.fn();

async function abrir(url: string) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'login', component: Outra },
        { path: 'jogador/fichas', component: Outra },
        { path: 'jogador/fichas/criar', component: FichaWizardComponent, canDeactivate: [sairDaCriacaoGuard] },
      ]),
      provideLocationMocks(),
      { provide: RECARREGAR, useValue: recarregar },
      { provide: SERVIDOR_RESPONDE, useValue: () => Promise.resolve(true) },
      provideHttpClient(withInterceptors([errorInterceptor])),
      provideHttpClientTesting(),
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), recarregar: () => of(undefined) } },
      {
        provide: CurrentGameService,
        useValue: { currentGame: () => ({ id: 10, nome: 'Klayrah' }), currentGameId: () => 10, hasCurrentGame: () => true },
      },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false } },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } },
    ],
  });
  TestBed.overrideComponent(FichaWizardComponent, {
    set: { imports: [], template: '', schemas: [NO_ERRORS_SCHEMA] },
  });
  const nome = (id: number) => ({ id, nome: `n${id}`, ordemExibicao: id });
  const store = TestBed.inject(ConfigStore) as unknown as {
    iniciarRegras(id: number): void;
    aplicarRegras(r: Partial<RegrasDoJogo>, erro: string | null): void;
  };
  store.iniciarRegras(10);
  store.aplicarRegras(
    {
      racas: [{ ...nome(1), classesPermitidas: [], bonusAtributos: [] }],
      classes: [nome(1)], generos: [nome(1)], indoles: [nome(1)], presencas: [nome(1)],
      niveis: [{ id: 1, nivel: 1, limitadorAtributo: 10, pontosAtributo: 10, pontosAptidao: 6 }],
      atributos: [{ ...nome(5), abreviacao: 'VIG', formulaImpeto: 'total' }],
      aptidoes: [], bonus: [], membrosCorpo: [],
    } as unknown as Partial<RegrasDoJogo>,
    null,
  );
  const http = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  const location = TestBed.inject(Location) as SpyLocation;
  router.initialNavigation();
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/jogador/fichas');
  const c = await harness.navigateByUrl(url, FichaWizardComponent);
  return { c, http, router, location, harness };
}

/** Responde tudo o que a tela pede para abrir a ficha 42 no passo de atributos */
function responderCarga(http: HttpTestingController) {
  for (let volta = 0; volta < 3; volta++) {
    for (const req of http.match(() => true)) {
      const url = req.request.url;
      if (url.endsWith('/fichas/42')) req.flush(ficha);
      else if (url.endsWith('/kit-inicial')) req.flush(SEM_KIT);
      else if (url.endsWith('/aparencia')) req.flush({ altura: 170, idade: 20, olhos: 'verdes', cabelo: 'preto' });
      else if (url.endsWith('/atributos')) req.flush([atributo]);
      else if (url.endsWith('/resumo')) req.flush({ nivel: 1, pontosAtributoDisponiveis: 7 });
      else req.flush(null, { status: 500, statusText: 'sem preview' });
    }
  }
}

/** Devolve já com o servidor confirmado; `fim` é a falha inteira */
async function faltaPedaco() {
  const fim = TestBed.inject(VersaoNovaService).aoFalhar(new NavigationError(
    1, '/jogador/fichas', new TypeError('Failed to fetch dynamically imported module')));
  await new Promise((r) => setTimeout(r));
  return { fim };
}

const gravacoes = (http: HttpTestingController) =>
  http.match((r) => r.method !== 'GET' && !r.url.endsWith('/preview'));

async function comPontosPorGravar() {
  const tela = await abrir('/jogador/fichas/criar?fichaId=42&passo=2');
  responderCarga(tela.http);
  tela.c.atributos.itens.update((l) => l.map((a) => ({ ...a, base: 4 })));
  return tela;
}

describe('FichaWizardComponent: versão nova publicada no meio da criação', () => {
  beforeEach(() => {
    sessionStorage.clear();
    recarregar.mockReset();
  });

  it('grava o que está na tela e só recarrega depois da resposta', async () => {
    const { http } = await comPontosPorGravar();

    const { fim } = await faltaPedaco();
    const pedidos = gravacoes(http);
    expect(pedidos.map((p) => p.request.method)).toEqual(['PUT']);
    expect(recarregar).not.toHaveBeenCalled();

    pedidos[0].flush([{ ...atributo, base: 4 }]);
    await fim;

    expect(recarregar).toHaveBeenCalledExactlyOnceWith('/jogador/fichas');
  });

  it('gravação recusada: não recarrega', async () => {
    const { http } = await comPontosPorGravar();

    const { fim } = await faltaPedaco();
    gravacoes(http)[0].flush(null, { status: 500, statusText: 'x' });
    await fim;

    expect(recarregar).not.toHaveBeenCalled();
    expect(TestBed.inject(VersaoNovaService).erro()).toBe('perder');
  });

  it('escolhas sem nome não dão para gravar: não recarrega', async () => {
    const { c, http } = await abrir('/jogador/fichas/criar');
    c.formPasso1.update((f) => ({ ...f, racaId: 1 }));

    await (await faltaPedaco()).fim;

    expect(gravacoes(http)).toEqual([]);
    expect(recarregar).not.toHaveBeenCalled();
  });

  it.each([
    ['gravando', (c: FichaWizardComponent) => c.estadoSalvamento.set('salvando')],
    ['comprando', (c: FichaWizardComponent) => c.comprando.set(true)],
  ])('%s: não recarrega nem manda outra gravação', async (_caso, ocupar) => {
    const { c, http } = await comPontosPorGravar();
    ocupar(c);

    await (await faltaPedaco()).fim;

    expect(gravacoes(http)).toEqual([]);
    expect(recarregar).not.toHaveBeenCalled();
    expect(TestBed.inject(VersaoNovaService).erro()).toBe('perder');
  });

  it('nada escrito: recarrega sem gravar', async () => {
    const { http } = await abrir('/jogador/fichas/criar');

    await (await faltaPedaco()).fim;

    expect(gravacoes(http)).toEqual([]);
    expect(recarregar).toHaveBeenCalledTimes(1);
  });
});
