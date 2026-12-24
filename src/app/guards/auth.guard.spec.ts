import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { RedirectCommand, Router, UrlTree } from '@angular/router';
import { of, throwError } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { authGuard } from './auth.guard';
import { AuthService } from '@services/auth.service';
import type { UserInfo } from '@services/auth.service';

const userStub: UserInfo = { nome: 'Mestre', email: 'mestre@test.com', role: 'MESTRE' };
const userAtivo: UserInfo = { ...userStub, status: 'ATIVO' };
const userBanido: UserInfo = { ...userStub, status: 'BANIDO' };

function buildRoute() {
  return {} as any;
}

function buildState(url: string) {
  return { url } as any;
}

async function runGuard(url: string): Promise<boolean | UrlTree> {
  const result = TestBed.runInInjectionContext(() => authGuard(buildRoute(), buildState(url)));
  return firstValueFrom(result as any);
}

describe('authGuard', () => {
  let authServiceMock: { getUserInfo: ReturnType<typeof vi.fn>; setCurrentUser: ReturnType<typeof vi.fn>; expirarSessao: ReturnType<typeof vi.fn>; guardarParaDepois: ReturnType<typeof vi.fn>; consumirDestino: ReturnType<typeof vi.fn>; destinoGuardado: ReturnType<typeof vi.fn> };
  let routerMock: { navigate: ReturnType<typeof vi.fn>; createUrlTree: ReturnType<typeof vi.fn>; currentNavigation: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authServiceMock = { getUserInfo: vi.fn(), setCurrentUser: vi.fn(), expirarSessao: vi.fn(), guardarParaDepois: vi.fn(), consumirDestino: vi.fn(() => null), destinoGuardado: vi.fn(() => null) };
    routerMock = {
      navigate: vi.fn(),
      currentNavigation: vi.fn(() => null),
      createUrlTree: vi.fn((commands: any[]) => ({ commands }) as unknown as UrlTree),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: Router, useValue: routerMock },
      ],
    });
  });

  it('permite acesso quando usuário está autenticado sem status explícito', async () => {
    authServiceMock.getUserInfo.mockReturnValue(of(userStub));
    const result = await runGuard('/mestre/config');
    expect(result).toBe(true);
    expect(routerMock.navigate).not.toHaveBeenCalled();
  });

  it('permite acesso quando usuário está autenticado com status ATIVO', async () => {
    authServiceMock.getUserInfo.mockReturnValue(of(userAtivo));
    const result = await runGuard('/mestre/config');
    expect(result).toBe(true);
    expect(routerMock.navigate).not.toHaveBeenCalled();
  });

  it('redireciona para /unauthorized quando usuário está BANIDO', async () => {
    authServiceMock.getUserInfo.mockReturnValue(of(userBanido));
    const result = await runGuard('/mestre/config');
    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toEqual({ commands: ['/unauthorized'] });
  });

  it('conta PENDENTE vai para a espera, guardando o destino sem consumi-lo', async () => {
    authServiceMock.getUserInfo.mockReturnValue(of({ ...userStub, status: 'PENDENTE' }));
    const result = await runGuard('/jogador/fichas/3');
    expect(result).toEqual({ commands: ['/aguardando'] });
    expect(authServiceMock.guardarParaDepois).toHaveBeenCalledExactlyOnceWith('/jogador/fichas/3');
    expect(authServiceMock.consumirDestino).not.toHaveBeenCalled();
  });

  it('redireciona para /login quando não autenticado (catchError)', async () => {
    authServiceMock.getUserInfo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    const result = await runGuard('/mestre/config/atributos');
    expect(result).toBe(false);
    expect(routerMock.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('encerra a sessão guardando o endereço pedido', async () => {
    authServiceMock.getUserInfo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    await runGuard('/mestre/config/atributos');
    expect(authServiceMock.expirarSessao).toHaveBeenCalledExactlyOnceWith('/mestre/config/atributos');
  });

  it.each([500, 503, 0])('erro %s não é falta de login: abre a tela de tentar de novo', async (status) => {
    authServiceMock.getUserInfo.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));

    const result = await runGuard('/mestre/config/atributos') as unknown as RedirectCommand;

    expect(result).toBeInstanceOf(RedirectCommand);
    expect(routerMock.createUrlTree).toHaveBeenCalledWith(
      ['/indisponivel'], { queryParams: { destino: '/mestre/config/atributos' } },
    );
    // Mantém o endereço na barra: um F5 também tenta de novo.
    expect(result.navigationBehaviorOptions).toEqual({ skipLocationChange: true });
    expect(routerMock.navigate).not.toHaveBeenCalled();
    expect(authServiceMock.expirarSessao).not.toHaveBeenCalled();
  });
});
