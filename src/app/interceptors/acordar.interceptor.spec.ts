import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { acordarInterceptor } from './acordar.interceptor';
import { errorInterceptor } from './error.interceptor';
import { ServidorService } from '@core/services/servidor.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { JogosApiService } from '@core/services/api/jogos-api.service';

const SAUDE = '/api/public/health';
const semPartida = { status: 503, statusText: 'x', headers: { 'retry-after': '5' } };

describe('servidor demorando para responder', () => {
  let http: HttpClient;
  let mock: HttpTestingController;
  let servidor: ServidorService;
  let toast: { info: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.useFakeTimers();
    toast = { info: vi.fn(), error: vi.fn(), warning: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor, acordarInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: { navigate: vi.fn(), currentNavigation: () => null, url: '/' } },
        { provide: AuthService, useValue: { expirarSessao: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpClient);
    mock = TestBed.inject(HttpTestingController);
    servidor = TestBed.inject(ServidorService);
  });

  afterEach(() => {
    mock.verify();
    vi.useRealTimers();
  });

  it('503 seguido de 200: o aviso aparece e some, sem toast', () => {
    const recebido = vi.fn();
    http.get('/api/v1/jogos').subscribe(recebido);

    mock.expectOne('/api/v1/jogos').flush(null, semPartida);
    expect(servidor.acordando()).toBe(true);
    vi.advanceTimersByTime(5000);
    mock.expectOne('/api/v1/jogos').flush([1]);

    expect(recebido).toHaveBeenCalledWith([1]);
    expect(servidor.acordando()).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('gravação só se repete com 503 e Retry-After', () => {
    http.post('/api/v1/jogos', {}).subscribe();
    mock.expectOne('/api/v1/jogos').flush(null, semPartida);
    vi.advanceTimersByTime(5000);
    mock.expectOne('/api/v1/jogos').flush({});
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s com 503 sem Retry-After não repete a gravação', (metodo) => {
    const falhou = vi.fn();
    http.request(metodo, '/api/v1/jogos').subscribe({ error: falhou });

    mock.expectOne('/api/v1/jogos').flush(null, { status: 503, statusText: 'x' });
    vi.advanceTimersByTime(130_000);

    mock.expectNone('/api/v1/jogos');
    expect(falhou).toHaveBeenCalled();
  });

  it.each([
    ['POST', 502],
    ['POST', 0],
    ['POST', 504],
  ])('%s com %i nunca se repete sozinho', (metodo, status) => {
    const falhou = vi.fn();
    http.request(metodo, '/api/v1/jogos').subscribe({ error: falhou });

    mock.expectOne('/api/v1/jogos').flush(null, { status, statusText: 'x' });
    vi.advanceTimersByTime(130_000);

    mock.expectNone('/api/v1/jogos');
    expect(falhou).toHaveBeenCalled();
  });

  it('não repete o envio da fila da Sessão, que tem regra própria', () => {
    const url = '/api/v1/fichas/1/sessao/acoes';
    http.post(url, {}).subscribe({ error: vi.fn() });

    mock.expectOne(url).flush(null, semPartida);
    vi.advanceTimersByTime(130_000);

    mock.expectNone(url);
  });

  /** Responde com a falha a cada tentativa e devolve o segundo em que cada uma saiu */
  function ateDesistir(url: string, falhou: ReturnType<typeof vi.fn>, falha: object) {
    const saidas: number[] = [];
    for (let s = 0; s <= 200 && !falhou.mock.calls.length; s++) {
      for (const pedido of mock.match(url)) {
        saidas.push(s);
        pedido.flush(null, falha as never);
      }
      if (!falhou.mock.calls.length) vi.advanceTimersByTime(1000);
    }
    return saidas;
  }

  it.each([503, 504, 0])('leitura comum com %i repete por 15 s e então mostra o erro', (status) => {
    const falhou = vi.fn();
    http.get('/api/v1/jogos').subscribe({ error: falhou });

    expect(ateDesistir('/api/v1/jogos', falhou, { status, statusText: 'x' })).toEqual([0, 2, 5, 10, 15]);
    expect(falhou).toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(servidor.acordando()).toBe(false);
  });

  /** O que o túnel e o proxy devolvem enquanto o servidor é publicado */
  const DA_PORTA = [502, 520, 521, 522, 523, 524, 525, 526, 527, 530];

  it.each(DA_PORTA)('GET comum com %i repete por 15 s', (status) => {
    const falhou = vi.fn();
    http.get('/api/v1/jogos').subscribe({ error: falhou });

    expect(ateDesistir('/api/v1/jogos', falhou, { status, statusText: 'x' })).toEqual([0, 2, 5, 10, 15]);
    expect(falhou).toHaveBeenCalled();
  });

  it.each([502, 530])('a entrada com %i espera os 2 minutos', (status) => {
    const falhou = vi.fn();
    http.get('/api/v1/usuarios/me').subscribe({ error: falhou });

    const saidas = ateDesistir('/api/v1/usuarios/me', falhou, { status, statusText: 'x' });

    expect(saidas.at(-1)).toBeGreaterThanOrEqual(117);
  });

  it.each(DA_PORTA.flatMap((status) => ['POST', 'PUT', 'PATCH', 'DELETE'].map((m) => [m, status])))(
    '%s com %i nunca repete, nem com Retry-After: pode já ter gravado', (metodo, status) => {
      const falhou = vi.fn();
      http.request(metodo as string, '/api/v1/jogos').subscribe({ error: falhou });

      mock.expectOne('/api/v1/jogos').flush(null, { status: status as number, statusText: 'x', headers: { 'retry-after': '5' } });
      vi.advanceTimersByTime(130_000);

      mock.expectNone('/api/v1/jogos');
      expect(falhou).toHaveBeenCalled();
    });

  it('o envio da fila da Sessão com 502 continua sem repetir aqui', () => {
    const url = '/api/v1/fichas/1/sessao/acoes';
    http.post(url, {}).subscribe({ error: vi.fn() });

    mock.expectOne(url).flush(null, { status: 502, statusText: 'x' });
    vi.advanceTimersByTime(130_000);

    mock.expectNone(url);
  });

  it('o tempo de cada resposta não tira a última tentativa, a dos 15 s', () => {
    const falhou = vi.fn();
    http.get('/api/v1/jogos').subscribe({ error: falhou });

    let tentativas = 0;
    for (let ms = 0; ms <= 40_000 && !falhou.mock.calls.length; ms += 100) {
      vi.advanceTimersByTime(100);
      for (const pedido of mock.match('/api/v1/jogos')) {
        tentativas++;
        pedido.flush(null, { status: 503, statusText: 'x' });
      }
    }

    expect(tentativas).toBe(5);
    expect(falhou).toHaveBeenCalled();
  });

  it('leitura que falha quase nos 15 s não tenta de novo', () => {
    const falhou = vi.fn();
    http.get('/api/v1/jogos').subscribe({ error: falhou });

    vi.advanceTimersByTime(14_500);
    mock.expectOne('/api/v1/jogos').flush(null, { status: 504, statusText: 'x' });
    vi.advanceTimersByTime(130_000);

    mock.expectNone('/api/v1/jogos');
    expect(falhou).toHaveBeenCalled();
  });

  it.each(['/api/v1/usuarios/me', SAUDE])('a entrada (%s) continua esperando 2 minutos', (url) => {
    const falhou = vi.fn();
    http.get(url).subscribe({ error: falhou });

    const saidas = ateDesistir(url, falhou, { status: 503, statusText: 'x' });

    expect(saidas.at(-1)).toBeGreaterThanOrEqual(117);
    expect(falhou).toHaveBeenCalled();
    expect(servidor.acordando()).toBe(false);
  });

  it.each([
    ['POST', '/api/v1/jogos'],
    ['PUT', '/api/v1/usuarios/me'],
  ])('%s %s com 503 e Retry-After desiste em 15 s', (metodo, url) => {
    const falhou = vi.fn();
    http.request(metodo, url).subscribe({ error: falhou });

    expect(ateDesistir(url, falhou, semPartida)).toEqual([0, 5, 10, 15]);
    expect(falhou).toHaveBeenCalled();
  });

  it('Retry-After maior que o prazo não é esperado', () => {
    const falhou = vi.fn();
    http.post('/api/v1/jogos', {}).subscribe({ error: falhou });

    mock.expectOne('/api/v1/jogos').flush(null, { status: 503, statusText: 'x', headers: { 'retry-after': '60' } });

    expect(falhou).toHaveBeenCalled();
  });

  it('/usuarios/me sem resposta em 2 s mostra o aviso', () => {
    http.get('/api/v1/usuarios/me').subscribe();

    vi.advanceTimersByTime(1999);
    expect(servidor.acordando()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(servidor.acordando()).toBe(true);

    mock.expectOne('/api/v1/usuarios/me').flush({});
    expect(servidor.acordando()).toBe(false);
  });

  it('a leitura de saúde é uma só enquanto não há resposta, sem intervalo', () => {
    servidor.acordar();
    servidor.acordar();

    mock.expectOne(SAUDE).flush({});
    vi.advanceTimersByTime(60 * 60 * 1000);

    mock.expectNone(SAUDE);
    expect(servidor.estado()).toBe('pronto');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('falha na leitura de saúde não mostra toast', () => {
    servidor.acordar();
    mock.expectOne(SAUDE).flush(null, { status: 500, statusText: 'x' });

    expect(servidor.estado()).toBe('falhou');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('lê de novo ao voltar ao app depois de 15 min, e não antes', () => {
    const visibilidade = vi.spyOn(document, 'visibilityState', 'get');
    const mudar = (estado: DocumentVisibilityState) => {
      visibilidade.mockReturnValue(estado);
      document.dispatchEvent(new Event('visibilitychange'));
    };
    servidor.iniciar();
    mock.expectOne(SAUDE).flush({});

    mudar('hidden');
    vi.advanceTimersByTime(14 * 60 * 1000);
    mudar('visible');
    mock.expectNone(SAUDE);

    mudar('hidden');
    vi.advanceTimersByTime(15 * 60 * 1000);
    mudar('visible');
    mock.expectOne(SAUDE).flush({});
    visibilidade.mockRestore();
  });

  it('(FE-73) servidor mudo: a leitura comum desiste em cerca de 15 s e cancela o pedido', () => {
    const falhou = vi.fn();
    http.get('/api/v1/jogos').subscribe({ error: falhou });
    const pedido = mock.expectOne('/api/v1/jogos');

    vi.advanceTimersByTime(14_999);
    expect(falhou).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1001);

    expect(falhou).toHaveBeenCalledWith(expect.objectContaining({ status: 504 }));
    expect(pedido.cancelled).toBe(true);
    expect(servidor.acordando()).toBe(false);
  });

  it('(FE-73) o prazo conta junto as tentativas anteriores', () => {
    const falhou = vi.fn();
    http.get('/api/v1/jogos').subscribe({ error: falhou });
    mock.expectOne('/api/v1/jogos').flush(null, { status: 503, statusText: 'x' });
    vi.advanceTimersByTime(2000);
    mock.expectOne('/api/v1/jogos');

    vi.advanceTimersByTime(14_000);

    expect(falhou).toHaveBeenCalled();
  });

  it('(FE-73) a entrada muda espera até 2 min', () => {
    const falhou = vi.fn();
    http.get('/api/v1/usuarios/me').subscribe({ error: falhou });
    mock.expectOne('/api/v1/usuarios/me');

    vi.advanceTimersByTime(119_000);
    expect(falhou).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);

    expect(falhou).toHaveBeenCalled();
  });

  it('(FE-73) gravação muda não é cortada', () => {
    const falhou = vi.fn();
    http.post('/api/v1/fichas/1/imagens', {}).subscribe({ error: falhou });

    vi.advanceTimersByTime(600_000);

    expect(falhou).not.toHaveBeenCalled();
    mock.expectOne('/api/v1/fichas/1/imagens').flush({});
  });

  it('(FE-73) a exportação que leva 40 s chega; a leitura comum continua cortada', () => {
    const exportado = vi.fn();
    const falhou = vi.fn();
    TestBed.inject(JogosApiService).exportarConfig(1).subscribe({ next: exportado });
    http.get('/api/v1/jogos').subscribe({ error: falhou });
    const exportacao = mock.expectOne((r) => r.url.endsWith('/jogos/1/config/export'));
    const comum = mock.expectOne('/api/v1/jogos');

    vi.advanceTimersByTime(40_000);

    expect(comum.cancelled).toBe(true);
    expect(falhou).toHaveBeenCalled();
    expect(exportacao.cancelled).toBe(false);
    exportacao.flush({ atributos: [] });
    expect(exportado).toHaveBeenCalledWith({ atributos: [] });
  });

  describe('(FE-73) aviso e tela com erro próprio', () => {
    const falhar = () => {
      http.get('/api/v1/jogos').subscribe({ error: vi.fn() });
      vi.advanceTimersByTime(16_000);
      mock.match('/api/v1/jogos');
    };

    it('tela com "Tentar novamente": sem toast', () => {
      const botao = document.body.appendChild(document.createElement('button'));
      botao.textContent = ' Tentar novamente ';

      falhar();
      vi.advanceTimersByTime(2000);
      botao.remove();

      expect(toast.error).not.toHaveBeenCalled();
    });

    it('tela sem botão: o toast sai', () => {
      falhar();
      vi.advanceTimersByTime(2000);

      expect(toast.error).toHaveBeenCalledWith('O servidor não respondeu. Tente de novo.');
    });
  });
});
