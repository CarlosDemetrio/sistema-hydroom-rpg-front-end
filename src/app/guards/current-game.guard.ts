import { EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRouteSnapshot, CanActivateFn, GuardResult, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { roleGuard } from './role.guard';

/** A tela que vai abrir: é nela que ficam o :id e as opções da rota. */
function tela(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? tela(route.firstChild) : route;
}

/**
 * Único lugar que resolve usuário e jogo atual, e só então confere o papel (roleGuard).
 * Fica no grupo de rotas (`mestre`, `jogador`, `mestre/config`) e vale para todas as filhas.
 *
 * Sem jogo atual, leva à lista de jogos do papel, a não ser que a tela tenha `data.semJogo`.
 */
export const currentGameGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const contextService = inject(ContextService);
  const currentGameService = inject(CurrentGameService);
  const jogoBusinessService = inject(JogoBusinessService);
  const router = inject(Router);
  const injector = inject(EnvironmentInjector);
  const { data } = tela(route);

  const listaDeJogos = () =>
    router.createUrlTree([contextService.ehJogadorAtivo() ? '/jogador/jogos' : '/mestre/jogos']);

  const conferirPapel = () => runInInjectionContext(injector, () => roleGuard(route, state)) as GuardResult;

  // Quem acabou de ser aprovado escolhe um jogo que ainda não consta entre os aprovados
  // da sessão: recarrega o usuário antes de concluir que o jogo não vale.
  const desejado = currentGameService.currentGameId();
  const participacoes = authService.currentUser()?.jogos ?? [];
  const aprovado = participacoes.some(j => j.jogoId === desejado && j.statusParticipacao === 'APROVADO');
  const usuarioEmDia = desejado === null || aprovado
    ? of(null)
    : authService.getUserInfo().pipe(catchError(() => of(null)));

  return usuarioEmDia.pipe(
    switchMap(() => jogoBusinessService.loadJogos()),
    map(() => {
      currentGameService.reconcileSelection();
      return currentGameService.hasCurrentGame() || data['semJogo'] ? conferirPapel() : listaDeJogos();
    }),
    // O aviso do erro já saiu pelo interceptor, que também leva ao login no 401.
    catchError((erro: HttpErrorResponse) => {
      if (erro.status === 401) return of(false);
      return of(data['semJogo'] ? conferirPapel() : listaDeJogos());
    })
  );
};
