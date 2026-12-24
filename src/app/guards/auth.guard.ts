import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RedirectCommand, Router, CanActivateFn } from '@angular/router';
import { AuthService } from '@services/auth.service';
import { map, catchError, of } from 'rxjs';

export const authGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  // O back devolve à raiz depois do login: é por ela que a tela guardada é retomada.
  const pelaRaiz = router.currentNavigation()?.initialUrl.toString().split(/[?#]/)[0] === '/';

  return authService.getUserInfo().pipe(
    map((user) => {
      if (user) {
        authService.setCurrentUser(user);

        // Antes de consumir o destino: ele só vale quando a conta for liberada
        if (user.status === 'PENDENTE') {
          authService.guardarParaDepois(state.url);
          return router.createUrlTree(['/aguardando']);
        }

        // Consome em qualquer entrada, até na de conta banida, para um destino antigo não
        // aparecer mais tarde nem ficar para a próxima pessoa.
        const guardado = authService.destinoGuardado();
        const destino = authService.consumirDestino(user.id);

        // Usuario banido nao acessa nada
        if (user.status === 'BANIDO') {
          return router.createUrlTree(['/unauthorized']);
        }

        // "Tentar de novo" depois da falha abaixo: a tela era de outra pessoa
        if (guardado === state.url && !destino) return router.createUrlTree(['/dashboard']);
        return destino && pelaRaiz ? router.parseUrl(destino) : true;
      }
      authService.expirarSessao(state.url);
      router.navigate(['/login']);
      return false;
    }),
    catchError((erro: HttpErrorResponse) => {
      // Só 401 é falta de login. Nos outros erros a sessão continua valendo: mostra a tela
      // de tentar de novo, sem trocar o endereço, para o F5 também funcionar.
      if (erro.status !== 401) {
        // Só lê: sem saber quem entrou, o destino segue guardado até alguém ser reconhecido.
        const destino = (pelaRaiz && authService.destinoGuardado()) || state.url;
        return of(new RedirectCommand(
          router.createUrlTree(['/indisponivel'], { queryParams: { destino } }),
          { skipLocationChange: true },
        ));
      }

      authService.expirarSessao(state.url);
      router.navigate(['/login']);
      return of(false);
    })
  );
};
