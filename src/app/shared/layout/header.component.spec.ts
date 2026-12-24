/**
 * HeaderComponent (layout) — Spec
 *
 * Cobre comportamentos do header após S027-T9:
 * - shouldShowGameSelector(): exibe seletor de jogo para Mestre sem multi-contexto
 * - Seletor "Visualizar como" substituído pelo ContextService
 * - Badge ADM visível quando admin está em contexto alternativo
 * - Widget estático de contexto único
 *
 * Nota: hasBothRoles() foi removido em S027-T9 (substituído por ContextService).
 */

import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { render, screen } from '@testing-library/angular';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { HeaderComponent } from './header.component';
import { AuthService, UserInfo } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { ContextService, ContextOption } from '@core/services/context.service';
import { JogoResumo } from '@core/models/jogo.model';

// ================================================================
// Helpers
// ================================================================

function createMockAuthService(userOverride: UserInfo | null = null) {
  const currentUserSignal = signal<UserInfo | null>(userOverride);
  return {
    currentUser: currentUserSignal.asReadonly(),
    isAuthenticated: signal(userOverride !== null).asReadonly(),
    isMestre: signal(userOverride?.role === 'MESTRE' || userOverride?.tipoUsuario === 'ADMIN').asReadonly(),
    isJogador: signal(userOverride?.role === 'JOGADOR' && userOverride?.tipoUsuario !== 'ADMIN').asReadonly(),
    login: vi.fn(),
    logout: vi.fn().mockReturnValue({ subscribe: vi.fn() }),
  };
}

function createMockContextService(
  options: ContextOption[] = [],
  activeKey: string | null = null
) {
  const opts = options;
  const active = activeKey ? opts.find(o => o.key === activeKey) ?? opts[0] ?? null : opts[0] ?? null;
  return {
    contextOptions: signal(opts).asReadonly(),
    activeContext: signal(active).asReadonly(),
    activeRole: signal(active?.type ?? null).asReadonly(),
    hasMultipleContexts: signal(opts.length > 1).asReadonly(),
    isAdminMode: signal(active?.type === 'ADMIN').asReadonly(),
    isAdminInAlternateContext: signal(
      !!active && active.type !== 'ADMIN' && opts.some(o => o.type === 'ADMIN')
    ).asReadonly(),
    isSimulatingJogador: signal(false).asReadonly(),
    switchContext: vi.fn(),
  };
}

const mestreMock: UserInfo = {
  nome: 'Carlos Mestre',
  email: 'mestre@example.com',
  role: 'MESTRE',
};

const jogadorMock: UserInfo = {
  nome: 'Ana Jogadora',
  email: 'jogadora@example.com',
  role: 'JOGADOR',
};

const adminMock: UserInfo = {
  nome: 'Admin User',
  email: 'admin@example.com',
  tipoUsuario: 'ADMIN',
};

const jogoAtualMock: JogoResumo = {
  id: 1,
  nome: 'Campanha dos Heróis',
  descricao: 'Uma grande aventura',
  totalParticipantes: 5,
  ativo: true,
  meuRole: 'MESTRE',
};

const ctxMestreOpt: ContextOption = {
  key: '1-MESTRE',
  type: 'MESTRE',
  jogoId: 1,
  label: 'Campanha dos Heróis',
  tagLabel: 'Mestre',
  tagSeverity: 'warn',
  tagIcon: 'pi pi-crown',
};

function createMockCurrentGameService(
  currentGame: JogoResumo | null = null,
  availableGames: JogoResumo[] = []
) {
  return {
    currentGame: signal(currentGame).asReadonly(),
    currentGameId: signal(currentGame?.id ?? null).asReadonly(),
    availableGames: signal(availableGames).asReadonly(),
    hasCurrentGame: signal(currentGame !== null).asReadonly(),
    selectGame: vi.fn(),
    clearGame: vi.fn(),
    reconcileSelection: vi.fn(),
  };
}

function createMockJogoBusinessService() {
  return {
    loadJogos: vi.fn().mockReturnValue(of([])),
    jogos: signal<JogoResumo[]>([]).asReadonly(),
  };
}

// ================================================================
// Testes — shouldShowGameSelector()
// ================================================================

describe('HeaderComponent — shouldShowGameSelector()', () => {
  it('retorna true para Mestre sem múltiplos contextos', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: createMockAuthService(mestreMock) },
        { provide: CurrentGameService, useValue: createMockCurrentGameService() },
        { provide: JogoBusinessService, useValue: createMockJogoBusinessService() },
        { provide: ContextService, useValue: createMockContextService([ctxMestreOpt], '1-MESTRE') },
      ],
    });

    const comp = TestBed.createComponent(HeaderComponent).componentInstance;
    expect(comp.shouldShowGameSelector()).toBe(true);
  });

  it('retorna false para Jogador (não tem acesso a seletor de jogo)', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: createMockAuthService(jogadorMock) },
        { provide: CurrentGameService, useValue: createMockCurrentGameService() },
        { provide: JogoBusinessService, useValue: createMockJogoBusinessService() },
        { provide: ContextService, useValue: createMockContextService() },
      ],
    });

    const comp = TestBed.createComponent(HeaderComponent).componentInstance;
    expect(comp.shouldShowGameSelector()).toBe(false);
  });
});

// ================================================================
// Testes — template
// ================================================================

describe('HeaderComponent — template', () => {
  async function renderWithUser(
    user: UserInfo | null,
    options?: {
      currentGameService?: ReturnType<typeof createMockCurrentGameService>;
      jogoBusinessService?: ReturnType<typeof createMockJogoBusinessService>;
      contextService?: ReturnType<typeof createMockContextService>;
    }
  ) {
    const mockAuth = createMockAuthService(user);
    const mockCurrentGame = options?.currentGameService ?? createMockCurrentGameService();
    const mockJogoBusiness = options?.jogoBusinessService ?? createMockJogoBusinessService();
    const mockContext = options?.contextService ?? createMockContextService();
    return render(HeaderComponent, {
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: mockAuth },
        { provide: CurrentGameService, useValue: mockCurrentGame },
        { provide: JogoBusinessService, useValue: mockJogoBusiness },
        { provide: ContextService, useValue: mockContext },
      ],
    });
  }

  it('não exibe seletor "Visualizar como" (foi substituído por ContextService)', async () => {
    await renderWithUser(mestreMock);
    expect(screen.queryByText(/Visualizar como/i)).toBeNull();
  });

  it('não exibe seletor "Visualizar como" para usuário JOGADOR', async () => {
    await renderWithUser(jogadorMock);
    expect(screen.queryByText(/Visualizar como/i)).toBeNull();
  });

  it('não exibe seletor "Visualizar como" quando não autenticado', async () => {
    await renderWithUser(null);
    expect(screen.queryByText(/Visualizar como/i)).toBeNull();
  });

  it('exibe o contexto de jogo atual para usuário MESTRE (único contexto)', async () => {
    await renderWithUser(mestreMock, {
      currentGameService: createMockCurrentGameService(jogoAtualMock, [jogoAtualMock]),
      contextService: createMockContextService([ctxMestreOpt], '1-MESTRE'),
    });

    expect(screen.getByText(/Jogo atual/i)).toBeTruthy();
    // "Campanha dos Heróis" aparece tanto no seletor de jogo quanto no widget de contexto
    expect(screen.getAllByText('Campanha dos Heróis').length).toBeGreaterThan(0);
  });

  it('não exibe contexto de jogo atual para usuário JOGADOR', async () => {
    await renderWithUser(jogadorMock, {
      currentGameService: createMockCurrentGameService(jogoAtualMock, [jogoAtualMock]),
      contextService: createMockContextService(),
    });

    expect(screen.queryByText(/Jogo atual/i)).toBeNull();
  });

  it('exibe tag do contexto único (widget estático) quando há apenas 1 contexto', async () => {
    const ctxJogadorOpt: ContextOption = {
      key: '1-JOGADOR',
      type: 'JOGADOR',
      jogoId: 1,
      label: 'Campanha dos Heróis',
      tagLabel: 'Jogador',
      tagSeverity: 'info',
      tagIcon: 'pi pi-user',
    };

    await renderWithUser(jogadorMock, {
      contextService: createMockContextService([ctxJogadorOpt], '1-JOGADOR'),
    });

    expect(screen.getByText('Jogador')).toBeTruthy();
  });
});
