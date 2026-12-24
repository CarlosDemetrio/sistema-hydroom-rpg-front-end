/**
 * MestreLayoutComponent — Spec
 *
 * Foco: banner de simulação como Jogador — visibilidade e ação "Voltar para Mestre".
 * Usa overrideTemplate para isolar o componente de RouterOutlet, DrawerModule e nav links
 * (evita NG_VALUE_ACCESSOR e router-outlet errors em JIT).
 */
import { TestBed } from '@angular/core/testing';
import { render, screen, fireEvent } from '@testing-library/angular';
import { signal, computed } from '@angular/core';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

import { MestreLayoutComponent } from './mestre-layout.component';
import { ContextService } from '@core/services/context.service';

// ============================================================
// Template stub — evita RouterOutlet, p-drawer e ng-template
// ============================================================

const TEMPLATE_STUB = `
  @if (contextService.isSimulatingJogador()) {
    <div class="simulacao-banner" role="status" aria-live="polite">
      <span>Você está visualizando como Jogador neste jogo.</span>
      <button data-testid="btn-voltar-mestre" (click)="voltarParaMestre()">
        Voltar para Mestre
      </button>
    </div>
  }
`;

// ============================================================
// Helpers de mock
// ============================================================

function criarContextServiceMock(isSimulando: boolean, jogoId?: number) {
  const isSimulandoSignal = signal(isSimulando);
  const activeContextValue = jogoId
    ? { key: `${jogoId}-JOGADOR`, type: 'JOGADOR' as const, jogoId, label: 'Campanha A', tagLabel: 'Jogador', tagSeverity: 'info' as const, tagIcon: 'pi pi-user' }
    : null;
  const activeContextSignal = signal(activeContextValue);

  return {
    isSimulatingJogador: isSimulandoSignal.asReadonly(),
    activeContext: activeContextSignal.asReadonly(),
    switchContext: vi.fn(),
    // Set helpers para alterar sinais nos testes
    _setSimulando: (v: boolean) => isSimulandoSignal.set(v),
    _setActiveContext: (ctx: typeof activeContextValue) => activeContextSignal.set(ctx),
  };
}

// ============================================================
// Testes
// ============================================================

describe('MestreLayoutComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function renderComponente(isSimulando: boolean, jogoId?: number) {
    const contextMock = criarContextServiceMock(isSimulando, jogoId);

    const { fixture } = await render(MestreLayoutComponent, {
      providers: [
        { provide: ContextService, useValue: contextMock },
      ],
      configureTestBed: (tb) => {
        tb.overrideTemplate(MestreLayoutComponent, TEMPLATE_STUB);
      },
    });

    return { fixture, contextMock };
  }

  describe('banner de simulação como Jogador', () => {
    it('não exibe o banner quando isSimulatingJogador() retorna false', async () => {
      await renderComponente(false);

      expect(screen.queryByRole('status')).toBeNull();
      expect(screen.queryByText(/Você está visualizando como Jogador/)).toBeNull();
    });

    it('exibe o banner quando isSimulatingJogador() retorna true', async () => {
      await renderComponente(true, 10);

      expect(screen.getByRole('status')).toBeTruthy();
      expect(screen.getByText(/Você está visualizando como Jogador neste jogo/)).toBeTruthy();
    });

    it('exibe o botão "Voltar para Mestre" no banner', async () => {
      await renderComponente(true, 10);

      expect(screen.getByTestId('btn-voltar-mestre')).toBeTruthy();
      expect(screen.getByText(/Voltar para Mestre/)).toBeTruthy();
    });
  });

  describe('voltarParaMestre()', () => {
    it('chama switchContext com "{jogoId}-MESTRE" ao clicar no botão', async () => {
      const { contextMock } = await renderComponente(true, 10);

      const btn = screen.getByTestId('btn-voltar-mestre');
      fireEvent.click(btn);

      expect(contextMock.switchContext).toHaveBeenCalledWith('10-MESTRE');
    });

    it('não chama switchContext quando activeContext não tem jogoId', async () => {
      const { contextMock } = await renderComponente(true);
      // activeContext sem jogoId

      const btn = screen.queryByTestId('btn-voltar-mestre');
      if (btn) {
        fireEvent.click(btn);
        expect(contextMock.switchContext).not.toHaveBeenCalled();
      }
    });

    it('usa o jogoId do contexto ativo, não um valor fixo', async () => {
      const { contextMock } = await renderComponente(true, 42);

      const btn = screen.getByTestId('btn-voltar-mestre');
      fireEvent.click(btn);

      expect(contextMock.switchContext).toHaveBeenCalledWith('42-MESTRE');
    });
  });
});
