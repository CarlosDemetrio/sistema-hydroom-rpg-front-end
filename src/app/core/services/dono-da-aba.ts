import { InjectionToken, signal } from '@angular/core';

/** Sobe quando a aba descobre que passou para outra conta: quem guarda algo na memória larga. */
export const CONTA_TROCADA = new InjectionToken('conta-trocada', {
  providedIn: 'root',
  factory: () => signal(0),
});
