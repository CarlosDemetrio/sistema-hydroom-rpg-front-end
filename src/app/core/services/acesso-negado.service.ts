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
  private doSumico: (() => void) | null = null;
  private daFicha: ((fichaId: number, avisar: () => void) => void) | null = null;

  /** Devolve como parar de ouvir */
  ouvir(ouvinte: Ouvinte): () => void {
    this.ouvinte = ouvinte;
    return () => {
      if (this.ouvinte === ouvinte) this.ouvinte = null;
    };
  }

  /** Gravação que volta 404: a tela aberta confere se o que ela mostra ainda existe */
  ouvirSumico(ouvinte: () => void): () => void {
    this.doSumico = ouvinte;
    return () => {
      if (this.doSumico === ouvinte) this.doSumico = null;
    };
  }

  naoAchado(): void {
    this.doSumico?.();
  }

  /** O aviso de 404 de uma ficha: a tela que a mostra decide se ele ainda diz algo */
  ouvirFichaNaoAchada(ouvinte: (fichaId: number, avisar: () => void) => void): () => void {
    this.daFicha = ouvinte;
    return () => {
      if (this.daFicha === ouvinte) this.daFicha = null;
    };
  }

  fichaNaoAchada(fichaId: number, avisar: () => void): void {
    if (this.daFicha) this.daFicha(fichaId, avisar);
    else avisar();
  }

  negado(avisar: () => void): void {
    if (this.ouvinte) this.ouvinte(avisar);
    else avisar();
  }
}
