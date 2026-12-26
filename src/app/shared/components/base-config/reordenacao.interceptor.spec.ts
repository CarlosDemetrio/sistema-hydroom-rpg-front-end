import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Mock, vi } from 'vitest';

import { ConfigLoadState } from './config-load-state.service';
import { reordenacaoInterceptor } from './reordenacao.interceptor';

describe('reordenacaoInterceptor', () => {
  let http: HttpClient;
  let servidor: HttpTestingController;
  let recusas: Mock<(jogoId: number) => void>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([reordenacaoInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    servidor = TestBed.inject(HttpTestingController);
    recusas = vi.fn();
    TestBed.inject(ConfigLoadState).recusas$.subscribe(recusas);
  });

  afterEach(() => servidor.verify());

  const url = '/api/v1/configuracoes/vantagens/reordenar?jogoId=7';

  it('avisa o jogo recusado e entrega o erro intacto', () => {
    const erro = vi.fn();
    http.put(url, {}).subscribe({ error: erro });
    servidor.expectOne(url).flush({ message: 'não' }, { status: 409, statusText: 'Conflict' });

    expect(recusas).toHaveBeenCalledWith(7);
    expect(erro.mock.calls[0][0].status).toBe(409);
    expect(erro.mock.calls[0][0].error).toEqual({ message: 'não' });
  });

  it('não avisa quando grava nem em outros pedidos', () => {
    http.put(url, {}).subscribe();
    servidor.expectOne(url).flush(null);
    http.put('/api/v1/configuracoes/vantagens/1', {}).subscribe({ error: () => undefined });
    servidor.expectOne('/api/v1/configuracoes/vantagens/1').flush(null, { status: 500, statusText: 'x' });

    expect(recusas).not.toHaveBeenCalled();
  });
});
