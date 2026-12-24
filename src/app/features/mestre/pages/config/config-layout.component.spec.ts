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
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';

@Component({ selector: 'app-config-sidebar', template: 'menu' })
class MenuStub {}

const abertas: number[] = [];
const jogoId = signal(1);
@Component({ template: '' })
class TelaStub implements OnInit {
  ngOnInit() { abertas.push(jogoId()); }
}

const opcao = (id: number, type: 'MESTRE' | 'JOGADOR') =>
  ({ key: `${id}-${type}`, type, jogoId: id, label: `Campanha ${id}` });

describe('ConfigLayoutComponent', () => {
  const selecionar = vi.fn((o: { jogoId: number }) => jogoId.set(o.jogoId));

  beforeEach(() => {
    abertas.length = 0;
    jogoId.set(1);
    selecionar.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  async function abrir(opcoes = [opcao(1, 'MESTRE'), opcao(2, 'MESTRE'), opcao(3, 'JOGADOR')], larga = true, consulta: object = { matches: larga, addEventListener: vi.fn(), removeEventListener: vi.fn() }) {
    vi.stubGlobal('matchMedia', () => consulta);
    TestBed.overrideComponent(ConfigLayoutComponent, {
      remove: { imports: [ConfigSidebarComponent] },
      add: { imports: [MenuStub] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'mestre/config', component: ConfigLayoutComponent,
            children: [{ path: 'atributos', component: TelaStub }, { path: 'classes', component: TelaStub }],
          },
          { path: 'mestre/jogos/:id', component: TelaStub },
        ]),
        { provide: ContextService, useValue: { contextOptions: signal(opcoes), selecionar } },
        { provide: CurrentGameService, useValue: {
          currentGameId: jogoId,
          currentGame: () => ({ id: jogoId(), nome: `Campanha ${jogoId()}` }),
        } },
      ],
    });
    const harness = await RouterTestingHarness.create('/mestre/config/atributos');
    await harness.fixture.whenStable();
    harness.detectChanges();
    return harness;
  }

  it('tem saída: "Voltar ao jogo" leva ao detalhe do jogo atual', async () => {
    const harness = await abrir();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao jogo' }));
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/mestre/jogos/1');
  });

  it('só oferece jogos em que a pessoa é Mestre', async () => {
    const harness = await abrir();
    const seletor = harness.fixture.debugElement.query(By.directive(Select)).componentInstance as Select;

    expect((seletor.options as { key: string }[]).map(o => o.key)).toEqual(['1-MESTRE', '2-MESTRE']);
  });

  it('com um jogo só, mostra o nome sem seletor', async () => {
    const harness = await abrir([opcao(1, 'MESTRE')]);

    expect(harness.fixture.debugElement.query(By.directive(Select))).toBeNull();
    expect(screen.getByText('Campanha 1')).toBeTruthy();
  });

  it('trocar o jogo reabre a tela com os dados do novo jogo (QA-11)', async () => {
    const harness = await abrir();
    expect(abertas).toEqual([1]);
    const seletor = harness.fixture.debugElement.query(By.directive(Select));

    seletor.triggerEventHandler('ngModelChange', '2-MESTRE');
    harness.detectChanges();
    await harness.fixture.whenStable();

    expect(selecionar).toHaveBeenCalledWith(expect.objectContaining({ key: '2-MESTRE' }));
    expect(abertas).toEqual([1, 2]);
    expect(TestBed.inject(Router).url).toBe('/mestre/config/atributos');
  });

  it('no computador, menu fixo e sem gaveta', async () => {
    const harness = await abrir();

    expect(harness.fixture.debugElement.query(By.css('aside'))).toBeTruthy();
    expect(harness.fixture.debugElement.query(By.directive(Drawer))).toBeNull();
    expect(screen.queryByRole('button', { name: 'Abrir menu de configurações' })).toBeNull();
  });

  it('no celular, o menu só nasce ao abrir e fecha ao navegar', async () => {
    const harness = await abrir(undefined, false);
    const raiz = harness.fixture.debugElement;
    expect(raiz.query(By.directive(MenuStub))).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu de configurações' }));
    harness.detectChanges();
    const gaveta = raiz.query(By.directive(Drawer)).componentInstance as Drawer;
    expect(gaveta.visible).toBe(true);
    expect(raiz.query(By.directive(MenuStub))).toBeTruthy();

    await TestBed.inject(Router).navigateByUrl('/mestre/config/classes');
    harness.detectChanges();
    expect(gaveta.visible).toBe(false);
  });

  it('girar o tablet com a gaveta aberta a fecha: ela não reabre ao voltar', async () => {
    const consulta = Object.assign(new EventTarget(), { matches: false });
    const girado = await abrir(undefined, false, consulta);
    const raiz = girado.fixture.debugElement;
    const girar = (matches: boolean) => {
      consulta.dispatchEvent(Object.assign(new Event('change'), { matches }));
      girado.detectChanges();
    };
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu de configurações' }));
    girado.detectChanges();

    girar(true);
    expect(raiz.query(By.directive(Drawer))).toBeNull();
    girar(false);

    expect((raiz.query(By.directive(Drawer)).componentInstance as Drawer).visible).toBe(false);
  });
});
