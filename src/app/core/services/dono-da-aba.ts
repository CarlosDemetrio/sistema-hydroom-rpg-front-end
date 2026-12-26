import { Injectable, InjectionToken, signal } from '@angular/core';

/** Sobe quando a aba descobre que passou para outra conta: quem guarda algo na memória larga. */
export const CONTA_TROCADA = new InjectionToken('conta-trocada', {
  providedIn: 'root',
  factory: () => signal(0),
});

/**
 * Outra conta entrou neste navegador: a página recomeça, para nada da anterior ficar na memória.
 * `emCurso` cala as perguntas de "sair sem salvar", que segurariam a recarga.
 */
@Injectable({ providedIn: 'root' })
export class RecargaDeConta {
  emCurso = false;

  recarregar(): void {
    this.emCurso = true;
    location.replace('/dashboard');
  }
}
