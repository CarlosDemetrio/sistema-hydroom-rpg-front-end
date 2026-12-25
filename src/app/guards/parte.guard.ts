import { Injector, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CanActivateFn, NavigationEnd, Router } from '@angular/router';
import { catchError, filter, map, of, timeout } from 'rxjs';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { PARTES, type Parte } from '@core/services/regras/partes.catalogo';
import { ToastService } from '@services/toast.service';

/** Rede ruim não segura a navegação: vale o que já se sabe */
const ESPERA = 3000;

const recusa = (parte: Parte) => PARTES.find((p) => p.chave === parte)!.recusa;
/** Para onde ir quando não há tela anterior que sirva */
const comeco = (url: string) => url.startsWith('/dados') ? '/dashboard'
  : url.startsWith('/jogador/') ? '/jogador/fichas'
  : url.startsWith('/mestre/config') ? '/mestre/config/regras' : '/mestre/dashboard';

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

  // O guardado diz ligada: abre na hora; se mudou, a vigia da rota tira da tela
  if (partes.guardada(jogoId) && partes.ligada(parte, jogoId)) {
    partes.reler(jogoId);
    return true;
  }

  return partes.carregar(jogoId).pipe(
    timeout(ESPERA),
    catchError(() => of(undefined)),
    map(() => {
      if (partes.ligada(parte, jogoId)) return true;
      toast.warning(recusa(parte));
      return router.parseUrl(atual.startsWith(`/${area}/`) && atual !== state.url ? atual : comeco(state.url));
    }),
  );
};

/**
 * A tela já aberta também sai quando a parte dela deixa de valer: o cabeçalho troca de jogo sem
 * navegar, e o guard não roda de novo. Chamar uma vez, no construtor do layout.
 */
export function vigiarParteDaRota(): void {
  const router = inject(Router);
  const partes = inject(PartesJogoService);
  // Buscado só na hora de avisar: o layout não precisa dele para nascer
  const injector = inject(Injector);
  const jogo = inject(CurrentGameService);
  const url = toSignal(router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => router.url)),
    { initialValue: router.url });
  let anterior = jogo.currentGameId();

  effect(() => {
    // Navegação em curso (a troca de papel navega logo depois do jogo): decide pela rota que ficar
    if (router.currentNavigation()) return;
    const aberta = url();
    const jogoId = jogo.currentGameId();
    let rota = router.routerState.snapshot.root;
    while (rota.firstChild) rota = rota.firstChild;
    const parte = rota.data['parte'] as Parte | undefined;
    const trocou = jogoId !== anterior;
    anterior = jogoId;
    if (!parte || jogoId === null) return;
    const ligada = partes.ligada(parte, jogoId);
    untracked(() => {
      if (trocou) partes.reler(jogoId);
      if (ligada) return;
      injector.get(ToastService).warning(recusa(parte));
      router.navigateByUrl(comeco(aberta));
    });
  });
}
