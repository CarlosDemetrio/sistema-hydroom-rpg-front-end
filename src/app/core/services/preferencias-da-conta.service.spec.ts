import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '@services/auth.service';
import { ThemeService } from '@services/theme.service';
import { AparenciaDoDado } from '@shared/components/dado/aparencia-do-dado';
import { temaPorId } from '../../theme/temas';
import { PreferenciasDaConta, PreferenciasDaContaService } from './preferencias-da-conta.service';

const ESMERALDA = { modelo: 'esmeralda', corDado: '#0f6b4b', corNumero: '#000000' };
const NOITE = { modelo: 'noite' as const, corDado: '#0c1026', corNumero: '#ffffff' };

type Usuario = { id: number; preferencias?: PreferenciasDaConta | null } | null;

/** Um carregamento de página: o que está no aparelho fica de uma chamada para a outra */
function abrirApp(conta?: Usuario) {
  TestBed.resetTestingModule();
  const currentUser = signal<Usuario>(null);
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { currentUser } }],
  });
  const servico = TestBed.inject(PreferenciasDaContaService);
  const tema = TestBed.inject(ThemeService);
  const dado = TestBed.inject(AparenciaDoDado);
  const http = TestBed.inject(HttpTestingController);
  const entrar = async (u: Usuario) => {
    currentUser.set(u);
    TestBed.tick();
    await esperar();
  };
  /** O tema baixa por import(): dá tempo antes do relógio da fila */
  const esperar = async () => {
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(600);
  };
  const enviados = () => http.match((r) => r.url.endsWith('/usuarios/me/preferencias'));
  /** O corpo do único envio, já respondido */
  const enviado = () => {
    const pedidos = enviados();
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].request.method).toBe('PUT');
    pedidos[0].flush(pedidos[0].request.body);
    return pedidos[0].request.body as PreferenciasDaConta;
  };
  const pronto = conta === undefined ? Promise.resolve() : entrar(conta);
  return { servico, tema, dado, http, entrar, esperar, enviados, enviado, pronto };
}

const conta = (preferencias: PreferenciasDaConta | null | undefined, id = 7): Usuario => ({ id, preferencias });

describe('PreferenciasDaContaService', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('servidor antigo (campo ausente): não envia nem aplica, hoje e depois', async () => {
    localStorage.setItem('app-theme', 'light');
    const app = abrirApp({ id: 7 });
    await app.pronto;
    app.tema.escolherAparencia('escuro');
    await app.esperar();

    expect(app.enviados()).toEqual([]);
    expect(app.tema.aparencia()).toBe('escuro');
    expect(app.servico.diferencas()).toEqual({});
  });

  it('escolha que não chegou ao servidor é enviada e vale mais que a da conta', async () => {
    localStorage.setItem('preferencias-pendentes:7', JSON.stringify({ aparencia: 'claro' }));
    const app = abrirApp(conta({ aparencia: 'aparelho' }));
    await app.pronto;

    expect(app.enviado()).toEqual({ aparencia: 'claro' });
    expect(app.tema.aparencia()).toBe('claro');
    expect(localStorage.getItem('preferencias-pendentes:7')).toBeNull();
  });

  it('campo vazio na conta e escolha no aparelho: envia a do aparelho', async () => {
    localStorage.setItem('app-theme', 'light');
    localStorage.setItem('app-tema', 'runa');
    localStorage.setItem('dados-aparencia:7', JSON.stringify(ESMERALDA));
    const app = abrirApp(conta(null));
    await app.pronto;

    expect(app.enviado()).toEqual({ tema: 'runa', aparencia: 'claro', dado: ESMERALDA });
  });

  it('nada escolhido em lado nenhum: não envia o padrão como se fosse escolha', async () => {
    const app = abrirApp(conta(null));
    await app.pronto;

    expect(app.enviados()).toEqual([]);
  });

  it('aparelho sem escolha: aplica a da conta, grava no aparelho e não devolve', async () => {
    const app = abrirApp(conta({ tema: 'runa', aparencia: 'claro', dado: ESMERALDA }));
    await app.pronto;

    expect(app.tema.temaId()).toBe('runa');
    expect(app.tema.aparencia()).toBe('claro');
    expect(app.dado.escolha()).toEqual(ESMERALDA);
    expect(localStorage.getItem('app-tema')).toBe('runa');
    expect(localStorage.getItem('app-theme')).toBe('light');
    expect(localStorage.getItem('dados-aparencia:7')).toContain('esmeralda');
    expect(app.enviados()).toEqual([]);
  });

  it('primeira vez com escolha diferente: fica a do aparelho, até "Usar a da conta"', async () => {
    localStorage.setItem('app-theme', 'dark');
    const app = abrirApp(conta({ aparencia: 'claro' }));
    await app.pronto;

    expect(app.tema.aparencia()).toBe('escuro');
    expect(app.servico.diferencas()).toEqual({ aparencia: 'claro' });
    expect(app.enviados()).toEqual([]);

    app.servico.usarDaConta(['tema', 'aparencia']);
    await app.esperar();
    expect(app.tema.aparencia()).toBe('claro');
    expect(app.servico.diferencas()).toEqual({});
    expect(app.enviados()).toEqual([]);
  });

  it('escolher outra opção com a diferença aberta: a nova vale na conta e a linha some', async () => {
    localStorage.setItem('app-theme', 'dark');
    const app = abrirApp(conta({ aparencia: 'claro' }));
    await app.pronto;
    app.tema.escolherAparencia('aparelho');

    expect(app.servico.diferencas()).toEqual({});
    await app.esperar();
    expect(app.enviado()).toEqual({ aparencia: 'aparelho' });
  });

  it('aparelho já ligado à conta: aplica a da conta', async () => {
    const primeira = abrirApp(conta({ aparencia: 'claro' }));
    await primeira.pronto;

    const depois = abrirApp(conta({ aparencia: 'aparelho' }));
    await depois.pronto;

    expect(depois.tema.aparencia()).toBe('aparelho');
    expect(depois.servico.diferencas()).toEqual({});
  });

  it('manda só o que foi tocado, uma vez, 500 ms depois da última', async () => {
    const app = abrirApp(conta(null));
    await app.pronto;

    app.tema.escolherAparencia('claro');
    await vi.advanceTimersByTimeAsync(300);
    app.dado.escolher(NOITE);
    await vi.advanceTimersByTimeAsync(499);
    expect(app.enviados()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);

    expect(app.enviado()).toEqual({ aparencia: 'claro', dado: NOITE });
  });

  it('sem rede ao escolher: na próxima abertura a escolha é enviada e fica', async () => {
    const app = abrirApp(conta(null));
    await app.pronto;
    app.tema.escolherAparencia('claro');
    await app.esperar();
    app.enviados()[0].error(new ProgressEvent('offline'), { status: 0 });

    const depois = abrirApp(conta({ aparencia: 'escuro' }));
    await depois.pronto;

    expect(depois.enviado()).toEqual({ aparencia: 'claro' });
    expect(depois.tema.aparencia()).toBe('claro');
  });

  it('o tema que não baixou não é enviado', async () => {
    const espiao = vi.spyOn(temaPorId('runa'), 'carregar').mockRejectedValue(new TypeError('sem rede'));
    const app = abrirApp(conta(null));
    await app.pronto;
    await app.tema.escolherTema('runa');
    await app.esperar();

    expect(app.enviados()).toEqual([]);
    espiao.mockRestore();
  });

  it('tema de outra conta no aparelho não é enviado para a minha; a minha se aplica', async () => {
    localStorage.setItem('app-tema', 'runa');
    localStorage.setItem('app-theme', 'light');
    localStorage.setItem('app-tema-dono', '5');
    const app = abrirApp(conta({ tema: 'animus' }));
    await app.pronto;

    expect(app.enviados()).toEqual([]);
    expect(app.tema.temaId()).toBe('animus');
  });

  it('valor desconhecido na conta é ignorado, e o do aparelho não passa por cima', async () => {
    localStorage.setItem('app-tema', 'runa');
    const app = abrirApp(conta({ tema: 'tema-de-amanha', dado: { modelo: 'ouro', corDado: '#000000', corNumero: '#ffffff' } }));
    await app.pronto;

    expect(app.enviados()).toEqual([]);
    expect(app.servico.diferencas()).toEqual({});
    expect(localStorage.getItem('app-tema')).toBe('runa');
  });

  it('a mesma conta relida na página não volta a aplicar', async () => {
    const app = abrirApp(conta({ aparencia: 'claro' }));
    await app.pronto;
    app.tema.escolherAparencia('escuro');
    await app.entrar(conta({ aparencia: 'claro' }));

    expect(app.tema.aparencia()).toBe('escuro');
  });
});
