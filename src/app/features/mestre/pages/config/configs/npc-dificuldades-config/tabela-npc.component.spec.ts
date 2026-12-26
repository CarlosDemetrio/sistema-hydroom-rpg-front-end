/** A tabela de NPC: o que vai no PUT, o que volta no erro e o desenho no celular e no computador. */
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { MudancaTabelaNpc, NpcTabelaApiService, TabelaNpc } from '@core/services/api/npc-tabela-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { TabelaNpcComponent } from './tabela-npc.component';

const etapas = [
  { renascimentos: 0, ascensoes: 0 },
  { renascimentos: 5, ascensoes: 3 },
];
const celula = (atributos: number, gloria: number, padrao = atributos) => ({
  atributos, gloria, atributosPadrao: padrao, gloriaPadrao: gloria,
});
const tabela = (): TabelaNpc => ({
  etapas,
  linhas: [
    { nivel: 19, celulas: [celula(57, 3), celula(81, 55)] },
    { nivel: 20, celulas: [celula(60, 3), celula(90, 56, 84)] },
  ],
});

describe('TabelaNpcComponent', () => {
  beforeAll(() => {
    prepararAjuda();
    // A coluna fixa da tabela mede a largura; o jsdom não tem isso
    vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
  });
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  async function montar({ celular = true, renascimento = true, buscar = vi.fn(() => of(tabela())) } = {}) {
    const salvar = vi.fn((_jogo: number, _mudanca: MudancaTabelaNpc) => of(tabela()));
    const api = { tabela: buscar, salvar };
    const toast = { error: vi.fn() };
    const view = await render(TabelaNpcComponent, {
      providers: [
        { provide: NpcTabelaApiService, useValue: api },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: PartesJogoService, useValue: { ligada: () => renascimento } },
        { provide: ToastService, useValue: toast },
        { provide: TelaCelular, useValue: { celular: signal(celular) } },
      ],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = view.fixture.componentInstance as any;
    const ver = () => view.fixture.detectChanges();
    const etapa = (i: number) => {
      comp.etapaEscolhida.set(i);
      ver();
    };
    const campo = (nivel: number, qual = 'atributos') =>
      document.querySelector<HTMLInputElement>(`#tn-${nivel}-${qual}`)!;
    const escrever = (nivel: number, valor: string, qual = 'atributos') => {
      fireEvent.input(campo(nivel, qual), { target: { value: valor } });
      fireEvent.blur(campo(nivel, qual));
      ver();
    };
    const gravar = () => {
      vi.advanceTimersByTime(600);
      ver();
    };
    return { ...view, comp, api, toast, ver, etapa, campo, escrever, gravar };
  }

  const pedida = (nivel: number, atributos: number | null, gloria: number | null = null, e = etapas[1]) =>
    ({ ...e, nivel, atributos, gloria });

  it('editar envia só a célula mexida, depois de 600 ms', async () => {
    const t = await montar();
    t.etapa(1);

    t.escrever(19, '95');
    expect(t.api.salvar).not.toHaveBeenCalled();
    t.gravar();

    expect(t.api.salvar).toHaveBeenCalledExactlyOnceWith(7, { celulas: [pedida(19, 95)] });
  });

  it('a célula mudada fica em negrito, com "mudou" ligado ao campo', async () => {
    const t = await montar();
    t.etapa(1);

    expect(t.campo(20).classList).toContain('font-bold');
    const apoio = t.campo(20).getAttribute('aria-describedby')!;
    expect(document.getElementById(apoio)!.textContent!.trim()).toBe('mudou');
    expect(t.campo(19).getAttribute('aria-describedby')).toBeNull();
  });

  // O servidor trata campo ausente ou nulo como "volta ao padrão": a célula vai sempre inteira
  it.each([
    ['mudar', '95', 95],
    ['esvaziar', '', null],
  ])('%s só os atributos de uma célula com Glória mudada manda as duas', async (_, digitado, enviado) => {
    const comGloria = tabela();
    comGloria.linhas[0].celulas[1] = { atributos: 70, gloria: 40, atributosPadrao: 81, gloriaPadrao: 55 };
    const t = await montar({ buscar: vi.fn(() => of(comGloria)) });
    t.etapa(1);

    t.escrever(19, digitado);
    t.gravar();

    expect(t.api.salvar).toHaveBeenCalledExactlyOnceWith(7, { celulas: [pedida(19, enviado, 40)] });
  });

  it('esvaziar envia nulo e o campo volta ao padrão', async () => {
    const t = await montar();
    t.etapa(1);

    t.escrever(20, '');

    expect(t.campo(20).value).toBe('84');
    t.gravar();
    expect(t.api.salvar).toHaveBeenCalledExactlyOnceWith(7, { celulas: [pedida(20, null)] });
  });

  it('texto que não é número não grava e volta o que estava', async () => {
    const t = await montar();
    t.etapa(1);

    t.escrever(19, 'abc');
    t.gravar();

    expect(t.campo(19).value).toBe('81');
    expect(t.api.salvar).not.toHaveBeenCalled();
  });

  it('duas mudanças rápidas gravam uma vez', async () => {
    const t = await montar();
    t.etapa(1);

    t.escrever(19, '95');
    vi.advanceTimersByTime(300);
    t.escrever(19, '57', 'gloria');
    t.gravar();

    expect(t.api.salvar).toHaveBeenCalledExactlyOnceWith(7, { celulas: [pedida(19, 95, 57)] });
  });

  it('somar na linha vale para todas as etapas do nível, no que está à mostra, sem passar de 0', async () => {
    const t = await montar();
    t.comp.abrirSoma(20);
    t.comp.soma.set(-70);

    t.comp.somar();
    t.gravar();

    expect(t.api.salvar).toHaveBeenCalledExactlyOnceWith(7, {
      celulas: [pedida(20, 0, null, etapas[0]), pedida(20, 20)],
    });
  });

  it('no celular o diálogo de somar pergunta Atributos ou Glória', async () => {
    const t = await montar();
    t.comp.abrirSoma(20);
    t.ver();

    expect(document.querySelector('.p-dialog p-selectbutton')).not.toBeNull();
  });

  it('voltar a linha manda nulo só nas células mudadas', async () => {
    const t = await montar();

    t.comp.voltarLinha(20);
    t.gravar();

    expect(t.api.salvar).toHaveBeenCalledExactlyOnceWith(7, { celulas: [pedida(20, null)] });
  });

  it('"Voltar tudo ao padrão" pede confirmação antes', async () => {
    const t = await montar();
    const confirmacao = t.fixture.componentRef.injector.get(ConfirmationService);
    let pergunta: Confirmation | undefined;
    vi.spyOn(confirmacao, 'confirm').mockImplementation((c) => {
      pergunta = c;
      return confirmacao;
    });

    fireEvent.click(screen.getByRole('button', { name: 'Voltar tudo ao padrão' }));
    expect(t.api.salvar).not.toHaveBeenCalled();
    pergunta!.accept!();

    expect(t.api.salvar).toHaveBeenCalledExactlyOnceWith(7, { voltarAoPadrao: true });
  });

  it('sem nada mudado não há "Voltar tudo ao padrão"', async () => {
    await montar({ buscar: vi.fn(() => of({ etapas, linhas: [{ nivel: 1, celulas: [celula(3, 0), celula(9, 9)] }] })) });

    expect(screen.queryByRole('button', { name: 'Voltar tudo ao padrão' })).toBeNull();
  });

  it('erro ao gravar volta o que estava e avisa', async () => {
    const t = await montar();
    t.api.salvar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Fora da faixa' } })));
    t.etapa(1);

    t.escrever(19, '95');
    t.gravar();

    expect(t.campo(19).value).toBe('81');
    expect(t.toast.error).toHaveBeenCalledWith('Fora da faixa');
  });

  it('sair com gravação pendente grava antes', async () => {
    const t = await montar();
    t.etapa(1);
    t.escrever(19, '95');

    t.fixture.destroy();

    expect(t.api.salvar).toHaveBeenCalledExactlyOnceWith(7, { celulas: [pedida(19, 95)] });
  });

  it('com o renascimento desligado não há etapa nem Glória', async () => {
    const t = await montar({
      renascimento: false,
      buscar: vi.fn(() => of({ etapas: [etapas[0]], linhas: [{ nivel: 1, celulas: [celula(3, 0)] }] })),
    });

    expect(document.querySelector('p-select')).toBeNull();
    expect(t.campo(1)).not.toBeNull();
    expect(t.campo(1, 'gloria')).toBeNull();
    expect(screen.queryByText('Glória')).toBeNull();
  });

  it('no computador é a grade nível por etapa, e a célula mudada diz o padrão', async () => {
    const t = await montar({ celular: false });
    t.ver();

    const cabecalho = [...document.querySelectorAll('th')].map((th) => th.textContent!.trim());
    expect(cabecalho).toEqual(['Nível', 'Sem renascimento', '3ª ascensão']);
    const mudada = document.querySelector('td[title="Mudou. Padrão: 84."]')!;
    expect(mudada.getAttribute('aria-label')).toBe('Nível 20, 3ª ascensão: 90. Mudou. Padrão: 84.');
    expect(document.querySelector('p-selectbutton')).not.toBeNull();
  });

  it('diz o que a tabela é e que o valor muda ao toque; o número tem cara de campo', async () => {
    const t = await montar({ celular: false });
    t.ver();

    expect(screen.getByText('Total de pontos de atributo de um NPC Médio. Toque num valor para mudar.')).toBeTruthy();
    expect(document.querySelector('td .valor.border-1')).not.toBeNull();
  });

  it('avisa que há mais etapas à direita, e o aviso sai no fim da rolagem', async () => {
    const t = await montar({ celular: false });
    t.ver();
    const grade = document.querySelector<HTMLElement>('.p-datatable-table-container')!;
    Object.defineProperties(grade, { scrollWidth: { value: 900 }, clientWidth: { value: 500 } });
    const rolar = (ate: number) => {
      grade.scrollLeft = ate;
      fireEvent.scroll(grade);
      t.ver();
    };

    rolar(0);
    expect(document.querySelector('[data-mais]')!.textContent).toContain('Mais etapas à direita');
    rolar(400);
    expect(document.querySelector('[data-mais]')).toBeNull();
  });

  it('o "?" do título tem o texto da tabela', async () => {
    await montar();

    expect(document.querySelector('app-ajuda')!.getAttribute('chave')).toBe('config.npcDificuldade.tabela');
  });

  it('jogo sem níveis explica e leva ao cadastro', async () => {
    const t = await montar({ buscar: vi.fn(() => of({ etapas: [etapas[0]], linhas: [] })) });

    expect(t.fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull();
  });

  it('servidor sem a tabela (404) não mostra a seção', async () => {
    await montar({ buscar: vi.fn(() => throwError(() => ({ status: 404 }))) });

    expect(screen.queryByText('Tabela por nível e etapa')).toBeNull();
  });

  it('outro erro ao carregar oferece tentar de novo', async () => {
    const buscar = vi.fn().mockReturnValueOnce(throwError(() => ({ status: 500 }))).mockReturnValue(of(tabela()));
    const t = await montar({ buscar });

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    t.ver();

    expect(t.campo(19)).not.toBeNull();
  });
});
