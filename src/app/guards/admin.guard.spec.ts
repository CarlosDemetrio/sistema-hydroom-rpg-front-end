import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { adminGuard } from './admin.guard';
import { AuthService } from '@services/auth.service';
import type { UserInfo } from '@services/auth.service';

function createAuthServiceMock(user: UserInfo | null) {
  const userSignal = signal<UserInfo | null>(user);
  return { currentUser: userSignal.asReadonly() };
}

function createRouterMock() {
  return {
    createUrlTree: vi.fn((commands: any[]) => ({ commands }) as unknown as UrlTree),
  };
}

function runGuard(
  authService: ReturnType<typeof createAuthServiceMock>,
  router: ReturnType<typeof createRouterMock>
): boolean | UrlTree {
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authService },
      { provide: Router, useValue: router },
    ],
  });

  return TestBed.runInInjectionContext(() =>
    adminGuard({} as any, {} as any)
  ) as boolean | UrlTree;
}

describe('adminGuard', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.clearAllMocks();
  });

  it('permite acesso quando tipoUsuario é ADMIN', () => {
    const auth = createAuthServiceMock({
      nome: 'Admin', email: 'admin@test.com', tipoUsuario: 'ADMIN'
    });
    const router = createRouterMock();

    const result = runGuard(auth, router);

    expect(result).toBe(true);
    expect(router.createUrlTree).not.toHaveBeenCalled();
  });

  it('redireciona para /unauthorized quando tipoUsuario é USUARIO (MESTRE)', () => {
    const auth = createAuthServiceMock({
      nome: 'Mestre', email: 'mestre@test.com', tipoUsuario: 'USUARIO', role: 'MESTRE'
    });
    const router = createRouterMock();

    const result = runGuard(auth, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });

  it('redireciona para /unauthorized quando tipoUsuario é JOGADOR', () => {
    const auth = createAuthServiceMock({
      nome: 'Jogador', email: 'jogador@test.com', tipoUsuario: 'USUARIO', role: 'JOGADOR'
    });
    const router = createRouterMock();

    const result = runGuard(auth, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });

  it('redireciona para /unauthorized quando tipoUsuario é null', () => {
    const auth = createAuthServiceMock({
      nome: 'User', email: 'user@test.com', tipoUsuario: null
    });
    const router = createRouterMock();

    const result = runGuard(auth, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });

  it('redireciona para /unauthorized quando usuário não está autenticado', () => {
    const auth = createAuthServiceMock(null);
    const router = createRouterMock();

    const result = runGuard(auth, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });

  it('redireciona para /unauthorized quando tipoUsuario não está definido (undefined)', () => {
    const auth = createAuthServiceMock({
      nome: 'User', email: 'user@test.com'
      // tipoUsuario undefined
    });
    const router = createRouterMock();

    const result = runGuard(auth, router);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });
});
