import { TestBed } from '@angular/core/testing';
import { Component, OnInit, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { By } from '@angular/platform-browser';
import { screen, fireEvent } from '@testing-library/angular';
import { Drawer } from 'primeng/drawer';
import { Select } from 'primeng/select';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigLayoutComponent } from './config-layout.component';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { SidebarComponent } from '@shared/layout/sidebar.component';
import { ContextService } from '@core/services/context.service';
import { AuthService } from '@services/auth.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { of } from 'rxjs';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { ToastService } from '@services/toast.service';
import { guardarUltimaTela } from '@core/services/ultima-tela';

@Component({ selector: 'app-config-sidebar', template: 'menu' })
class MenuStub {}
@Component({ selector: 'app-sidebar', template: 'menu do jogo' })
class MenuDoJogoStub {}

const abertas: number[] = [];
const jogoId = signal(1);
@Component({ template: '' })
class TelaStub implements OnInit {
  ngOnInit() { abertas.push(jogoId()); }
}

const opcao = (id: number, type: 'MESTRE' | 'JOGADOR') =>
  ({ key: `${id}-${type}`, type, jogoId: id, label: `Campanha ${id}`, tagLabel: type, tagSeverity: 'info', tagIcon: '' });

const preparar = vi.fn(() => of(undefined));

describe('ConfigLayoutComponent', () => {
  const selecionar = vi.fn((o: { jogoId: number }) => jogoId.set(o.jogoId));

  const switchContext = vi.fn();

  beforeEach(() => {
    abertas.length = 0;
    preparar.mockClear();
    jogoId.set(1);
    selecionar.mockClear();
    switchContext.mockClear();
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  async function abrir(opcoes = [opcao(1, 'MESTRE'), opcao(2, 'MESTRE'), opcao(3, 'JOGADOR')], larga = true, consulta: object = { matches: larga, addEventListener: vi.fn(), removeEventListener: vi.fn() }) {
    vi.stubGlobal('matchMedia', () => consulta);
    TestBed.overrideComponent(ConfigLayoutComponent, {
      remove: { imports: [ConfigSidebarComponent, SidebarComponent] },
      add: { imports: [MenuStub, MenuDoJogoStub] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'mestre/config', component: ConfigLayoutComponent,
            children: [
              { path: '', pathMatch: 'full', component: TelaStub },
              { path: 'atributos', component: TelaStub }, { path: 'classes', component: TelaStub },
              { path: 'aptidoes', data: { parte: 'APTIDOES' }, component: TelaStub },
              { path: 'regras', component: TelaStub },
            ],
          },
          { path: 'mestre/jogos/:id', component: TelaStub },
          { path: 'mestre/fichas/:id', component: TelaStub },
          { path: 'mestre/npcs', component: TelaStub },
          { path: 'mestre/dashboard', component: TelaStub },
        ]),
        { provide: ContextService, useValue: {
          contextOptions: signal(opcoes), selecionar, switchContext,
          activeContext: () => opcoes.find(o => o.jogoId === jogoId() && o.type === 'MESTRE') ?? null,
          isAdminInAlternateContext: () => false,
          ehMestreAtivo: () => true,
        } },
        { provide: AuthService, useValue: {
          isAuthenticated: signal(true), currentUser: signal({ nome: 'Ana Lima', role: 'MESTRE' }),
        } },
        { provide: ConfigLoaderService, useValue: { preparar } },
        { provide: PartesJogoService, useValue: { ligada: (_: string, id: number) => id === 1, reler: vi.fn() } },
        { provide: ToastService, useValue: { warning: vi.fn() } },
        { provide: JogoBusinessService, useValue: { loadJogos: () => of([]) } },
        { provide: CurrentGameService, useValue: {
          currentGameId: jogoId,
          currentGame: () => ({ id: jogoId(), nome: `Campanha ${jogoId()}` }),
          reconcileSelection: vi.fn(),
        } },
      ],
    });
    const harness = await RouterTestingHarness.create('/mestre/config/atributos');
    await harness.fixture.whenStable();
    harness.detectChanges();
    return harness;
  }

  const voltar = async (harness: RouterTestingHarness) => {
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao jogo' }));
    await harness.fixture.whenStable();
    return TestBed.inject(Router).url;
  };

  it.each(['/mestre/fichas/3?aba=ficha', '/mestre/npcs', '/mestre/dashboard'])(
    '"Voltar ao jogo" volta para a última tela do jogo nesta aba: %s', async (url) => {
      guardarUltimaTela(1, url);

      expect(await voltar(await abrir())).toBe(url);
    });

  it('ao entrar, pede o pacote do jogo para as telas abrirem com o guardado', async () => {
    await abrir();
    expect(preparar).toHaveBeenCalledWith(1);
  });

  it('na entrada do computador, que só redireciona, o pacote é pedido uma vez, já na tela de destino', async () => {
    const harness = await abrir();
    preparar.mockClear();
    jogoId.set(2);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/mestre/config');
    harness.detectChanges();
    expect(preparar).not.toHaveBeenCalled();
    await router.navigateByUrl('/mestre/config/regras');
    harness.detectChanges();
    expect(preparar).toHaveBeenCalledExactlyOnceWith(2);
    await router.navigateByUrl('/mestre/config/classes');
    harness.detectChanges();
    expect(preparar).toHaveBeenCalledTimes(1);
  });

  it('no celular o menu é uma tela: o pacote sai nela', async () => {
    const harness = await abrir(undefined, false);
    preparar.mockClear();
    await TestBed.inject(Router).navigateByUrl('/mestre/config');
    jogoId.set(2);
    harness.detectChanges();
    expect(preparar).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('sem tela anterior, "Voltar ao jogo" leva ao Painel', async () => {
    expect(await voltar(await abrir())).toBe('/mestre/dashboard');
  });

  it('jogo trocado dentro das configurações: Painel, mesmo voltando ao primeiro', async () => {
    guardarUltimaTela(1, '/mestre/npcs');
    const harness = await abrir();

    await trocar(harness, '2-MESTRE');
    await trocar(harness, '1-MESTRE');

    expect(await voltar(harness)).toBe('/mestre/dashboard');
  });

  it('o menu diz de que jogo são as configurações', async () => {
    const harness = await abrir();

    expect(harness.fixture.debugElement.query(By.css('aside')).nativeElement.textContent).toContain('Campanha 1');
  });

  it('no celular, a tela diz que é configuração, de que jogo, e leva à página inicial', async () => {
    const harness = await abrir(undefined, false);

    const volta = screen.getByTestId('jogo-das-configuracoes');
    expect(volta.textContent).toContain('Configurações · Campanha 1');
    expect(volta.getAttribute('href')).toBe('/mestre/config');
    expect(screen.queryByRole('button', { name: 'Voltar ao jogo' })).toBeNull();

    await TestBed.inject(Router).navigateByUrl('/mestre/config');
    harness.detectChanges();
    expect(screen.queryByTestId('jogo-das-configuracoes')).toBeNull();
  });

  it('o título da aba leva a tela e o jogo, e sai junto com as configurações', async () => {
    document.title = 'Ficha Controlador RPG';
    const harness = await abrir();
    expect(document.title).toBe('Atributos · Campanha 1');

    await TestBed.inject(Router).navigateByUrl('/mestre/config/classes');
    harness.detectChanges();
    expect(document.title).toBe('Classes · Campanha 1');

    await TestBed.inject(Router).navigateByUrl('/mestre/dashboard');
    harness.detectChanges();
    expect(document.title).toBe('Ficha Controlador RPG');
  });

  it('usa o topo do app: tema, perfil e um seletor de jogo só', async () => {
    const harness = await abrir();
    const raiz = harness.fixture.debugElement;

    expect(raiz.query(By.css('app-header app-theme-toggle'))).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Menu do usuário' })).toBeTruthy();
    expect(raiz.queryAll(By.directive(Select))).toHaveLength(1);
    expect(raiz.queryAll(By.css('header'))).toHaveLength(0);
  });

  it('o menu lateral tem 16rem, o título e começa por "Voltar ao jogo"', async () => {
    const harness = await abrir();
    const menu = harness.fixture.debugElement.query(By.css('aside')).nativeElement as HTMLElement;

    expect(menu.querySelector('h2')?.textContent).toContain('Configurações');
    expect(menu.querySelector('button')?.textContent).toContain('Voltar ao jogo');
  });

  async function trocar(harness: RouterTestingHarness, key: string) {
    harness.fixture.debugElement.query(By.directive(Select)).triggerEventHandler('ngModelChange', key);
    harness.detectChanges();
    await harness.fixture.whenStable();
  }

  it('outro jogo como Mestre: reabre a mesma tela com os dados dele (QA-11)', async () => {
    const harness = await abrir();
    expect(abertas).toEqual([1]);

    await trocar(harness, '2-MESTRE');

    expect(selecionar).toHaveBeenCalledWith(expect.objectContaining({ key: '2-MESTRE' }));
    expect(switchContext).not.toHaveBeenCalled();
    expect(abertas).toEqual([1, 2]);
    expect(TestBed.inject(Router).url).toBe('/mestre/config/atributos');
  });

  it('outro jogo sem a parte da tela aberta: sai para as Regras', async () => {
    const harness = await abrir();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/mestre/config/aptidoes');
    harness.detectChanges();

    await trocar(harness, '2-MESTRE');
    harness.detectChanges();
    await harness.fixture.whenStable();

    expect(router.url).toBe('/mestre/config/regras');
    expect(TestBed.inject(ToastService).warning).toHaveBeenCalledTimes(1);
  });

  it('jogo em que é Jogador: sai pela troca normal, que leva ao painel dele', async () => {
    const harness = await abrir();

    await trocar(harness, '3-JOGADOR');

    expect(switchContext).toHaveBeenCalledExactlyOnceWith('3-JOGADOR');
    expect(selecionar).not.toHaveBeenCalled();
  });

  // O Vitest compila em JIT, que não liga o output() do cabeçalho: o evento é disparado no elemento.
  const abrirMenu = (harness: RouterTestingHarness) =>
    harness.fixture.debugElement.query(By.css('app-header')).triggerEventHandler('menuToggle');

  it('no computador, menu fixo e sem gaveta', async () => {
    const harness = await abrir();

    expect(harness.fixture.debugElement.query(By.css('aside'))).toBeTruthy();
    expect(harness.fixture.debugElement.query(By.directive(Drawer))).toBeNull();
      });

  it('no celular, ☰ abre o menu do jogo, que nasce ao abrir e fecha ao navegar', async () => {
    const harness = await abrir(undefined, false);
    const raiz = harness.fixture.debugElement;
    expect(raiz.query(By.directive(MenuDoJogoStub))).toBeNull();

    abrirMenu(harness);
    harness.detectChanges();
    const gaveta = raiz.query(By.directive(Drawer)).componentInstance as Drawer;
    expect(gaveta.visible).toBe(true);
    expect(gaveta.header).toBe('Menu');
    expect(raiz.query(By.directive(MenuDoJogoStub))).toBeTruthy();
    expect(raiz.query(By.directive(MenuStub))).toBeNull();

    await TestBed.inject(Router).navigateByUrl('/mestre/config/classes');
    harness.detectChanges();
    expect(gaveta.visible).toBe(false);
  });

  it('no computador, a volta e a busca ficam fora da rolagem', async () => {
    const harness = await abrir();
    const menu = harness.fixture.debugElement.query(By.css('aside')).nativeElement as HTMLElement;

    expect(menu.classList.contains('menu-lateral')).toBe(true);
    expect(menu.querySelector('app-config-sidebar.flex-1')).toBeTruthy();
  });

  it('girar o tablet com a gaveta aberta a fecha: ela não reabre ao voltar', async () => {
    const consulta = Object.assign(new EventTarget(), { matches: false });
    const girado = await abrir(undefined, false, consulta);
    const raiz = girado.fixture.debugElement;
    const girar = (matches: boolean) => {
      consulta.dispatchEvent(Object.assign(new Event('change'), { matches }));
      girado.detectChanges();
    };
    abrirMenu(girado);
    girado.detectChanges();

    girar(true);
    expect(raiz.query(By.directive(Drawer))).toBeNull();
    girar(false);

    expect((raiz.query(By.directive(Drawer)).componentInstance as Drawer).visible).toBe(false);
  });
});
