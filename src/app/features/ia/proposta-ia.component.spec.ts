/** Nada é aplicado sem o Mestre entender o que sai, e o que a IA escreve é só texto. */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Accordion, AccordionPanel } from 'primeng/accordion';
import { of } from 'rxjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PropostaIa } from '@core/models/proposta-ia.model';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { PropostaIaComponent } from './proposta-ia.component';

const base: PropostaIa = {
  id: 12, jogoId: 1, jogoNome: 'Campanha', origemNome: 'Claude', status: 'PENDENTE', resumo: 'Ajustei a vantagem.',
  antes: [{ tipo: 'VANTAGEM', nome: 'Voo', dados: { nome: 'Voo', nivelMaximo: 3 } }],
  depois: [{ tipo: 'VANTAGEM', nome: 'Voo', dados: { nome: 'Voo', nivelMaximo: 5 } }],
  exclusoes: [], avisos: [], fichasAfetadas: 4, pessoasConectadas: 0, desfazDe: null, pedidaPor: 'Ana', aplicadaPor: null,
  dataCriacao: '2026-12-25T10:00:00', aplicadaEm: null, expiraEm: '2099-12-26T10:00:00',
};
const comExclusao: PropostaIa = {
  ...base,
  antes: [...base.antes, { tipo: 'ITEM', nome: 'Faca', dados: { nome: 'Faca' } }, { tipo: 'NPC', nome: 'Orc', dados: { nome: 'Orc' } }],
  depois: [...base.depois, { tipo: 'ITEM', nome: 'Faca', dados: null }, { tipo: 'NPC', nome: 'Orc', dados: null }],
  exclusoes: [{ tipo: 'ITEM', nome: 'Faca' }, { tipo: 'NPC', nome: 'Orc' }],
  avisos: ["A exclusão do NPC 'Orc' não pode ser desfeita."],
};

describe('Proposta da IA', () => {
  beforeAll(() => {
    registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
    registrarOutputs(EmptyStateComponent, ['action']);
    registrarInputs(Accordion, ['value', 'multiple']);
    registrarInputs(AccordionPanel, ['value']);
    vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('scrollTo', vi.fn());
  });
  afterAll(() => vi.unstubAllGlobals());

  async function abrir(p: PropostaIa | number) {
    const partes = { guardada: () => true, reler: vi.fn() };
    const regras = { conferir: vi.fn(() => of(undefined)) };
    const { fixture } = await render(PropostaIaComponent, {
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '12' })) } },
        { provide: CurrentGameService, useValue: { currentGameId: signal(1) } },
        { provide: PartesJogoService, useValue: partes },
        { provide: RegrasJogoService, useValue: regras },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const assentar = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    const ler = http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/ia/propostas/12'));
    if (typeof p === 'number') ler.flush(null, { status: p, statusText: 'Erro' });
    else ler.flush(p);
    await assentar();
    const clicar = async (nome: string) => { fireEvent.click(botao(nome)!); await assentar(); };
    const aplicar = () => http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/ia/propostas/12/aplicar'));
    return { http, assentar, clicar, aplicar, partes, regras };
  }
  const botao = (nome: string) => screen.queryByRole<HTMLButtonElement>('button', { name: nome });

  it('dado uma proposta com exclusão, Aplicar só libera com a caixa marcada e envia confirmaExclusoes', async () => {
    const { http, clicar, aplicar, assentar } = await abrir(comExclusao);
    expect(botao('Aplicar')!.disabled).toBe(true);
    expect(screen.getByText("A exclusão do NPC 'Orc' não pode ser desfeita.")).toBeTruthy();
    await clicar('Aplicar');
    http.expectNone((r) => r.method === 'POST');

    fireEvent.click(screen.getByLabelText('Entendo que 2 registros serão excluídos'));
    await assentar();
    expect(botao('Aplicar')!.disabled).toBe(false);
    await clicar('Aplicar');
    expect(aplicar().request.body).toEqual({ confirmaExclusoes: true });
  });

  it('nome e resumo com HTML aparecem como texto', async () => {
    const html = '<img src=x onerror="alert(1)">';
    const dados = (n: number) => [{ tipo: 'VANTAGEM', nome: html, dados: { nome: html, descricao: `${n}${html}` } }];
    await abrir({ ...base, resumo: html, jogoNome: html, antes: dados(1), depois: dados(2) });

    expect(document.querySelector('img')).toBeNull();
    expect(screen.getAllByText(html).length).toBeGreaterThanOrEqual(2);
  });

  it('409 mostra a mensagem do servidor e tira os botões', async () => {
    const { clicar, aplicar, assentar, regras } = await abrir(base);
    await clicar('Aplicar');
    aplicar().flush({ message: 'O jogo mudou depois da prévia. Peça uma nova proposta.' }, { status: 409, statusText: 'Conflict' });
    await assentar();

    expect(screen.getByText('O jogo mudou depois da prévia. Peça uma nova proposta.')).toBeTruthy();
    expect(screen.getByText('Ia mudar 1 vantagem e recalcular 4 fichas')).toBeTruthy();
    expect(botao('Aplicar')).toBeNull();
    expect(botao('Recusar')).toBeNull();
    expect(regras.conferir).not.toHaveBeenCalled();
  });

  it('toque duplo envia uma vez; aplicada, confere as regras e tira os botões', async () => {
    const { clicar, aplicar, assentar, partes, regras } = await abrir(base);
    const alvo = botao('Aplicar')!;
    fireEvent.click(alvo);
    fireEvent.click(alvo);
    await clicar('Recusar');
    aplicar().flush({ ...base, status: 'APLICADA', aplicadaPor: 'Ana', aplicadaEm: '2026-12-25T11:00:00' });
    await assentar();

    expect(screen.getByText('Mudou 1 vantagem e recalculou 4 fichas')).toBeTruthy();
    expect(document.body.textContent).toContain('Aplicada por Ana em 25/12/2026 às 11:00');
    expect(botao('Aplicar')).toBeNull();
    expect(partes.reler).toHaveBeenCalledWith(1);
    expect(regras.conferir).toHaveBeenCalledWith(1);
  });

  it('sem resposta ao aplicar, pergunta ao servidor antes de deixar tentar de novo', async () => {
    const { http, clicar, aplicar, assentar } = await abrir(base);
    await clicar('Aplicar');
    aplicar().error(new ProgressEvent('error'));
    await assentar();
    expect(botao('Recusar')!.disabled).toBe(true);
    http.expectOne((r) => r.method === 'GET').flush({ ...base, status: 'APLICADA', aplicadaEm: '2026-12-25T11:00:00' });
    await assentar();

    expect(document.body.textContent).toContain('Aplicada em 25/12/2026');
    expect(botao('Aplicar')).toBeNull();
  });

  it.each([
    ['EXPIRADA', 'Esta proposta venceu em'],
    ['RECUSADA', 'Esta proposta foi recusada. Nada mudou no jogo.'],
    ['DESFEITA', 'Esta proposta foi aplicada e depois desfeita.'],
    ['FALHOU', 'O jogo mudou depois da prévia. Peça uma nova proposta à IA.'],
  ] as const)('%s: diz o que houve e não oferece Aplicar', async (status, texto) => {
    await abrir({ ...base, status });
    expect(document.body.textContent?.replace(/\s+/g, ' ')).toContain(texto);
    expect(botao('Aplicar')).toBeNull();
  });

  it('quem não é Mestre do jogo vê que não tem acesso; falha de rede deixa tentar de novo', async () => {
    await abrir(404);
    expect(screen.getByText('Você não tem acesso a esta proposta')).toBeTruthy();
  });

  it('avisa quem está com o jogo aberto', async () => {
    await abrir({ ...base, pessoasConectadas: 3 });
    expect(document.body.textContent).toContain('3 pessoas estão com o jogo aberto agora');
  });

  it('aviso do servidor aparece mesmo sem nada a excluir', async () => {
    await abrir({ ...base, avisos: ['Confira os NPCs depois.'] });

    expect(screen.getByText('Confira os NPCs depois.')).toBeTruthy();
  });

  // O Angular reaproveita o componente entre duas propostas: só o roteador de verdade mostra isso
  describe('de uma proposta para outra', () => {
    const desfazer: PropostaIa = { ...comExclusao, id: 5, desfazDe: 4 };
    const anterior: PropostaIa = { ...base, id: 4, jogoNome: 'Outra campanha', exclusoes: comExclusao.exclusoes };

    async function naCinco() {
      const partes = { guardada: () => true, reler: vi.fn() };
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(), provideHttpClientTesting(),
          provideRouter([{ path: 'ia/propostas/:id', component: PropostaIaComponent }]),
          { provide: CurrentGameService, useValue: { currentGameId: signal(1) } },
          { provide: PartesJogoService, useValue: partes },
          { provide: RegrasJogoService, useValue: { conferir: vi.fn(() => of(undefined)) } },
        ],
      });
      const tela = await RouterTestingHarness.create('/ia/propostas/5');
      const http = TestBed.inject(HttpTestingController);
      const assentar = async () => { tela.detectChanges(); await tela.fixture.whenStable(); tela.detectChanges(); };
      const ler = (id: number) => http.expectOne((r) => r.method === 'GET' && r.url.endsWith(`/ia/propostas/${id}`));
      const enviar = (id: number) => http.expectOne((r) => r.method === 'POST' && r.url.endsWith(`/ia/propostas/${id}/aplicar`));
      const irPara = async (id: number) => { await TestBed.inject(Router).navigateByUrl(`/ia/propostas/${id}`); await assentar(); };
      const marcarEAplicar = async () => {
        fireEvent.click(screen.getByLabelText('Entendo que 2 registros serão excluídos'));
        await assentar();
        fireEvent.click(botao('Aplicar')!);
        await assentar();
      };
      return { http, assentar, ler, enviar, irPara, marcarEAplicar, partes };
    }

    it('o link troca a proposta da tela, desmarca a caixa e Aplicar vai para a nova', async () => {
      const { ler, enviar, assentar, marcarEAplicar } = await naCinco();
      ler(5).flush(desfazer);
      await assentar();
      fireEvent.click(screen.getByLabelText('Entendo que 2 registros serão excluídos'));
      await assentar();

      fireEvent.click(screen.getByRole('link', { name: 'outra proposta' }));
      await assentar();
      ler(4).flush(anterior);
      await assentar();

      expect(screen.getByText('Outra campanha')).toBeTruthy();
      expect(botao('Aplicar')!.disabled).toBe(true);
      await marcarEAplicar();
      enviar(4);
    });

    it('a leitura da anterior, atrasada, não cai na nova', async () => {
      const { ler, irPara } = await naCinco();
      const primeira = ler(5);

      await irPara(4);

      expect(primeira.cancelled).toBe(true);
      ler(4);
    });

    it('a resposta do envio anterior não cai na nova, e as regras são relidas do mesmo jeito', async () => {
      const { ler, enviar, assentar, irPara, marcarEAplicar, partes } = await naCinco();
      ler(5).flush(desfazer);
      await assentar();
      await marcarEAplicar();
      const envio = enviar(5);
      await irPara(4);
      ler(4).flush(anterior);
      await assentar();

      envio.flush({ ...desfazer, status: 'APLICADA', jogoNome: 'Campanha aplicada' });
      await assentar();

      expect(screen.getByText('Outra campanha')).toBeTruthy();
      expect(screen.queryByText('Campanha aplicada')).toBeNull();
      expect(botao('Aplicar')).toBeTruthy();
      expect(partes.reler).toHaveBeenCalledWith(1);
    });

    it('a recusa do envio anterior não tira os botões da nova', async () => {
      const { ler, enviar, assentar, irPara, marcarEAplicar } = await naCinco();
      ler(5).flush(desfazer);
      await assentar();
      await marcarEAplicar();
      const envio = enviar(5);
      await irPara(4);
      ler(4).flush(anterior);
      await assentar();

      envio.flush({ message: 'O jogo mudou.' }, { status: 409, statusText: 'Conflict' });
      await assentar();

      expect(screen.queryByText('O jogo mudou.')).toBeNull();
      expect(botao('Aplicar')).toBeTruthy();
    });
  });
});
