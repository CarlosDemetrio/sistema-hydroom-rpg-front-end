import { Injector, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

/** A busca de uma lista que chega pelo endereço (`?busca=`), e sai dele quando limpam. */
export function buscaDoEndereco() {
  const rota = inject(ActivatedRoute, { optional: true });
  const injector = inject(Injector);
  const termo = () => rota?.snapshot?.queryParamMap?.get('busca') ?? '';
  return {
    termo,
    mudou(digitado: string): void {
      if (digitado || !termo()) return;
      void injector.get(Router).navigate([], {
        relativeTo: rota, queryParams: { busca: null }, queryParamsHandling: 'merge', replaceUrl: true,
      });
    },
  };
}
