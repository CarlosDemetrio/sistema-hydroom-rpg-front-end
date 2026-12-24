import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
  HttpRequest,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { throwError } from 'rxjs';
import { TEMPO_PARA_CORRIGIR, errorInterceptor } from './error.interceptor';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let toastService: {
    info: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
    success: ReturnType<typeof vi.fn>;
  };
  let router: { navigate: ReturnType<typeof vi.fn>; url: string; currentNavigation: ReturnType<typeof vi.fn> };
  let expirarSessao: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    toastService = {
      info: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
      success: vi.fn()
    };
    router = { navigate: vi.fn(), url: '/mestre/npcs?x=1', currentNavigation: vi.fn(() => null) };
    expirarSessao = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toastService },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: { expirarSessao } }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  describe('401 Unauthorized', () => {
    it('dispara toast.info com mensagem de sessão e navega para /login', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(toastService.info).toHaveBeenCalledWith(expect.stringContaining('sess'));
      expect(router.navigate).toHaveBeenCalledWith(['/login']);
      expect(toastService.error).not.toHaveBeenCalled();
    });

    it('guarda a tela aberta para voltar a ela depois do login', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(expirarSessao).toHaveBeenCalledExactlyOnceWith('/mestre/npcs?x=1');
    });

    it('durante uma navegação, guarda a tela pedida', () => {
      router.currentNavigation.mockReturnValue({ extractedUrl: '/mestre/dashboard' });
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(expirarSessao).toHaveBeenCalledExactlyOnceWith('/mestre/dashboard');
    });
  });

  describe('403 Forbidden', () => {
    it('mostra a mensagem do back e não tira a pessoa da tela', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(
        { message: 'Apenas o Mestre do jogo pode realizar esta ação.' },
        { status: 403, statusText: 'Forbidden' },
      );

      expect(toastService.error).toHaveBeenCalledExactlyOnceWith('Apenas o Mestre do jogo pode realizar esta ação.');
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('usa um texto padrão quando o back não manda mensagem', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(null, { status: 403, statusText: 'Forbidden' });

      expect(toastService.error).toHaveBeenCalledExactlyOnceWith('Você não tem permissão para fazer isso.');
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  describe('status 0 (rede/CORS)', () => {
    it('dispara toast.error com mensagem de conexão e não navega', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').error(new ProgressEvent('error'), { status: 0 });

      expect(toastService.error).toHaveBeenCalledWith(expect.stringContaining('conex'));
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });

  describe('404 Not Found', () => {
    it('dispara toast.warning com mensagem de recurso não encontrado', () => {
      http.get('/api/v1/jogos/999').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos/999').flush(null, { status: 404, statusText: 'Not Found' });

      expect(toastService.warning).toHaveBeenCalledWith('Recurso não encontrado.');
      expect(toastService.error).not.toHaveBeenCalled();
    });

    it('usa a mensagem do back quando ela vem no corpo', () => {
      http.get('/api/v1/jogos/999').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos/999').flush(
        { message: 'Jogo não encontrado: 999' },
        { status: 404, statusText: 'Not Found' },
      );

      expect(toastService.warning).toHaveBeenCalledExactlyOnceWith('Jogo não encontrado: 999');
    });
  });

  describe('400 Bad Request', () => {
    function responder400(corpo: unknown) {
      http.post('/api/v1/jogos', {}).subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(corpo as object, { status: 400, statusText: 'Bad Request' });
    }

    it('lista as mensagens dos campos quando o back manda errors', () => {
      responder400({
        message: 'Dados inválidos',
        errors: { nome: 'Nome é obrigatório', jogoId: 'Jogo é obrigatório' },
      });

      expect(toastService.error).toHaveBeenCalledExactlyOnceWith('Nome é obrigatório; Jogo é obrigatório', 'Erro', TEMPO_PARA_CORRIGIR);
    });

    it('não repete a mesma mensagem de campos diferentes', () => {
      responder400({ message: 'Dados inválidos', errors: { a: 'Campo obrigatório', b: 'Campo obrigatório' } });

      expect(toastService.error).toHaveBeenCalledExactlyOnceWith('Campo obrigatório', 'Erro', TEMPO_PARA_CORRIGIR);
    });

    it.each([{}, null, undefined])('usa a mensagem do corpo quando errors é %s', (errors) => {
      responder400({ message: 'Fórmula inválida', errors });

      expect(toastService.error).toHaveBeenCalledExactlyOnceWith('Fórmula inválida', 'Erro', TEMPO_PARA_CORRIGIR);
    });
  });

  describe('tempo do aviso', () => {
    const responder = (metodo: string, status: number) => {
      http.request(metodo, '/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush({ message: 'Motivo' }, { status, statusText: 'x' });
    };

    it.each([['POST', 400], ['PUT', 409], ['PATCH', 422], ['DELETE', 409]] as const)(
      '%s recusado com %s: dá tempo de ler e corrigir', (metodo, status) => {
        responder(metodo, status);
        expect(toastService.error).toHaveBeenCalledExactlyOnceWith('Motivo', 'Erro', TEMPO_PARA_CORRIGIR);
      });

    it.each([['GET', 400], ['POST', 500]] as const)('%s com %s: tempo padrão', (metodo, status) => {
      responder(metodo, status);
      expect(toastService.error).toHaveBeenCalledExactlyOnceWith('Motivo');
    });
  });

  describe('500 Internal Server Error', () => {
    it('dispara toast.error com mensagem do backend quando fornecida', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(
        { message: 'Erro de banco de dados' },
        { status: 500, statusText: 'Server Error' }
      );

      expect(toastService.error).toHaveBeenCalledWith('Erro de banco de dados');
    });

    it('usa um texto para gente quando o back não fornece message', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(null, { status: 500, statusText: 'Server Error' });

      expect(toastService.error).toHaveBeenCalledWith('Não deu para concluir agora. Tente de novo em instantes.');
    });

    it('não mostra o campo error, que vem em inglês técnico', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(
        { error: 'Internal Server Error' },
        { status: 500, statusText: 'Server Error' }
      );

      expect(toastService.error).toHaveBeenCalledWith('Não deu para concluir agora. Tente de novo em instantes.');
    });
  });

  describe('resposta que não dá para ler', () => {
    it('não leva o SyntaxError para o aviso nem para quem chamou', () => {
      const falha = new HttpErrorResponse({
        status: 200,
        statusText: 'OK',
        error: { error: new SyntaxError('Unexpected token <'), text: '<html>' },
      });
      let recebido: HttpErrorResponse | undefined;

      TestBed.runInInjectionContext(() =>
        errorInterceptor(new HttpRequest('GET', '/api/v1/jogos'), () => throwError(() => falha)),
      ).subscribe({ error: (erro) => (recebido = erro) });

      expect(toastService.error).toHaveBeenCalledExactlyOnceWith('Não deu para concluir agora. Tente de novo em instantes.');
      expect(recebido?.error).toBeNull();
    });
  });

  describe('4xx genérico', () => {
    it('dispara toast.error com mensagem de status para erros 4xx não mapeados', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(null, { status: 422, statusText: 'Unprocessable Entity' });

      expect(toastService.error).toHaveBeenCalledWith('Não deu para concluir agora. Tente de novo em instantes.');
    });
  });

  describe('SKIP_ERROR_INTERCEPTOR', () => {
    it('não dispara nenhum toast quando token é true (401)', () => {
      const ctx = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
      http.get('/api/v1/auth/me', { context: ctx }).subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(toastService.info).not.toHaveBeenCalled();
      expect(toastService.error).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('não dispara nenhum toast quando token é true (500)', () => {
      const ctx = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
      http.get('/api/v1/auth/me', { context: ctx }).subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/auth/me').flush(
        { message: 'Erro interno' },
        { status: 500, statusText: 'Server Error' }
      );

      expect(toastService.error).not.toHaveBeenCalled();
      expect(toastService.info).not.toHaveBeenCalled();
    });
  });

  describe('requests com sucesso', () => {
    it('passa transparente sem disparar toast em 200', () => {
      let result: unknown;
      http.get('/api/v1/jogos').subscribe(r => (result = r));
      httpMock.expectOne('/api/v1/jogos').flush([{ id: 1, nome: 'Jogo Teste' }]);

      expect(result).toEqual([{ id: 1, nome: 'Jogo Teste' }]);
      expect(toastService.error).not.toHaveBeenCalled();
      expect(toastService.info).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
    });
  });
});
