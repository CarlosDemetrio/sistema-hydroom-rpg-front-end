import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RECARREGAR, SERVIDOR_RESPONDE } from '@core/services/versao-nova.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { FilaSessaoService } from './fila-sessao.service';

const URL_ESTADO = '/api/v1/fichas/7/estado-combate';
const URL_ACOES = '/api/v1/fichas/7/sessao/acoes';
const ESTADO = { vidaAtual: 18, vidaTotal: 18, essenciaAtual: 4, essenciaTotal: 4, podeEditar: true, membros: [] };

describe('Fila da Sessão · duas contas no mesmo aparelho', () => {
  let http: HttpTestingController;

  /** Cada entrada é o app aberto do zero, como na volta do login */
  function entrar(id: number) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', children: [] }]),
        { provide: RECARREGAR, useValue: vi.fn() },
        { provide: SERVIDOR_RESPONDE, useValue: () => Promise.resolve(true) },
        { provide: ToastService, useValue: { info: vi.fn(), error: vi.fn(), success: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    auth.setCurrentUser({ id, nome: 'p', email: `${id}@x.test` });
    const fila = TestBed.inject(FilaSessaoService).abrir(7);
    fila.ler();
    return { auth, fila };
  }

  const ler = () => http.match(URL_ESTADO).forEach((r) => r.flush(ESTADO));
  const passar = () => vi.advanceTimersByTime(60_000);
  const daContaA = () => Object.keys(localStorage).filter((c) => c.startsWith('sessao:3:7:acao:'));

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('a pendente de A sobrevive à entrada (e ao Sair) de B, que não a vê nem envia; sai uma vez quando A volta', () => {
    const a = entrar(3);
    ler();
    a.fila.aplicar({ vida: -1 });
    vi.advanceTimersByTime(800);
    http.expectOne(URL_ACOES).flush({}, { status: 401, statusText: 'x' });
    expect(daContaA()).toHaveLength(1);
    const [chave] = daContaA();

    const b = entrar(4);
    ler();
    passar();
    ler();
    http.expectNone(URL_ACOES);
    expect(b.auth.mudancasPorEnviar()).toBe(0);
    b.auth.logout().subscribe();
    http.expectOne((r) => r.url.endsWith('/auth/logout')).flush({});
    expect(daContaA()).toEqual([chave]);

    entrar(3);
    ler();
    // Pouco tempo: sem resposta, a fila reenvia o mesmo pedido
    vi.advanceTimersByTime(1000);
    const envio = http.expectOne(URL_ACOES);
    const ids = (envio.request.body.acoes as { id: string }[]).map((x) => x.id);
    expect(ids).toEqual([chave.split(':acao:')[1]]);
    envio.flush({ estado: ESTADO, resultados: ids.map((id) => ({ id, vida: -1, essencia: 0, membroId: null, membro: 0, motivo: null })) });
    passar();
    ler();
    http.expectNone(URL_ACOES);
    expect(daContaA()).toEqual([]);
  });
});
