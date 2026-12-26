import { Injectable, signal } from '@angular/core';

/** Os nomes dos kits da última leitura, para outra tela falar deles sem pedir de novo. */
@Injectable({ providedIn: 'root' })
export class KitsLidosService {
  private readonly ultima = signal<{ jogoId: number; nomes: string[] } | null>(null);

  guardar(jogoId: number, nomes: string[]): void {
    this.ultima.set({ jogoId, nomes });
  }

  /** Nulo se os deste jogo ainda não foram lidos */
  nomes(jogoId: number | null): string[] | null {
    const lidos = this.ultima();
    return lidos && lidos.jogoId === jogoId ? lidos.nomes : null;
  }
}
