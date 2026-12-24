import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RedirectCommand, Router, CanActivateFn } from '@angular/router';
import { AuthService } from '@services/auth.service';
import { map, catchError, of } from 'rxjs';

export const authGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.getUserInfo().pipe(
    map((user) => {
      if (user) {
        authService.setCurrentUser(user);

        // Usuario banido nao acessa nada
        if (user.status === 'BANIDO') {
          return router.createUrlTree(['/unauthorized']);
        }

        return true;
      }
      authService.expirarSessao(state.url);
      router.navigate(['/login']);
      return false;
    }),
    catchError((erro: HttpErrorResponse) => {
      // Só 401 é falta de login. Nos outros erros a sessão continua valendo: mostra a tela
      // de tentar de novo, sem trocar o endereço, para o F5 também funcionar.
      if (erro.status !== 401) {
        return of(new RedirectCommand(
          router.createUrlTree(['/indisponivel'], { queryParams: { destino: state.url } }),
          { skipLocationChange: true },
        ));
      }

      authService.expirarSessao(state.url);
      router.navigate(['/login']);
      return of(false);
    })
  );
};
