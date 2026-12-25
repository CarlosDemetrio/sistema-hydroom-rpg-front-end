import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { UrlTree, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { NEVER, Observable, firstValueFrom, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentGameGuard } from './current-game.guard';
import { AuthService, UserInfo } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogosStore } from '@core/stores/jogos.store';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { ToastService } from '@services/toast.service';
import { JogoResumo } from '@core/models/jogo.model';

const jogo = (id: number): JogoResumo => ({
  id, nome: `Jogo ${id}`, descricao: null, totalParticipantes: 1, ativo: true, meuRole: 'JOGADOR',
});

const usuario = (role: 'MESTRE' | 'JOGADOR', ...jogos: [number, string][]): UserInfo => ({
  nome: 'Ana', email: 'ana@test.com', role,
  jogos: jogos.map(([jogoId, statusParticipacao]) => ({
    jogoId, jogoNome: `Jogo ${jogoId}`, roles: ['JOGADOR'], statusParticipacao,
  })),
});

describe('currentGameGuard', () => {
  const user = signal<UserInfo | null>(null);
  let getUserInfo: ReturnType<typeof vi.fn<() => unknown>>;
  let loadJogos: ReturnType<typeof vi.fn<() => unknown>>;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  async function executar(u: UserInfo, jogos: JogoResumo[], salvo?: number, erro?: unknown, recarregado = u, rota: object = { data: {}, params: {} }, url = '') {
    user.set(u);
    if (salvo) localStorage.setItem('currentGameId', String(salvo));
    getUserInfo = vi.fn(() => {
      user.set(recarregado);
      return of(recarregado);
    });
    loadJogos = vi.fn(() => {
      if (erro) return throwError(() => erro);
      TestBed.inject(JogosStore).setJogos(jogos);
      TestBed.tick();
      return of(jogos);
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ToastService, useValue: {} },
        { provide: AuthService, useValue: { currentUser: user.asReadonly(), saiu: signal(false), getUserInfo: () => getUserInfo() } },
        { provide: JogoBusinessService, useValue: { loadJogos: (o?: unknown) => (loadJogos as (o?: unknown) => unknown)(o) } },
      ],
    });
    const resultado = await TestBed.runInInjectionContext(() =>
      firstValueFrom(currentGameGuard(rota as never, { url } as never) as Observable<boolean | UrlTree>)
    );
    return resultado instanceof UrlTree ? resultado.toString() : resultado;
  }

  it('(FE-73) com o jogo já carregado, servidor mudo não segura a navegação', async () => {
    vi.useFakeTimers();
    try {
      user.set(usuario('JOGADOR', [1, 'APROVADO']));
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: ToastService, useValue: {} },
          { provide: AuthService, useValue: { currentUser: user.asReadonly(), saiu: signal(false) } },
          { provide: JogoBusinessService, useValue: { loadJogos: () => NEVER } },
        ],
      });
      TestBed.inject(JogosStore).setJogos([jogo(1)]);
      const decidiu = vi.fn();
      TestBed.runInInjectionContext(() =>
        (currentGameGuard({ data: {}, params: {} } as never, {} as never) as Observable<unknown>).subscribe(decidiu));

      vi.advanceTimersByTime(1000);

      expect(decidiu).toHaveBeenCalledWith(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('libera quando há jogo atual', async () => {
    expect(await executar(usuario('JOGADOR', [1, 'APROVADO']), [jogo(1)])).toBe(true);
    expect(loadJogos).toHaveBeenCalledOnce();
    expect(getUserInfo).not.toHaveBeenCalled();
  });

  it('(FE-57) o jogo escolhido deixou de valer: guarda qual era, para explicar em Jogos', async () => {
    expect(await executar(usuario('JOGADOR', [3, 'BANIDO']), [jogo(3)], 3)).toBe('/jogador/jogos');
    expect(TestBed.inject(CurrentGameService).jogoPerdido()).toBe(3);
  });

  it('sem jogo, leva o Jogador para a busca de jogos', async () => {
    expect(await executar(usuario('JOGADOR'), [])).toBe('/jogador/jogos');
  });

  it('sem jogo, leva o Mestre para os jogos dele', async () => {
    expect(await executar(usuario('MESTRE'), [])).toBe('/mestre/jogos');
  });

  it('com vários jogos e nenhum escolhido, pede a escolha', async () => {
    const u = usuario('JOGADOR', [1, 'APROVADO'], [2, 'APROVADO']);
    expect(await executar(u, [jogo(1), jogo(2)])).toBe('/jogador/jogos');
  });

  it('quem acabou de ser aprovado entra no jogo escolhido: recarrega o usuário antes de decidir', async () => {
    const antes = usuario('JOGADOR', [1, 'APROVADO'], [2, 'APROVADO'], [3, 'PENDENTE']);
    const depois = usuario('JOGADOR', [1, 'APROVADO'], [2, 'APROVADO'], [3, 'APROVADO']);

    expect(await executar(antes, [jogo(1), jogo(2), jogo(3)], 3, undefined, depois)).toBe(true);
    expect(TestBed.inject(CurrentGameService).currentGameId()).toBe(3);
  });

  it('confere o papel no jogo já corrigido, e não no que estava guardado', async () => {
    const u = usuario('MESTRE', [2, 'APROVADO']);
    const rota = { data: { roles: ['MESTRE'] } };

    expect(await executar(u, [jogo(2)], 99, undefined, u, rota)).toBe('/unauthorized');
    expect(TestBed.inject(CurrentGameService).currentGameId()).toBe(2);
  });

  describe('tela com o jogo no endereço', () => {
    const rota = (id: number) => ({ data: {}, firstChild: { data: { jogoDoEndereco: true }, params: { id: String(id) } } });
    const mestreEm = (jogoId: number): UserInfo => ({
      ...usuario('JOGADOR'),
      jogos: [
        { jogoId, jogoNome: `Jogo ${jogoId}`, roles: ['MESTRE', 'JOGADOR'], statusParticipacao: 'APROVADO' },
        { jogoId: 2, jogoNome: 'Jogo 2', roles: ['JOGADOR'], statusParticipacao: 'APROVADO' },
      ],
    });

    it('jogo ativo passa a ser o atual', async () => {
      const u = mestreEm(1);
      expect(await executar(u, [jogo(1), jogo(2)], 2, undefined, u, rota(1))).toBe(true);
      expect(TestBed.inject(CurrentGameService).currentGameId()).toBe(1);
    });

    it('jogo inativo abre, sem virar o atual', async () => {
      const u = mestreEm(1);
      expect(await executar(u, [{ ...jogo(1), ativo: false }, jogo(2)], 2, undefined, u, rota(1))).toBe(true);
      expect(TestBed.inject(CurrentGameService).currentGameId()).toBe(2);
    });

    it('administrador abre jogo de que não participa, sem trocar o atual', async () => {
      const u: UserInfo = { ...usuario('JOGADOR', [2, 'APROVADO']), tipoUsuario: 'ADMIN' };
      expect(await executar(u, [jogo(2)], 2, undefined, u, rota(1))).toBe(true);
      expect(TestBed.inject(CurrentGameService).currentGameId()).toBe(2);
    });
  });

  describe('(FE-110) ficha de um jogo (`jogoDaFicha`)', () => {
    const rota = { data: { roles: ['MESTRE'], jogoDaFicha: true }, params: { id: '8' } };
    const dosDois: UserInfo = { nome: 'Ana', email: 'a@t.com', role: 'JOGADOR', jogos: [
      { jogoId: 1, jogoNome: 'Jogo 1', roles: ['JOGADOR'], statusParticipacao: 'APROVADO' },
      { jogoId: 2, jogoNome: 'Jogo 2', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
    ] };

    it('abre mesmo com o papel do jogo atual sendo outro: quem decide é o jogo da ficha', async () => {
      expect(await executar(dosDois, [jogo(1), jogo(2)], 1, undefined, dosDois, rota)).toBe(true);
    });

    const jogadorDe = (...jogos: [number, string][]) => usuario('JOGADOR', ...jogos);
    const daFicha = { data: { roles: ['JOGADOR'], jogoDaFicha: true }, params: { id: '8' } };

    it('sem nenhum jogo aprovado, vai para a busca de jogos', async () => {
      const u = jogadorDe([1, 'PENDENTE']);

      expect(await executar(u, [jogo(1)], undefined, undefined, u, daFicha)).toBe('/jogador/jogos');
      expect(getUserInfo).toHaveBeenCalled();
    });

    it('aprovado há pouco: relê o usuário antes de barrar', async () => {
      expect(await executar(jogadorDe([1, 'PENDENTE']), [jogo(1)], undefined, undefined,
        jogadorDe([1, 'APROVADO']), daFicha)).toBe(true);
    });

    it('ADMIN sem participação abre a ficha', async () => {
      const u: UserInfo = { ...jogadorDe(), tipoUsuario: 'ADMIN' };

      expect(await executar(u, [], undefined, undefined, u, daFicha)).toBe(true);
    });

    const mestreDe1: UserInfo = { nome: 'Bia', email: 'b@t.com', role: 'MESTRE', jogos: [
      { jogoId: 1, jogoNome: 'Jogo 1', roles: ['MESTRE'], statusParticipacao: 'APROVADO' },
    ] };
    const rotaDe = (papel: string) => ({ data: { roles: [papel], jogoDaFicha: true }, params: { id: '9' } });

    it.each([
      ['JOGADOR', '/jogador/fichas/9?aba=ficha', mestreDe1, '/mestre/fichas/9?aba=ficha'],
      ['MESTRE', '/mestre/fichas/9', usuario('JOGADOR', [1, 'APROVADO']), '/jogador/fichas/9'],
    ])('link de ficha para %s aberto por quem só tem o outro papel: troca de área', async (papel, url, u, esperado) => {
      expect(await executar(u, [jogo(1)], 1, undefined, u, rotaDe(papel), url)).toBe(esperado);
    });

    it('abre sem jogo atual: a ficha escolhe o dela', async () => {
      expect(await executar(dosDois, [jogo(1), jogo(2)], undefined, undefined, dosDois, rota)).toBe(true);
    });

    it('o ADMIN não é levado para a outra área', async () => {
      const u: UserInfo = { ...usuario('JOGADOR', [1, 'APROVADO']), tipoUsuario: 'ADMIN' };
      const doMestre = { data: { roles: ['MESTRE'], jogoDaFicha: true }, params: { id: '9' } };

      expect(await executar(u, [jogo(1)], 1, undefined, u, doMestre, '/mestre/fichas/9')).toBe(true);
    });
  });

  it('tela com `semJogo` abre sem jogo atual', async () => {
    const rota = { data: {}, firstChild: { data: { semJogo: true } } };
    const u = usuario('MESTRE');

    expect(await executar(u, [], undefined, undefined, u, rota)).toBe(true);
  });

  it('erro ao carregar os jogos: leva à lista de jogos do papel, sem quebrar a navegação', async () => {
    const erro = new HttpErrorResponse({ status: 500 });
    expect(await executar(usuario('JOGADOR', [1, 'APROVADO']), [], 1, erro)).toBe('/jogador/jogos');
  });

  it('erro 401: só cancela, quem leva ao login é o interceptor', async () => {
    const erro = new HttpErrorResponse({ status: 401 });
    expect(await executar(usuario('JOGADOR', [1, 'APROVADO']), [], 1, erro)).toBe(false);
  });
});
