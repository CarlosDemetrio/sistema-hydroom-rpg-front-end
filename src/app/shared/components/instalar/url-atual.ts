import { inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

/** Caminho da tela aberta, sem consulta nem âncora. */
export function urlAtual() {
  const router = inject(Router);
  const caminho = () => router.url.split(/[?#]/)[0];
  return toSignal(router.events.pipe(filter((e) => e instanceof NavigationEnd), map(caminho)), {
    initialValue: caminho(),
  });
}
