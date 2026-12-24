import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { of, throwError } from 'rxjs';
import { ContextService } from './context.service';
import { AuthService, UserInfo } from '@services/auth.service';
import { CurrentGameService } from './current-game.service';
import { JogoContextoApiService } from './api/jogo-contexto-api.service';

// ============================================================
// Helpers de mock
// ============================================================

function criarAuthServiceMock(user: UserInfo | null = null) {
  const userSignal = signal<UserInfo | null>(user);
  return {
    currentUser: userSignal.asReadonly(),
    setUser: (u: UserInfo | null) => userSignal.set(u),
    isAuthenticated: signal(user !== null).asReadonly(),
    isMestre: signal(false).asReadonly(),
    isJogador: signal(false).asReadonly(),
    getUserInfo: vi.fn().mockReturnValue(of(user)),
  };
}

function criarCurrentGameServiceMock() {
  return {
    selectGame: vi.fn(),
    clearGame: vi.fn(),
    currentGameId: signal<number | null>(null).asReadonly(),
    hasCurrentGame: signal(false).asReadonly(),
    currentGame: signal(null).asReadonly(),
    availableGames: signal([]).asReadonly(),
  };
}

function criarRouterMock() {
  return {
    navigate: vi.fn(),
  };
}

function criarJogoContextoApiMock() {
  return {
    entrarComoJogador: vi.fn().mockReturnValue(of(undefined)),
    sairComoJogador: vi.fn().mockReturnValue(of(undefined)),
  };
}

// ============================================================
// Stubs de UserInfo
// ============================================================

const adminSemJogos: UserInfo = {
  name: 'Admin User',
  email: 'admin@test.com',
  tipoUsuario: 'ADMIN',
  jogos: [],
};

const adminComJogos: UserInfo = {
  name: 'Admin User',
  email: 'admin@test.com',
  tipoUsuario: 'ADMIN',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
    { jogoId: 20, jogoNome: 'Campanha B', roles: ['JOGADOR'], statusParticipacao: 'APROVADO' },
  ],
};

const mestreEmDoisJogos: UserInfo = {
  name: 'Mestre User',
  email: 'mestre@test.com',
  tipoUsuario: 'MESTRE',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
    { jogoId: 20, jogoNome: 'Campanha B', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
  ],
};

const jogadorEmUmJogo: UserInfo = {
  name: 'Jogador User',
  email: 'jogador@test.com',
  tipoUsuario: 'JOGADOR',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['JOGADOR'], statusParticipacao: 'APROVADO' },
  ],
};

const mestreEJogadorNoMesmoJogo: UserInfo = {
  name: 'Dual Role User',
  email: 'dual@test.com',
  tipoUsuario: 'MESTRE',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE', 'JOGADOR'], statusParticipacao: 'APROVADO' },
  ],
};

// ============================================================
// Testes
// ============================================================

describe('ContextService', () => {
  let service: ContextService;
  let authMock: ReturnType<typeof criarAuthServiceMock>;
  let currentGameMock: ReturnType<typeof criarCurrentGameServiceMock>;
  let routerMock: ReturnType<typeof criarRouterMock>;
  let jogoContextoApiMock: ReturnType<typeof criarJogoContextoApiMock>;

  function configurarTestBed(user: UserInfo | null = null, contextKey: string | null = null) {
    authMock = criarAuthServiceMock(user);
    currentGameMock = criarCurrentGameServiceMock();
    routerMock = criarRouterMock();
    jogoContextoApiMock = criarJogoContextoApiMock();

    sessionStorage.clear();
    if (contextKey !== null) {
      sessionStorage.setItem('contextKey', contextKey);
    }

    TestBed.configureTestingModule({
      providers: [
        ContextService,
        { provide: AuthService, useValue: authMock },
        { provide: CurrentGameService, useValue: currentGameMock },
        { provide: Router, useValue: routerMock },
        { provide: JogoContextoApiService, useValue: jogoContextoApiMock },
      ],
    });

    service = TestBed.inject(ContextService);
  }

  afterEach(() => {
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  // ============================================================
  // contextOptions
  // ============================================================

  describe('contextOptions()', () => {
    it('retorna lista vazia quando usuário é null', () => {
      configurarTestBed(null);

      expect(service.contextOptions()).toHaveLength(0);
    });

    it('ADMIN sem jogos → 1 opção (admin)', () => {
      configurarTestBed(adminSemJogos);

      const opts = service.contextOptions();

      expect(opts).toHaveLength(1);
      expect(opts[0].key).toBe('admin');
      expect(opts[0].type).toBe('ADMIN');
      expect(opts[0].tagSeverity).toBe('danger');
    });

    it('ADMIN com 2 jogos → 3 opções (admin + 2 jogos)', () => {
      configurarTestBed(adminComJogos);

      const opts = service.contextOptions();

      expect(opts).toHaveLength(3);
      expect(opts[0].key).toBe('admin');
      expect(opts[1].key).toBe('10-MESTRE');
      expect(opts[2].key).toBe('20-JOGADOR');
    });

    it('MESTRE em 2 jogos → 2 opções (sem admin)', () => {
      configurarTestBed(mestreEmDoisJogos);

      const opts = service.contextOptions();

      expect(opts).toHaveLength(2);
      expect(opts.every(o => o.type === 'MESTRE')).toBe(true);
      expect(opts[0].key).toBe('10-MESTRE');
      expect(opts[1].key).toBe('20-MESTRE');
    });

    it('JOGADOR em 1 jogo → 1 opção (sem admin)', () => {
      configurarTestBed(jogadorEmUmJogo);

      const opts = service.contextOptions();

      expect(opts).toHaveLength(1);
      expect(opts[0].key).toBe('10-JOGADOR');
      expect(opts[0].type).toBe('JOGADOR');
      expect(opts[0].tagSeverity).toBe('info');
    });

    it('usuário com roles MESTRE e JOGADOR no mesmo jogo → 2 opções para o jogo', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo);

      const opts = service.contextOptions();

      expect(opts).toHaveLength(2);
      expect(opts[0].key).toBe('10-MESTRE');
      expect(opts[1].key).toBe('10-JOGADOR');
    });
  });

  // ============================================================
  // activeContext
  // ============================================================

  describe('activeContext()', () => {
    it('retorna null quando não há opções', () => {
      configurarTestBed(null);

      expect(service.activeContext()).toBeNull();
    });

    it('retorna a primeira opção por padrão (sem contextKey no sessionStorage)', () => {
      configurarTestBed(adminSemJogos);

      expect(service.activeContext()?.key).toBe('admin');
    });

    it('retorna a opção cujo key está no sessionStorage', () => {
      configurarTestBed(mestreEmDoisJogos, '10-MESTRE');

      expect(service.activeContext()?.key).toBe('10-MESTRE');
    });

    it('faz fallback para a primeira opção se contextKey não existe na lista', () => {
      configurarTestBed(mestreEmDoisJogos, 'chave-inexistente');

      // Fallback para primeira opção da lista
      expect(service.activeContext()?.key).toBe('10-MESTRE');
    });
  });

  // ============================================================
  // activeRole
  // ============================================================

  describe('activeRole()', () => {
    it('retorna null quando não há contextos', () => {
      configurarTestBed(null);

      expect(service.activeRole()).toBeNull();
    });

    it('retorna ADMIN para contexto admin', () => {
      configurarTestBed(adminSemJogos);

      expect(service.activeRole()).toBe('ADMIN');
    });

    it('retorna MESTRE para contexto de mestre em jogo', () => {
      configurarTestBed(mestreEmDoisJogos, '10-MESTRE');

      expect(service.activeRole()).toBe('MESTRE');
    });

    it('retorna JOGADOR para contexto de jogador em jogo', () => {
      configurarTestBed(jogadorEmUmJogo);

      expect(service.activeRole()).toBe('JOGADOR');
    });
  });

  // ============================================================
  // hasMultipleContexts
  // ============================================================

  describe('hasMultipleContexts()', () => {
    it('retorna false quando há 0 ou 1 contexto', () => {
      configurarTestBed(jogadorEmUmJogo);

      expect(service.hasMultipleContexts()).toBe(false);
    });

    it('retorna true quando há 2 ou mais contextos', () => {
      configurarTestBed(mestreEmDoisJogos);

      expect(service.hasMultipleContexts()).toBe(true);
    });
  });

  // ============================================================
  // isAdminMode
  // ============================================================

  describe('isAdminMode()', () => {
    it('retorna true quando contexto ativo é ADMIN', () => {
      configurarTestBed(adminSemJogos);

      expect(service.isAdminMode()).toBe(true);
    });

    it('retorna false quando contexto ativo é MESTRE', () => {
      configurarTestBed(mestreEmDoisJogos);

      expect(service.isAdminMode()).toBe(false);
    });
  });

  // ============================================================
  // isAdminInAlternateContext
  // ============================================================

  describe('isAdminInAlternateContext()', () => {
    it('retorna false quando usuário não é ADMIN', () => {
      configurarTestBed(mestreEmDoisJogos);

      expect(service.isAdminInAlternateContext()).toBe(false);
    });

    it('retorna false quando ADMIN está no contexto admin', () => {
      configurarTestBed(adminSemJogos);

      // Admin sem jogos → contexto ativo é admin
      expect(service.isAdminInAlternateContext()).toBe(false);
    });

    it('retorna true quando ADMIN está em contexto alternativo (MESTRE em jogo)', () => {
      configurarTestBed(adminComJogos, '10-MESTRE');

      expect(service.isAdminInAlternateContext()).toBe(true);
    });
  });

  // ============================================================
  // isSimulatingJogador
  // ============================================================

  describe('isSimulatingJogador()', () => {
    it('retorna false quando contexto não é JOGADOR', () => {
      configurarTestBed(mestreEmDoisJogos);

      expect(service.isSimulatingJogador()).toBe(false);
    });

    it('retorna false quando usuário é JOGADOR puro (não simula)', () => {
      configurarTestBed(jogadorEmUmJogo);

      expect(service.isSimulatingJogador()).toBe(false);
    });

    it('retorna true quando ADMIN está em contexto JOGADOR', () => {
      configurarTestBed(adminComJogos, '20-JOGADOR');

      expect(service.isSimulatingJogador()).toBe(true);
    });

    it('retorna true quando Mestre está em contexto JOGADOR no mesmo jogo', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo, '10-JOGADOR');

      expect(service.isSimulatingJogador()).toBe(true);
    });
  });

  // ============================================================
  // switchContext
  // ============================================================

  describe('switchContext()', () => {
    it('não faz nada quando a chave não existe nas opções', () => {
      configurarTestBed(adminSemJogos);

      service.switchContext('chave-invalida');

      expect(routerMock.navigate).not.toHaveBeenCalled();
      expect(sessionStorage.getItem('contextKey')).toBeNull();
    });

    it('navega para /admin/usuarios ao trocar para contexto admin', () => {
      configurarTestBed(adminSemJogos);

      service.switchContext('admin');

      expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/usuarios']);
      expect(sessionStorage.getItem('contextKey')).toBe('admin');
    });

    it('navega para /mestre/dashboard ao trocar para contexto MESTRE', () => {
      configurarTestBed(mestreEmDoisJogos);

      service.switchContext('10-MESTRE');

      expect(routerMock.navigate).toHaveBeenCalledWith(['/mestre/dashboard']);
      expect(sessionStorage.getItem('contextKey')).toBe('10-MESTRE');
    });

    it('navega para /jogador/fichas ao trocar para contexto JOGADOR', () => {
      configurarTestBed(jogadorEmUmJogo);

      service.switchContext('10-JOGADOR');

      expect(routerMock.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
      expect(sessionStorage.getItem('contextKey')).toBe('10-JOGADOR');
    });

    it('atualiza o jogo atual ao trocar para contexto com jogoId', () => {
      configurarTestBed(mestreEmDoisJogos);

      service.switchContext('20-MESTRE');

      expect(currentGameMock.selectGame).toHaveBeenCalledWith(20);
    });

    it('atualiza o sessionStorage ao trocar de contexto', () => {
      configurarTestBed(mestreEmDoisJogos);
      sessionStorage.setItem('contextKey', '10-MESTRE');

      service.switchContext('20-MESTRE');

      expect(sessionStorage.getItem('contextKey')).toBe('20-MESTRE');
    });

    it('activeContext() reflete o novo contexto após switchContext()', () => {
      configurarTestBed(mestreEmDoisJogos);

      service.switchContext('20-MESTRE');

      expect(service.activeContext()?.key).toBe('20-MESTRE');
      expect(service.activeRole()).toBe('MESTRE');
    });

    describe('fluxo entrarComoJogador — opção JOGADOR ainda não existe', () => {
      it('chama entrarComoJogador() quando key termina em -JOGADOR e opção não existe', () => {
        // Mestre em jogo 10, sem opção JOGADOR ainda
        configurarTestBed(mestreEmDoisJogos);

        service.switchContext('10-JOGADOR');

        expect(jogoContextoApiMock.entrarComoJogador).toHaveBeenCalledWith(10);
      });

      it('após entrarComoJogador() retornar com sucesso, chama getUserInfo() e re-tenta switchContext', () => {
        configurarTestBed(mestreEmDoisJogos);

        // getUserInfo retorna usuário com role JOGADOR adicionado
        const userComJogador: UserInfo = {
          ...mestreEmDoisJogos,
          jogos: [
            { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE', 'JOGADOR'], statusParticipacao: 'APROVADO' },
            { jogoId: 20, jogoNome: 'Campanha B', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
          ],
        };
        authMock.getUserInfo.mockReturnValue(
          of(userComJogador).pipe(
            // Simula que setCurrentUser é chamado — atualiza o signal manualmente
          )
        );
        // Simula que após getUserInfo o signal é atualizado (tap no auth.service real)
        authMock.getUserInfo.mockImplementation(() => {
          authMock.setUser(userComJogador);
          return of(userComJogador);
        });

        service.switchContext('10-JOGADOR');

        expect(authMock.getUserInfo).toHaveBeenCalled();
        // Após getUserInfo, o switchContext re-tentado deve navegar para /jogador/fichas
        expect(routerMock.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
      });

      it('em caso de erro em entrarComoJogador(), também chama getUserInfo() e re-tenta switchContext', () => {
        configurarTestBed(mestreEmDoisJogos);

        jogoContextoApiMock.entrarComoJogador.mockReturnValue(
          throwError(() => ({ status: 409 }))
        );

        const userComJogador: UserInfo = {
          ...mestreEmDoisJogos,
          jogos: [
            { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE', 'JOGADOR'], statusParticipacao: 'APROVADO' },
            { jogoId: 20, jogoNome: 'Campanha B', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
          ],
        };
        authMock.getUserInfo.mockImplementation(() => {
          authMock.setUser(userComJogador);
          return of(userComJogador);
        });

        service.switchContext('10-JOGADOR');

        expect(authMock.getUserInfo).toHaveBeenCalled();
        expect(routerMock.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
      });

      it('não chama entrarComoJogador() quando key termina em -JOGADOR e opção já existe', () => {
        // mestreEJogadorNoMesmoJogo já tem as duas opções
        configurarTestBed(mestreEJogadorNoMesmoJogo);

        service.switchContext('10-JOGADOR');

        expect(jogoContextoApiMock.entrarComoJogador).not.toHaveBeenCalled();
        expect(routerMock.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
      });

      it('não chama entrarComoJogador() para chave inválida sem -JOGADOR sufixo', () => {
        configurarTestBed(mestreEmDoisJogos);

        service.switchContext('abc-INVALIDA');

        expect(jogoContextoApiMock.entrarComoJogador).not.toHaveBeenCalled();
        expect(routerMock.navigate).not.toHaveBeenCalled();
      });
    });
  });
});
