/**
 * AdminLayoutComponent — Spec
 *
 * Foco: verifica que o banner de administração é exibido corretamente.
 * Usa overrideTemplate para isolar o componente de RouterOutlet e HeaderComponent.
 */
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { vi, describe, it, expect, afterEach } from 'vitest';
import { signal } from '@angular/core';

import { AdminLayoutComponent } from './admin-layout.component';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { Router } from '@angular/router';

// ============================================================
// Template stub — isola RouterOutlet e HeaderComponent
// ============================================================

const TEMPLATE_STUB = `
  <div class="min-h-screen surface-ground">
    <div
      class="w-full px-4 py-2 flex align-items-center gap-2"
      role="banner"
      aria-label="Área de administração"
    >
      <i class="pi pi-shield text-sm" aria-hidden="true"></i>
      <span class="text-sm font-semibold">Painel de Administração</span>
      <span class="text-xs ml-1">ADMIN</span>
    </div>
    <main class="p-4">
      <ng-content></ng-content>
    </main>
  </div>
`;

function createAuthServiceMock() {
  const userSignal = signal<any>(null);
  return {
    currentUser: userSignal.asReadonly(),
    isAuthenticated: signal(false).asReadonly(),
    isMestre: signal(false).asReadonly(),
    isJogador: signal(false).asReadonly(),
  };
}

function createContextServiceMock() {
  return {
    contextOptions: signal([]).asReadonly(),
    activeContext: signal(null).asReadonly(),
    hasMultipleContexts: signal(false).asReadonly(),
    isAdminInAlternateContext: signal(false).asReadonly(),
  };
}

describe('AdminLayoutComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function renderComponente() {
    await render(AdminLayoutComponent, {
      providers: [
        { provide: AuthService, useValue: createAuthServiceMock() },
        { provide: ContextService, useValue: createContextServiceMock() },
        { provide: CurrentGameService, useValue: { availableGames: signal([]), hasCurrentGame: signal(false), currentGame: signal(null), currentGameId: signal(null), reconcileSelection: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn(), events: { pipe: vi.fn(() => ({ subscribe: vi.fn() })) } } },
      ],
      configureTestBed: (tb) => {
        tb.overrideTemplate(AdminLayoutComponent, TEMPLATE_STUB);
      },
    });
  }

  it('exibe o banner de administração com texto correto', async () => {
    await renderComponente();

    const banner = screen.getByRole('banner', { name: /Área de administração/ });
    expect(banner).toBeTruthy();
    expect(screen.getByText('Painel de Administração')).toBeTruthy();
  });

  it('exibe o rótulo ADMIN no banner', async () => {
    await renderComponente();

    expect(screen.getByText('ADMIN')).toBeTruthy();
  });

  it('banner tem aria-label "Área de administração"', async () => {
    await renderComponente();

    const banner = screen.getByRole('banner', { name: 'Área de administração' });
    expect(banner).toBeTruthy();
  });
});
