import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { of } from 'rxjs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EscadaComponent } from './escada.component';

const URL = '/api/v1/jogos/7/regras/escada';
const FACES = [4, 6, 8, 10, 12];
const dado = (faces: number) => ({ id: faces, nome: `d${faces}`, faces });
const etapas = () => FACES.map((f) => ({ dado: dado(f), maximo: f }));
const escada = (p: object = {}) => ({
  renascimento: etapas(), ascensao: etapas(), padrao: true,
  gloriaPorCiclo: 10, gloriaParaAscender: 10, ganhaCom20: true, perdeNoFim: true, ...p,
});
const pedidas = () => FACES.map((f) => ({ dadoId: f, maximo: null }));

interface Interno {
  trocarDado(lista: string, i: number, id: number): void;
  trocarMaximo(i: number, v: unknown): void;
  acrescentar(lista: string): void;
  tirarUltima(lista: string): void;
  marcar(campo: string, v: boolean): void;
  numero(campo: string, v: unknown): void;
  pedirPadrao(): void;
  escada(): ReturnType<typeof escada>;
}

const pedidoDoPacote = vi.fn(() => of(undefined));

const escadaBase = () => escada();

async function montarEscada(inicial: object = escada(), semProspeccao = false) {
  const toast = { error: vi.fn() };
  const view = await render(EscadaComponent, {
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
      { provide: ConfigLoaderService, useValue: { carregar: pedidoDoPacote } },
      { provide: ConfigStore, useValue: {
        dadosProspeccao: signal(FACES.map((f) => ({ id: f, nome: `d${f}`, numeroFaces: f }))),
      } },
      { provide: PartesJogoService, useValue: { ligada: () => !semProspeccao } },
      { provide: ToastService, useValue: toast },
      { provide: TelaCelular, useValue: { celular: signal(false) } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const atualizar = async () => {
    view.fixture.detectChanges();
    await view.fixture.whenStable();
    view.fixture.detectChanges();
  };
  http.expectOne(URL).flush(inicial);
  await atualizar();
  const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
  const c = view.fixture.componentInstance as unknown as Interno;
  /** Faz a mudança e deixa os 600 ms passarem */
  const mudar = async (acao: () => void) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    acao();
    vi.advanceTimersByTime(600);
    vi.useRealTimers();
  };
  const enviado = () => {
    const pedido = http.expectOne(URL);
    expect(pedido.request.method).toBe('PUT');
    return pedido;
  };
  return { ...view, c, http, toast, atualizar, texto, mudar, enviado };
}

describe('EscadaComponent', () => {
  beforeAll(prepararAjuda);
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  const montar = montarEscada;

  it('não pede o pacote de regras: o layout e a tela já pedem', async () => {
    pedidoDoPacote.mockClear();
    await montar();
    expect(pedidoDoPacote).not.toHaveBeenCalled();
  });

  it('trocar o 2º renascimento para d8 envia 5 etapas, com máximo nulo, e nada das ascensões', async () => {
    const t = await montar();

    await t.mudar(() => t.c.trocarDado('renascimento', 1, 8));
    const pedido = t.enviado();

    const esperado = pedidas();
    esperado[1] = { dadoId: 8, maximo: null };
    expect(pedido.request.body).toEqual({ renascimento: esperado });
    expect(t.c.escada().renascimento[1].maximo).toBe(8);
  });

  it('máximo próprio sobrevive à troca do dado', async () => {
    const e = escada();
    e.renascimento[1] = { dado: dado(6), maximo: 3 };
    const t = await montar(e);

    await t.mudar(() => t.c.trocarDado('renascimento', 1, 8));

    expect(t.enviado().request.body.renascimento[1]).toEqual({ dadoId: 8, maximo: 3 });
  });

  it('mais uma repete a última e só a última se tira', async () => {
    const t = await montar();

    await t.mudar(() => t.c.acrescentar('ascensao'));
    const mais = t.enviado();
    expect(mais.request.body).toEqual({ ascensao: [...pedidas(), { dadoId: 12, maximo: null }] });
    mais.flush(escada());

    await t.mudar(() => t.c.tirarUltima('ascensao'));
    expect(t.enviado().request.body).toEqual({ ascensao: pedidas().slice(0, 4) });
  });

  it('com 20 etapas o botão desliga', async () => {
    const t = await montar(escada({ renascimento: Array.from({ length: 20 }, () => ({ dado: dado(4), maximo: 4 })) }));
    const botao = screen.getByRole('button', { name: 'Mais um renascimento' }) as HTMLButtonElement;

    expect(botao.disabled).toBe(true);
    t.c.acrescentar('renascimento');
    expect(t.c.escada().renascimento).toHaveLength(20);
  });

  it('"Sem dado" envia dado e máximo nulos', async () => {
    const t = await montar();

    await t.mudar(() => t.c.trocarDado('renascimento', 0, 0));

    expect(t.enviado().request.body.renascimento[0]).toEqual({ dadoId: null, maximo: null });
  });

  it('duas mudanças rápidas gravam uma vez', async () => {
    const t = await montar();

    await t.mudar(() => {
      t.c.numero('gloriaPorCiclo', 11);
      t.c.numero('gloriaPorCiclo', 12);
    });

    expect(t.enviado().request.body).toEqual({ gloriaPorCiclo: 12 });
  });

  it('mudança feita durante a gravação vai depois', async () => {
    const t = await montar();
    await t.mudar(() => t.c.numero('gloriaPorCiclo', 11));
    const primeiro = t.enviado();

    await t.mudar(() => t.c.marcar('perdeNoFim', false));
    t.http.expectNone(URL);
    primeiro.flush(escada({ gloriaPorCiclo: 11 }));

    expect(t.enviado().request.body).toEqual({ perdeNoFim: false });
    expect(t.c.escada().gloriaPorCiclo).toBe(11);
  });

  it('erro volta o que estava e avisa', async () => {
    const t = await montar();
    await t.mudar(() => t.c.numero('gloriaPorCiclo', 11));

    t.enviado().flush({ message: 'Não pode.' }, { status: 422, statusText: 'x' });

    expect(t.c.escada().gloriaPorCiclo).toBe(10);
    expect(t.toast.error).toHaveBeenCalledExactlyOnceWith('Não pode.');
  });

  it.each(['ganhaCom20', 'perdeNoFim'])('o interruptor %s envia só o seu campo', async (campo) => {
    const t = await montar();

    await t.mudar(() => t.c.marcar(campo, false));

    expect(t.enviado().request.body).toEqual({ [campo]: false });
  });

  it('sair com gravação pendente grava antes', async () => {
    const t = await montar();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    t.c.numero('gloriaParaAscender', 4);

    t.fixture.destroy();

    expect(t.enviado().request.body).toEqual({ gloriaParaAscender: 4 });
  });

  it('exigência zero e maior que o máximo avisam', async () => {
    const t = await montar(escada({ gloriaParaAscender: 0 }));
    expect(t.texto()).toContain('A ascensão não exige Glória.');

    await t.mudar(() => t.c.numero('gloriaParaAscender', 11));
    await t.atualizar();

    expect(t.texto()).toContain('Com esses números ninguém chega à ascensão sem você passar por cima.');
    // Só avisa: o número vai para o servidor do mesmo jeito
    t.fixture.destroy();
    expect(t.enviado().request.body).toEqual({ gloriaParaAscender: 11 });
  });

  it('sem ascensão diz isso e some a exigência', async () => {
    const t = await montar(escada({ ascensao: [] }));

    expect(t.texto()).toContain('Sem ascensão neste jogo.');
    expect(t.texto()).not.toContain('Para passar de uma ascensão');
  });

  it('"Voltar ao padrão" só fora do padrão, e confirma', async () => {
    const t = await montar(escada({ padrao: false }));
    let pedida: Confirmation | undefined;
    const servico = t.fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(servico, 'confirm').mockImplementation((c) => {
      pedida = c;
      return servico;
    });

    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao padrão' }));
    expect(pedida?.message).toContain('d4, d6, d8, d10 e d12');
    t.http.expectNone(URL);
    pedida!.accept!();

    expect(t.enviado().request.body).toEqual({ voltarAoPadrao: true });
  });

  it('no padrão não há "Voltar ao padrão"', async () => {
    await montar();
    expect(screen.queryByRole('button', { name: 'Voltar ao padrão' })).toBeNull();
  });

  it('sem prospecção somem o bloco e a coluna "Até"', async () => {
    const t = await montar(escada(), true);

    expect(t.texto()).not.toContain('Prospecç');
    expect(t.container.querySelector('p-inputnumber[ng-reflect-max="100"]')).toBeNull();
    expect(t.container.querySelectorAll('input[aria-label^="Máximo"]')).toHaveLength(0);
    expect(t.texto()).toContain('Glória');
  });

  it('servidor que ainda não manda prospecção e Glória não ganha os blocos', async () => {
    const t = await montar({ renascimento: etapas(), ascensao: etapas(), padrao: true });

    expect(t.texto()).not.toContain('Máximo por ciclo');
    expect(t.texto()).not.toContain('Tirar 20');
  });

  const campo = (seletor: string) => document.querySelector<HTMLInputElement>(seletor)!;

  it.each([
    ['Até', 'input[aria-label="Máximo do 2º renascimento"]', '6'],
    ['Máximo por ciclo', '#escada-por-ciclo', '10'],
    ['Para passar de uma ascensão', '#escada-para-ascender', '10'],
  ])('"%s": apagar e sair volta o gravado, sem gravar', async (_, seletor, gravado) => {
    const t = await montar();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    campo(seletor).focus();
    campo(seletor).value = '';
    campo(seletor).blur();
    vi.advanceTimersByTime(600);
    vi.useRealTimers();
    await t.atualizar();

    expect(campo(seletor).value).toBe(gravado);
    t.http.expectNone(URL);
  });

  it('o que foi digitado antes de apagar tudo também não vai', async () => {
    const t = await montar();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    campo('#escada-por-ciclo').focus();
    t.c.numero('gloriaPorCiclo', 1);
    campo('#escada-por-ciclo').value = '';
    campo('#escada-por-ciclo').blur();
    vi.advanceTimersByTime(600);
    vi.useRealTimers();
    await t.atualizar();

    expect(campo('#escada-por-ciclo').value).toBe('10');
    t.http.expectNone(URL);
  });
});

describe('EscadaComponent: ao renascer', () => {
  beforeAll(prepararAjuda);
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  const comGanhos = { ...escadaBase(), renascerDadoBase: 6, renascerPontosVantagem: 20, renascerPontosOutros: 20 };

  it('salva os três valores, e zero diz que não ganha', async () => {
    const t = await montarEscada(comGanhos);
    expect(t.texto()).toContain('Ao renascer');
    expect(t.texto()).not.toContain('Não ganha.');

    await t.mudar(() => {
      t.c.numero('renascerDadoBase', 8);
      t.c.numero('renascerPontosVantagem', 15);
      t.c.numero('renascerPontosOutros', 0);
    });
    const pedido = t.enviado();
    expect(pedido.request.body).toEqual({ renascerDadoBase: 8, renascerPontosVantagem: 15, renascerPontosOutros: 0 });
    pedido.flush({ ...comGanhos, renascerDadoBase: 8, renascerPontosVantagem: 15, renascerPontosOutros: 0 });
    await t.atualizar();

    expect(t.texto()).toContain('Não ganha.');
  });

  it('servidor antigo, sem os campos, não mostra a seção', async () => {
    const t = await montarEscada(escadaBase());
    expect(t.texto()).not.toContain('Ao renascer');
  });
});

describe('EscadaComponent: XP a mais por renascimento', () => {
  beforeAll(prepararAjuda);
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  const com = (renascerXpAMais?: number) => ({
    ...escadaBase(), renascerDadoBase: 6, renascerPontosVantagem: 20, renascerPontosOutros: 20,
    ...(renascerXpAMais === undefined ? {} : { renascerXpAMais }),
  });

  it('grava o valor; zero diz que está desligado', async () => {
    const t = await montarEscada(com(0));
    expect(t.texto()).toContain('XP a mais por renascimento');
    expect(t.texto()).toContain('Desligado: a XP é a da tabela.');

    await t.mudar(() => t.c.numero('renascerXpAMais', 10));
    expect(t.enviado().request.body).toEqual({ renascerXpAMais: 10 });
  });

  it('sem o campo do servidor, como hoje', async () => {
    const t = await montarEscada(com());
    expect(t.texto()).not.toContain('XP a mais por renascimento');
  });
});

describe('EscadaComponent, ameaça e NPC', () => {
  beforeAll(prepararAjuda);
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  const NOVOS = {
    renascerDadoBase: null, renascerPontosVantagem: null, renascerPontosOutros: null,
    ameacaPorRenascimento: null, ameacaPorAscensao: null,
    npcAtributosPorRenascimento: null, npcBonusPorRenascimento: null,
  };
  const ROTULOS = [
    'Ameaça por renascimento', 'Atributos do NPC por renascimento',
    'Bônus do NPC por renascimento', 'Ameaça por ascensão',
  ];
  const campo = (nome: string) => screen.queryByRole('spinbutton', { name: nome }) as HTMLInputElement | null;

  it('mostra os quatro já com o padrão', async () => {
    await montarEscada(escada(NOVOS));
    expect(ROTULOS.map((r) => campo(r)?.value)).toEqual(['5', '25', '20', '2']);
  });

  it('servidor antigo não mostra nenhum', async () => {
    await montarEscada(escada({ renascerDadoBase: 6 }));
    expect(ROTULOS.map(campo)).toEqual([null, null, null, null]);
  });

  it('sem ascensão, some a ameaça por ascensão', async () => {
    await montarEscada(escada({ ...NOVOS, ascensao: [] }));
    expect(campo('Ameaça por ascensão')).toBeNull();
    expect(campo('Ameaça por renascimento')).not.toBeNull();
  });

  it('grava o número e não passa de 99 na ameaça por ascensão', async () => {
    const t = await montarEscada(escada(NOVOS));
    await t.mudar(() => t.c.numero('ameacaPorAscensao', 100));
    t.http.expectNone(URL);
    await t.mudar(() => t.c.numero('ameacaPorAscensao', 3));
    expect(t.enviado().request.body).toEqual({ ameacaPorAscensao: 3 });
  });
});
