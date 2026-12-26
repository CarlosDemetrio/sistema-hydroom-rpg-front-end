/** Desfazer só na última aplicada, e sempre passando pela conferência. */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PropostaIaResumo } from '@core/models/proposta-ia.model';
import { CurrentGameService } from '@core/services/current-game.service';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { PropostasIaComponent } from './propostas-ia.component';

const linha = (id: number, extra: Partial<PropostaIaResumo> = {}): PropostaIaResumo => ({
  id, origemNome: `IA ${id}`, status: 'APLICADA', resumo: null, fichasAfetadas: 1, desfazDe: null, podeDesfazer: false,
  pedidaPor: 'Ana', aplicadaPor: 'Ana', dataCriacao: '2026-12-25T10:00:00', aplicadaEm: '2026-12-25T11:00:00',
  expiraEm: '2026-12-26T10:00:00', ...extra,
});

describe('Histórico de propostas da IA', () => {
  beforeAll(() => {
    registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
    registrarOutputs(EmptyStateComponent, ['action']);
    vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('scrollTo', vi.fn());
  });
  afterAll(() => vi.unstubAllGlobals());

  async function abrir(content: PropostaIaResumo[]) {
    const { fixture } = await render(PropostasIaComponent, {
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: CurrentGameService, useValue: { currentGameId: signal(7), currentGame: signal({ nome: 'Campanha' }) } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const assentar = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    http.expectOne((r) => r.url.endsWith('/jogos/7/ia/propostas')).flush({ content, totalElements: content.length });
    await assentar();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { http, assentar, navegar };
  }
  const desfazer = (http: HttpTestingController) =>
    http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/jogos/7/ia/propostas/desfazer'));

  it('Desfazer só na última aplicada, e abre a proposta inversa', async () => {
    const { http, navegar } = await abrir([linha(3, { status: 'PENDENTE', aplicadaPor: null }), linha(2, { podeDesfazer: true }), linha(1)]);
    const botoes = screen.getAllByRole('button', { name: 'Desfazer' });
    expect(botoes).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Conferir a proposta 3, de IA 3' })).toBeTruthy();

    fireEvent.click(botoes[0]);
    fireEvent.click(botoes[0]);
    desfazer(http).flush({ id: 9 });
    expect(navegar).toHaveBeenCalledWith(['/ia/propostas', 9]);
  });

  it('desfazer recusado mostra o motivo e fica na lista', async () => {
    const { http, assentar, navegar } = await abrir([linha(2, { podeDesfazer: true })]);
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    desfazer(http).flush({ message: 'Não dá para desfazer: estes registros mudaram.' }, { status: 409, statusText: 'Conflict' });
    await assentar();

    expect(screen.getByText('Não dá para desfazer: estes registros mudaram.')).toBeTruthy();
    expect(navegar).not.toHaveBeenCalled();
  });

  it('sem propostas, diz para que serve', async () => {
    await abrir([]);
    expect(screen.getByText('Nenhuma proposta ainda')).toBeTruthy();
  });
});
