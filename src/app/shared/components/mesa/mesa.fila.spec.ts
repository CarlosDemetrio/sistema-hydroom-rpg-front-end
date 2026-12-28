import { DestroyableInjector, Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EstadoDaMesa, Jogada, JogadaAVista, PaginaDeJogadas } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { MesaStore } from './mesa.store';

const jogada = (id: string, minuto: number, extra: Partial<JogadaAVista> = {}): Jogada => ({
  id, quem: 'Bia', titulo: 'Furtividade', tipo: 'APTIDAO', dados: [{ faces: 20, valor: 17 }], bonus: 6, ajuste: 0,
  total: 23, em: `2026-12-28T10:${String(minuto).padStart(2, '0')}:00`, fisico: false, sorte: false, minha: false,
  anulada: false, ...extra,
});
const soTotal = (id: string, minuto: number): Jogada => ({
  id, quem: 'Mestre', total: 27, em: `2026-12-28T10:${String(minuto).padStart(2, '0')}:00`, soTotal: true, anulada: false,
});
const aberta = (...jogadas: Jogada[]): EstadoDaMesa => ({ aberta: true, codigo: 'm1', entrei: true, jogadas });

describe('MesaStore: a fila do dado', () => {
  let avisos: Subject<void>;
  let voltas: Subject<void>;
  let pedidos: Subject<EstadoDaMesa>[];
  let antigas: Subject<PaginaDeJogadas>[];
  let visivel: DocumentVisibilityState;
  let reduzido: boolean;
  let store: MesaStore;

  let outros: DestroyableInjector[] = [];
  /** Outro aparelho: a mesma mesa, outra memória */
  const outroStore = () => {
    const injetor = Injector.create({ providers: [MesaStore], parent: TestBed.inject(Injector) });
    outros.push(injetor as DestroyableInjector);
    return injetor.get(MesaStore);
  };
  const responder = (...jogadas: Jogada[]) => pedidos[pedidos.length - 1].next(aberta(...jogadas));
  const chegar = (...jogadas: Jogada[]) => {
    avisos.next();
    responder(...jogadas);
  };
  const rolando = () => [...store.rolando()];
  const mudarVisibilidade = (estado: DocumentVisibilityState) => {
    visivel = estado;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    avisos = new Subject();
    voltas = new Subject();
    pedidos = [];
    antigas = [];
    visivel = 'visible';
    reduzido = false;
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visivel);
    window.matchMedia = ((q: string) => ({ matches: reduzido && q.includes('reduced-motion'), media: q })) as never;
    TestBed.configureTestingModule({
      providers: [
        MesaStore,
        { provide: TempoRealService, useValue: { conectado: signal(true), mesa: () => avisos, voltas: () => voltas } },
        { provide: PartesJogoService, useValue: { mesaMudou: () => undefined } },
        {
          provide: MesaApiService,
          useValue: {
            estado: () => {
              const r = new Subject<EstadoDaMesa>();
              pedidos.push(r);
              return r;
            },
            jogadas: () => {
              const r = new Subject<PaginaDeJogadas>();
              antigas.push(r);
              return r;
            },
          },
        },
      ],
    });
    store = TestBed.inject(MesaStore);
    store.ligar(1);
  });

  afterEach(() => {
    outros.forEach((i) => i.destroy());
    outros = [];
    vi.restoreAllMocks();
  });

  it('ao entrar, o que já existia não anima', () => {
    responder(jogada('a', 1));
    expect(store.atual()).toBeNull();
    expect(rolando()).toEqual([]);
  });

  it('duas pessoas recebem a mesma jogada e as duas animam com as mesmas faces', () => {
    responder();
    const outra = outroStore();
    outra.ligar(1);
    responder();
    avisos.next();
    const [deUma, deOutra] = pedidos.slice(-2);
    deUma.next(aberta(jogada('a', 1)));
    deOutra.next(aberta(jogada('a', 1)));
    expect(store.atual()).toEqual(outra.atual());
    expect((store.atual() as JogadaAVista).dados).toEqual([{ faces: 20, valor: 17 }]);
  });

  it('cada jogada anima uma vez: resposta de quem rolou, aviso e releitura', () => {
    responder();
    store.receber(jogada('a', 1));
    expect(rolando()).toEqual(['a']);
    chegar(jogada('a', 1));
    store.pousar('a');
    expect(rolando()).toEqual([]);
    store.concluir('a');
    chegar(jogada('a', 1));
    store.receber(jogada('a', 1));
    expect(store.atual()).toBeNull();
  });

  it('o aviso chega antes da resposta de quem rolou: uma animação só', () => {
    responder();
    chegar(jogada('a', 1));
    store.receber(jogada('a', 1));
    store.concluir('a');
    expect(store.atual()).toBeNull();
  });

  it('várias juntas: uma de cada vez, na ordem; com mais de 3 esperando, as mais antigas saem prontas', () => {
    responder();
    chegar(jogada('e', 5), jogada('d', 4), jogada('c', 3), jogada('b', 2), jogada('a', 1));
    expect(store.atual()!.id).toBe('a');
    expect(rolando()).toEqual(['a', 'c', 'd', 'e']);
    store.pousar('a');
    expect(rolando()).toEqual(['c', 'd', 'e']);
    store.concluir('a');
    expect(store.atual()!.id).toBe('c');
    expect(store.pousou()).toBe(false);
  });

  it('não anima só o total, dado físico, anulada nem mais peças do que a mesa desenha', () => {
    responder();
    chegar(
      soTotal('s', 1), jogada('f', 2, { fisico: true }), jogada('n', 3, { anulada: true }),
      jogada('m', 4, { tipo: 'LIVRE', dados: Array.from({ length: 13 }, () => ({ faces: 6, valor: 1 })) }),
    );
    expect(store.atual()).toBeNull();
    expect(rolando()).toEqual([]);
  });

  it('com movimento reduzido, a linha sai pronta', () => {
    responder();
    reduzido = true;
    chegar(jogada('a', 1));
    expect(store.atual()).toBeNull();
  });

  it('"Mostrar a todos": o que era só o total anima quando os dados chegam', () => {
    responder(soTotal('a', 1));
    chegar(jogada('a', 1));
    expect(store.atual()!.id).toBe('a');
  });

  it('anulada enquanto esperava ou rolava, sai da fila', () => {
    responder();
    chegar(jogada('b', 2), jogada('a', 1));
    chegar(jogada('b', 2, { anulada: true }), jogada('a', 1));
    expect(rolando()).toEqual(['a']);
    chegar(jogada('b', 2, { anulada: true }), jogada('a', 1, { anulada: true }));
    expect(store.atual()).toBeNull();
  });

  it('a primeira leitura depois de voltar da queda não anima; a seguinte, sim', () => {
    responder();
    voltas.next();
    chegar(jogada('a', 1));
    expect(store.atual()).toBeNull();
    chegar(jogada('b', 2), jogada('a', 1));
    expect(store.atual()!.id).toBe('b');
  });

  it('a primeira leitura depois de um erro também não anima', () => {
    responder();
    avisos.next();
    pedidos[pedidos.length - 1].error({});
    chegar(jogada('a', 1));
    expect(store.atual()).toBeNull();
  });

  it('com a tela escondida nada anima e a fila esvazia; ao voltar, relê sem animar', () => {
    responder();
    chegar(jogada('a', 1));
    mudarVisibilidade('hidden');
    expect(rolando()).toEqual([]);
    chegar(jogada('b', 2), jogada('a', 1));
    expect(store.atual()).toBeNull();

    const antes = pedidos.length;
    mudarVisibilidade('visible');
    expect(pedidos).toHaveLength(antes + 1);
    responder(jogada('c', 3), jogada('b', 2), jogada('a', 1));
    expect(store.atual()).toBeNull();
    chegar(jogada('d', 4), jogada('c', 3));
    expect(store.atual()!.id).toBe('d');
  });

  it('quem ainda não entrou na mesa não vê o dado', () => {
    responder();
    avisos.next();
    pedidos[pedidos.length - 1].next({ aberta: true, codigo: 'm1', entrei: false, jogadas: [jogada('a', 1)] });
    expect(store.atual()).toBeNull();
  });

  it('"Ver mais antigas" não anima, e a mesa encerrada esvazia a fila', () => {
    responder(jogada('b', 2));
    store.verMais();
    antigas[0].next({ jogadas: [jogada('a', 1)], temMais: false });
    expect(store.atual()).toBeNull();
    chegar(jogada('c', 3), jogada('b', 2), jogada('a', 1));
    expect(rolando()).toEqual(['c']);
    avisos.next();
    pedidos[pedidos.length - 1].next({ aberta: false });
    expect(rolando()).toEqual([]);
  });
});
