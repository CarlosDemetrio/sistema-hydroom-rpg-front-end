import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const jogoAtual = inject(CurrentGameService);
  const router = inject(Router);

  if (auth.currentUser()?.tipoUsuario === 'ADMIN') {
    // Toda entrada na administração (menu, cabeçalho, link) passa por aqui: sem o modo
    // administrador, o seletor seguiria no jogo e não deixaria escolhê-lo de novo.
    jogoAtual.entrarModoAdmin();
    return true;
  }

  return router.createUrlTree(['/unauthorized']);
};
