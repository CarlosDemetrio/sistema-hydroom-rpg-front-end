import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuthService } from './auth.service';
import { CONTA_TROCADA } from '@core/services/dono-da-aba';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  const guardado = () => JSON.parse(sessionStorage.getItem('REDIRECT_URL') ?? 'null') as { destino: string; usuario?: number } | null;
  const guardar = (destino: string, usuario?: number) =>
    sessionStorage.setItem('REDIRECT_URL', JSON.stringify({ destino, usuario }));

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
      guardar('/mestre/jogos/5');
      window.history.replaceState(null, '', '/login');

      service.login();

      expect(guardado()?.destino).toBe('/mestre/jogos/5');
    });

    it('não grava a própria tela de login como destino', () => {
      window.history.replaceState(null, '', '/login?reason=idle');

      service.login();

      expect(guardado()).toBeNull();
    });

    it('grava a tela atual quando não há destino salvo', () => {
      window.history.replaceState(null, '', '/jogador/fichas?x=1');

      service.login();

      expect(guardado()?.destino).toBe('/jogador/fichas?x=1');
    });
  });

  describe('de quem é o destino', () => {
    it.each([
      ['a mesma pessoa', 1, 1, '/mestre/npcs'],
      ['outra pessoa', 1, 2, null],
      ['não se sabe quem era', undefined, 2, '/mestre/npcs'],
    ])('%s', (_caso, dono, quemEntrou, esperado) => {
      guardar('/mestre/npcs', dono);

      expect(service.consumirDestino(quemEntrou)).toBe(esperado);
      expect(guardado()).toBeNull();
    });

    it('conteúdo que não é do app é descartado', () => {
      sessionStorage.setItem('REDIRECT_URL', '/mestre/npcs');

      expect(service.consumirDestino(1)).toBeNull();
      expect(guardado()).toBeNull();
    });

    it('um segundo 401, já sem usuário, mantém o dono', () => {
      service.setCurrentUser({ id: 1, nome: 'Carlos', email: 'c@teste.com' });

      service.expirarSessao('/mestre/npcs');
      service.expirarSessao('/mestre/jogos');

      expect(guardado()).toEqual({ destino: '/mestre/jogos', usuario: 1 });
    });
  });

  describe('dono da aba (FE-110)', () => {
    const DA_ABA = ['currentGameId', 'ultimaTela', 'papelPreferido', 'modoAdmin'];
    const conta = (id: number) => ({ id, nome: 'C', email: 'c@teste.com' });
    beforeEach(() => {
      localStorage.clear();
      service.setCurrentUser(conta(1));
      DA_ABA.forEach((c) => sessionStorage.setItem(c, 'da conta 1'));
    });
    afterEach(() => localStorage.clear());

    it('outra aba já entrou com a conta nova: esta limpa o que é da conta anterior', () => {
      localStorage.setItem('usuarioId', '2');
      localStorage.setItem('currentGameId', '9');

      service.setCurrentUser(conta(2));

      expect(DA_ABA.map((c) => sessionStorage.getItem(c))).toEqual([null, null, null, null]);
      expect(sessionStorage.getItem('usuarioId')).toBe('2');
      expect(localStorage.getItem('currentGameId')).toBe('9');
      expect(TestBed.inject(CONTA_TROCADA)()).toBe(1);
    });

    it('a mesma conta não perde nada', () => {
      service.setCurrentUser(conta(1));

      expect(DA_ABA.map((c) => sessionStorage.getItem(c))).toEqual(Array(4).fill('da conta 1'));
      expect(TestBed.inject(CONTA_TROCADA)()).toBe(0);
    });
  });

  describe('fim da sessão', () => {
    beforeEach(() => service.setCurrentUser({ nome: 'Carlos', email: 'c@teste.com' }));

    it('expirada: guarda o destino e não conta como saída', () => {
      service.expirarSessao('/mestre/npcs');

      expect(guardado()?.destino).toBe('/mestre/npcs');
      expect(service.isAuthenticated()).toBe(false);
      expect(service.saiu()).toBe(false);
    });

    it('expirada já na tela de login: mantém o destino guardado antes', () => {
      service.expirarSessao('/mestre/npcs');
      service.expirarSessao('/login');

      expect(guardado()?.destino).toBe('/mestre/npcs');
    });

    it.each([200, 401])('sair de propósito (back responde %s): não guarda destino e conta como saída', (status) => {
      guardar('/mestre/npcs');
      const concluiu = vi.fn();

      service.logout().subscribe(concluiu);
      httpMock.expectOne('/api/v1/auth/logout').flush(null, { status, statusText: 'x' });

      expect(concluiu).toHaveBeenCalledOnce();
      expect(guardado()).toBeNull();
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

  describe('conta pendente', () => {
    it('perde id e papéis, guarda a tela e nunca guarda a própria espera', () => {
      sessionStorage.clear();
      service.setCurrentUser({ id: 3, nome: 'Nova', email: 'nova@example.com', role: 'JOGADOR' });

      service.marcarPendente('/jogador/fichas/7');
      service.marcarPendente('/aguardando');

      expect(service.currentUser()).toEqual({ nome: 'Nova', email: 'nova@example.com', status: 'PENDENTE' });
      expect(service.destinoGuardado()).toBe('/jogador/fichas/7');
    });
  });
});
