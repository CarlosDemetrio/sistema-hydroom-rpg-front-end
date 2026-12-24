import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '@services/auth.service';
import { ContextService } from '@core/services/context.service';

export const roleGuard: CanActivateFn = (route, _state) => {
  const authService = inject(AuthService);
  const contextService = inject(ContextService);
  const router = inject(Router);

  // Suporta 'role' ou 'roles' (array)
  const requiredRole = route.data['role'] as string | undefined;
  const requiredRoles = route.data['roles'] as string[] | undefined;

  // Papel do cadastro: vale com qualquer jogo atual (ex.: o Mestre criar o primeiro jogo)
  const roleCadastro = route.data['roleCadastro'] as string | undefined;

  const user = authService.currentUser();

  if (!user) {
    return router.createUrlTree(['/login']);
  }

  // ADMIN bypassa qualquer role guard
  if (user.tipoUsuario === 'ADMIN') {
    return true;
  }

  if (roleCadastro) {
    return user.role === roleCadastro || contextService.activeRole() === roleCadastro
      ? true
      : router.createUrlTree(['/unauthorized']);
  }

  if (!requiredRole && (!requiredRoles || requiredRoles.length === 0)) {
    return true;
  }

  const activeRole = contextService.activeRole();

  if (requiredRole && activeRole !== requiredRole) {
    return router.createUrlTree(['/unauthorized']);
  }

  if (requiredRoles?.length && !requiredRoles.includes(activeRole ?? '')) {
    return router.createUrlTree(['/unauthorized']);
  }

  return true;
};
