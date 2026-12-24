import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { CHAVE_RECARGA, RECARREGAR, SERVIDOR_RESPONDE, VersaoNovaService } from './versao-nova.service';

const SEM_PEDACO = new TypeError('Failed to fetch dynamically imported module: https://x/chunk-A.js');

describe('VersaoNovaService', () => {
  const recarregar = vi.fn();
  const responde = vi.fn<() => Promise<boolean>>();
  const eventos = new Subject<unknown>();

  /** Cada chamada é uma página recém-aberta: só o sessionStorage passa de uma para outra */
  function abrir(): VersaoNovaService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: RECARREGAR, useValue: recarregar },
        { provide: SERVIDOR_RESPONDE, useValue: responde },
        { provide: Router, useValue: { events: eventos } },
      ],
    });
    const servico = TestBed.inject(VersaoNovaService);
    servico.iniciar();
    return servico;
  }

  const falhar = (servico: VersaoNovaService, erro: unknown = SEM_PEDACO) =>
    servico.aoFalhar(new NavigationError(1, '/jogador/fichas', erro));

  function campo(dentroDe = 'div'): HTMLInputElement {
    const tela = document.createElement(dentroDe);
    const input = tela.appendChild(document.createElement('input'));
    document.body.appendChild(tela);
    return input;
  }

  const digitar = (input: HTMLInputElement) => input.dispatchEvent(new Event('input', { bubbles: true }));

  beforeEach(() => {
    recarregar.mockReset();
    responde.mockReset().mockResolvedValue(true);
    sessionStorage.clear();
    document.body.innerHTML = '';
  });
  afterEach(() => vi.unstubAllGlobals());

  it('nada mexido e servidor respondendo: recarrega no destino', async () => {
    await falhar(abrir());

    expect(recarregar).toHaveBeenCalledExactlyOnceWith('/jogador/fichas');
  });

  it.each([
    'error loading dynamically imported module: https://x/chunk-A.js',
    'Importing a module script failed.',
    "'text/html' is not a valid JavaScript MIME type.",
    'Loading chunk 12 failed.',
  ])('reconhece a falha de cada navegador (%s)', async (mensagem) => {
    await falhar(abrir(), new TypeError(mensagem));

    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('sem o servidor responder não recarrega: avisa e a pessoa fica onde está', async () => {
    responde.mockResolvedValue(false);
    const servico = abrir();

    await falhar(servico);
    await servico.atualizar();
    await servico.recarregarPerdendo();

    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('sem-conexao');
    expect(sessionStorage.getItem(CHAVE_RECARGA)).toBeNull();
  });

  it.each([
    ['digitado', (c: HTMLInputElement) => digitar(c)],
    ['mudado', (c: HTMLInputElement) => c.dispatchEvent(new Event('change', { bubbles: true }))],
    ['teclado em campo de número', (c: HTMLInputElement) =>
      c.dispatchEvent(new KeyboardEvent('keydown', { key: '7', bubbles: true }))],
    ['controle do formulário sujo', (c: HTMLInputElement) => c.classList.add('ng-dirty')],
  ])('campo mexido (%s): não recarrega sozinho', async (_caso, mexer) => {
    const servico = abrir();
    mexer(campo());

    await falhar(servico);

    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('digitado');
  });

  it('tecla que não escreve não conta', async () => {
    const servico = abrir();
    campo().dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));

    await falhar(servico);

    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('"Atualizar" com o campo ainda na tela pede a confirmação; confirmada, recarrega', async () => {
    const servico = abrir();
    digitar(campo());
    await falhar(servico);

    await servico.atualizar();
    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('perder');

    await servico.recarregarPerdendo();
    expect(recarregar).toHaveBeenCalledExactlyOnceWith('/jogador/fichas');
  });

  it('salvou e o diálogo fechou: "Atualizar" recarrega sem perguntar', async () => {
    const servico = abrir();
    const input = campo();
    digitar(input);
    await falhar(servico);
    input.remove();

    await servico.atualizar();

    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('o que foi digitado na criação é gravado por ela: "Atualizar" não pergunta', async () => {
    const servico = abrir();
    digitar(campo('app-ficha-wizard'));
    await falhar(servico);
    expect(servico.erro()).toBe('digitado');

    await servico.atualizar();

    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('tela que abre esquece o que foi mexido na anterior', async () => {
    const servico = abrir();
    digitar(campo());
    eventos.next(new NavigationEnd(2, '/a', '/a'));

    await falhar(servico);

    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('segunda falha depois de recarregar não recarrega: mostra o erro', async () => {
    await falhar(abrir());
    const depois = abrir();

    await falhar(depois);

    expect(recarregar).toHaveBeenCalledTimes(1);
    expect(depois.erro()).toBe('pedaco');
  });

  it('tela que abre limpa a marca: a próxima versão pode recarregar de novo', async () => {
    await falhar(abrir());
    abrir();
    eventos.next(new NavigationEnd(2, '/jogador/fichas', '/jogador/fichas'));

    expect(sessionStorage.getItem(CHAVE_RECARGA)).toBeNull();
  });

  it('"Tentar novamente" recarrega mesmo com a marca', async () => {
    sessionStorage.setItem(CHAVE_RECARGA, '/jogador/fichas');
    const servico = abrir();
    await falhar(servico);

    await servico.atualizar();

    expect(recarregar).toHaveBeenCalledExactlyOnceWith('/jogador/fichas');
  });

  it('grava o que está pendente antes de recarregar', async () => {
    const servico = abrir();
    let terminar!: (gravou: boolean) => void;
    servico.antesDeSair(() => new Promise<boolean>((ok) => (terminar = ok)));

    const falha = falhar(servico);
    await Promise.resolve();
    expect(recarregar).not.toHaveBeenCalled();

    terminar(true);
    await falha;

    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('digitado enquanto a gravação ia: não recarrega sozinho', async () => {
    const servico = abrir();
    let terminar!: (gravou: boolean) => void;
    servico.antesDeSair(() => new Promise<boolean>((ok) => (terminar = ok)));
    const falha = falhar(servico);
    await Promise.resolve();

    digitar(campo());
    terminar(true);
    await falha;

    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('digitado');
  });

  it('trocar só a aba não esquece o campo mexido nem fecha o aviso', async () => {
    const servico = abrir();
    eventos.next(new NavigationEnd(1, '/ficha/1?aba=a', '/ficha/1?aba=a'));
    digitar(campo());
    await falhar(servico);

    eventos.next(new NavigationEnd(2, '/ficha/1?aba=b', '/ficha/1?aba=b'));
    expect(servico.erro()).toBe('digitado');

    await servico.atualizar();
    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('perder');
  });

  it.each([
    ['diz que não gravou', () => Promise.resolve(false as const), 'perder'],
    ['dá erro', () => Promise.reject(new Error('rede')), 'perder'],
    ['foi recusada pelo servidor', () => Promise.resolve('recusada' as const), 'recusada'],
  ])('não recarrega se a gravação %s', async (_caso, gravar, erro) => {
    const servico = abrir();
    servico.antesDeSair(gravar);

    await falhar(servico);

    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe(erro);
  });

  it('quem saiu de cena não segura mais a recarga', async () => {
    const servico = abrir();
    const sair = servico.antesDeSair(() => Promise.resolve(false));
    sair();

    await falhar(servico);

    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('"Agora não" só fecha o aviso', async () => {
    const servico = abrir();
    digitar(campo());
    await falhar(servico);

    servico.agoraNao();

    expect(servico.erro()).toBeNull();
    expect(recarregar).not.toHaveBeenCalled();
  });

  it('outro erro de navegação não recarrega nem mostra nada', async () => {
    const servico = abrir();

    await falhar(servico, new Error('NG04002: Cannot match any routes'));

    expect(recarregar).not.toHaveBeenCalled();
    expect(responde).not.toHaveBeenCalled();
    expect(servico.erro()).toBeNull();
  });

  it('sem sessionStorage não recarrega sozinho, para não virar laço', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      removeItem: vi.fn(),
      setItem: () => {
        throw new Error('bloqueado');
      },
    });
    const servico = abrir();

    await falhar(servico);

    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('pedaco');
  });

  it.each([
    ['responde', () => Promise.resolve({ ok: true }), true],
    ['responde com erro', () => Promise.resolve({ ok: false }), false],
    ['não responde', () => Promise.reject(new TypeError('offline')), false],
  ])('confirma o servidor pelo index.html sem cache: %s', async (_caso, resposta, esperado) => {
    const buscar = vi.fn(resposta);
    vi.stubGlobal('fetch', buscar);
    TestBed.resetTestingModule();

    expect(await TestBed.inject(SERVIDOR_RESPONDE)()).toBe(esperado);
    const [url, opcoes] = buscar.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.pathname).toBe('/index.html');
    expect(opcoes.cache).toBe('no-store');
  });
});
