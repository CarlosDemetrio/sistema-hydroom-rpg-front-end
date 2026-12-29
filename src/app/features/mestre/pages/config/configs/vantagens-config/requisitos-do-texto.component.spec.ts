import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { RequisitosDoTextoComponent } from './requisitos-do-texto.component';

const URL = '/api/v1/jogos/7/regras/requisitos-do-texto';
const BOTAO = /Requisitos que estão só no texto/;
const requisito = (id: number, personagensQueTem = 0, personagensQueNaoCumprem = 0) => ({
  id, nome: `Vantagem ${id}`, antes: 'Só no texto: Bônus Base 10+', depois: 'B.B.A 10 ou B.B.M 10',
  personagensQueTem, personagensQueNaoCumprem,
});
const dezenove = () => Array.from({ length: 19 }, (_, i) => requisito(i + 1, i === 0 ? 2 : i === 1 ? 1 : 0, i === 0 ? 1 : 0));

registrarOutputs(RequisitosDoTextoComponent, ['aplicados']);

describe('RequisitosDoTextoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function montar(resposta: object[] | 404) {
    const toast = { success: vi.fn(), error: vi.fn() };
    const aplicados = vi.fn();
    const view = await render(RequisitosDoTextoComponent, {
      on: { aplicados },
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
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
    const simulacao = http.expectOne(URL);
    expect(simulacao.request.method).toBe('POST');
    expect(simulacao.request.body).toEqual({ simular: true });
    if (resposta === 404) simulacao.flush(null, { status: 404, statusText: 'x' });
    else simulacao.flush(resposta);
    await atualizar();
    const botao = (name: string | RegExp) => screen.queryByRole('button', { name, hidden: true });
    const clicar = async (name: string | RegExp) => { fireEvent.click(botao(name)!); await atualizar(); };
    const caixas = () => screen.queryAllByRole('checkbox', { hidden: true });
    const texto = () => document.body.textContent!.replace(/\s+/g, ' ');
    return { http, toast, aplicados, atualizar, botao, clicar, caixas, texto };
  }

  it('sem nada a aplicar, e no servidor antigo, o botão não aparece nem há aviso', async () => {
    expect((await montar([])).botao(BOTAO)).toBeNull();
    TestBed.resetTestingModule();
    const antigo = await montar(404);
    expect(antigo.botao(BOTAO)).toBeNull();
    expect(antigo.toast.error).not.toHaveBeenCalled();
  });

  it('abrir não grava: lista antes, depois, quem já tem e quem não cumpre, tudo marcado', async () => {
    const t = await montar(dezenove());
    await t.clicar('Requisitos que estão só no texto (19)');
    t.http.expectNone(URL);
    expect(t.caixas()).toHaveLength(19);
    expect(t.caixas().every((c) => (c as HTMLInputElement).checked)).toBe(true);
    expect(t.texto()).toContain('Hoje: só no texto, Bônus Base 10+');
    expect(t.texto()).toContain('Depois: B.B.A 10 ou B.B.M 10');
    expect(t.texto()).toContain('2 personagens já têm, 1 não cumpre');
    expect(t.texto()).toContain('1 personagem já tem, e cumpre');
    expect(t.texto()).toContain('Nenhum personagem tem');
    expect(t.texto()).toContain('Quem já tem a vantagem continua com ela. Quem não cumpre só não sobe o nível dela até cumprir.');
    expect(t.botao('Exigir nas 19 vantagens')).toBeTruthy();
  });

  it('desmarcar uma envia as outras, fecha, avisa e confere de novo', async () => {
    const t = await montar(dezenove());
    await t.clicar(BOTAO);
    fireEvent.click(t.caixas()[18]);
    await t.atualizar();
    await t.clicar('Exigir nas 18 vantagens');
    const gravacao = t.http.expectOne(URL);
    expect(gravacao.request.body).toEqual({ simular: false, vantagemIds: Array.from({ length: 18 }, (_, i) => i + 1) });
    gravacao.flush(dezenove().slice(0, 18));
    await t.atualizar();
    expect(t.toast.success).toHaveBeenCalledWith('18 vantagens agora exigem o que o texto diz.');
    expect(t.aplicados).toHaveBeenCalledOnce();
    t.http.expectOne(URL).flush([requisito(19)]);
    await t.atualizar();
    expect(t.botao('Requisitos que estão só no texto (1)')).toBeTruthy();
  });

  it('falha ao gravar: avisa, e a janela continua com a escolha', async () => {
    const t = await montar([requisito(1), requisito(2)]);
    await t.clicar(BOTAO);
    fireEvent.click(t.caixas()[1]);
    await t.atualizar();
    await t.clicar('Exigir na vantagem');
    t.http.expectOne(URL).flush({ message: 'Escolha ao menos uma vantagem.' }, { status: 400, statusText: 'x' });
    await t.atualizar();
    expect(t.toast.error).toHaveBeenCalledWith('Escolha ao menos uma vantagem.');
    expect(t.caixas().map((c) => (c as HTMLInputElement).checked)).toEqual([true, false]);
    expect(t.aplicados).not.toHaveBeenCalled();
  });

  it('nenhuma marcada: desligado, dizendo o motivo', async () => {
    const t = await montar([requisito(1)]);
    await t.clicar(BOTAO);
    fireEvent.click(t.caixas()[0]);
    await t.atualizar();
    expect((t.botao(/^Exigir n/) as HTMLButtonElement).disabled).toBe(true);
    expect(t.texto()).toContain('Marque ao menos uma.');
  });
});
