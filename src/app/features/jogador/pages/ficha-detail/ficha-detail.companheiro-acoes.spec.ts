/** Criar e editar (FE-141): o que a ficha faz por um companheiro. */
import { NgTemplateOutlet } from '@angular/common';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TabsModule } from 'primeng/tabs';
import { vi } from 'vitest';

import { FichaDetailComponent } from './ficha-detail.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ContextService } from '@core/services/context.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigStore } from '@core/stores/config.store';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

interface Opcoes {
  ficha?: Record<string, unknown>;
  mestre?: boolean;
  largo?: boolean;
  parte?: string;
  celular?: boolean;
  resumo?: Record<string, unknown>;
  aba?: string;
}

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

async function montar(o: Opcoes = {}) {
  const ficha = { id: 1, jogoId: 10, nome: 'Nara', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA', ...o.ficha };
  const resumo = { pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0, ...o.resumo };
  const api = {
    getAparencia: vi.fn(() => of({})),
    getFichaResumo: vi.fn(() => of(resumo)),
  };

  TestBed.overrideComponent(FichaDetailComponent, {
    set: { imports: [FormsModule, NgTemplateOutlet, InputNumberModule, InputTextModule, SelectButtonModule, TabsModule], schemas: [NO_ERRORS_SCHEMA] },
  });
  TestBed.configureTestingModule({
    imports: [FichaDetailComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FichasApiService, useValue: api },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), adiantar: vi.fn(), descartarAdiantado: vi.fn() } },
      { provide: ConfigStore, useValue: { jogoId: () => null, niveis: () => [] } },
      { provide: AuthService, useValue: { currentUser: signal({ id: '1' }), getUserInfo: () => of(null) } },
      { provide: ParticipanteBusinessService, useValue: { meuStatus: () => of(null) } },
      { provide: CurrentGameService, useValue: { currentGameId: () => 10, availableGames: () => [] } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => !!o.mestre, contextOptions: () => [], selecionar: vi.fn() } },
      { provide: ToastService, useValue: { levelUp: vi.fn() } },
      { provide: TelaCelular, useValue: {
        celular: signal(!!o.celular), deitado: signal(false), painelAoLado: signal(false), fichaEmColunas: signal(!!o.largo),
      } },
      { provide: Router, useValue: { navigate: vi.fn(), url: '/jogador/fichas/1' } },
      { provide: ActivatedRoute, useValue: {
        paramMap: new BehaviorSubject(convertToParamMap({ id: '1' })),
        snapshot: { queryParamMap: convertToParamMap({ aba: o.aba ?? 'ficha', ...(o.parte && { parte: o.parte }) }) },
      } },
    ],
  });

  const negocio = TestBed.inject(FichaBusinessService);
  vi.spyOn(negocio, 'ehMestreNoJogo').mockReturnValue(!!o.mestre);
  vi.spyOn(negocio, 'canEdit').mockReturnValue(true);
  vi.spyOn(negocio, 'loadFichaCompleta').mockReturnValue(of({ ficha, resumo }) as never);
  const atributos = vi.spyOn(negocio, 'loadAtributos').mockReturnValue(of([]));
  vi.spyOn(negocio, 'loadAptidoes').mockReturnValue(of([]));

  const fixture = TestBed.createComponent(FichaDetailComponent);
  const assentar = async () => {
    await Promise.resolve();
    fixture.detectChanges();
    await fixture.whenStable(); // as habilidades vêm num @defer
    fixture.detectChanges();
  };
  await assentar();
  const el = fixture.nativeElement as HTMLElement;
  const navegar = vi.mocked(TestBed.inject(Router).navigate);
  const filho = (tag: string) => el.querySelector(tag) as unknown as Record<string, unknown>;
  return { fixture, el, api, navegar, filho, atributos };
}

const iris = { nome: 'Íris', donoFichaId: 7, donoNome: 'Kael', tipoCompanheiro: 'Águia' };
const IRIS = { nome: 'Íris', donoFichaId: 7, donoNome: 'Kael', tipoCompanheiro: 'Águia' };

async function acoes(o: Opcoes = {}) {
  const t = await montar(o);
  const tela = t.fixture.componentInstance;
  const cabecalho = () => t.filho('app-ficha-header');
  return { ...t, tela, cabecalho };
}

describe('Novo companheiro e Editar (FE-141)', () => {
  it('o Mestre numa ficha ativa pode criar', async () => {
    const t = await acoes({ mestre: true });
    expect(t.cabecalho()['podeCriarCompanheiro']).toBe(true);
  });

  it.each([
    ['jogador', { mestre: false }],
    ['rascunho', { mestre: true, ficha: { status: 'RASCUNHO' } }],
    ['ficha morta', { mestre: true, ficha: { status: 'MORTA' } }],
    ['companheiro', { mestre: true, ficha: IRIS }],
  ])('sem "Novo companheiro": %s', async (_caso, opcoes) => {
    const t = await acoes(opcoes);
    expect(t.cabecalho()['podeCriarCompanheiro']).toBe(false);
  });

  it('Editar num companheiro abre o diálogo, não o assistente', async () => {
    const t = await acoes({ mestre: true, ficha: IRIS });
    t.navegar.mockClear();
    t.tela['irParaEdicao']();
    t.fixture.detectChanges();
    expect(t.navegar).not.toHaveBeenCalled();
    expect(t.tela['dialogoCompanheiro']()).toBe('editar');
    expect(t.el.querySelector('app-companheiro-dialogo')).not.toBeNull();
  });

  it('Editar num personagem continua indo ao assistente', async () => {
    const t = await acoes({ mestre: true });
    t.tela['irParaEdicao']();
    expect(t.navegar).toHaveBeenLastCalledWith(['/mestre', 'fichas', 1, 'edit']);
  });

  it('depois de criar, abre a ficha dele', async () => {
    const t = await acoes({ mestre: true });
    t.tela['dialogoCompanheiro'].set('novo');
    t.tela['companheiroCriado'](9);
    expect(t.navegar).toHaveBeenLastCalledWith(['/mestre', 'fichas', 9]);
    expect(t.tela['dialogoCompanheiro']()).toBeNull();
  });
});
