/**
 * Troca de jogo nas configurações com o layout e as telas de verdade. A tabela e os filhos
 * saem porque o Vitest compila em JIT e não reconhece input(); a tabela lê o ConfigLoadState.
 * O layout recria a tela, e a base das telas também reage à troca: as duas têm de conviver.
 */
import { TestBed } from '@angular/core/testing';
import { Component, NO_ERRORS_SCHEMA, computed, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { Observable, Subject, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigLayoutComponent } from './config-layout.component';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { SidebarComponent } from '@shared/layout/sidebar.component';
import { ClassesConfigComponent } from './configs/classes-config/classes-config.component';
import { ClasseEquipInicialComponent } from './configs/classes-config/classe-equipamento-inicial/classe-equip-inicial.component';
import { PorNivelComponent } from './configs/classes-config/por-nivel/por-nivel.component';
import { ListaDeValoresComponent } from './configs/classes-config/sempre/lista-de-valores.component';
import { DinheiroInicialComponent } from './configs/dinheiro-inicial/dinheiro-inicial.component';
import { RacasConfigComponent } from './configs/racas-config/racas-config.component';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { ConfigLoadState } from '@shared/components/base-config/config-load-state.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
// Registra os inputs do "?" para os templates de verdade em JIT
import '@shared/ajuda/ajuda.testing';
import { CampoImagemComponent } from '@shared/components/campo-imagem/campo-imagem.component';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

// A tela de Raças leva o campo de imagem de verdade, e o JIT não liga input() sozinho
registrarInputs(CampoImagemComponent, ['cadastro', 'idDoCadastro', 'nome', 'imagem', 'entregarDepois']);
registrarOutputs(CampoImagemComponent, ['mudou']);

@Component({ selector: 'app-config-sidebar', template: '' })
class MenuStub {}

const TELAS = [
  ['Classes', ClassesConfigComponent, 'listClasses', 'listBonus'],
  ['Raças', RacasConfigComponent, 'listRacas', 'listAtributos'],
] as const;

describe.each(TELAS)('trocar de jogo em %s', (_nome, tela, lista, apoio) => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
  });
  afterEach(() => vi.unstubAllGlobals());

  const linha = (jogoId: number) => ({
    id: jogoId * 100, jogoId, nome: `Do jogo ${jogoId}`, descricao: '', ordemExibicao: 1,
    bonusConfig: [], aptidaoBonus: [], bonusAtributos: [], classesPermitidas: [],
  });

  async function abrir() {
    const jogoId = signal(1);
    const vazia = () => vi.fn((_id: number): Observable<unknown[]> => of([]));
    const api: Record<string, ReturnType<typeof vazia>> = Object.fromEntries([
      'listClasses', 'listRacas', 'listBonus', 'listAptidoes', 'listVantagens', 'listAtributos',
      'listClassePontosConfig', 'listClasseVantagensPreDefinidas', 'listRacaPontosConfig',
      'listRacaVantagensPreDefinidas', 'listEquipamentosIniciais', 'listHabilidades', 'listCondicoes',
    ].map(nome => [nome, vazia()]));
    api[lista].mockImplementation(id => of([linha(id)]));

    TestBed.overrideComponent(ConfigLayoutComponent, {
      remove: { imports: [ConfigSidebarComponent, SidebarComponent] },
      add: { imports: [MenuStub] },
    });
    TestBed.overrideComponent(tela, {
      remove: { imports: [BaseConfigTableComponent, PorNivelComponent, ListaDeValoresComponent, ClasseEquipInicialComponent, DinheiroInicialComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', component: ConfigLayoutComponent, children: [{ path: 'tela', component: tela }] }]),
        MessageService,
        { provide: ConfigApiService, useValue: api },
        { provide: ContextService, useValue: { contextOptions: signal([]) } },
        { provide: CurrentGameService, useValue: {
          currentGameId: jogoId,
          currentGame: computed(() => ({ id: jogoId(), nome: `Jogo ${jogoId()}` })),
          hasCurrentGame: signal(true),
        } },
      ],
    });
    const harness = await RouterTestingHarness.create('/tela');
    const assentar = async () => {
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    await assentar();
    const instancia = () => harness.fixture.debugElement.query(By.directive(tela)).componentInstance;
    const nomes = () => (instancia().items() as { nome: string }[]).map(i => i.nome);
    return { jogoId, api, assentar, instancia, nomes, carga: TestBed.inject(ConfigLoadState) };
  }

  it('fecha o diálogo aberto e mostra só o jogo novo', async () => {
    const { jogoId, api, assentar, instancia, nomes } = await abrir();
    expect(nomes()).toEqual(['Do jogo 1']);
    const anterior = instancia();
    anterior.openDrawer(linha(1));
    await assentar();
    expect(document.querySelector('.p-dialog')).toBeTruthy();
    // Só Raças tem imagem: a janela aberta leva o campo, e a troca de jogo o solta junto
    expect(!!document.querySelector('app-campo-imagem')).toBe(tela === RacasConfigComponent);

    jogoId.set(2);
    await assentar();

    expect(instancia()).not.toBe(anterior);
    expect(document.querySelector('.p-dialog')).toBeNull();
    expect(document.querySelector('app-campo-imagem')).toBeNull();
    expect(nomes()).toEqual(['Do jogo 2']);
    expect(api[apoio].mock.lastCall?.[0]).toBe(2);
  });

  it('a tela que sai não apaga a carga nem o erro da que entra', async () => {
    const { jogoId, api, assentar, nomes, carga } = await abrir();
    const resposta = new Subject<unknown[]>();
    api[lista].mockReturnValue(resposta);

    jogoId.set(2);
    await assentar();
    expect(carga.carregando()).toBe(true);

    resposta.error(new Error('500'));
    await assentar();
    expect(carga.erro()).toBe(true);

    api[lista].mockReturnValue(of([linha(2)]));
    carga.tentarNovamente();
    await assentar();
    expect(carga.erro()).toBe(false);
    expect(nomes()).toEqual(['Do jogo 2']);
  });

  it('busca a lista do jogo novo sem repetir', async () => {
    const { jogoId, api, assentar } = await abrir();
    api[lista].mockClear();

    jogoId.set(2);
    await assentar();

    expect(api[lista].mock.calls.map(c => c[0])).toEqual([2]);
  });
});
