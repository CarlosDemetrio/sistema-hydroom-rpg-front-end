import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { MesaApiService } from './mesa-api.service';

const BASE = '/api/v1/jogos/1/mesa';

describe('MesaApiService', () => {
  it('um método por rota, com o método, o endereço e o corpo do contrato', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(MesaApiService);
    const http = TestBed.inject(HttpTestingController);
    const jogada = { chave: 'chave-0001', tipo: 'LIVRE' as const };
    const chamada = { chave: 'chave-0002', fichaIds: [7], tipo: 'LIVRE' as const };
    const dano = { acaoId: 'acao-0001', fichaId: 7, valor: 12 };

    const rotas: [Observable<unknown>, string, string, unknown][] = [
      [api.estado(1), 'GET', BASE, null],
      [api.abrir(1), 'POST', `${BASE}/abrir`, {}],
      [api.encerrar(1), 'POST', `${BASE}/encerrar`, {}],
      [api.rolagemLivre(1, true), 'PUT', `${BASE}/rolagem-livre`, { livre: true }],
      [api.entrar(1, 7), 'POST', `${BASE}/entrar`, { fichaId: 7 }],
      [api.sair(1), 'POST', `${BASE}/sair`, {}],
      [api.anteriores(1), 'GET', `${BASE}/anteriores`, null],
      [api.jogadas(1), 'GET', `${BASE}/jogadas`, null],
      [api.jogadas(1, { antesDe: 'a', mesa: 'm' }), 'GET', `${BASE}/jogadas?antesDe=a&mesa=m`, null],
      [api.jogar(1, jogada), 'POST', `${BASE}/jogadas`, jogada],
      [api.mostrar(1, 'j', 'ABERTA'), 'POST', `${BASE}/jogadas/j/mostrar`, { visibilidade: 'ABERTA' }],
      [api.anular(1, 'j', 'erro'), 'POST', `${BASE}/jogadas/j/anular`, { motivo: 'erro' }],
      [api.chamar(1, chamada), 'POST', `${BASE}/pedidos`, chamada],
      [api.cancelarPedido(1, 'p'), 'POST', `${BASE}/pedidos/p/cancelar`, {}],
      [api.agoraNao(1, 'p', 7), 'POST', `${BASE}/pedidos/p/agora-nao`, { fichaId: 7 }],
      [api.queroRolar(1, true), 'PUT', `${BASE}/quero-rolar`, { quer: true }],
      [api.aplicarDano(1, dano), 'POST', `${BASE}/danos`, dano],
      [api.desfazerDano(1, 'd', 'acao-0002'), 'POST', `${BASE}/danos/d/desfazer`, { acaoId: 'acao-0002' }],
    ];
    for (const [pedido, metodo, url, corpo] of rotas) {
      pedido.subscribe();
      const { request } = http.expectOne((r) => r.urlWithParams === url && r.method === metodo);
      expect(request.body, url).toEqual(corpo);
      expect(request.context.get(SKIP_ERROR_INTERCEPTOR), url).toBe(true);
    }
    http.verify();
  });
});
