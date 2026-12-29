import { Location } from '@angular/common';
/** Canal de tempo real na casca da ficha: o que chega junto vira uma releitura só. */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { FichaDetailComponent } from './ficha-detail.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigStore } from '@core/stores/config.store';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

import { TempoRealService, FABRICA_EVENT_SOURCE } from '@core/services/tempo-real/tempo-real.service';

interface Opcoes {
  ficha?: Record<string, unknown>;
  resumo?: Record<string, unknown>;
  aba?: string;
  /** Jogo aberto no topo */
  jogoAtivo?: number;
  /** Jogos em que a pessoa é Mestre */
  mestreEm?: number[];
  celular?: boolean;
  erro?: number;
}

function montar(o: Opcoes = {}) {
  const ficha = { id: 1, jogoId: 10, nome: 'Aldric', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA', ...o.ficha };
  const resumo = {
    pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0, ...o.resumo,
  };
  const jogoAtivo = o.jogoAtivo ?? 10;
  const mestreEm = o.mestreEm ?? [];
  const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
  const router = { navigate: vi.fn(), url: '/jogador/fichas/1' };
  const toast = { success: vi.fn(), error: vi.fn(), levelUp: vi.fn() };
  const api = {
    getAparencia: vi.fn(() => of({ altura: 172, foraDaRaca: [] })),
    getFichaResumo: vi.fn(() => of(resumo)),
    concederXp: vi.fn(() => of(ficha)),
    resetarEstado: vi.fn(() => of({ ...resumo, vidaAtual: 50 })),
    atualizarStatus: vi.fn(() => of(ficha)),
    sondarFicha: vi.fn(() => of(ficha)),
    renascimentos: vi.fn((): import('rxjs').Observable<unknown[]> => of([])),
  };
  const participantes = { meuStatus: vi.fn(() => of(null)) };
  const loader = { carregar: vi.fn(() => of(undefined)), recarregar: vi.fn(() => of(undefined)), adiantar: vi.fn(), descartarAdiantado: vi.fn() };
  const usuario = signal<{ id: string; role: string } | null>({ id: '1', role: 'MESTRE' });

  TestBed.overrideComponent(FichaDetailComponent, { set: { template: '' } });
  TestBed.configureTestingModule({
    imports: [FichaDetailComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FichasApiService, useValue: api },
      { provide: ConfigLoaderService, useValue: loader },
      { provide: ConfigStore, useValue: { jogoId: () => null, niveis: () => [] } },
      { provide: AuthService, useValue: { currentUser: usuario, isMestre: () => true, getUserInfo: () => of(null) } },
      { provide: ParticipanteBusinessService, useValue: participantes },
      { provide: CurrentGameService, useValue: { currentGameId: () => jogoAtivo } },
      {
        provide: ContextService,
        useValue: {
          // sem usuário não há papel, como no serviço de verdade
          ehMestreAtivo: () => !!usuario() && mestreEm.includes(jogoAtivo),
          contextOptions: () => (usuario() ? mestreEm.map((id) => ({ key: `${id}-MESTRE`, type: 'MESTRE' })) : []),
        },
      },
      { provide: ToastService, useValue: toast },
      { provide: FABRICA_EVENT_SOURCE, useValue: () => { const c: any = { readyState: 0, close() {} }; canais.push(c); return c; } },
      { provide: TelaCelular, useValue: { celular: signal(!!o.celular), deitado: signal(false), painelAoLado: signal(false), fichaEmColunas: signal(false) } },
      { provide: Router, useValue: router },
      {
        provide: ActivatedRoute,
        useValue: { paramMap: params, snapshot: { queryParamMap: convertToParamMap(o.aba ? { aba: o.aba } : {}) } },
      },
    ],
  });

  const negocio = TestBed.inject(FichaBusinessService);
  const carga = vi.spyOn(negocio, 'loadFichaCompleta').mockReturnValue(
    o.erro ? throwError(() => ({ status: o.erro })) : (of({ ficha, resumo }) as never),
  );
  const atributos = vi.spyOn(negocio, 'loadAtributos').mockReturnValue(of([{ base: 3, nivel: 1 }]) as never);
  const aptidoes = vi.spyOn(negocio, 'loadAptidoes').mockReturnValue(of([]));
  const excluir = vi.spyOn(negocio, 'deleteFicha').mockReturnValue(of(undefined) as never);
  const duplicar = vi.spyOn(negocio, 'duplicarFicha').mockReturnValue(of({ fichaId: 99, nome: 'Cópia' }) as never);

  const fixture = TestBed.createComponent(FichaDetailComponent);
  fixture.detectChanges();
  const tela = fixture.componentInstance as unknown as Record<string, any>;
  return { fixture, tela, participantes, usuario, router, api, loader, toast, params, carga, atributos, aptidoes, excluir, duplicar };
}


const canais: any[] = [];
describe('FichaDetailComponent: uma rajada, uma releitura', () => {
  afterEach(() => { vi.useRealTimers(); TestBed.resetTestingModule(); canais.length = 0; });
  function preparar() {
    vi.useFakeTimers();
    const t = montar();
    const tempo = TestBed.inject(TempoRealService);
    tempo.ligar();
    canais.at(-1).onopen();
    TestBed.tick();
    t.carga.mockClear();
    return { t, tempo };
  }
  it('banido com um diálogo aberto: a tela sai na hora e o texto do Diário fica para copiar', () => {
    const { t } = preparar();
    const dialogo = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'p-dialog' }));
    t.tela['diario'] = () => ({ textoNaoSalvo: () => 'Pista no poço', reler: () => {} });
    t.api.sondarFicha.mockReturnValue(
      throwError(() => ({ status: 403, error: { message: 'Você não participa mais deste jogo.' } })),
    );
    canais.at(-1).onmessage({ data: JSON.stringify({ tipo: 'participantes', jogoId: 10 }) });
    vi.advanceTimersByTime(1000);
    dialogo.remove();
    expect(t.tela['erro']()).toBe('saiu');
    expect(t.tela['ficha']()).toBeNull();
    expect(t.tela['textoPerdido']()).toBe('Pista no poço');
  });
  it('uma reconexão relê a ficha uma vez e não força as regras', () => {
    const { t } = preparar();
    canais.at(-1).onerror();
    vi.advanceTimersByTime(2000);
    canais.at(-1).onopen();
    vi.advanceTimersByTime(1000);
    expect({ cargas: t.carga.mock.calls.length, regras: t.loader.recarregar.mock.calls.length }).toEqual({ cargas: 1, regras: 0 });
  });
  it('XP do Mestre (ficha + fichas) relê a ficha uma vez', () => {
    const { t } = preparar();
    const manda = (e: object) => canais.at(-1).onmessage({ data: JSON.stringify(e) });
    manda({ tipo: 'ficha', fichaId: 1, jogoId: 10, parte: 'ficha' });
    manda({ tipo: 'fichas', jogoId: 10 });
    vi.advanceTimersByTime(1000);
    expect(t.carga.mock.calls.length).toBe(1);
  });
});

describe('FichaDetailComponent: equipar ou desequipar neste aparelho', () => {
  afterEach(() => { TestBed.resetTestingModule(); canais.length = 0; });

  it('relê o resumo, as vantagens já abertas e o que escuta o estado (habilidades)', () => {
    const t = montar();
    TestBed.tick();
    const relerDeFora = vi.fn();
    t.tela['abaVantagens'] = () => ({ relerDeFora });
    const antes = t.tela['estadoMudou']();
    t.api.getFichaResumo.mockClear();

    t.tela['aoMudarInventario']();

    expect(t.api.getFichaResumo).toHaveBeenCalledOnce();
    expect(relerDeFora).toHaveBeenCalledWith(t.tela['ficha'](), t.tela['resumo']());
    expect(t.tela['estadoMudou']()).toBe(antes + 1);
  });
});

describe('FichaDetailComponent: o Mestre faz renascer com o jogador na tela', () => {
  afterEach(() => { vi.useRealTimers(); TestBed.resetTestingModule(); canais.length = 0; });

  const etapa = (renascimentos: number) =>
    ({ renascimentos, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: null });

  function renascer(essencia: number | null) {
    vi.useFakeTimers();
    const antes = { nivel: 35, renascimento: etapa(0), vidaAtual: 40, vidaTotal: 89, essenciaTotal: essencia };
    const t = montar({ ficha: { nivel: 35 }, resumo: antes });
    TestBed.inject(TempoRealService).ligar();
    canais.at(-1).onopen();
    TestBed.tick();
    t.carga.mockReturnValue(of({
      ficha: { id: 1, jogoId: 10, nome: 'Aldric', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA' },
      resumo: { ...antes, nivel: 1, renascimento: etapa(1), vidaAtual: 16, vidaTotal: 16 },
    }) as never);
    canais.at(-1).onmessage({ data: JSON.stringify({ tipo: 'ficha', fichaId: 1, jogoId: 10, parte: 'ficha' }) });
    vi.advanceTimersByTime(1000);
    return t;
  }

  it.each([
    [4, 'Aldric renasceu. Vida e essência cheias.'],
    [null, 'Aldric renasceu. Vida cheia.'],
  ])('essência %s: avisa sem animar subida de nível', (essencia, aviso) => {
    const t = renascer(essencia);

    expect(t.toast.success).toHaveBeenCalledWith(aviso);
    expect(t.tela['fichaHeaderAnimando']()).toBe(false);
    expect(t.toast.levelUp).not.toHaveBeenCalled();
    expect(t.tela['levelUpDialogVisivel']()).toBe(false);
  });
});

describe('FichaDetailComponent: teto de atributo', () => {
  afterEach(() => { TestBed.resetTestingModule(); canais.length = 0; });

  it.each([
    [120, 120],
    [null, 0],
    [undefined, 0],
  ])('resumo com limitadorAtributo %s mostra %s', (doResumo, esperado) => {
    const t = montar({ resumo: { limitadorAtributo: doResumo } });
    expect(t.tela['tetoDeAtributo']()).toBe(esperado);
  });
});

describe('FichaDetailComponent: quem já renasceu antes', () => {
  afterEach(() => { TestBed.resetTestingModule(); canais.length = 0; });

  it('o diálogo leva à tela dos pontos com os números escolhidos', () => {
    const t = montar();
    t.tela['dialogEtapaVisivel'].set(true);
    t.tela['acertarAnteriores']({ r: 5, a: 4 });

    expect(t.tela['dialogEtapaVisivel']()).toBe(false);
    expect(t.router.navigate).toHaveBeenCalledWith(
      ['/mestre/fichas', 1, 'renascimentos-anteriores'], { queryParams: { r: 5, a: 4 } });
  });
});

describe('FichaDetailComponent: o ato que dá para desfazer', () => {
  afterEach(() => { TestBed.resetTestingModule(); canais.length = 0; });

  it('reler o resumo com a lista no ar não perde o "Desfazer"', () => {
    const resposta = new Subject<unknown[]>();
    const renascimento = { renascimentos: 1, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5 };
    const t = montar({ mestreEm: [10], resumo: { renascimento } });
    t.api.renascimentos.mockReturnValue(resposta);
    t.tela['chaveDosAtos'] = '';
    t.tela['resumo'].set({ ...t.tela['resumo'](), renascimento: { ...renascimento } });
    TestBed.tick();

    t.tela['resumo'].set({ ...t.tela['resumo'](), vidaAtual: 3 });
    TestBed.tick();
    resposta.next([{ id: 4, tipo: 'RENASCIMENTO', podeDesfazer: true }]);

    expect(t.tela['atoDesfazivel']()?.id).toBe(4);
  });
});

describe('FichaDetailComponent: vindo da busca de anotações', () => {
  afterEach(() => { TestBed.resetTestingModule(); canais.length = 0; });

  it('o Voltar da ficha volta no histórico, para a busca como estava', () => {
    const t = montar({ mestreEm: [10] });
    const voltar = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => {});
    t.tela['veioDaBusca'] = true;
    t.tela['voltar']();

    expect(voltar).toHaveBeenCalled();
  });
});


describe('FichaDetailComponent: (FE-189) equipar muda o que o item empresta', () => {
  afterEach(() => { TestBed.resetTestingModule(); canais.length = 0; });

  it('mexer na mochila manda as abas já montadas relerem', () => {
    const t = montar();
    const antes = t.tela['estadoMudou']();
    const reler = vi.fn();
    t.tela['abaVantagens'] = () => ({ reler });

    t.tela['aoMudarInventario']();

    expect(t.tela['estadoMudou']()).toBe(antes + 1);
    expect(reler).toHaveBeenCalled();
  });
});
