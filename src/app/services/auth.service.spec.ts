import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('expõe o usuário com os campos que o back devolve', () => {
    service.getUserInfo().subscribe();
    httpMock.expectOne('/api/v1/usuarios/me').flush({
      id: 7, nome: 'Carlos', email: 'c@teste.com', imagemUrl: 'https://img/x.png', role: 'MESTRE', tipoUsuario: 'USUARIO',
    });

    const usuario = service.currentUser();
    expect(usuario?.id).toBe(7);
    expect(usuario?.nome).toBe('Carlos');
    expect(usuario?.imagemUrl).toBe('https://img/x.png');
  });

  describe('login — destino depois de entrar', () => {
    beforeEach(() => {
      // O jsdom não navega: só registra "not implemented".
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    it('mantém o destino já salvo pelo authGuard', () => {
      sessionStorage.setItem('REDIRECT_URL', '/mestre/jogos/5');
      window.history.replaceState(null, '', '/login');

      service.login();

      expect(sessionStorage.getItem('REDIRECT_URL')).toBe('/mestre/jogos/5');
    });

    it('não grava a própria tela de login como destino', () => {
      window.history.replaceState(null, '', '/login?reason=idle');

      service.login();

      expect(sessionStorage.getItem('REDIRECT_URL')).toBeNull();
    });

    it('grava a tela atual quando não há destino salvo', () => {
      window.history.replaceState(null, '', '/jogador/fichas?x=1');

      service.login();

      expect(sessionStorage.getItem('REDIRECT_URL')).toBe('/jogador/fichas?x=1');
    });
  });
});
