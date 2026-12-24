import { Directive, ElementRef, EventEmitter, inject, OnDestroy, OnInit, Output } from '@angular/core';

/**
 * Diz se o elemento está à vista. Sai de cena (grupo recolhido) conta como fora.
 * Sem IntersectionObserver, tudo o que está na tela conta como à vista.
 */
@Directive({ selector: '[appLinhaVisivel]', standalone: true })
export class LinhaVisivelDirective implements OnInit, OnDestroy {
  @Output('appLinhaVisivel') readonly mudou = new EventEmitter<boolean>();

  private readonly elemento = inject<ElementRef<Element>>(ElementRef).nativeElement;
  private observador?: IntersectionObserver;

  ngOnInit(): void {
    if (typeof IntersectionObserver !== 'function') {
      queueMicrotask(() => this.mudou.emit(true));
      return;
    }
    this.observador = new IntersectionObserver((entradas) =>
      this.mudou.emit(entradas[entradas.length - 1].isIntersecting),
    );
    this.observador.observe(this.elemento);
  }

  ngOnDestroy(): void {
    this.observador?.disconnect();
    this.mudou.emit(false);
  }
}
