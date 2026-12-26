import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { vi, describe, it, expect, afterEach } from 'vitest';
import { of, throwError } from 'rxjs';
import { ContextService } from './context.service';
import { CONTA_TROCADA } from './dono-da-aba';
import { AuthService, UserInfo } from '@services/auth.service';
import { CurrentGameService } from './current-game.service';
import { ToastService } from '@services/toast.service';
import { JogosStore } from '@core/stores/jogos.store';
import { JogoContextoApiService } from './api/jogo-contexto-api.service';

// ============================================================
// Helpers de mock
// ============================================================

function criarAuthServiceMock(user: UserInfo | null = null) {
  const userSignal = signal<UserInfo | null>(user);
  const saiu = signal(false);
  return {
    saiu,
    currentUser: userSignal.asReadonly(),
    setUser: (u: UserInfo | null) => userSignal.set(u),
    isAuthenticated: signal(user !== null).asReadonly(),
    isMestre: signal(false).asReadonly(),
    isJogador: signal(false).asReadonly(),
    getUserInfo: vi.fn().mockReturnValue(of(user)),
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
  nome: 'Admin User',
  email: 'admin@test.com',
  tipoUsuario: 'ADMIN',
  jogos: [],
};

const adminComJogos: UserInfo = {
  nome: 'Admin User',
  email: 'admin@test.com',
  tipoUsuario: 'ADMIN',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
    { jogoId: 20, jogoNome: 'Campanha B', roles: ['JOGADOR'], statusParticipacao: 'APROVADO' },
  ],
};

const mestreEmDoisJogos: UserInfo = {
  nome: 'Mestre User',
  email: 'mestre@test.com',
  tipoUsuario: 'USUARIO',
  role: 'MESTRE',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
    { jogoId: 20, jogoNome: 'Campanha B', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
  ],
};

const jogadorEmUmJogo: UserInfo = {
  nome: 'Jogador User',
  email: 'jogador@test.com',
  tipoUsuario: 'USUARIO',
  role: 'JOGADOR',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['JOGADOR'], statusParticipacao: 'APROVADO' },
  ],
};

const mestreEJogadorNoMesmoJogo: UserInfo = {
  nome: 'Dual Role User',
  email: 'dual@test.com',
  tipoUsuario: 'USUARIO',
  role: 'MESTRE',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE', 'JOGADOR'], statusParticipacao: 'APROVADO' },
  ],
};

const jogadorPendente: UserInfo = {
  ...jogadorEmUmJogo,
  jogos: [
    { jogoId: 10, jogoNome: 'Pendente', roles: ['JOGADOR'], statusParticipacao: 'PENDENTE' },
    { jogoId: 11, jogoNome: 'Recusado', roles: ['JOGADOR'], statusParticipacao: 'REJEITADO' },
    { jogoId: 12, jogoNome: 'Banido', roles: ['JOGADOR'], statusParticipacao: 'BANIDO' },
  ],
};

const mestreEmUmJogadorEmOutro: UserInfo = {
  nome: 'Misto',
  email: 'misto@test.com',
  tipoUsuario: 'USUARIO',
  role: 'MESTRE',
  jogos: [
    { jogoId: 10, jogoNome: 'Campanha A', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
    { jogoId: 20, jogoNome: 'Campanha B', roles: ['JOGADOR'], statusParticipacao: 'APROVADO' },
  ],
};

// ============================================================
// Testes
// ============================================================

describe('ContextService', () => {
  let service: ContextService;
  let authMock: ReturnType<typeof criarAuthServiceMock>;
  let jogoAtual: CurrentGameService;
  let routerMock: ReturnType<typeof criarRouterMock>;
  let jogoContextoApiMock: ReturnType<typeof criarJogoContextoApiMock>;
  let toastMock: { error: ReturnType<typeof vi.fn> };

  /** Usa o CurrentGameService de verdade: o que se prova aqui é que os dois não divergem. */
  function configurarTestBed(
    user: UserInfo | null = null,
    salvo: { jogo?: number; papel?: string; modoAdmin?: boolean } = {},
  ) {
    authMock = criarAuthServiceMock(user);
    routerMock = criarRouterMock();
    jogoContextoApiMock = criarJogoContextoApiMock();
    toastMock = { error: vi.fn() };

    sessionStorage.clear();
    localStorage.clear();
    if (salvo.jogo) localStorage.setItem('currentGameId', String(salvo.jogo));
    if (salvo.papel) sessionStorage.setItem('papelPreferido', salvo.papel);
    if (salvo.modoAdmin !== undefined) sessionStorage.setItem('modoAdmin', String(salvo.modoAdmin));

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authMock },
        { provide: Router, useValue: routerMock },
        { provide: ToastService, useValue: toastMock },
        { provide: JogoContextoApiService, useValue: jogoContextoApiMock },
      ],
    });

    service = TestBed.inject(ContextService);
    jogoAtual = TestBed.inject(CurrentGameService);
    TestBed.inject(JogosStore).setJogos((user?.jogos ?? []).map(j => ({
      id: j.jogoId, nome: j.jogoNome, descricao: null, totalParticipantes: 1, ativo: true, meuRole: 'MESTRE',
    })));
    TestBed.tick();
  }

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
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
      expect(opts[0].tagSeverity).toBe('secondary');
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
      expect(opts[0].tagSeverity).toBe('secondary');
    });

    it('usuário com roles MESTRE e JOGADOR no mesmo jogo → 2 opções para o jogo', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo);

      const opts = service.contextOptions();

      expect(opts).toHaveLength(2);
      expect(opts[0].key).toBe('10-MESTRE');
      expect(opts[1].key).toBe('10-JOGADOR');
    });

    it('ignora participação pendente, recusada ou banida', () => {
      configurarTestBed(jogadorPendente);

      expect(service.contextOptions()).toHaveLength(0);
      expect(jogoAtual.availableGames()).toHaveLength(0);
      expect(jogoAtual.currentGameId()).toBeNull();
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

    it('ADMIN começa no contexto de administrador', () => {
      configurarTestBed(adminComJogos, { jogo: 10 });

      expect(service.activeContext()?.key).toBe('admin');
    });

    it('usa o jogo atual salvo', () => {
      configurarTestBed(mestreEmDoisJogos, { jogo: 20 });

      expect(service.activeContext()?.key).toBe('20-MESTRE');
    });

    it('com um único jogo, ele já é o contexto', () => {
      configurarTestBed(jogadorEmUmJogo);

      expect(service.activeContext()?.key).toBe('10-JOGADOR');
      expect(jogoAtual.currentGameId()).toBe(10);
    });

    it('com vários jogos e nenhum escolhido, não inventa um: jogo e contexto ficam vazios', () => {
      configurarTestBed(mestreEmDoisJogos);

      expect(service.activeContext()).toBeNull();
      expect(jogoAtual.currentGameId()).toBeNull();
    });

    it('com os dois papéis no jogo, usa o preferido', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo, { papel: 'JOGADOR' });

      expect(service.activeContext()?.key).toBe('10-JOGADOR');
    });

    it('com os dois papéis e sem preferência, usa o papel do cadastro', () => {
      configurarTestBed({
        ...mestreEJogadorNoMesmoJogo,
        jogos: [{ jogoId: 10, jogoNome: 'Campanha A', roles: ['JOGADOR', 'MESTRE'], statusParticipacao: 'APROVADO' }],
      });

      expect(service.activeContext()?.key).toBe('10-MESTRE');
    });
  });

  // ============================================================
  // Fonte única
  // ============================================================

  describe('jogo atual e contexto nunca divergem', () => {
    it('selectGame muda o contexto e o papel', () => {
      configurarTestBed(mestreEmUmJogadorEmOutro, { jogo: 10 });
      expect(service.activeRole()).toBe('MESTRE');

      jogoAtual.selectGame(20);

      expect(service.activeContext()?.key).toBe('20-JOGADOR');
      expect(service.ehMestreAtivo()).toBe(false);
      expect(service.ehJogadorAtivo()).toBe(true);
    });

    it('selectGame tira o ADMIN do modo administrador', () => {
      configurarTestBed(adminComJogos);

      jogoAtual.selectGame(10);

      expect(service.activeContext()?.key).toBe('10-MESTRE');
      expect(service.isAdminInAlternateContext()).toBe(true);
    });

    it('switchContext muda o jogo atual', () => {
      configurarTestBed(mestreEmDoisJogos, { jogo: 10 });

      service.switchContext('20-MESTRE');

      expect(jogoAtual.currentGame()?.id).toBe(20);
      expect(service.activeContext()?.jogoId).toBe(20);
    });

    it('sobrevive ao F5: jogo, papel e modo admin voltam iguais', () => {
      configurarTestBed(adminComJogos, { jogo: 20, papel: 'JOGADOR', modoAdmin: false });

      expect(service.activeContext()?.key).toBe('20-JOGADOR');
    });

    it('logout apaga jogo, papel e modo admin', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo);
      service.switchContext('10-JOGADOR');
      TestBed.tick();

      authMock.setUser(null);
      authMock.saiu.set(true);
      TestBed.tick();

      expect(localStorage.getItem('currentGameId')).toBeNull();
      expect(sessionStorage.getItem('papelPreferido')).toBeNull();
      expect(sessionStorage.getItem('modoAdmin')).toBeNull();
      expect(jogoAtual.currentGameId()).toBeNull();
    });

    it('(FE-110) a aba passou para outra conta: o papel escolhido pela anterior não fica', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo);
      service.switchContext('10-JOGADOR');
      TestBed.tick();
      expect(service.activeContext()?.type).toBe('JOGADOR');

      TestBed.inject(CONTA_TROCADA).update((n) => n + 1);
      TestBed.tick();

      expect(service.activeContext()?.type).toBe('MESTRE');
    });

    it('sessão expirada mantém jogo e papel para depois do login', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo);
      service.switchContext('10-JOGADOR');
      TestBed.tick();

      authMock.setUser(null);
      TestBed.tick();

      expect(localStorage.getItem('currentGameId')).toBe('10');
      expect(sessionStorage.getItem('papelPreferido')).toBe('JOGADOR');
    });
  });

  describe('voltarAoJogo()', () => {
    it('sai do modo administrador e abre o jogo em que a pessoa estava', () => {
      configurarTestBed(adminComJogos, { jogo: 20, modoAdmin: true });
      expect(service.isAdminMode()).toBe(true);
      expect(service.temJogoParaVoltar()).toBe(true);

      service.voltarAoJogo();

      expect(service.activeContext()?.key).toBe('20-JOGADOR');
      expect(routerMock.navigate).toHaveBeenCalledExactlyOnceWith(['/jogador/fichas']);
    });

    it('sem jogo atual, leva à lista de jogos', () => {
      configurarTestBed(adminSemJogos, { modoAdmin: true });
      expect(service.temJogoParaVoltar()).toBe(false);

      service.voltarAoJogo();

      expect(routerMock.navigate).toHaveBeenCalledExactlyOnceWith(['/mestre/jogos']);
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

    it.each(['MESTRE', 'JOGADOR'] as const)('sem jogo, usa o papel do cadastro (%s)', (role) => {
      configurarTestBed({ nome: 'Novo', email: 'n@test.com', role, tipoUsuario: 'USUARIO', jogos: [] });

      expect(service.activeContext()).toBeNull();
      expect(service.activeRole()).toBe(role);
      expect(service.ehMestreAtivo()).toBe(role === 'MESTRE');
    });

    it('retorna ADMIN para contexto admin', () => {
      configurarTestBed(adminSemJogos);

      expect(service.activeRole()).toBe('ADMIN');
    });

    it('retorna MESTRE para contexto de mestre em jogo', () => {
      configurarTestBed(mestreEmDoisJogos, { jogo: 10, papel: 'MESTRE', modoAdmin: false });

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
      configurarTestBed(adminComJogos, { jogo: 10, papel: 'MESTRE', modoAdmin: false });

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
      configurarTestBed(adminComJogos, { jogo: 20, papel: 'JOGADOR', modoAdmin: false });

      expect(service.isSimulatingJogador()).toBe(true);
    });

    it('retorna true quando Mestre está em contexto JOGADOR no mesmo jogo', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo, { jogo: 10, papel: 'JOGADOR', modoAdmin: false });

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
      expect(jogoContextoApiMock.entrarComoJogador).not.toHaveBeenCalled();
    });

    it('navega para /admin/usuarios ao trocar para contexto admin', () => {
      configurarTestBed(adminComJogos, { jogo: 10, modoAdmin: false });

      service.switchContext('admin');

      expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/usuarios']);
      expect(service.isAdminMode()).toBe(true);
    });

    it('navega para /mestre/dashboard ao trocar para contexto MESTRE', () => {
      configurarTestBed(mestreEmDoisJogos);

      service.switchContext('10-MESTRE');

      expect(routerMock.navigate).toHaveBeenCalledWith(['/mestre/dashboard']);
      expect(service.activeContext()?.key).toBe('10-MESTRE');
    });

    it('navega para /jogador/fichas ao trocar para contexto JOGADOR', () => {
      configurarTestBed(jogadorEmUmJogo);

      service.switchContext('10-JOGADOR');

      expect(routerMock.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
    });

    it('selecionar() troca jogo e papel sem navegar', () => {
      configurarTestBed(mestreEJogadorNoMesmoJogo);
      const opcao = service.contextOptions().find(o => o.key === '10-JOGADOR')!;

      service.selecionar(opcao);

      expect(service.activeContext()?.key).toBe('10-JOGADOR');
      expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    describe('Mestre que ainda não é Jogador no jogo', () => {
      const comPapelJogador: UserInfo = {
        ...mestreEmDoisJogos,
        jogos: [
          { jogoId: 10, jogoNome: 'Campanha A', roles: ['JOGADOR', 'MESTRE'], statusParticipacao: 'APROVADO' },
          { jogoId: 20, jogoNome: 'Campanha B', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
        ],
      };

      it('entra como jogador, recarrega o usuário e troca de contexto', () => {
        configurarTestBed(mestreEmDoisJogos, { jogo: 10 });
        authMock.getUserInfo.mockImplementation(() => {
          authMock.setUser(comPapelJogador);
          return of(comPapelJogador);
        });

        service.switchContext('10-JOGADOR');

        expect(jogoContextoApiMock.entrarComoJogador).toHaveBeenCalledExactlyOnceWith(10);
        expect(service.activeContext()?.key).toBe('10-JOGADOR');
        expect(routerMock.navigate).toHaveBeenCalledWith(['/jogador/fichas']);
      });

      it('no erro da API, avisa com a mensagem do back e para', () => {
        configurarTestBed(mestreEmDoisJogos, { jogo: 10 });
        jogoContextoApiMock.entrarComoJogador.mockReturnValue(
          throwError(() => ({ status: 409, error: { message: 'Você já está inscrito como Jogador neste jogo.' } }))
        );

        service.switchContext('10-JOGADOR');

        expect(jogoContextoApiMock.entrarComoJogador).toHaveBeenCalledTimes(1);
        expect(authMock.getUserInfo).not.toHaveBeenCalled();
        expect(toastMock.error).toHaveBeenCalledExactlyOnceWith('Você já está inscrito como Jogador neste jogo.');
        expect(routerMock.navigate).not.toHaveBeenCalled();
        expect(service.activeContext()?.key).toBe('10-MESTRE');
      });

      it('se o papel não aparecer depois de recarregar, avisa e não repete a chamada', () => {
        configurarTestBed(mestreEmDoisJogos, { jogo: 10 });

        service.switchContext('10-JOGADOR');

        expect(jogoContextoApiMock.entrarComoJogador).toHaveBeenCalledTimes(1);
        expect(authMock.getUserInfo).toHaveBeenCalledTimes(1);
        expect(toastMock.error).toHaveBeenCalledTimes(1);
      });

      it('se recarregar o usuário falhar, avisa e para', () => {
        configurarTestBed(mestreEmDoisJogos, { jogo: 10 });
        authMock.getUserInfo.mockReturnValue(throwError(() => new Error('rede')));

        service.switchContext('10-JOGADOR');

        expect(authMock.getUserInfo).toHaveBeenCalledTimes(1);
        expect(toastMock.error).toHaveBeenCalledTimes(1);
      });

      it('não chama a API quando o papel já existe', () => {
        configurarTestBed(mestreEJogadorNoMesmoJogo);

        service.switchContext('10-JOGADOR');

        expect(jogoContextoApiMock.entrarComoJogador).not.toHaveBeenCalled();
      });
    });
  });
});
