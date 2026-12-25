import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, vi } from 'vitest';

import { ConfigStore } from '@core/stores/config.store';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { RegrasJogoService } from './regras-jogo.service';

const URL = '/api/v1/jogos/7/pacote-regras';

function pacote(versao: number, extra: object = {}) {
  const listas = Object.fromEntries(
    ['atributos', 'aptidoes', 'tiposAptidao', 'niveis', 'classes', 'vantagens', 'categoriasVantagem',
      'pontosVantagem', 'racas', 'dadosProspeccao', 'presencas', 'generos', 'indoles', 'membrosCorpo',
      'bonus', 'habilidades'].map((nome) => [nome, []]),
  );
  return { ...listas, niveis: [{ id: versao }], versao, papel: 'JOGADOR', ...extra };
}

describe('RegrasJogoService: pedidos no ar e troca de conta', () => {
  let regras: RegrasJogoService;
  let store: InstanceType<typeof ConfigStore>;
  let http: HttpTestingController;
  let eventos: Subject<unknown>;
  let toast: { error: ReturnType<typeof vi.fn> };
  let auth: { currentUser: ReturnType<typeof signal<unknown>>; expirarSessao: ReturnType<typeof vi.fn> };
  const chamada = () => http.expectOne((r) => r.url.endsWith(URL));

  beforeEach(() => {
    localStorage.clear();
    eventos = new Subject();
    toast = { error: vi.fn() };
    auth = { currentUser: signal<unknown>({ id: 3, jogos: [{ jogoId: 7, roles: ['JOGADOR'] }] }), expirarSessao: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: { url: '/x', navigate: vi.fn() } },
        { provide: TempoRealService, useValue: { versoesDasRegras: () => eventos } },
      ],
    });
    regras = TestBed.inject(RegrasJogoService);
    store = TestBed.inject(ConfigStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });


  it('mudança de regra com busca no ar não se perde', () => {
    regras.carregar(7).subscribe();
    const velha = chamada();
    eventos.next({ tipo: 'regras', jogoId: 7, v: 2 });
    velha.flush(pacote(1));
    const novas = http.match((r) => r.url.endsWith(URL));
    const n = novas.length;
    novas.forEach((c) => c.flush(pacote(2)));
    expect(n).toBe(1);
  });
  it('recarregar() com busca no ar pede de novo', () => {
    regras.carregar(7).subscribe();
    regras.conferir(7).subscribe();
    const pedidas = http.match((r) => r.url.endsWith(URL));
    const n = pedidas.length;
    pedidas.forEach((c) => c.flush(pacote(1)));
    expect(n).toBe(2);
  });
  it('regras de uma conta não ficam no store para a outra', () => {
    regras.carregar(7).subscribe();
    chamada().flush(pacote(1, { papel: 'MESTRE' }));
    auth.currentUser.set({ id: 9, jogos: [{ jogoId: 7, roles: ['JOGADOR'] }] });
    localStorage.setItem('regras:9:7', JSON.stringify({ esquema: 2, versao: 5, papel: 'JOGADOR', dados: pacote(5) }));
    regras.carregar(7).subscribe();
    const visto = store.niveis().map((n) => n.id);
    chamada().flush(null, { status: 204, statusText: 'No Content' });
    expect(visto).toEqual([5]);
  });

  it('sair limpa o ConfigStore', () => {
    regras.carregar(7).subscribe();
    chamada().flush(pacote(1));
    (auth as { saiu?: () => boolean }).saiu = () => true;
    auth.currentUser.set(null);
    TestBed.tick();
    expect(store.niveis()).toEqual([]);
  });
});
