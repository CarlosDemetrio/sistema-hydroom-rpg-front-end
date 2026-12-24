import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '@services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.currentUser()?.tipoUsuario === 'ADMIN') {
    return true;
  }

  return router.createUrlTree(['/unauthorized']);
};
