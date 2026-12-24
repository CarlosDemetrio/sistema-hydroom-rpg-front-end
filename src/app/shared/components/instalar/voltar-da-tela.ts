import { DestroyRef, Directive, InjectionToken, inject, signal } from '@angular/core';

/** Quantos "Voltar" da própria tela estão à vista. */
export const VOLTAR_DA_TELA = new InjectionToken('voltar-da-tela', {
  providedIn: 'root',
  factory: () => signal(0),
});

/** Marca o "Voltar" de uma tela: instalado, o cabeçalho não põe o segundo. */
@Directive({ selector: '[appVoltarDaTela]' })
export class VoltarDaTelaDirective {
  constructor() {
    const quantos = inject(VOLTAR_DA_TELA);
    quantos.update((n) => n + 1);
    inject(DestroyRef).onDestroy(() => quantos.update((n) => n - 1));
  }
}
