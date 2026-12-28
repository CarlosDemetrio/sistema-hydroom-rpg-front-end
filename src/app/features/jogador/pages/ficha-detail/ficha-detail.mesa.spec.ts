import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { MuralNovosService } from '@core/services/business/mural-novos.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { FABRICA_EVENT_SOURCE, TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { ConfigStore } from '@core/stores/config.store';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { FichaDetailComponent } from './ficha-detail.component';

const REGRAS = '/api/v1/jogos/10/regras';

function montar(extra: { jogadorId?: number; status?: string; mestre?: boolean } = {}) {
  const ficha = { id: 1, jogoId: 10, nome: 'Aldric', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA', ...extra };
  const resumo = { pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0 };
  const canal = { onopen: null as null | (() => void), onmessage: null as null | ((m: { data: string }) => void), onerror: null, close: () => undefined };
  TestBed.overrideComponent(FichaDetailComponent, {
    set: { imports: [], schemas: [NO_ERRORS_SCHEMA] },
  });
  TestBed.configureTestingModule({
    imports: [FichaDetailComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FABRICA_EVENT_SOURCE, useValue: () => canal },
      { provide: MuralNovosService, useValue: { novos: () => 0, carregar: vi.fn(), zerar: vi.fn() } },
      { provide: FichasApiService, useValue: { getAparencia: () => of({ foraDaRaca: [] }), sondarFicha: () => of(ficha) } },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), adiantar: vi.fn(), descartarAdiantado: vi.fn() } },
      { provide: ConfigStore, useValue: { jogoId: () => null, niveis: () => [] } },
      { provide: AuthService, useValue: { currentUser: signal({ id: '1' }), isMestre: () => false, getUserInfo: () => of(null) } },
      { provide: ParticipanteBusinessService, useValue: { meuStatus: () => of(null) } },
      { provide: CurrentGameService, useValue: { currentGameId: () => 10 } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false, contextOptions: () => [] } },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false), painelAoLado: signal(false), fichaEmColunas: signal(false), larga: signal(false) } },
      { provide: Router, useValue: { navigate: vi.fn(), url: '/jogador/fichas/1' } },
      { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: '1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
    ],
  });
  const negocio = TestBed.inject(FichaBusinessService);
  vi.spyOn(negocio, 'loadFichaCompleta').mockReturnValue(of({ ficha, resumo }) as never);
  vi.spyOn(negocio, 'loadAtributos').mockReturnValue(of([]) as never);
  vi.spyOn(negocio, 'loadAptidoes').mockReturnValue(of([]));
  vi.spyOn(negocio, 'ehMestreNoJogo').mockReturnValue(!!extra.mestre);
  const http = TestBed.inject(HttpTestingController);
  const tempo = TestBed.inject(TempoRealService);
  tempo.ligar();
  canal.onopen?.();
  const fixture = TestBed.createComponent(FichaDetailComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const pedidosDaMesa: string[] = [];
  const responderRegras = async (corpo: object) => {
    http.match(REGRAS).forEach((p) => p.flush(corpo));
    await atualizar();
  };
  const verPedidos = () => {
    http.match((r) => r.url.includes('/mesa')).forEach((p) => pedidosDaMesa.push(p.request.url));
    return pedidosDaMesa;
  };
  const linha = () => el.querySelector('app-mesa-na-ficha');
  return { fixture, el, atualizar, responderRegras, verPedidos, linha, canal };
}

describe('Ficha: a linha da mesa online', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('parte desligada ou mesa fechada: nenhum pedido à mesa e o mesmo HTML', async () => {
    const t = montar();
    await t.responderRegras({ partes: {} });
    const desligada = t.el.innerHTML;

    TestBed.inject(TempoRealService);
    await t.responderRegras({ partes: { MESA_ONLINE: true }, mesaAberta: false });
    const { PartesJogoService } = await import('@core/services/regras/partes-jogo.service');
    TestBed.inject(PartesJogoService).reler(10);
    await t.responderRegras({ partes: { MESA_ONLINE: true }, mesaAberta: false });

    expect(t.el.innerHTML).toBe(desligada);
    expect(t.linha()).toBeNull();
    expect(t.verPedidos()).toEqual([]);
  });

  it('o aviso `mesa` faz a linha aparecer sem recarregar a ficha', async () => {
    const t = montar();
    const { PartesJogoService } = await import('@core/services/regras/partes-jogo.service');
    TestBed.inject(PartesJogoService).aplicar(10, { partes: { MESA_ONLINE: true } });
    await t.atualizar();
    expect(t.linha()).toBeNull();
    const carregamentos = vi.mocked(TestBed.inject(FichaBusinessService).loadFichaCompleta).mock.calls.length;

    vi.useFakeTimers();
    t.canal.onmessage!({ data: JSON.stringify({ tipo: 'mesa', jogoId: 10 }) });
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    await t.atualizar();

    expect(t.linha()).not.toBeNull();
    expect(vi.mocked(TestBed.inject(FichaBusinessService).loadFichaCompleta).mock.calls.length).toBe(carregamentos);
  });

  it('no celular, a faixa soma à altura das abas; mesa encerrada devolve; ao sair, some', async () => {
    const t = montar();
    const altura = () => document.documentElement.style.getPropertyValue('--barra-abas-altura');
    await t.responderRegras({ partes: { MESA_ONLINE: true }, mesaAberta: true });
    expect(altura()).toBe('calc(56px + env(safe-area-inset-bottom))');

    t.fixture.debugElement.query(By.css('app-mesa-na-ficha')).triggerEventHandler('faixa', true);
    await t.atualizar();
    expect(altura()).toBe('calc(112px + env(safe-area-inset-bottom))');

    const { PartesJogoService } = await import('@core/services/regras/partes-jogo.service');
    TestBed.inject(PartesJogoService).aplicar(10, { partes: { MESA_ONLINE: true }, mesaAberta: false });
    await t.atualizar();
    expect(altura()).toBe('calc(56px + env(safe-area-inset-bottom))');

    t.fixture.destroy();
    expect(altura()).toBe('');
  });

  it('com a mesa aberta, tocar em outra aba ou na mesma fecha a mesa', async () => {
    const t = montar();
    const comp = t.fixture.componentInstance as unknown as Record<string, unknown> & {
      onTabChange(v: string): void; abaAtiva(): string;
    };
    let aberta = true;
    const voltarAFicha = vi.fn(() => {
      const havia = aberta;
      aberta = false;
      return havia;
    });
    // sem os imports, a mesa não é criada: entra um dublê no lugar dela
    comp['mesaOnline'] = () => ({ voltarAFicha });
    await t.atualizar();

    comp.onTabChange('mochila');
    await t.atualizar();
    await new Promise((r) => setTimeout(r, 10));
    expect(voltarAFicha).toHaveBeenCalled();
    expect(comp.abaAtiva()).toBe('mochila');

    aberta = true;
    t.el.querySelector<HTMLElement>('p-tablist')!.click();
    expect(aberta).toBe(false);
  });

  it('a mesa ao lado põe a ficha em duas colunas; mesa encerrada desfaz', async () => {
    const t = montar();
    await t.responderRegras({ partes: { MESA_ONLINE: true }, mesaAberta: true });
    const grade = () => t.el.querySelector('.ficha-e-mesa')!.classList.contains('lado-a-lado');
    expect(grade()).toBe(false);
    t.fixture.debugElement.query(By.css('app-mesa-na-ficha')).triggerEventHandler('aoLado', true);
    await t.atualizar();
    expect(grade()).toBe(true);

    const { PartesJogoService } = await import('@core/services/regras/partes-jogo.service');
    TestBed.inject(PartesJogoService).aplicar(10, { partes: { MESA_ONLINE: true }, mesaAberta: false });
    await t.atualizar();
    expect(grade()).toBe(false);
  });

  it('encerrada com a mesa aberta pela pessoa, a coluna continua na grade', async () => {
    const t = montar();
    await t.responderRegras({ partes: { MESA_ONLINE: true }, mesaAberta: true });
    const avisar = async (saida: string) => {
      t.fixture.debugElement.query(By.css('app-mesa-na-ficha')).triggerEventHandler(saida, true);
      await t.atualizar();
    };
    await avisar('aoLado');
    await avisar('emUso');

    const { PartesJogoService } = await import('@core/services/regras/partes-jogo.service');
    TestBed.inject(PartesJogoService).aplicar(10, { partes: { MESA_ONLINE: true }, mesaAberta: false });
    await t.atualizar();
    expect(t.el.querySelector('.ficha-e-mesa')!.classList).toContain('lado-a-lado');
  });

  it.each([
    ['o Mestre', { mestre: true }],
    ['ficha de outra pessoa', { jogadorId: 2 }],
    ['ficha que não está em jogo', { status: 'MORTA' }],
  ])('não há linha para %s', async (_nome, extra) => {
    const t = montar(extra);
    await t.responderRegras({ partes: { MESA_ONLINE: true }, mesaAberta: true });
    expect(t.linha()).toBeNull();
  });
});
