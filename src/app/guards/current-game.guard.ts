import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, CanActivateFn } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';

/**
 * Bloqueia telas que precisam de um jogo atual.
 * Sem jogo, leva à lista de jogos do papel de quem está usando.
 */
export const currentGameGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const contextService = inject(ContextService);
  const currentGameService = inject(CurrentGameService);
  const jogoBusinessService = inject(JogoBusinessService);
  const router = inject(Router);

  const listaDeJogos = () =>
    router.createUrlTree([contextService.ehJogadorAtivo() ? '/jogador/jogos' : '/mestre/jogos']);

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
      return currentGameService.hasCurrentGame() ? true : listaDeJogos();
    }),
    // O aviso do erro já saiu pelo interceptor, que também leva ao login no 401.
    catchError((erro: HttpErrorResponse) => of(erro.status === 401 ? false : listaDeJogos()))
  );
};
