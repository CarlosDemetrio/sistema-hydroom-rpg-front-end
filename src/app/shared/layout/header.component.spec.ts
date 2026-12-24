/**
 * HeaderComponent (layout) — um seletor de contexto só, em todos os tamanhos de tela.
 */

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of } from 'rxjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { HeaderComponent } from './header.component';
import { AuthService, UserInfo } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { ContextService, ContextOption } from '@core/services/context.service';
import { GuiaService } from '@shared/ajuda/guia.service';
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
    activeContext: signal<ContextOption | null>(active).asReadonly(),
    activeRole: signal(active?.type ?? null).asReadonly(),
    ehMestreAtivo: signal(active?.type === 'MESTRE' || active?.type === 'ADMIN').asReadonly(),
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

const ctxJogadorOpt: ContextOption = {
  key: '2-JOGADOR',
  type: 'JOGADOR',
  jogoId: 2,
  label: 'Outra Mesa',
  tagLabel: 'Jogador',
  tagSeverity: 'info',
  tagIcon: 'pi pi-user',
};

describe('HeaderComponent', () => {
  // O jsdom não tem matchMedia, que o PrimeNG consulta ao abrir a lista.
  beforeAll(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterAll(() => vi.unstubAllGlobals());

  async function abrir(user: UserInfo | null, opcoes: ContextOption[] = [], ativo: string | null = null) {
    const contexto = createMockContextService(opcoes, ativo);
    if (!ativo) contexto.activeContext = signal<ContextOption | null>(null).asReadonly();
    const jogos = createMockJogoBusinessService();
    const jogoAtual = createMockCurrentGameService();
    const resultado = await render(HeaderComponent, {
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: createMockAuthService(user) },
        { provide: CurrentGameService, useValue: jogoAtual },
        { provide: JogoBusinessService, useValue: jogos },
        { provide: ContextService, useValue: contexto },
      ],
    });
    await resultado.fixture.whenStable();
    resultado.fixture.detectChanges();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { ...resultado, contexto, jogos, jogoAtual, navegar };
  }

  const seletor = () => document.querySelector<HTMLElement>('p-select')!;
  const abrirSeletor = async (fixture: ComponentFixture<unknown>) => {
    fireEvent.click(seletor());
    fixture.detectChanges();
    await fixture.whenStable();
  };

  it('carrega os jogos de qualquer pessoa conectada, inclusive o Jogador', async () => {
    const { jogos, jogoAtual } = await abrir(jogadorMock);

    expect(jogos.loadJogos).toHaveBeenCalledOnce();
    expect(jogoAtual.reconcileSelection).toHaveBeenCalled();
  });

  it('não carrega jogos sem sessão', async () => {
    const { jogos } = await abrir(null);

    expect(jogos.loadJogos).not.toHaveBeenCalled();
    expect(seletor()).toBeNull();
  });

  it('mostra o nome do jogo e o papel uma vez só', async () => {
    await abrir(mestreMock, [ctxMestreOpt], '1-MESTRE');

    expect(screen.getAllByText('Campanha dos Heróis')).toHaveLength(1);
    expect(screen.getAllByText('Mestre')).toHaveLength(1);
    expect(screen.queryByText(/Jogo atual/i)).toBeNull();
  });

  it('o seletor não some em nenhuma largura', async () => {
    await abrir(jogadorMock, [ctxJogadorOpt], '2-JOGADOR');

    for (let e: HTMLElement | null = seletor(); e; e = e.parentElement) {
      expect(e.classList.contains('hidden')).toBe(false);
    }
  });

  it('trocar o contexto usa o ContextService', async () => {
    const { contexto, fixture } = await abrir(mestreMock, [ctxMestreOpt, ctxJogadorOpt], '1-MESTRE');

    await abrirSeletor(fixture);
    fireEvent.click(screen.getByText('Outra Mesa'));

    expect(contexto.switchContext).toHaveBeenCalledExactlyOnceWith('2-JOGADOR');
  });

  it.each([
    ['Mestre', mestreMock, true],
    ['Admin', adminMock, true],
    ['Jogador', jogadorMock, false],
  ] as const)('%s: rodapé do seletor com "Encontrar jogo" e, se puder, "Criar jogo"', async (_p, user, cria) => {
    const { navegar, fixture } = await abrir(user);

    await abrirSeletor(fixture);
    expect(screen.queryByRole('button', { name: 'Criar jogo', hidden: true }) !== null).toBe(cria);
    fireEvent.click(screen.getByRole('button', { name: 'Encontrar jogo', hidden: true }));

    expect(navegar).toHaveBeenCalledWith(['/jogador/jogos']);
  });

  it('sem jogo escolhido, convida a escolher', async () => {
    await abrir(mestreMock, [ctxMestreOpt, ctxJogadorOpt]);

    expect(screen.getByText('Escolha o jogo')).toBeTruthy();
  });

  it.each([
    ['mestre', mestreMock, ctxMestreOpt],
    // O papel é o do jogo atual, e não o do cadastro.
    ['jogador', mestreMock, ctxJogadorOpt],
  ] as const)('"Primeiros passos" fica antes de "Sair" e abre o guia de %s na home', async (papel, user, opcao) => {
    const { navegar, fixture } = await abrir(user, [opcao], opcao.key);
    const guia = TestBed.inject(GuiaService);
    fireEvent.click(screen.getByRole('button', { name: 'Menu do usuário' }));
    fixture.detectChanges();
    await fixture.whenStable();

    const itens = Array.from(document.querySelectorAll('.menu-usuario .p-menu-item-label')).map(e => e.textContent?.trim());
    expect(itens.slice(-2)).toEqual(['Primeiros passos', 'Sair']);
    fireEvent.click(screen.getByText('Primeiros passos'));

    expect(guia.visivel()).toBe(true);
    expect(guia.papel()).toBe(papel);
    expect(navegar).toHaveBeenCalledExactlyOnceWith(['/dashboard']);
  });
});
