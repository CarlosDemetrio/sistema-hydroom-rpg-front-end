import { Injector, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, distinctUntilChanged, filter, map, skip } from 'rxjs';

/** A busca de uma lista que chega pelo endereço (`?busca=`), e sai dele quando mudam o texto. */
export function buscaDoEndereco() {
  const rota = inject(ActivatedRoute, { optional: true });
  const injector = inject(Injector);
  const termo = () => rota?.snapshot?.queryParamMap?.get('busca') ?? '';
  return {
    termo,
    /** A tela já aberta não é recriada: a busca que chega depois vem por aqui */
    chegadas: rota?.queryParamMap?.pipe(
      map((query) => query.get('busca') ?? ''), distinctUntilChanged(), skip(1), filter(Boolean),
    ) ?? EMPTY,
    mudou(digitado: string): void {
      // Outra busca escrita também tira: senão a mesma ligação não muda o endereço, e não filtra
      if (!termo() || digitado === termo()) return;
      void injector.get(Router).navigate([], {
        relativeTo: rota, queryParams: { busca: null }, queryParamsHandling: 'merge', replaceUrl: true,
      });
    },
  };
}
