import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

export interface AvisoDeFora {
  /** Há mudança esperando a pessoa terminar. */
  pendente: Signal<boolean>;
  atualizar: () => void;
}

const CONFERIR_MS = 800;

/** Campo com foco ou janela aberta: a tela não muda debaixo do dedo. */
export function ocupado(): boolean {
  return !!document.querySelector('.p-dialog, .p-drawer')
    || !!document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable=true]');
}

/**
 * Aplica na hora se ninguém está editando; senão, quando terminar ou tocar em "Atualizar".
 * Chamar em contexto de injeção.
 */
export function aoMudarFora<T>(
  fonte: Observable<T>,
  aplicar: (juntos: T[]) => void,
  estaOcupado: () => boolean = ocupado,
): AvisoDeFora {
  const destroy = inject(DestroyRef);
  const pendente = signal(false);
  let juntos: T[] = [];
  let relogio: ReturnType<typeof setInterval> | undefined;

  const atualizar = () => {
    clearInterval(relogio);
    relogio = undefined;
    pendente.set(false);
    const lote = juntos;
    juntos = [];
    if (lote.length) aplicar(lote);
  };

  fonte.pipe(takeUntilDestroyed(destroy)).subscribe((valor) => {
    juntos.push(valor);
    if (!estaOcupado()) return atualizar();
    pendente.set(true);
    relogio ??= setInterval(() => {
      if (!estaOcupado()) atualizar();
    }, CONFERIR_MS);
  });
  destroy.onDestroy(() => clearInterval(relogio));

  return { pendente, atualizar };
}
