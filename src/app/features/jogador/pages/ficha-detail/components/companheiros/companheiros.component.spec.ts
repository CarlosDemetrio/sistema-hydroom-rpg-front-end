/** Companheiros na Sessão do dono (FE-140), com o template e a janela de vida de verdade. */
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AcaoSessao, Ficha, FichaEstadoCombate } from '@core/models/ficha.model';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ContextService } from '@core/services/context.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { PainelLeituraService } from '../../../../../mestre/pages/dashboard/painel-leitura.service';
import { ligarCarteira } from '../carteira/carteira.testing';
import { CompanheirosComponent } from './companheiros.component';

ligarCarteira();
window.matchMedia ??= (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })) as never;

const bicho = (id: number, nome: string, extra: Partial<Ficha> = {}) =>
  ({ id, jogoId: 10, nome, nivel: 3, status: 'ATIVA', donoFichaId: 1, donoNome: 'Kael', tipoCompanheiro: 'Águia', ...extra }) as Ficha;

const estado = (vidaAtual: number, vidaTotal = 7, extra: Partial<FichaEstadoCombate> = {}): FichaEstadoCombate =>
  ({ vidaAtual, vidaTotal, essenciaAtual: null, essenciaTotal: null, membros: [], podeEditar: true, ...extra });

async function montar(o: {
  lista?: Ficha[];
  estados?: Record<number, FichaEstadoCombate | number>;
  falhaDaLista?: boolean;
  podeAgir?: boolean;
  mestre?: boolean;
} = {}) {
  const lista = { atual: o.lista ?? [bicho(30, 'Íris'), bicho(32, 'Bruma', { status: 'MORTA' })] };
  const estados: Record<number, FichaEstadoCombate | number> = o.estados ?? { 30: estado(4) };
  const api = {
    listCompanheiros: vi.fn((_jogo: number, donoId: number): Observable<Ficha[]> =>
      o.falhaDaLista
        ? throwError(() => ({ status: 500 }))
        : of(lista.atual.filter((f) => f.donoFichaId === donoId))),
  };
  const leitura = {
    getEstadoCombate: vi.fn((id: number): Observable<FichaEstadoCombate> => {
      const e = estados[id];
      return typeof e === 'number' ? throwError(() => ({ status: e })) : of(e);
    }),
  };
  const agir = vi.fn((id: number, acao: AcaoSessao) => {
    const antes = estados[id] as FichaEstadoCombate;
    estados[id] = { ...antes, vidaAtual: antes.vidaAtual + acao.valor! };
    return of({ estado: estados[id], resultados: [{ id: acao.id, vida: acao.valor, essencia: 0, membro: 0, motivo: null }] });
  });
  const eventos = { ficha: new Subject<number>(), jogo: new Subject<void>() };
  const tempo = {
    ficha: (id: number) => new Observable((s) => eventos.ficha.subscribe((alvo) => alvo === id && s.next('ficha'))),
    fichasDoJogo: () => eventos.jogo,
  };

  const tela = await render(CompanheirosComponent, {
    providers: [
      provideRouter([]),
      MessageService,
      { provide: FichasApiService, useValue: api },
      { provide: PainelLeituraService, useValue: leitura },
      { provide: FichaItemService, useValue: { agir } },
      { provide: TempoRealService, useValue: tempo },
      { provide: PartesJogoService, useValue: { ligada: () => true } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => !!o.mestre } },
    ],
    componentInputs: { donoId: 1, jogoId: 10, podeAgir: o.podeAgir ?? true },
  });
  const assentar = async () => {
    for (let i = 0; i < 6; i++) await tela.fixture.whenStable();
    tela.fixture.detectChanges();
  };
  await assentar();
  const tocar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await assentar();
  };
  return { tela, api, leitura, agir, eventos, lista, estados, assentar, tocar };
}

const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');

describe('CompanheirosComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('condição do item diz o item no lugar da duração', async () => {
    await montar({ estados: { 30: estado(4, 7, { condicoes: [
      { id: -4, condicaoId: 4, nome: 'Enfurecido', cor: '#C8102E', duracaoTipo: 'ATE_RETIRAR', rodadasRestantes: null,
        acumulos: 1, efeitos: [], podeRemover: false, pelosItens: ['Anel da Força'] } as never,
    ] }) } });
    expect(texto()).toContain('Enfurecido. Pelo item: Anel da Força. Sai ao desequipar.');
    expect(texto()).not.toContain('até retirar');
  });

  it('só quem está em jogo, com a vida; depois de "Dano" 3 na janela a linha relê', async () => {
    const t = await montar();

    expect(t.api.listCompanheiros).toHaveBeenCalledWith(10, 1);
    expect(screen.getByRole('link', { name: 'Íris' }).getAttribute('href')).toBe('/jogador/fichas/30');
    expect(texto()).toContain('Águia · Nível 3');
    expect(texto()).toContain('Vida 4/7');
    expect(texto()).not.toContain('Bruma');

    await t.tocar('Dano ou cura de Íris');
    fireEvent.input(document.querySelector('#painel-vida-quantia')!, { target: { value: '3' } });
    await t.assentar();
    await t.tocar('Dano');

    expect(t.agir).toHaveBeenCalledWith(30, expect.objectContaining({ tipo: 'VIDA', valor: -3 }));
    expect(t.leitura.getEstadoCombate).toHaveBeenLastCalledWith(30);
    expect(texto()).toContain('Vida 1/7');
  });

  it('o Mestre é levado à ficha pela área dele', async () => {
    await montar({ mestre: true });

    expect(screen.getByRole('link', { name: 'Íris' }).getAttribute('href')).toBe('/mestre/fichas/30');
  });

  it('condições: quadrado de cor, nome e quanto falta', async () => {
    const caido = { id: 1, nome: 'Caído', cor: '#c00', duracaoTipo: 'RODADAS', rodadasRestantes: 2, acumulos: 1 };
    await montar({ estados: { 30: estado(4, 7, { condicoes: [caido as never] }) } });

    expect(texto()).toContain('Caído, faltam 2 rodadas');
    expect(document.querySelector<HTMLElement>('.quadrado')!.style.backgroundColor).toBeTruthy();
  });

  it('sem poder agir, ou a ficha dele não deixa: sem "Dano ou cura"', async () => {
    await montar({ podeAgir: false });
    expect(screen.queryByRole('button', { name: /Dano ou cura/ })).toBeNull();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';

    await montar({ estados: { 30: estado(4, 7, { podeEditar: false }) } });
    expect(screen.queryByRole('button', { name: /Dano ou cura/ })).toBeNull();
  });

  it('sem companheiro em jogo não desenha nada', async () => {
    const t = await montar({ lista: [bicho(32, 'Bruma', { status: 'ABANDONADA' })] });

    expect(t.tela.container.textContent!.trim()).toBe('');
    expect(t.tela.container.querySelector('section')).toBeNull();
  });

  it('falha na lista, sem nada na tela: nada, sem aviso', async () => {
    const t = await montar({ falhaDaLista: true });

    expect(t.tela.container.textContent!.trim()).toBe('');
  });

  it('a leitura de um falha só na linha dele, e dá para tentar de novo', async () => {
    const t = await montar({ lista: [bicho(30, 'Íris'), bicho(31, 'Fenrir')], estados: { 30: estado(4), 31: 500 } });
    expect(texto()).toContain('Vida 4/7');
    expect(screen.getAllByText('Não carregou')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Dano ou cura de Fenrir' })).toBeNull();

    t.estados[31] = estado(12, 12);
    await t.tocar('Tentar de novo: Fenrir');

    expect(texto()).toContain('Vida 12/12');
    expect(screen.queryByText('Não carregou')).toBeNull();
  });

  it('evento da ficha dele relê; de outra ficha, não', async () => {
    const t = await montar();
    t.leitura.getEstadoCombate.mockClear();

    t.eventos.ficha.next(99);
    await t.assentar();
    expect(t.leitura.getEstadoCombate).not.toHaveBeenCalled();

    t.estados[30] = estado(2);
    t.eventos.ficha.next(30);
    await t.assentar();
    expect(texto()).toContain('Vida 2/7');
  });

  it('mudança nas fichas do jogo relê a lista: quem morreu sai', async () => {
    const t = await montar();
    vi.useFakeTimers();

    t.lista.atual = [bicho(30, 'Íris', { status: 'MORTA' })];
    t.eventos.jogo.next();
    vi.advanceTimersByTime(299);
    expect(t.api.listCompanheiros).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    t.tela.fixture.detectChanges();

    expect(t.api.listCompanheiros).toHaveBeenCalledTimes(2);
    expect(t.tela.container.querySelector('section')).toBeNull();
  });

  it('trocar de ficha não mostra o companheiro da anterior', async () => {
    const t = await montar();

    t.tela.fixture.componentRef.setInput('donoId', 2);
    await t.assentar();

    expect(t.api.listCompanheiros).toHaveBeenLastCalledWith(10, 2);
    expect(texto()).not.toContain('Íris');
  });
});
