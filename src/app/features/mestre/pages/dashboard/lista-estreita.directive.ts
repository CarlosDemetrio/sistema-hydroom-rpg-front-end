import { Directive, ElementRef, inject, OnDestroy, signal } from '@angular/core';

/** Até aqui a barra não cabe ao lado do número e desce para baixo dele */
export const CORTE_DA_LISTA_ESTREITA = 800;

/** Diz se a lista ficou estreita (duas ao lado dos pedidos, ou celular). Mesmo corte do `@container`. */
@Directive({ selector: '[appListaEstreita]', standalone: true, exportAs: 'listaEstreita' })
export class ListaEstreitaDirective implements OnDestroy {
  readonly estreita = signal(false);
  private readonly observador = typeof ResizeObserver === 'undefined' ? null
    : new ResizeObserver(([{ contentRect }]) => this.estreita.set(contentRect.width > 0 && contentRect.width <= CORTE_DA_LISTA_ESTREITA));

  constructor() {
    this.observador?.observe(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
  }

  ngOnDestroy(): void {
    this.observador?.disconnect();
  }
}
