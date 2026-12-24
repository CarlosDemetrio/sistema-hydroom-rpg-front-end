import { DOCUMENT, Injectable, inject } from '@angular/core';

/**
 * Publica em `--barra-acoes-altura` a maior barra viva: o styles.css reserva esse
 * espaço no fim da página. Na troca de rota a nova nasce antes de a velha morrer.
 */
@Injectable({ providedIn: 'root' })
export class BarraAcoesAlturaService {
  private readonly raiz = inject(DOCUMENT).documentElement;
  private readonly alturas = new Map<object, number>();

  registrar(barra: object, altura: number): void {
    this.alturas.set(barra, altura);
    this.publicar();
  }

  remover(barra: object): void {
    this.alturas.delete(barra);
    this.publicar();
  }

  private publicar(): void {
    const maior = Math.max(0, ...this.alturas.values());
    if (maior > 0) this.raiz.style.setProperty('--barra-acoes-altura', `${maior}px`);
    else this.raiz.style.removeProperty('--barra-acoes-altura');
  }
}
