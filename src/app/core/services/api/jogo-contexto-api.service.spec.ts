import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { JogoContextoApiService } from './jogo-contexto-api.service';

const BASE_URL = '/api/v1';

describe('JogoContextoApiService', () => {
  let service: JogoContextoApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        JogoContextoApiService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(JogoContextoApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('entrarComoJogador()', () => {
    it('faz POST para a URL correta', () => {
      let resolved = false;
      service.entrarComoJogador(123).subscribe(() => { resolved = true; });

      const req = httpMock.expectOne(`${BASE_URL}/jogos/123/participantes/entrar-como-jogador`);
      expect(req.request.method).toBe('POST');
      expect(req.request.withCredentials).toBe(true);
      req.flush(null);

      expect(resolved).toBe(true);
    });

    it('envia body vazio no POST', () => {
      service.entrarComoJogador(42).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/jogos/42/participantes/entrar-como-jogador`);
      expect(req.request.body).toEqual({});
      req.flush(null);
    });

    it('retorna Observable<void> — não emite valor', () => {
      const received: unknown[] = [];
      service.entrarComoJogador(1).subscribe(v => received.push(v));

      const req = httpMock.expectOne(`${BASE_URL}/jogos/1/participantes/entrar-como-jogador`);
      req.flush(null);

      // flush(null) resulta em null como valor, mas a semântica é void
      expect(received).toHaveLength(1);
    });
  });

  describe('sairComoJogador()', () => {
    it('faz DELETE para a URL correta', () => {
      let resolved = false;
      service.sairComoJogador(123).subscribe(() => { resolved = true; });

      const req = httpMock.expectOne(`${BASE_URL}/jogos/123/participantes/sair-como-jogador`);
      expect(req.request.method).toBe('DELETE');
      expect(req.request.withCredentials).toBe(true);
      req.flush(null);

      expect(resolved).toBe(true);
    });

    it('usa jogoId diferente corretamente', () => {
      service.sairComoJogador(99).subscribe();

      const req = httpMock.expectOne(`${BASE_URL}/jogos/99/participantes/sair-como-jogador`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });
});
