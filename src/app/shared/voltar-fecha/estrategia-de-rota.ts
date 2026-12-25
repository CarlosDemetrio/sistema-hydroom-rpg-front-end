import { PathLocationStrategy } from '@angular/common';
import { Injectable } from '@angular/core';

/** Marca, no estado do histórico, a entrada que existe só para uma sobreposição aberta. */
export const MARCA = 'sobreposto';

export const profundidade = (): number => (window.history.state?.[MARCA] as number) ?? 0;

/**
 * Navegar com diálogo ou gaveta aberta escreve por cima da entrada dela, para não sobrar um
 * "voltar" que não faz nada. Regravar o endereço mantém a marca.
 */
@Injectable()
export class EstrategiaDeRota extends PathLocationStrategy {
  override pushState(state: unknown, title: string, url: string, queryParams: string): void {
    if (profundidade()) super.replaceState(state, title, url, queryParams);
    else super.pushState(state, title, url, queryParams);
  }

  override replaceState(state: unknown, title: string, url: string, queryParams: string): void {
    const marca = profundidade();
    super.replaceState(marca ? { ...(state as object), [MARCA]: marca } : state, title, url, queryParams);
  }
}
