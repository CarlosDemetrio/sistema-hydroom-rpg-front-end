import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ExigirRenascimentoComponent } from './exigir-renascimento.component';

const URL = '/api/v1/jogos/7/regras/renascimento/vantagens';
const BOTAO = 'Exigir o que a descrição já diz';
const vantagem = (id: number, personagensQueTem = 0, exige = 1) => ({ id, nome: `Vantagem ${id}`, exige, personagensQueTem });
const onze = () => Array.from({ length: 11 }, (_, i) => vantagem(i + 1, i === 0 ? 2 : i === 1 ? 1 : 0, i === 2 ? 2 : 1));

describe('ExigirRenascimentoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function montar(resposta: object[] | 404) {
    const toast = { success: vi.fn(), error: vi.fn() };
    const view = await render(ExigirRenascimentoComponent, {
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
    expect(simulacao.request.body).toEqual({ simular: true });
    if (resposta === 404) simulacao.flush(null, { status: 404, statusText: 'x' });
    else simulacao.flush(resposta);
    await atualizar();
    const botao = (name: string | RegExp) => screen.queryByRole('button', { name, hidden: true });
    const clicar = async (name: string | RegExp) => { fireEvent.click(botao(name)!); await atualizar(); };
    const caixas = () => screen.queryAllByRole('checkbox', { hidden: true });
    return { http, toast, atualizar, botao, clicar, caixas };
  }

  it('sem nada a exigir, e no servidor antigo, o botão não aparece', async () => {
    expect((await montar([])).botao(BOTAO)).toBeNull();
    TestBed.resetTestingModule();
    const antigo = await montar(404);
    expect(antigo.botao(BOTAO)).toBeNull();
    expect(antigo.toast.error).not.toHaveBeenCalled();
  });

  it('lista tudo marcado, com quantos exige e quem já tem, e avisa antes de gravar', async () => {
    const t = await montar(onze());
    await t.clicar(BOTAO);
    expect(t.caixas()).toHaveLength(11);
    expect(t.caixas().every((c) => (c as HTMLInputElement).checked)).toBe(true);
    const texto = document.body.textContent!;
    expect(texto).toContain('exige 1 · 2 personagens já têm');
    expect(texto).toContain('exige 1 · 1 personagem já tem');
    expect(texto).toContain('exige 2');
    expect(texto).toContain('Quem já tem a vantagem e não renasceu continua com ela, mas aparece como irregular e não sobe o nível dela até cumprir.');
    expect(t.botao('Exigir nas 11 vantagens')).toBeTruthy();
  });

  it('desmarcar uma envia dez ids, fecha e confere de novo', async () => {
    const t = await montar(onze());
    await t.clicar(BOTAO);
    fireEvent.click(t.caixas()[10]);
    await t.atualizar();
    await t.clicar('Exigir nas 10 vantagens');
    const gravacao = t.http.expectOne(URL);
    expect(gravacao.request.body).toEqual({ simular: false, vantagemIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
    gravacao.flush(onze().slice(0, 10));
    await t.atualizar();
    expect(t.toast.success).toHaveBeenCalledWith('10 vantagens agora exigem renascimento.');
    t.http.expectOne(URL).flush([vantagem(11)]);
    await t.atualizar();
    await t.clicar(BOTAO);
    expect(t.botao('Exigir na vantagem')).toBeTruthy();
  });

  it('nenhuma marcada: desligado, dizendo o motivo', async () => {
    const t = await montar([vantagem(1)]);
    await t.clicar(BOTAO);
    fireEvent.click(t.caixas()[0]);
    await t.atualizar();
    expect((t.botao(/^Exigir n/) as HTMLButtonElement).disabled).toBe(true);
    expect(document.body.textContent).toContain('Marque ao menos uma.');
  });

  it('falha ao gravar: avisa e o diálogo continua', async () => {
    const t = await montar([vantagem(1)]);
    await t.clicar(BOTAO);
    await t.clicar('Exigir na vantagem');
    t.http.expectOne(URL).flush({ message: 'Escolha ao menos uma vantagem.' }, { status: 400, statusText: 'x' });
    await t.atualizar();
    expect(t.toast.error).toHaveBeenCalledWith('Escolha ao menos uma vantagem.');
    expect(t.caixas()).toHaveLength(1);
  });
});
