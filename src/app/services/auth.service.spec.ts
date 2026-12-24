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

  describe('fim da sessão', () => {
    beforeEach(() => service.setCurrentUser({ nome: 'Carlos', email: 'c@teste.com' }));

    it('expirada: guarda o destino e não conta como saída', () => {
      service.expirarSessao('/mestre/npcs');

      expect(sessionStorage.getItem('REDIRECT_URL')).toBe('/mestre/npcs');
      expect(service.isAuthenticated()).toBe(false);
      expect(service.saiu()).toBe(false);
    });

    it('expirada já na tela de login: mantém o destino guardado antes', () => {
      service.expirarSessao('/mestre/npcs');
      service.expirarSessao('/login');

      expect(sessionStorage.getItem('REDIRECT_URL')).toBe('/mestre/npcs');
    });

    it.each([200, 401])('sair de propósito (back responde %s): não guarda destino e conta como saída', (status) => {
      sessionStorage.setItem('REDIRECT_URL', '/mestre/npcs');
      const concluiu = vi.fn();

      service.logout().subscribe(concluiu);
      httpMock.expectOne('/api/v1/auth/logout').flush(null, { status, statusText: 'x' });

      expect(concluiu).toHaveBeenCalledOnce();
      expect(sessionStorage.getItem('REDIRECT_URL')).toBeNull();
      expect(service.isAuthenticated()).toBe(false);
      expect(service.saiu()).toBe(true);
    });

    it('sair com o back fora do ar: continua conectado', () => {
      const falhou = vi.fn();

      service.logout().subscribe({ error: falhou });
      httpMock.expectOne('/api/v1/auth/logout').flush(null, { status: 500, statusText: 'x' });

      expect(falhou).toHaveBeenCalledOnce();
      expect(service.isAuthenticated()).toBe(true);
      expect(service.saiu()).toBe(false);
    });
  });
});
