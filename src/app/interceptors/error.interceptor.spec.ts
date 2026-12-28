import { AcessoNegadoService } from '@core/services/acesso-negado.service';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { HttpClient, HttpContext, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Location } from '@angular/common';
import { of, throwError } from 'rxjs';
import { TEMPO_PARA_CORRIGIR, errorInterceptor } from './error.interceptor';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { LOGIN_NO_401, SEM_AVISO_DE_RECUSA, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let toastService: {
    info: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
    success: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };
  let router: { navigate: ReturnType<typeof vi.fn>; currentNavigation: ReturnType<typeof vi.fn> };
  let expirarSessao: ReturnType<typeof vi.fn>;
  let marcarPendente: ReturnType<typeof vi.fn>;
  let bloquear: ReturnType<typeof vi.fn>;
  let getUserInfo: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    toastService = {
      info: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
      success: vi.fn(),
      clear: vi.fn()
    };
    router = { navigate: vi.fn(), currentNavigation: vi.fn(() => null) };
    expirarSessao = vi.fn();
    marcarPendente = vi.fn();
    getUserInfo = vi.fn(() => of({ id: 1 }));
    let bloqueada = false;
    bloquear = vi.fn(() => { bloqueada = true; });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toastService },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: { expirarSessao, marcarPendente, bloquear, getUserInfo, bloqueada: () => bloqueada } },
        { provide: Location, useValue: { path: () => '/mestre/npcs?x=1' } }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.useRealTimers();
  });

  it('chamada calada que pede o login: 401 leva ao login, os outros erros seguem calados', () => {
    const context = () => new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true);
    http.post('/a', {}, { context: context() }).subscribe({ error: () => undefined });
    httpMock.expectOne('/a').flush({}, { status: 422, statusText: 'x' });
    expect(router.navigate).not.toHaveBeenCalled();

    http.post('/b', {}, { context: context() }).subscribe({ error: () => undefined });
    httpMock.expectOne('/b').flush({}, { status: 401, statusText: 'x' });
    expect(expirarSessao).toHaveBeenCalledWith('/mestre/npcs?x=1');
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('envio silencioso (foto) recusado com 403: conta para o acesso, sem toast; 500 também calado', () => {
    const ouvidos: (() => void)[] = [];
    TestBed.inject(AcessoNegadoService).ouvir((avisar) => ouvidos.push(avisar));
    for (const status of [403, 500]) {
      http.post('/api/v1/fichas/1/imagens', {}).pipe(emSilencio()).subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/fichas/1/imagens').flush({ message: 'Não' }, { status, statusText: 'x' });
    }

    expect(ouvidos).toHaveLength(1);
    ouvidos.forEach((avisar) => avisar());
    expect(toastService.error).not.toHaveBeenCalled();
  });

  it('(FE-57) com alguém ouvindo, o 403 fica com quem ouve, até o das chamadas sem aviso', () => {
    const ouvidos: (() => void)[] = [];
    TestBed.inject(AcessoNegadoService).ouvir((avisar) => ouvidos.push(avisar));
    for (const context of [undefined, new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true)]) {
      http.get('/api/v1/jogos', { context }).subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush({ message: 'Não' }, { status: 403, statusText: 'x' });
    }

    expect(ouvidos).toHaveLength(2);
    expect(toastService.error).not.toHaveBeenCalled();
    ouvidos.forEach((avisar) => avisar());
    expect(toastService.error.mock.calls).toEqual([['Não']]);
  });

  it('recusa esperada: o 403 não avisa, mas outra falha do mesmo pedido avisa', () => {
    const context = new HttpContext().set(SEM_AVISO_DE_RECUSA, true);
    for (const status of [403, 500]) {
      http.get('/api/v1/fichas/1/resumo', { context }).subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/fichas/1/resumo').flush({ message: 'Falha ' + status }, { status, statusText: 'x' });
    }

    expect(toastService.error.mock.calls).toEqual([['Falha 500']]);
  });

  describe('401 CONTA_BANIDA', () => {
    const banida = (url: string, context?: HttpContext) => {
      http.get(url, { context }).subscribe({ error: () => {} });
      httpMock.expectOne(url).flush({ codigo: 'CONTA_BANIDA' }, { status: 401, statusText: 'Unauthorized' });
    };

    it('bloqueia e leva à entrada sem aviso, até nas chamadas que pulam o interceptor', () => {
      banida('/api/v1/usuarios/me', new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true));

      expect(bloquear).toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { error: 'conta_banida' } });
      expect(toastService.info).not.toHaveBeenCalled();
    });

    it('várias chamadas: um 401 comum depois do bloqueio não avisa que a sessão expirou', () => {
      banida('/api/v1/jogos');
      banida('/api/v1/fichas');
      http.get('/api/v1/outra').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/outra').flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(toastService.clear).toHaveBeenCalledTimes(1);
      expect(toastService.info).not.toHaveBeenCalled();
      expect(expirarSessao).not.toHaveBeenCalled();
    });
  });

  describe('403 CONTA_PENDENTE', () => {
    const pendente = (context?: HttpContext) => {
      const erro = vi.fn();
      http.get('/api/v1/jogos', { context }).subscribe({ error: erro });
      httpMock.expectOne('/api/v1/jogos').flush(
        { codigo: 'CONTA_PENDENTE', message: 'Conta aguardando' }, { status: 403, statusText: 'Forbidden' });
      return erro;
    };

    it('leva à espera sem nenhum aviso e ainda entrega o erro a quem chamou', () => {
      const erro = pendente();

      expect(marcarPendente).toHaveBeenCalledExactlyOnceWith('/mestre/npcs?x=1');
      expect(router.navigate).toHaveBeenCalledWith(['/aguardando']);
      expect(toastService.error).not.toHaveBeenCalled();
      expect(erro).toHaveBeenCalled();
    });

    it('vale também para as chamadas que pulam o interceptor', () => {
      pendente(new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true));

      expect(router.navigate).toHaveBeenCalledWith(['/aguardando']);
    });
  });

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

  describe('servidor fora (túnel ou proxy)', () => {
    const CODIGOS = [502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530];
    const pedir = (metodo: string, status: number, corpo: unknown = '<html>erro</html>') => {
      http.request(metodo, '/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(corpo as string, { status, statusText: 'Bad Gateway' });
    };

    it.each(CODIGOS)('leitura com %i: "O servidor não respondeu. Tente de novo."', (status) => {
      vi.useFakeTimers();
      pedir('GET', status);
      vi.advanceTimersByTime(1500);
      expect(toastService.error).toHaveBeenCalledWith('O servidor não respondeu. Tente de novo.');
    });

    it.each(CODIGOS)('gravação com %i: manda conferir antes de repetir', (status) => {
      pedir('POST', status);
      expect(toastService.error).toHaveBeenCalledWith('O servidor não respondeu. Confira antes de repetir.');
    });

    it('o "error" genérico de um JSON de proxy não aparece cru', () => {
      vi.useFakeTimers();
      pedir('GET', 503, { status: 503, error: 'Service Unavailable' });
      vi.advanceTimersByTime(1500);
      expect(toastService.error).toHaveBeenCalledWith('O servidor não respondeu. Tente de novo.');
    });

    it('a mensagem do nosso servidor em JSON continua valendo', () => {
      pedir('POST', 503, { message: 'Envio de imagem desligado.' });
      expect(toastService.error).toHaveBeenCalledWith('Envio de imagem desligado.');
    });
  });

  describe('status 0 (rede/CORS)', () => {
    it('dispara toast.error com mensagem de conexão e não navega', () => {
      vi.useFakeTimers();
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').error(new ProgressEvent('error'), { status: 0 });

      // uma linha e pouco tempo: no celular o aviso não pode cobrir o botão
      vi.advanceTimersByTime(1500);
      expect(toastService.error).toHaveBeenCalledWith('', 'Sem conexão', 4000, 'rodape');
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

      expect(toastService.warning).toHaveBeenCalledExactlyOnceWith('Jogo não encontrado');
    });

    it.each([
      ['Item com ID 5 não encontrado', 'Item não encontrado'],
      ['Prospecção não encontrada para ficha 64 e dado 3', 'Prospecção não encontrada'],
      ['Prospecção não encontrada para ficha 64 e dado de prospecção 3', 'Prospecção não encontrada'],
    ])('o número no meio da frase também não chega: %s', (doServidor, lida) => {
      http.get('/api/v1/itens/5').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/itens/5').flush({ message: doServidor }, { status: 404, statusText: 'Not Found' });

      expect(toastService.warning).toHaveBeenCalledExactlyOnceWith(lida);
    });

    it('o aviso de 404 de uma ficha passa pela tela aberta; o de outra coisa sai direto', () => {
      const ouvinte = vi.fn();
      TestBed.inject(AcessoNegadoService).ouvirFichaNaoAchada(ouvinte);
      const nada = { status: 404, statusText: 'Not Found' };
      http.get('/api/v1/fichas/64/prospeccao/usos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/fichas/64/prospeccao/usos').flush({ message: 'Ficha não encontrada: 64' }, nada);
      expect(ouvinte).toHaveBeenCalledExactlyOnceWith(64, expect.any(Function));
      expect(toastService.warning).not.toHaveBeenCalled();
      ouvinte.mock.lastCall![1]();
      expect(toastService.warning).toHaveBeenCalledExactlyOnceWith('Ficha não encontrada');

      http.get('/api/v1/jogos/999').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos/999').flush(null, nada);
      expect(ouvinte).toHaveBeenCalledTimes(1);
      expect(toastService.warning).toHaveBeenCalledTimes(2);
    });

    it('o número interno não chega a quem lê, nem pela mensagem devolvida à tela', () => {
      let lida = '';
      http.get('/api/v1/fichas/64').subscribe({ error: (e) => { lida = e.error.message; } });
      httpMock.expectOne('/api/v1/fichas/64').flush(
        { message: 'Dados de vida não encontrados para ficha: 64' },
        { status: 404, statusText: 'Not Found' },
      );

      expect(lida).toBe('Dados de vida não encontrados para ficha');
    });

    it('gravação recusada com 404 avisa a tela aberta, mesmo pulando o interceptor; leitura não', () => {
      const sumiu = vi.fn();
      TestBed.inject(AcessoNegadoService).ouvirSumico(sumiu);
      const nada = { status: 404, statusText: 'Not Found' };
      http.get('/api/v1/fichas/64').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/fichas/64').flush(null, nada);
      expect(sumiu).not.toHaveBeenCalled();

      const context = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
      http.post('/api/v1/fichas/64/sessao/acoes', {}, { context }).subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/fichas/64/sessao/acoes').flush(null, nada);
      expect(sumiu).toHaveBeenCalledTimes(1);
    });
  });

  describe('pontos gastos além do total (422)', () => {
    function recusar(message: string) {
      let lida = '';
      http.put('/api/v1/fichas/7/completar', {}).subscribe({ error: (e) => (lida = e.error.message) });
      httpMock.expectOne('/api/v1/fichas/7/completar')
        .flush({ message }, { status: 422, statusText: 'Unprocessable Entity' });
      return lida;
    }

    it.each([
      ['Faltam 4 pontos de atributo.', 'Retire 4 pontos de atributo.'],
      ['Falta 1 ponto de aptidão.', 'Retire 1 ponto de aptidão.'],
    ])('"%s" vira "%s", no aviso e para a tela', (doServidor, esperado) => {
      expect(recusar(doServidor)).toBe(esperado);
      expect(toastService.error).toHaveBeenCalledExactlyOnceWith(esperado, 'Erro', TEMPO_PARA_CORRIGIR);
    });

    // Comprando vantagem, falta saldo mesmo: o texto do servidor está certo
    it('o de vantagem fica como veio', () => {
      expect(recusar('Faltam 2 pontos de vantagem.')).toBe('Faltam 2 pontos de vantagem.');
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

    it('usa mensagem genérica com status quando backend não fornece message', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(null, { status: 500, statusText: 'Server Error' });

      expect(toastService.error).toHaveBeenCalledWith(expect.stringContaining('500'));
    });

    it('usa campo error do backend como fallback quando message não está presente', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(
        { error: 'Internal Server Error' },
        { status: 500, statusText: 'Server Error' }
      );

      expect(toastService.error).toHaveBeenCalledWith('Internal Server Error');
    });
  });

  describe('4xx genérico', () => {
    it('dispara toast.error com mensagem de status para erros 4xx não mapeados', () => {
      http.get('/api/v1/jogos').subscribe({ error: () => {} });
      httpMock.expectOne('/api/v1/jogos').flush(null, { status: 422, statusText: 'Unprocessable Entity' });

      expect(toastService.error).toHaveBeenCalledWith(expect.stringContaining('422'));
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

  describe('resposta 2xx que não é JSON', () => {
    const ilegivel = () => {
      http.get('/x').subscribe({ error: () => undefined });
      httpMock.expectOne('/x').error(new ProgressEvent('error'), { status: 200, statusText: 'OK' });
    };

    it('não mostra texto técnico: pede para recarregar', () => {
      ilegivel();
      expect(getUserInfo).toHaveBeenCalledTimes(1);
      expect(toastService.error).toHaveBeenCalledWith('Não deu para ler a resposta. Recarregue a tela.');
      expect(toastService.error).toHaveBeenCalledTimes(1);
    });

    it('com a sessão caída, segue o caminho do 401 e dá um aviso só', () => {
      getUserInfo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
      ilegivel();
      expect(expirarSessao).toHaveBeenCalledWith('/mestre/npcs?x=1');
      expect(router.navigate).toHaveBeenCalledWith(['/login']);
      expect(toastService.info).toHaveBeenCalledWith('Sua sessão expirou. Faça login novamente.');
      expect(toastService.error).not.toHaveBeenCalled();
    });

    it('objeto no corpo do erro não vira texto de aviso', () => {
      http.get('/y').subscribe({ error: () => undefined });
      httpMock.expectOne('/y').flush({ error: { a: 1 } }, { status: 500, statusText: 'Falhou' });
      expect(toastService.error).toHaveBeenCalledWith('Erro 500: Falhou');
    });
  });

  describe('fichas recalculadas', () => {
    const gravar = (valor: string | null, context?: HttpContext) => {
      http.put('/config', {}, { context }).subscribe();
      httpMock.expectOne('/config').flush({}, { headers: valor === null ? {} : { 'X-Fichas-Recalculadas': valor } });
    };

    it.each([['3', '3 fichas foram recalculadas'], ['1', '1 ficha foi recalculada']])(
      'com %s no cabeçalho, avisa uma vez', (valor, texto) => {
        gravar(valor);
        expect(toastService.info.mock.calls).toEqual([[texto, 'Fichas atualizadas']]);
      });

    it.each([['0'], [null]])('com %s, não avisa', (valor) => {
      gravar(valor);
      expect(toastService.info).not.toHaveBeenCalled();
    });

    it('avisa também quando quem grava trata os próprios erros', () => {
      gravar('2', new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true));
      expect(toastService.info).toHaveBeenCalledTimes(1);
    });
  });
});
