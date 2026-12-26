import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AtributoConfigService } from './atributo-config.service';
import { ItemConfigService } from './item-config.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { regrasMudaramInterceptor } from '@core/services/regras/regras-mudaram.interceptor';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';

const nomes = (lista: { nome?: string }[]) => lista.map((i) => i.nome);
const pacote = (nome: string) => ({ atributos: [{ id: 1, nome }], itens: [{ id: 2, nome }], versao: 1, papel: 'MESTRE' });

describe('BaseConfigService.loadItems com o pacote guardado', () => {
  let regras: RegrasJogoService;
  let http: HttpTestingController;
  let emitidos: (string | undefined)[][];
  let erros: number;
  let terminou: boolean;

  const chamada = () => http.expectOne((r) => r.url.endsWith('/pacote-regras'));
  const responder = (nome: string, selo: string) => chamada().flush(pacote(nome), { headers: { 'X-Selo': selo } });
  const abrir = (servico: { loadItems: AtributoConfigService['loadItems'] | ItemConfigService['loadItems'] }) => {
    emitidos = [];
    erros = 0;
    terminou = false;
    servico.loadItems().subscribe({
      next: (l) => emitidos.push(nomes(l as { nome?: string }[])),
      error: () => erros++,
      complete: () => (terminou = true),
    });
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([regrasMudaramInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: signal({ id: 3, jogos: [{ jogoId: 7, roles: ['MESTRE'] }] }) } },
        { provide: ToastService, useValue: { error: vi.fn() } },
        { provide: Router, useValue: { url: '/x', navigate: vi.fn() } },
        { provide: TempoRealService, useValue: { versoesDasRegras: () => new Subject() } },
        { provide: CurrentGameService, useValue: { currentGameId: () => 7, hasCurrentGame: () => true, currentGame: () => null } },
      ],
    });
    regras = TestBed.inject(RegrasJogoService);
    http = TestBed.inject(HttpTestingController);
    regras.carregar(7).subscribe();
    responder('Força', 's1');
  });

  afterEach(() => http.verify());

  it('emite o guardado na hora e depois o conferido', () => {
    abrir(TestBed.inject(AtributoConfigService));
    expect(emitidos).toEqual([['Força']]);
    responder('Vigor', 's2');
    expect(emitidos).toEqual([['Força'], ['Vigor']]);
    expect(terminou).toBe(true);
  });

  it('o catálogo de itens também abre com o guardado', () => {
    abrir(TestBed.inject(ItemConfigService));
    expect(emitidos).toEqual([['Força']]);
    responder('Espada', 's2');
    expect(emitidos).toEqual([['Força'], ['Espada']]);
  });

  it('depois de gravar, só o conferido', () => {
    regras.sujar();
    abrir(TestBed.inject(AtributoConfigService));
    expect(emitidos).toEqual([]);
    responder('Vigor', 's2');
    expect(emitidos).toEqual([['Vigor']]);
  });

  it('conferência e rota falham: fica o guardado, sem erro na tela', () => {
    abrir(TestBed.inject(AtributoConfigService));
    chamada().flush(null, { status: 502, statusText: 'Bad Gateway' });
    http.expectOne((r) => r.url.endsWith('/configuracoes/atributos')).flush(null, { status: 502, statusText: 'Bad Gateway' });
    expect(emitidos).toEqual([['Força']]);
    expect(erros).toBe(0);
    expect(terminou).toBe(true);
  });
});
