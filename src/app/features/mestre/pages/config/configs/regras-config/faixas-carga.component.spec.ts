import { digitarPorCima } from '@shared/digitar-numero.testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '@shared/ajuda/ajuda.testing';
import { MUDOU_POR_OUTRO } from '@core/services/business/config/edicao-atrasada';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { FaixasCargaComponent } from './faixas-carga.component';

const URL = '/api/v1/jogos/7/regras/faixas-carga';
const agi = (valor: number) => ({ alvo: 'ATRIBUTO', alvoConfigId: 3, alvoNome: 'Agilidade', valor });
const PADRAO = [
  { aPartirDe: 100, penalidades: [agi(2)] },
  { aPartirDe: 150, penalidades: [agi(5)] },
];
const semNome = (valor: number) => ({ alvo: 'ATRIBUTO', alvoConfigId: 3, valor });

interface Interno {
  abrir(indice: number | null): void;
  mudar(campo: 'aPartirDe', valor: number | null): void;
  mudarQueda(i: number, campo: 'alvo' | 'valor', valor: unknown): void;
  salvar(): void;
  fechar(): void;
  voltarAoPadrao(): void;
  opcoes(): { chave: string; nome: string }[];
}

/** Antes de gravar, a tela lê de novo o que está no servidor */
function envio(t: { http: HttpTestingController }, noServidor: object[] = PADRAO) {
  t.http.expectOne(URL).flush(noServidor);
  return t.http.expectOne(URL);
}

const pedidoDoPacote = vi.fn(() => of(undefined));

describe('FaixasCargaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function montar(faixas: object[] = PADRAO, atributos = [{ id: 3, nome: 'Agilidade', abreviacao: 'AGI' }], desligadas: string[] = []) {
    const toast = { error: vi.fn(), warning: vi.fn() };
    const view = await render(FaixasCargaComponent, {
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ConfigLoaderService, useValue: { carregar: pedidoDoPacote } },
        { provide: ConfigStore, useValue: {
          jogoId: signal(null), atributos: signal(atributos), aptidoes: signal([{ id: 4, nome: 'Furtividade' }]), bonus: signal([]),
        } },
        { provide: PartesJogoService, useValue: { ligada: (parte: string) => !desligadas.includes(parte) } },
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
    http.expectOne(URL).flush(faixas);
    await atualizar();
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const c = view.fixture.componentInstance as unknown as Interno;
    return { ...view, c, http, toast, atualizar, texto };
  }

  it('não pede o pacote de regras: o layout e a tela já pedem', async () => {
    pedidoDoPacote.mockClear();
    await montar();
    expect(pedidoDoPacote).not.toHaveBeenCalled();
  });

  it('lista as faixas e diz que elas não somam', async () => {
    const t = await montar();

    expect(t.texto()).toContain('As faixas não somam: vale só a mais alta.');
    expect(t.texto()).toContain('Acima de 100% do limite');
    expect(t.texto()).toContain('Agilidade −2');
    expect(t.texto()).toContain('Acima de 150% do limite');
    expect(t.texto()).toContain('Agilidade −5');
  });

  it('sem faixa diz que não há penalidade', async () => {
    const t = await montar([]);

    expect(t.texto()).toContain('Sem faixa, o excesso de peso não tira nada.');
  });

  it('acrescentar manda a lista inteira', async () => {
    const t = await montar();

    t.c.abrir(null);
    t.c.mudar('aPartirDe', 200);
    t.c.mudarQueda(0, 'alvo', 'APTIDAO:4');
    t.c.mudarQueda(0, 'valor', 3);
    t.c.salvar();

    const pedido = envio(t);
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body).toEqual({
      faixas: [
        { aPartirDe: 100, penalidades: [semNome(2)] },
        { aPartirDe: 150, penalidades: [semNome(5)] },
        { aPartirDe: 200, penalidades: [{ alvo: 'APTIDAO', alvoConfigId: 4, valor: 3 }] },
      ],
    });
  });

  it('editar troca a faixa no lugar', async () => {
    const t = await montar();

    t.c.abrir(0);
    t.c.mudarQueda(0, 'valor', 1);
    t.c.salvar();

    expect(envio(t).request.body.faixas).toEqual([
      { aPartirDe: 100, penalidades: [semNome(1)] },
      { aPartirDe: 150, penalidades: [semNome(5)] },
    ]);
  });

  it('cancelar sem mexer fecha direto; com valor mudado pergunta antes', async () => {
    const t = await montar();
    const c = t.c as any;
    const pergunta = vi.spyOn(c.confirmacao, 'confirm');

    c.abrir(0);
    c.cancelar();
    expect(pergunta).not.toHaveBeenCalled();
    expect(c.edicao()).toBeNull();

    c.abrir(0);
    c.mudar('aPartirDe', 120);
    c.cancelar();
    expect(pergunta).toHaveBeenCalledTimes(1);
    expect(c.edicao()).not.toBeNull();
  });

  it('confere os campos antes de mandar', async () => {
    const t = await montar();

    t.c.abrir(null);
    t.c.mudar('aPartirDe', 150);
    t.c.salvar();
    await t.atualizar();

    t.http.expectNone(URL);
    expect(t.texto()).toContain('Já existe uma faixa a partir de 150%.');
    expect(t.texto()).toContain('Escolha o que cai e quanto, de 1 a 999.');
  });

  it('o erro do servidor aparece no campo e o digitado fica', async () => {
    const t = await montar();

    t.c.abrir(0);
    t.c.mudar('aPartirDe', 120);
    t.c.salvar();
    envio(t).flush(
      { message: 'Há duas faixas a partir de 120%.' }, { status: 422, statusText: 'x' });
    await t.atualizar();

    const erro = document.getElementById('faixa-pct-erro');
    expect(erro?.textContent).toContain('Há duas faixas a partir de 120%.');
    expect((document.getElementById('faixa-pct') as HTMLInputElement).value).toBe('120%');
  });

  it('tirar pergunta antes e manda as que sobram', async () => {
    const t = await montar();

    fireEvent.click(screen.getByRole('button', { name: 'Tirar a faixa acima de 100%' }));
    await t.atualizar();
    t.http.expectNone(URL);
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar faixa' }));

    expect(envio(t).request.body.faixas).toEqual([{ aPartirDe: 150, penalidades: [semNome(5)] }]);
  });

  it('voltar ao padrão manda 100% Agilidade −2 e 150% Agilidade −5', async () => {
    const t = await montar([]);

    t.c.voltarAoPadrao();

    expect(envio(t, []).request.body.faixas).toEqual([
      { aPartirDe: 100, penalidades: [semNome(2)] },
      { aPartirDe: 150, penalidades: [semNome(5)] },
    ]);
  });

  it('outro Mestre mudou as faixas: não grava, avisa e mantém o digitado; ao fechar, relê', async () => {
    const t = await montar();

    t.c.abrir(0);
    t.c.mudarQueda(0, 'valor', 1);
    t.c.salvar();
    t.http.expectOne(URL).flush([PADRAO[0]]);
    await t.atualizar();

    t.http.expectNone(URL);
    expect(t.toast.warning).toHaveBeenCalledWith(MUDOU_POR_OUTRO, 'Não foi salvo');
    expect((document.getElementById('faixa-valor-0') as HTMLInputElement).value).toBe('1');

    t.c.fechar();
    t.http.expectOne(URL).flush([PADRAO[0]]);
    await t.atualizar();
    expect(t.texto()).not.toContain('Acima de 150% do limite');
  });

  it('sem atributo AGI não há padrão, e diz por quê', async () => {
    const t = await montar([], [{ id: 1, nome: 'Força', abreviacao: 'FOR' }]);

    expect((screen.getByRole('button', { name: 'Voltar ao padrão' }) as HTMLButtonElement).disabled).toBe(true);
    expect(t.texto()).toContain('O padrão pede um atributo com a sigla AGI.');
  });

  it('editando, o que a faixa já usa continua no campo mesmo com a parte desligada', async () => {
    const essencia = { alvo: 'ESSENCIA', alvoConfigId: null, alvoNome: 'Essência', valor: 1 };
    const t = await montar([{ aPartirDe: 100, penalidades: [essencia] }], undefined, ['ESSENCIA']);

    t.c.abrir(0);

    expect(t.c.opcoes().map((o) => o.chave)).toContain('ESSENCIA:');
  });

  it('não oferece o que pertence a parte desligada', async () => {
    const t = await montar(PADRAO, undefined, ['ESSENCIA', 'APTIDOES']);

    expect(t.c.opcoes().map((o) => o.nome)).toEqual(['Agilidade', 'Vida', 'Ameaça']);
  });

  it('"-100" selecionado, digitar "-50" dá −50', async () => {
    const t = await montar();
    const assentar = t.atualizar;
    t.c.abrir(0);
    t.c.mudarQueda(0, 'valor', -100);
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('[id="faixa-valor-0"]')!;
    await digitarPorCima(campo, '-50', assentar);

    expect(campo.value).toBe('-50');
    expect((t.c as any).edicao().quedas[0].valor).toBe(-50);
  });
});

describe('FaixasCargaComponent: abre com o guardado', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function abrir() {
    const conferido = new Subject<object[]>();
    const view = await render(FaixasCargaComponent, {
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined) } },
        { provide: ConfigStore, useValue: {
          jogoId: signal(7), atributos: signal([]), aptidoes: signal([]), bonus: signal([]),
        } },
        { provide: RegrasJogoService, useValue: { guardada: () => PADRAO, lista: () => conferido } },
        { provide: PartesJogoService, useValue: { ligada: () => true } },
        { provide: ToastService, useValue: { error: vi.fn() } },
        { provide: TelaCelular, useValue: { celular: signal(false) } },
      ],
    });
    const assentar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    await assentar();
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const c = view.fixture.componentInstance as unknown as Interno;
    return { c, conferido, assentar, texto };
  }

  it('mostra o guardado na hora e troca pelo conferido', async () => {
    const t = await abrir();
    expect(t.texto()).toContain('Acima de 150% do limite');

    t.conferido.next([PADRAO[0]]);
    await t.assentar();

    expect(t.texto()).not.toContain('Acima de 150% do limite');
  });

  it('com uma faixa em edição, a lista não troca por baixo', async () => {
    const t = await abrir();
    t.c.abrir(1);
    await t.assentar();

    t.conferido.next([PADRAO[0]]);
    await t.assentar();

    expect(t.texto()).toContain('Acima de 150% do limite');
  });

  it('cancelou a edição: aparece o conferido que chegou no meio', async () => {
    const t = await abrir();
    t.c.abrir(1); await t.assentar();
    t.conferido.next([PADRAO[0]]); t.conferido.complete(); await t.assentar();
    t.c.fechar(); await t.assentar();
    expect(t.texto()).not.toContain('Acima de 150% do limite');
  });
});
