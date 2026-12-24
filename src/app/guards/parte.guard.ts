import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of, timeout } from 'rxjs';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { PARTES, type Parte } from '@core/services/regras/partes.catalogo';
import { ToastService } from '@services/toast.service';

/** Rede ruim não segura a navegação: vale o que já se sabe */
const ESPERA = 3000;

/** Rota de parte desligada (`data.parte`): fica na tela em que estava, com o motivo. */
export const parteGuard: CanActivateFn = (route, state) => {
  const partes = inject(PartesJogoService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const parte = route.data['parte'] as Parte;
  const jogoId = inject(CurrentGameService).currentGameId();
  if (jogoId === null) return true;

  const area = state.url.split('/')[1];
  const atual = router.url;
  const inicio = area === 'jogador' ? '/jogador/fichas'
    : state.url.startsWith('/mestre/config') ? '/mestre/config/regras' : '/mestre/dashboard';

  return partes.carregar(jogoId).pipe(
    timeout(ESPERA),
    catchError(() => of(undefined)),
    map(() => {
      if (partes.ligada(parte, jogoId)) return true;
      toast.warning(PARTES.find((p) => p.chave === parte)!.recusa);
      return router.parseUrl(atual.startsWith(`/${area}/`) && atual !== state.url ? atual : inicio);
    }),
  );
};
