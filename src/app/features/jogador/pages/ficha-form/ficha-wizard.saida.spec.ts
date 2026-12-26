/**
 * Saída da criação com o Router, o guard e o interceptor de verdade: só o HTTP
 * e os serviços de jogo são falsos.
 */
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BrowserPlatformLocation, Location, LocationStrategy, PlatformLocation } from '@angular/common';
import { provideLocationMocks, SpyLocation } from '@angular/common/testing';
import { Component, NO_ERRORS_SCHEMA } from '@angular/core';
import { Route } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withRouterConfig } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { Menu } from 'primeng/menu';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { EstrategiaDeRota } from '@shared/voltar-fecha/estrategia-de-rota';
import { VoltarFechaMenu } from '@shared/voltar-fecha/voltar-fecha';
import { normalizarAparencia } from '@core/calculo/aparencia';
import { FichaWizardComponent } from './ficha-wizard.component';
import { SEM_KIT } from './kit-inicial.testing';
import { sairDaCriacaoGuard } from './sair-da-criacao.guard';
import { routes } from '../../../../app.routes';
import { OPCOES_DO_ROTEADOR } from '../../../../roteador.config';
import { errorInterceptor } from '../../../../interceptors/error.interceptor';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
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

/** O que o guard de uma tela qualquer responde (Diário e configurações têm o seu) */
let podeSairDaOutra = false;

async function abrir(url: string, { comTemplate = false, historicoReal = false } = {}) {
  if (historicoReal) window.history.replaceState(null, '', '/');
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'login', component: Outra },
          { path: 'jogador/inicio', component: Outra },
          { path: 'jogador/fichas', component: Outra },
          { path: 'jogador/fichas/criar', component: FichaWizardComponent, canDeactivate: [sairDaCriacaoGuard] },
          { path: 'jogador/fichas/:id', component: Outra },
          { path: 'com-pergunta', component: Outra, canDeactivate: [() => podeSairDaOutra] },
        ],
        withRouterConfig(OPCOES_DO_ROTEADOR),
      ),
      ...(historicoReal
        ? [
            { provide: PlatformLocation, useClass: BrowserPlatformLocation },
            { provide: LocationStrategy, useClass: EstrategiaDeRota },
          ]
        : [provideLocationMocks()]),
      provideHttpClient(withInterceptors([errorInterceptor])),
      provideHttpClientTesting(),
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), recarregar: () => of(undefined) } },
      {
        provide: CurrentGameService,
        useValue: { currentGame: () => ({ id: 10, nome: 'Klayrah' }), currentGameId: () => 10, hasCurrentGame: () => true },
      },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false } },
      ...(comTemplate
        ? [{ provide: TelaCelular, useValue: { celular: () => true, deitado: () => false } }]
        : []),
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } },
    ],
  });
  TestBed.overrideComponent(FichaWizardComponent, {
    set: comTemplate
      ? // O template de verdade com o gatilho e o menu; o resto fica como elemento sem comportamento
        { imports: [VoltarFechaMenu, ButtonDirective, ButtonIcon, ButtonLabel, Menu], schemas: [NO_ERRORS_SCHEMA] }
      : { imports: [], template: '', schemas: [NO_ERRORS_SCHEMA] },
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
  // Duas telas antes da criação, como no uso: um segundo "voltar" tem para onde ir
  await harness.navigateByUrl('/jogador/inicio');
  await harness.navigateByUrl('/jogador/fichas');
  const c = await harness.navigateByUrl(url, FichaWizardComponent);
  return { c, http, router, location, harness };
}

/** Deixa o Router e as promessas andarem (o popstate do SpyLocation passa por um timer) */
async function assentar() {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r));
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
      else if (url.endsWith('/aptidoes') || url.endsWith('/vantagens')) req.flush([]);
      else if (url.endsWith('/resumo')) req.flush({ nivel: 1, pontosAtributoDisponiveis: 7 });
      else req.flush(null, { status: 500, statusText: 'sem preview' });
    }
  }
}

/** Responde 401 a cada gravação que aparecer; devolve quantas apareceram */
async function recusarGravacoes(http: HttpTestingController, metodo: string) {
  let total = 0;
  for (let volta = 0; volta < 10; volta++) {
    const pedidos = http.match((r) => r.method === metodo && !r.url.endsWith('/preview'));
    if (!pedidos.length) break;
    total += pedidos.length;
    pedidos.forEach((p) => p.flush(null, { status: 401, statusText: 'Unauthorized' }));
    await assentar();
  }
  return total;
}

describe('Saída da criação (Router e interceptor de verdade)', () => {
  beforeEach(() => sessionStorage.clear());

  it('sessão que cai com pontos por gravar: um PUT só e chega ao login', async () => {
    const { c, http, router } = await abrir('/jogador/fichas/criar?fichaId=42&passo=2');
    responderCarga(http);
    c.atributos.itens.update((l) => l.map((a) => ({ ...a, base: 4 })));

    c.avancar();
    const puts = await recusarGravacoes(http, 'PUT');

    expect(puts).toBe(1);
    expect(router.url).toBe('/login');
    expect(c.confirmacao()).toBeNull();
  });

  it('sessão que cai antes de criar: um POST só, sem diálogo, e chega ao login', async () => {
    const { c, http, router } = await abrir('/jogador/fichas/criar');
    c.formPasso1.set({
      nome: 'Aria', racaId: 1, classeId: 1, generoId: 1, indoleId: 1, presencaId: 1,
      isNpc: false, descricao: null,
    });

    c.avancar();
    const posts = await recusarGravacoes(http, 'POST');

    expect(posts).toBe(1);
    expect(router.url).toBe('/login');
    expect(c.confirmacao()).toBeNull();
  });

  it('depois do login volta para a mesma ficha e o mesmo passo', async () => {
    const { c, http } = await abrir('/jogador/fichas/criar');
    c.formPasso1.set({
      nome: 'Aria', racaId: 1, classeId: 1, generoId: 1, indoleId: 1, presencaId: 1,
      isNpc: false, descricao: null,
      aparencia: normalizarAparencia({
        altura: 170, idade: 20, olhos: 'verdes', cabelo: 'preto',
        peso: null, pele: null, origem: null, foraDaRacaLiberado: false,
      }),
    });
    c.avancar();
    http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/fichas')).flush(ficha);
    responderCarga(http);
    c.atributos.itens.update((l) => l.map((a) => ({ ...a, base: 4 })));

    c.avancar();
    await recusarGravacoes(http, 'PUT');

    expect(TestBed.inject(AuthService).destinoGuardado()).toBe('/jogador/fichas/criar?fichaId=42&passo=2');
  });

  it('"Continuar aqui" não perde a tela de onde a pessoa veio', async () => {
    const { c, router, location } = await abrir('/jogador/fichas/criar');
    c.formPasso1.update((f) => ({ ...f, nome: 'Aria' }));

    for (let vez = 0; vez < 2; vez++) {
      location.back();
      await assentar();
      expect(c.confirmacao()).not.toBeNull();
      c.responder(false);
      await assentar();
      expect(router.url).toContain('/jogador/fichas/criar');
      expect(location.path()).toContain('passo=1');
    }

    location.back();
    await assentar();
    expect(c.confirmacao()).not.toBeNull();
    c.responder(true);
    await assentar();
    expect(location.path()).toBe('/jogador/fichas');
  });

  it('menu durante a compra não sai, e o endereço continua no passo', async () => {
    const { c, http, router, location } = await abrir('/jogador/fichas/criar?fichaId=42&passo=2');
    responderCarga(http);
    c.comprando.set(true);

    await router.navigateByUrl('/jogador/fichas');
    await assentar();

    expect(router.url).toContain('/jogador/fichas/criar');
    expect(location.path()).toContain('passo=2');
    expect(c.confirmacao()).toBeNull();

    c.comprando.set(false);
    await router.navigateByUrl('/jogador/fichas');
    expect(router.url).toBe('/jogador/fichas');
  });

  it('fechar a aba com ponto por gravar pede confirmação ao navegador', async () => {
    const { c, http } = await abrir('/jogador/fichas/criar?fichaId=42&passo=2');
    responderCarga(http);
    const fechar = () => {
      const evento = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(evento);
      return evento.defaultPrevented;
    };
    expect(fechar()).toBe(false);

    c.atributos.itens.update((l) => l.map((a) => ({ ...a, base: 4 })));

    expect(fechar()).toBe(true);
  });

  it('todas as rotas da criação passam pelo guard de saída', () => {
    const daCriacao: Route[] = [];
    const procurar = (lista: Route[]) =>
      lista.forEach((r) => {
        if (r.path === 'fichas/criar' || r.path === 'fichas/:id/edit') daCriacao.push(r);
        procurar(r.children ?? []);
      });
    procurar(routes);

    expect(daCriacao).toHaveLength(4);
    daCriacao.forEach((r) => expect(r.canDeactivate).toEqual([sairDaCriacaoGuard]));
  });

  it('um segundo "voltar" com a pergunta aberta só fecha a pergunta', async () => {
    const { c, router, location } = await abrir('/jogador/fichas/criar');
    c.formPasso1.update((f) => ({ ...f, nome: 'Aria' }));

    location.back();
    await assentar();
    expect(c.confirmacao()).not.toBeNull();
    location.back();
    await assentar();

    expect(c.confirmacao()).toBeNull();
    expect(router.url).toContain('/jogador/fichas/criar');
    expect(location.path()).toContain('passo=1');
    expect(c.formPasso1().nome).toBe('Aria');

    // O histórico ficou como era: sair de verdade cai na tela de onde a pessoa veio
    location.back();
    await assentar();
    expect(c.confirmacao()).not.toBeNull();
    c.responder(true);
    await assentar();
    expect(location.path()).toBe('/jogador/fichas');
  });

  it('no celular, o gatilho abre o menu e o item leva ao passo', async () => {
    const { c, http, harness } = await abrir('/jogador/fichas/criar?fichaId=42&passo=2', { comTemplate: true });
    responderCarga(http);
    harness.detectChanges();
    const gatilho = harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
    expect(gatilho.textContent).toContain('Passo 2 de 5: Atributos');

    gatilho.click();
    harness.detectChanges();
    await assentar();
    harness.detectChanges();
    const item = [...document.querySelectorAll<HTMLElement>('.p-menu-item-link')].find((a) =>
      a.textContent?.includes('1. Quem é'),
    )!;
    item.click();
    await assentar();

    expect(c.passo()).toBe(1);
  });

  it('em qualquer tela com guard, recusar o "voltar" não apaga a tela anterior', async () => {
    podeSairDaOutra = false;
    const { router, location, harness } = await abrir('/jogador/fichas/criar');
    await harness.navigateByUrl('/com-pergunta');

    for (let vez = 0; vez < 2; vez++) {
      location.back();
      await assentar();
      expect(router.url).toBe('/com-pergunta');
      expect(location.path()).toBe('/com-pergunta');
    }

    podeSairDaOutra = true;
    location.back();
    await assentar();
    expect(router.url).toContain('/jogador/fichas/criar');
  });

  it('depois de concluir, o "voltar" não reabre o assistente', async () => {
    const { c, http, router, location } = await abrir('/jogador/fichas/criar?fichaId=42&passo=2');
    responderCarga(http);
    c.irPara(5);
    await assentar();
    responderCarga(http);
    c.concluir();
    http.expectOne((r) => r.url.endsWith('/completar')).flush(ficha);
    await assentar();
    await assentar();
    expect(router.url).toBe('/jogador/fichas/42');

    location.back();
    await assentar();

    expect(router.url).toBe('/jogador/fichas');
  });
});

/** O menu aberto de verdade e o histórico do navegador (o do jsdom) */
describe('Criação: passo escolhido no menu', () => {
  beforeEach(() => sessionStorage.clear());

  async function montar() {
    const { c, http, harness } = await abrir('/jogador/fichas/criar?fichaId=42&passo=1', {
      comTemplate: true,
      historicoReal: true,
    });
    const tela = () => harness.routeNativeElement!;
    const andar = async () => {
      for (let i = 0; i < 6; i++) {
        await new Promise((r) => setTimeout(r, 20));
        responderCarga(http);
        harness.detectChanges();
      }
    };
    const tocar = async (alvo: HTMLElement) => {
      alvo.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      alvo.click();
      await andar();
    };
    const escolher = async (numero: number) => {
      await tocar([...tela().querySelectorAll('button')].find((b) => /Passo \d de/.test(b.textContent!))!);
      const item = [...document.querySelectorAll<HTMLElement>('.p-menu-item-link')]
        .find((a) => a.textContent!.trim().startsWith(`${numero}.`))!;
      await tocar(item);
    };
    const voltar = async () => {
      window.history.back();
      await andar();
    };
    const onde = () => [c.passo(), new URLSearchParams(window.location.search).get('passo')];
    await andar();
    return { escolher, voltar, onde };
  }

  it('para a frente, pulando um: vai, e o voltar recua um por vez', async () => {
    const { escolher, voltar, onde } = await montar();

    await escolher(3);
    expect(onde()).toEqual([3, '3']);

    await voltar();
    expect(onde()).toEqual([2, '2']);
    await voltar();
    expect(onde()).toEqual([1, '1']);
  });

  it('para trás e de novo para a frente', async () => {
    const { escolher, voltar, onde } = await montar();

    for (const passo of [3, 2, 3, 1, 2]) {
      await escolher(passo);
      expect(onde()).toEqual([passo, String(passo)]);
    }
    await voltar();
    expect(onde()).toEqual([1, '1']);
  });
});
