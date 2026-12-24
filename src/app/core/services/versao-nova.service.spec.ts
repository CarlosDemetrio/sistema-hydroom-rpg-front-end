import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { CHAVE_RECARGA, RECARREGAR, VersaoNovaService } from './versao-nova.service';

const SEM_PEDACO = new TypeError('Failed to fetch dynamically imported module: https://x/chunk-A.js');

describe('VersaoNovaService', () => {
  const recarregar = vi.fn();
  const eventos = new Subject<unknown>();

  /** Cada chamada é uma página recém-aberta: só o sessionStorage passa de uma para outra */
  function abrir(): VersaoNovaService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: RECARREGAR, useValue: recarregar },
        { provide: Router, useValue: { events: eventos } },
      ],
    });
    const servico = TestBed.inject(VersaoNovaService);
    servico.iniciar();
    return servico;
  }

  const falhar = (servico: VersaoNovaService, erro: unknown = SEM_PEDACO) =>
    servico.aoFalhar(new NavigationError(1, '/jogador/fichas', erro));

  beforeEach(() => {
    recarregar.mockReset();
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('falta um pedaço na troca de tela: recarrega no destino', async () => {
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

    await servico.tentarNovamente();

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

  it.each([
    ['diz que não gravou', () => Promise.resolve(false)],
    ['dá erro', () => Promise.reject(new Error('rede'))],
  ])('não recarrega se a gravação %s', async (_caso, gravar) => {
    const servico = abrir();
    servico.antesDeSair(gravar);

    await falhar(servico);

    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('gravacao');
  });

  it('quem saiu de cena não segura mais a recarga', async () => {
    const servico = abrir();
    const sair = servico.antesDeSair(() => Promise.resolve(false));
    sair();

    await falhar(servico);

    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('outro erro de navegação não recarrega nem mostra nada', async () => {
    const servico = abrir();

    await falhar(servico, new Error('NG04002: Cannot match any routes'));

    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBeNull();
  });

  it('sem sessionStorage não recarrega sozinho, para não virar laço', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      removeItem: () => {},
      setItem: () => {
        throw new Error('bloqueado');
      },
    });
    const servico = abrir();

    await falhar(servico);

    expect(recarregar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('pedaco');
  });
});
