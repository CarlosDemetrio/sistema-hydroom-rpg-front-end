import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EstadoDaMesa, Jogada, PaginaDeJogadas } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { MesaStore } from './mesa.store';

const jogada = (id: string, minuto: number, total = 10): Jogada => ({
  id, quem: 'Mestre', total, em: `2026-12-28T10:${String(minuto).padStart(2, '0')}:00`, soTotal: true, anulada: false,
});
const aberta = (jogadas: Jogada[], temMais = false, codigo = 'm1'): EstadoDaMesa => ({ aberta: true, codigo, jogadas, temMais });

describe('MesaStore', () => {
  const conectado = signal(true);
  let avisos: Subject<void>;
  let pedidos: { jogoId: number; resposta: Subject<EstadoDaMesa> }[];
  let antigas: { antesDe?: string; resposta: Subject<PaginaDeJogadas> }[];
  let mudou: ReturnType<typeof vi.fn>;
  let store: MesaStore;

  const ultimo = () => pedidos[pedidos.length - 1].resposta;
  const ids = () => store.jogadas().map((j) => j.id);

  beforeEach(() => {
    vi.useFakeTimers();
    conectado.set(true);
    avisos = new Subject();
    pedidos = [];
    antigas = [];
    mudou = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        MesaStore,
        { provide: TempoRealService, useValue: { conectado, mesa: () => avisos, voltas: () => new Subject() } },
        { provide: PartesJogoService, useValue: { mesaMudou: mudou } },
        {
          provide: MesaApiService,
          useValue: {
            estado: (jogoId: number) => {
              const resposta = new Subject<EstadoDaMesa>();
              pedidos.push({ jogoId, resposta });
              return resposta;
            },
            jogadas: (_: number, filtro: { antesDe?: string }): Observable<PaginaDeJogadas> => {
              const resposta = new Subject<PaginaDeJogadas>();
              antigas.push({ antesDe: filtro.antesDe, resposta });
              return resposta;
            },
          },
        },
      ],
    });
    store = TestBed.inject(MesaStore);
  });

  afterEach(() => vi.useRealTimers());

  it('lê ao ligar e a cada aviso, juntando sem repetir; a leitura nova vale', () => {
    store.ligar(1);
    expect(store.lendo()).toBe(true);
    ultimo().next(aberta([jogada('b', 2), jogada('a', 1)]));
    expect(store.lendo()).toBe(false);
    expect(ids()).toEqual(['b', 'a']);

    avisos.next();
    // `a` foi mostrada de novo: sai com a hora nova e sobe
    ultimo().next(aberta([jogada('a', 4, 12), jogada('c', 3), jogada('b', 2)]));
    expect(ids()).toEqual(['a', 'c', 'b']);
    expect(store.jogadas()[0].total).toBe(12);
  });

  it('com canal, nenhum pedido em 60 s; sem canal, um a cada 30 s', () => {
    store.ligar(1);
    vi.advanceTimersByTime(60_000);
    expect(pedidos).toHaveLength(1);

    conectado.set(false);
    vi.advanceTimersByTime(60_000);
    expect(pedidos).toHaveLength(3);
  });

  it('vigiando a presença, relê a cada 30 s mesmo com canal, só com a mesa aberta e à vista', () => {
    store.ligar(1, { vigiarPresenca: true });
    ultimo().next(aberta([]));
    vi.advanceTimersByTime(60_000);
    expect(pedidos).toHaveLength(3);

    const escondida = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    vi.advanceTimersByTime(60_000);
    expect(pedidos).toHaveLength(3);
    escondida.mockRestore();

    ultimo().next({ aberta: false });
    vi.advanceTimersByTime(60_000);
    expect(pedidos).toHaveLength(3);
  });

  it('sem canal e com a tela escondida, não pede', () => {
    const escondida = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    conectado.set(false);
    store.ligar(1);
    vi.advanceTimersByTime(60_000);
    expect(pedidos).toHaveLength(1);
    escondida.mockRestore();
  });

  it('resposta atrasada de outro jogo, ou de uma leitura mais velha, é descartada', () => {
    store.ligar(1);
    const doPrimeiro = ultimo();
    store.ligar(2);
    ultimo().next(aberta([jogada('z', 1)]));
    doPrimeiro.next(aberta([jogada('a', 5)]));
    expect(ids()).toEqual(['z']);

    avisos.next();
    const velha = ultimo();
    avisos.next();
    ultimo().next(aberta([jogada('y', 2), jogada('z', 1)]));
    velha.next(aberta([jogada('z', 1)]));
    expect(ids()).toEqual(['y', 'z']);
  });

  it('"Ver mais antigas" continua depois de uma releitura', () => {
    store.ligar(1);
    ultimo().next(aberta([jogada('c', 3), jogada('b', 2)], true));
    store.verMais();
    expect(antigas[0].antesDe).toBe('b');
    antigas[0].resposta.next({ jogadas: [jogada('a', 1)], temMais: false });
    expect(ids()).toEqual(['c', 'b', 'a']);
    expect(store.temMais()).toBe(false);

    avisos.next();
    ultimo().next(aberta([jogada('d', 4), jogada('c', 3)], true));
    expect(ids()).toEqual(['d', 'c', 'b', 'a']);
    expect(store.temMais()).toBe(false);
  });

  it('se chegaram tantas novas que nada se repete, não deixa buraco no meio', () => {
    store.ligar(1);
    ultimo().next(aberta([jogada('a', 1)]));
    avisos.next();
    ultimo().next(aberta([jogada('z', 40), jogada('y', 39)], true));
    expect(ids()).toEqual(['z', 'y']);
    expect(store.temMais()).toBe(true);
  });

  it('outra mesa não herda as jogadas da anterior', () => {
    store.ligar(1);
    ultimo().next(aberta([jogada('a', 1)]));
    avisos.next();
    ultimo().next(aberta([], false, 'm2'));
    expect(ids()).toEqual([]);
  });

  it('mesa encerrada: avisa as partes, marca e mantém as jogadas para ler', () => {
    store.ligar(1);
    ultimo().next(aberta([jogada('a', 1)]));
    avisos.next();
    ultimo().next({ aberta: false });
    expect(mudou).toHaveBeenCalledWith(1, false);
    expect(store.encerrou()).toBe(true);
    expect(ids()).toEqual(['a']);
  });

  it('(FE-217B) a jogada de quem rolou entra na lista na hora, sem repetir na releitura', () => {
    store.ligar(1);
    ultimo().next(aberta([jogada('a', 1)]));
    store.receber(jogada('b', 2));
    expect(ids()).toEqual(['b', 'a']);
    avisos.next();
    ultimo().next(aberta([jogada('b', 2), jogada('a', 1)]));
    expect(ids()).toEqual(['b', 'a']);
  });

  it('erro na leitura mostra o texto do servidor e mantém o que havia', () => {
    store.ligar(1);
    ultimo().next(aberta([jogada('a', 1)]));
    avisos.next();
    ultimo().error({ error: { message: 'Sem permissão.' } });
    expect(store.erro()).toBe('Sem permissão.');
    expect(store.lendo()).toBe(false);
    expect(ids()).toEqual(['a']);

    avisos.next();
    ultimo().next(aberta([jogada('a', 1)]));
    expect(store.erro()).toBeNull();
  });

  it('destruído, não relê nem pede', () => {
    conectado.set(false);
    store.ligar(1);
    TestBed.resetTestingModule();
    avisos.next();
    vi.advanceTimersByTime(60_000);
    expect(pedidos).toHaveLength(1);
  });

  it('(FE-230B) `ultima` é a da vez ou a mais nova que vale: nem anulada, nem esperando a vez', () => {
    const vista = (id: string, minuto: number, extra: object = {}) => ({
      id, quem: 'Bia', titulo: 'Furtividade', tipo: 'APTIDAO', dados: [{ faces: 20, valor: 9 }], bonus: 0, ajuste: 0,
      total: 9, em: `2026-12-28T10:0${minuto}:00`, fisico: false, sorte: false, minha: false, anulada: false, ...extra,
    }) as Jogada;
    store.ligar(1);
    expect(store.ultima()).toBeNull();
    ultimo().next(aberta([vista('b', 2, { anulada: true }), vista('a', 1)]));
    expect(store.ultima()!.id).toBe('a');

    store.receber(vista('c', 3));
    store.receber(vista('d', 4));
    expect(store.ultima()!.id).toBe('c');
    store.pousar('c');
    expect(store.ultima()!.id).toBe('c');
    store.concluir('c');
    expect(store.ultima()!.id).toBe('d');
    store.pousar('d');
    store.concluir('d');
    expect(store.ultima()!.id).toBe('d');
  });

  it('(FE-230B) cada dado é lançado uma vez: a segunda só mostra', () => {
    expect([store.lancar('a'), store.lancar('a'), store.lancar('b')]).toEqual([true, false, true]);
  });
});
