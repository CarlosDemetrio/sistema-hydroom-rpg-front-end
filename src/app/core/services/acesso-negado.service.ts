import { Injectable } from '@angular/core';

/** `avisar` mostra o aviso de sempre; quem assume decide se ele ainda faz sentido. */
type Ouvinte = (avisar: () => void) => void;

/**
 * Por onde os 403 passam: a tela aberta que sabe conferir se a pessoa perdeu o acesso
 * assume o aviso. Sem ninguém ouvindo, ele sai como sempre.
 */
@Injectable({ providedIn: 'root' })
export class AcessoNegadoService {
  private ouvinte: Ouvinte | null = null;

  /** Devolve como parar de ouvir */
  ouvir(ouvinte: Ouvinte): () => void {
    this.ouvinte = ouvinte;
    return () => {
      if (this.ouvinte === ouvinte) this.ouvinte = null;
    };
  }

  negado(avisar: () => void): void {
    if (this.ouvinte) this.ouvinte(avisar);
    else avisar();
  }
}
