import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { roleGuard } from './role.guard';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import type { UserInfo } from '@services/auth.service';
import type { ContextType } from '@core/services/context.service';

function buildRoute(data: Record<string, unknown> = {}) {
  return { data } as any;
}

function createAuthServiceMock(user: UserInfo | null) {
  const userSignal = signal<UserInfo | null>(user);
  return { currentUser: userSignal.asReadonly() };
}

function createContextServiceMock(role: ContextType | null) {
  const roleSignal = signal<ContextType | null>(role);
  return { activeRole: roleSignal.asReadonly() };
}

function createRouterMock() {
  return {
    createUrlTree: vi.fn((commands: any[]) => ({ commands }) as unknown as UrlTree),
  };
}

function runGuard(
  route: ReturnType<typeof buildRoute>,
  authService: ReturnType<typeof createAuthServiceMock>,
  contextService: ReturnType<typeof createContextServiceMock>,
  router: ReturnType<typeof createRouterMock>
): boolean | UrlTree {
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authService },
      { provide: ContextService, useValue: contextService },
      { provide: Router, useValue: router },
    ],
  });

  return TestBed.runInInjectionContext(() =>
    roleGuard(route, {} as any)
  ) as boolean | UrlTree;
}

describe('roleGuard', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.clearAllMocks();
  });

  it('redireciona para /login quando usuário não está autenticado', () => {
    const auth = createAuthServiceMock(null);
    const ctx = createContextServiceMock(null);
    const router = createRouterMock();

    const result = runGuard(buildRoute({ role: 'MESTRE' }), auth, ctx, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/login']);
    expect(result).toEqual({ commands: ['/login'] });
  });

  it('ADMIN bypassa qualquer role guard (retorna true)', () => {
    const auth = createAuthServiceMock({
      nome: 'Admin', email: 'admin@test.com', tipoUsuario: 'ADMIN'
    });
    const ctx = createContextServiceMock(null);
    const router = createRouterMock();

    const result = runGuard(buildRoute({ role: 'MESTRE' }), auth, ctx, router);

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  it('ADMIN bypassa roles (array) sem contexto ativo', () => {
    const auth = createAuthServiceMock({
      nome: 'Admin', email: 'admin@test.com', tipoUsuario: 'ADMIN'
    });
    const ctx = createContextServiceMock(null);
    const router = createRouterMock();

    const result = runGuard(buildRoute({ roles: ['MESTRE', 'JOGADOR'] }), auth, ctx, router);

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  it('permite acesso quando sem roles requeridas (rota pública autenticada)', () => {
    const auth = createAuthServiceMock({ nome: 'User', email: 'user@test.com' });
    const ctx = createContextServiceMock('MESTRE');
    const router = createRouterMock();

    const result = runGuard(buildRoute({}), auth, ctx, router);

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  it('permite acesso com contexto MESTRE e rota requerendo MESTRE (role string)', () => {
    const auth = createAuthServiceMock({ nome: 'Mestre', email: 'mestre@test.com' });
    const ctx = createContextServiceMock('MESTRE');
    const router = createRouterMock();

    const result = runGuard(buildRoute({ role: 'MESTRE' }), auth, ctx, router);

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  it('bloqueia acesso com contexto JOGADOR em rota requerendo MESTRE (role string)', () => {
    const auth = createAuthServiceMock({ nome: 'Jogador', email: 'jogador@test.com' });
    const ctx = createContextServiceMock('JOGADOR');
    const router = createRouterMock();

    const result = runGuard(buildRoute({ role: 'MESTRE' }), auth, ctx, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });

  it('permite acesso com contexto MESTRE e rota requerendo roles [MESTRE] (array)', () => {
    const auth = createAuthServiceMock({ nome: 'Mestre', email: 'mestre@test.com' });
    const ctx = createContextServiceMock('MESTRE');
    const router = createRouterMock();

    const result = runGuard(buildRoute({ roles: ['MESTRE'] }), auth, ctx, router);

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  it('bloqueia acesso com contexto JOGADOR em rota requerendo roles [MESTRE] (array)', () => {
    const auth = createAuthServiceMock({ nome: 'Jogador', email: 'jogador@test.com' });
    const ctx = createContextServiceMock('JOGADOR');
    const router = createRouterMock();

    const result = runGuard(buildRoute({ roles: ['MESTRE'] }), auth, ctx, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });

  it('permite acesso com contexto JOGADOR em rota requerendo roles [MESTRE, JOGADOR]', () => {
    const auth = createAuthServiceMock({ nome: 'Jogador', email: 'jogador@test.com' });
    const ctx = createContextServiceMock('JOGADOR');
    const router = createRouterMock();

    const result = runGuard(buildRoute({ roles: ['MESTRE', 'JOGADOR'] }), auth, ctx, router);

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  it('bloqueia quando contexto é null e há role requerida (array)', () => {
    const auth = createAuthServiceMock({ nome: 'User', email: 'user@test.com' });
    const ctx = createContextServiceMock(null);
    const router = createRouterMock();

    const result = runGuard(buildRoute({ roles: ['MESTRE'] }), auth, ctx, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });

  describe('roleCadastro (telas que valem para o papel do cadastro, com qualquer jogo atual)', () => {
    const rota = () => buildRoute({ roleCadastro: 'MESTRE' });

    it('libera quem é Mestre no cadastro mesmo atuando como Jogador no jogo atual', () => {
      const auth = createAuthServiceMock({ nome: 'M', email: 'm@test.com', role: 'MESTRE' });

      expect(runGuard(rota(), auth, createContextServiceMock('JOGADOR'), createRouterMock())).toBe(true);
    });

    it('barra quem é Jogador no cadastro', () => {
      const auth = createAuthServiceMock({ nome: 'J', email: 'j@test.com', role: 'JOGADOR' });

      expect(runGuard(rota(), auth, createContextServiceMock(null), createRouterMock()))
        .toEqual({ commands: ['/unauthorized'] });
    });

    it('libera quem é Mestre no jogo atual', () => {
      const auth = createAuthServiceMock({ nome: 'J', email: 'j@test.com', role: 'JOGADOR' });

      expect(runGuard(rota(), auth, createContextServiceMock('MESTRE'), createRouterMock())).toBe(true);
    });
  });
});
