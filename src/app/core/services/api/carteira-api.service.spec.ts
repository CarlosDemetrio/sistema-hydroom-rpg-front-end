import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { LOGIN_NO_401, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { CarteiraApiService } from './carteira-api.service';

describe('CarteiraApiService', () => {
  it('cala o aviso genérico, mas sessão vencida leva ao login', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(CarteiraApiService);
    api.obter(1).subscribe();
    api.movimentar(1, { id: 'abcdefgh', itens: [] }).subscribe();
    api.trocar(1, { id: 'abcdefgh', deMoedaId: 1, paraMoedaId: 2, quantidade: 1 }).subscribe();
    api.extrato(1, 0, 10).subscribe();
    api.moedas(1).subscribe();

    const pedidos = TestBed.inject(HttpTestingController).match(() => true);
    expect(pedidos).toHaveLength(5);
    for (const { request } of pedidos) {
      expect([request.context.get(SKIP_ERROR_INTERCEPTOR), request.context.get(LOGIN_NO_401)]).toEqual([true, true]);
    }
  });
});
