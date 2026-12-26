import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuthService } from './auth.service';
import { CONTA_TROCADA, RecargaDeConta } from '@core/services/dono-da-aba';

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

  describe('outra conta entrou em outra aba (FE-110)', () => {
    const conta = (id: number) => ({ id, nome: 'C', email: 'c@teste.com' });
    let recarregar: ReturnType<typeof vi.spyOn>;
    const outraAbaGravou = (id: string) => window.dispatchEvent(new StorageEvent('storage', { key: 'usuarioId', newValue: id }));

    beforeEach(() => {
      localStorage.clear();
      recarregar = vi.spyOn(TestBed.inject(RecargaDeConta), 'recarregar').mockImplementation(() => undefined);
      service.setCurrentUser(conta(1));
    });
    afterEach(() => localStorage.clear());

    it('o aviso já traz outro id: a página recomeça sem perguntar ao servidor', () => {
      outraAbaGravou('2');
      httpMock.expectNone('/api/v1/usuarios/me');

      expect(recarregar).toHaveBeenCalledOnce();
    });

    it('com a sessão expirada aqui, a troca também é percebida', () => {
      service.expirarSessao('/mestre/npcs');
      service.setCurrentUser(conta(2));

      expect(recarregar).toHaveBeenCalledOnce();
    });

    describe('conta pendente, que vem sem id', () => {
      const pendente = (email: string) => ({ nome: 'P', email, status: 'PENDENTE' as const });
      const lerDoServidor = (email: string) => {
        service.getUserInfo().subscribe();
        httpMock.expectOne('/api/v1/usuarios/me').flush(pendente(email));
      };

      it('lida do servidor, de outra pessoa: avisa as outras abas com um dono que não é ninguém', () => {
        lerDoServidor('outra@teste.com');

        expect(localStorage.getItem('usuarioId')).toBe('0');
      });

      it('lida do servidor em página recém-aberta: avisa do mesmo jeito', () => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        httpMock = TestBed.inject(HttpTestingController);
        service = TestBed.inject(AuthService);

        lerDoServidor('outra@teste.com');

        expect(localStorage.getItem('usuarioId')).toBe('0');
      });

      it('a própria pessoa que fica pendente não mexe no dono guardado', () => {
        service.marcarPendente('/mestre/npcs');
        lerDoServidor('c@teste.com');

        expect(localStorage.getItem('usuarioId')).toBe('1');
        expect(recarregar).not.toHaveBeenCalled();
      });

      it('o aviso da conta pendente chega: relê e recomeça', () => {
        outraAbaGravou('0');
        httpMock.expectOne('/api/v1/usuarios/me').flush(pendente('outra@teste.com'));

        expect(recarregar).toHaveBeenCalledOnce();
      });

      it('sair da conta pendente não apaga a fila da conta anterior', () => {
        localStorage.setItem('sessao:1:9:acao:a', '{}');
        lerDoServidor('outra@teste.com');

        service.logout().subscribe();
        httpMock.expectOne('/api/v1/auth/logout').flush(null);

        expect(localStorage.getItem('sessao:1:9:acao:a')).toBe('{}');
      });

      it('outra pessoa entrou: a página recomeça', () => {
        service.setCurrentUser(pendente('outra@teste.com'));

        expect(recarregar).toHaveBeenCalledOnce();
      });

      it('a mesma pessoa, pelo e-mail, não recarrega', () => {
        service.marcarPendente('/mestre/npcs');
        service.setCurrentUser(pendente('c@teste.com'));
        service.setCurrentUser(conta(1));

        expect(recarregar).not.toHaveBeenCalled();
      });

      it('nesta aba, quando outra pessoa aprovada entra na outra: relê e recomeça', () => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        recarregar = vi.spyOn(TestBed.inject(RecargaDeConta), 'recarregar').mockImplementation(() => undefined);
        httpMock = TestBed.inject(HttpTestingController);
        TestBed.inject(AuthService).setCurrentUser(pendente('outra@teste.com'));

        outraAbaGravou('2');
        httpMock.expectOne('/api/v1/usuarios/me').flush({ ...conta(2), email: 'dois@teste.com' });

        expect(recarregar).toHaveBeenCalledOnce();
      });
    });

    it('reler a mesma conta não recarrega', () => {
      outraAbaGravou('1');
      service.setCurrentUser(conta(1));

      expect(recarregar).not.toHaveBeenCalled();
    });

    it('sair e entrar com a mesma conta não recarrega', () => {
      service.logout().subscribe();
      httpMock.expectOne('/api/v1/auth/logout').flush(null);
      service.setCurrentUser(conta(1));

      expect(recarregar).not.toHaveBeenCalled();
    });

    it('aba recém-carregada não tem nada na memória: não recarrega', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
      const outra = vi.spyOn(TestBed.inject(RecargaDeConta), 'recarregar').mockImplementation(() => undefined);
      httpMock = TestBed.inject(HttpTestingController);

      TestBed.inject(AuthService).setCurrentUser(conta(2));

      expect(outra).not.toHaveBeenCalled();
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
