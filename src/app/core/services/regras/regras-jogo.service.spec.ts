import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, vi } from 'vitest';

import { ConfigStore } from '@core/stores/config.store';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { RegrasJogoService } from './regras-jogo.service';

const URL = '/api/v1/jogos/7/pacote-regras';
const selo = (s: string) => ({ headers: { 'X-Selo': s } });
const igual = (s: string) => ({ status: 204, statusText: 'No Content', headers: { 'X-Selo': s } });

function pacote(versao: number, extra: object = {}) {
  const listas = Object.fromEntries(
    ['atributos', 'aptidoes', 'tiposAptidao', 'niveis', 'classes', 'vantagens', 'categoriasVantagem',
      'pontosVantagem', 'racas', 'dadosProspeccao', 'presencas', 'generos', 'indoles', 'membrosCorpo',
      'bonus', 'habilidades'].map((nome) => [nome, []]),
  );
  return { ...listas, niveis: [{ id: versao }], versao, papel: 'JOGADOR', ...extra };
}

describe('RegrasJogoService', () => {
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

  function primeiraCarga() {
    regras.carregar(7).subscribe();
    chamada().flush(pacote(1), selo('s1'));
  }

  it('sem guardado, espera a resposta, alimenta o store e guarda por pessoa e jogo', () => {
    let terminou = false;
    regras.carregar(7).subscribe(() => (terminou = true));
    expect(store.loading()).toBe(true);
    const req = chamada();
    expect(req.request.params.keys()).toEqual([]);
    req.flush(pacote(1), selo('s1'));
    expect(terminou).toBe(true);
    expect(store.niveis()).toEqual([{ id: 1 }]);
    expect(store.loading()).toBe(false);
    expect(JSON.parse(localStorage.getItem('regras:3:7')!).versao).toBe(1);
  });

  it('preparar sem guardado e sem rede não avisa: o erro é o da lista', () => {
    regras.preparar(7).subscribe();
    chamada().flush(null, { status: 502, statusText: 'Bad Gateway' });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('preparar com guardado entrega na hora e confere pelo selo', () => {
    primeiraCarga();
    store.descartarRegras();
    regras.preparar(7).subscribe();
    expect(store.niveis()).toEqual([{ id: 1 }]);
    const req = chamada();
    expect(req.request.params.get('selo')).toBe('s1');
    req.flush(null, igual('s1'));
  });

  it('com guardado responde na hora, confere o selo e o 204 mantém', () => {
    primeiraCarga();
    let terminou = false;
    regras.carregar(7).subscribe(() => (terminou = true));
    expect(terminou).toBe(true);
    const req = chamada();
    expect(req.request.params.get('selo')).toBe('s1');
    expect(req.request.params.has('conhecida')).toBe(false);
    req.flush(null, igual('s1'));
    expect(store.niveis()).toEqual([{ id: 1 }]);
  });

  it('evento com a mesma versão não busca; com outra, busca e troca', () => {
    primeiraCarga();
    eventos.next({ tipo: 'regras', jogoId: 7, v: 1 });
    eventos.next({ tipo: 'regras', jogoId: 9, v: 5 });
    http.expectNone((r) => r.url.endsWith(URL));
    eventos.next({ tipo: 'regras', jogoId: 7, v: 2 });
    chamada().flush(pacote(2));
    expect(store.niveis()).toEqual([{ id: 2 }]);
  });

  it('papel trocado pede o pacote inteiro', () => {
    primeiraCarga();
    auth.currentUser.set({ id: 3, jogos: [{ jogoId: 7, roles: ['MESTRE'] }] });
    regras.conferir(7).subscribe();
    const req = chamada();
    expect(req.request.params.keys()).toEqual([]);
    req.flush(pacote(1, { papel: 'MESTRE' }));
  });

  it('403 apaga o guardado e esvazia o store', () => {
    primeiraCarga();
    regras.conferir(7).subscribe();
    chamada().flush(null, { status: 403, statusText: 'Forbidden' });
    expect(localStorage.getItem('regras:3:7')).toBeNull();
    expect(store.niveis()).toEqual([]);
    expect(store.error()).not.toBeNull();
  });

  it('401 não apaga e leva ao login', () => {
    primeiraCarga();
    regras.conferir(7).subscribe();
    chamada().flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(localStorage.getItem('regras:3:7')).not.toBeNull();
    expect(auth.expirarSessao).toHaveBeenCalled();
  });

  it('cota cheia não quebra e a versão fica na memória', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError');
    });
    primeiraCarga();
    expect(store.niveis()).toEqual([{ id: 1 }]);
    regras.conferir(7).subscribe();
    const req = chamada();
    expect(req.request.params.get('selo')).toBe('s1');
    req.flush(null, igual('s1'));
  });

  it('quem pediu pode sair: a resposta vale para quem ainda espera', () => {
    const primeira = regras.conferir(7).subscribe();
    let terminou = false;
    regras.carregar(7).subscribe(() => (terminou = true));
    primeira.unsubscribe();
    chamada().flush(pacote(1));
    expect(terminou).toBe(true);
    expect(store.niveis()).toEqual([{ id: 1 }]);
  });

  it('monta as regras de cálculo por id de configuração', () => {
    regras.carregar(7).subscribe();
    chamada().flush(pacote(1, {
      atributos: [{ id: 10, abreviacao: 'VIG', formulaImpeto: 'total' }, { id: 11, abreviacao: 'SAB' }],
      bonus: [{ id: 20, formulaBase: 'FOR' }],
      // O Mestre trocou os papéis: vale o que o servidor diz, não a sigla
      atributoVidaId: 11,
      atributoEssenciaId: 10,
      membrosCorpo: [{ id: 30, porcentagemVida: 0.29 }],
    }));
    expect(regras.regrasDeCalculo(7)).toEqual({
      atributoVidaId: 11,
      atributoEssenciaId: 10,
      formulasImpeto: { 10: 'total', 11: null },
      formulasBonus: { 20: 'FOR' },
      porcentagensMembros: { 30: 0.29 },
    });
  });
});

describe('RegrasJogoService: menos esperas', () => {
  let regras: RegrasJogoService;
  let store: InstanceType<typeof ConfigStore>;
  let http: HttpTestingController;
  let eventos: Subject<unknown>;
  const chamada = () => http.expectOne((r) => r.url.endsWith(URL));
  const nenhuma = () => http.expectNone((r) => r.url.endsWith(URL));

  beforeEach(() => {
    localStorage.clear();
    eventos = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: signal({ id: 3 }), expirarSessao: vi.fn() } },
        { provide: ToastService, useValue: { error: vi.fn() } },
        { provide: Router, useValue: { url: '/x', navigate: vi.fn() } },
        { provide: TempoRealService, useValue: { versoesDasRegras: () => eventos } },
      ],
    });
    regras = TestBed.inject(RegrasJogoService);
    store = TestBed.inject(ConfigStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista de quem nasce depois do pacote: sem pedido no ar, vai pela rota e não pede o pacote de novo', () => {
    regras.carregar(7).subscribe();
    chamada().flush(pacote(1), selo('s1'));
    let lido: unknown;
    regras.lista(7, 'faixasCarga', () => of(['da rota']), undefined, true).subscribe((v) => (lido = v));
    nenhuma();
    expect(lido).toEqual(['da rota']);
  });

  it('lista de quem nasce com o pacote no ar: aproveita o mesmo pedido', () => {
    regras.carregar(7).subscribe();
    const req = chamada();
    let lido: unknown;
    regras.lista(7, 'faixasCarga', () => of(['da rota']), undefined, true).subscribe((v) => (lido = v));
    nenhuma();
    req.flush(pacote(1, { faixasCarga: ['do pacote'] }), selo('s1'));
    expect(lido).toEqual(['do pacote']);
  });

  it('o adiantado não toca no store até ser usado, e é um pedido só', () => {
    regras.adiantar(7);
    const req = chamada();
    expect(store.jogoId()).toBeNull();
    req.flush(pacote(1));
    expect(store.niveis()).toEqual([]);
    regras.carregar(7).subscribe();
    nenhuma();
    expect(store.niveis()).toEqual([{ id: 1 }]);
  });

  it('descartado é cancelado e não escreve por cima do jogo certo', () => {
    regras.adiantar(7);
    const req = chamada();
    regras.descartarAdiantado();
    expect(req.cancelled).toBe(true);
  });

  it('adiantado que falhou não vale: pede de novo', () => {
    regras.adiantar(7);
    chamada().flush(null, { status: 500, statusText: 'Erro' });
    regras.carregar(7).subscribe();
    chamada().flush(pacote(2));
    expect(store.niveis()).toEqual([{ id: 2 }]);
  });

  it('mudança de regra descarta o adiantado', () => {
    regras.adiantar(7);
    const req = chamada();
    eventos.next({ tipo: 'regras', jogoId: 7, v: 2 });
    expect(req.cancelled).toBe(true);
  });

  it('leitura do aviso que falhou é tentada de novo pela tela, no ar ou já respondida', () => {
    regras.carregar(7).subscribe();
    chamada().flush(pacote(1));
    const falhar = () => chamada().flush(null, { status: 500, statusText: 'Erro' });

    eventos.next({ tipo: 'regras', jogoId: 7, v: 2 });
    falhar();
    regras.aposMudanca(7).subscribe();
    chamada().flush(pacote(2));
    expect(store.niveis()).toEqual([{ id: 2 }]);

    eventos.next({ tipo: 'regras', jogoId: 7, v: 3 });
    let terminou = false;
    regras.aposMudanca(7).subscribe(() => (terminou = true));
    falhar();
    expect(terminou).toBe(false);
    chamada().flush(pacote(3));
    expect(terminou).toBe(true);
    expect(store.niveis()).toEqual([{ id: 3 }]);
  });

  it('depois do evento, a tela aproveita o mesmo pedido', () => {
    regras.carregar(7).subscribe();
    chamada().flush(pacote(1));
    eventos.next({ tipo: 'regras', jogoId: 7, v: 2 });
    let terminou = false;
    regras.aposMudanca(7).subscribe(() => (terminou = true));
    const req = chamada();
    expect(terminou).toBe(false);
    req.flush(pacote(2));
    expect(terminou).toBe(true);
    regras.aposMudanca(7).subscribe();
    nenhuma();
  });
});
