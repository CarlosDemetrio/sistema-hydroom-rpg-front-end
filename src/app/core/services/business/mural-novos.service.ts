import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { MuralApiService } from '@core/services/api/mural.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { AuthService } from '@services/auth.service';

/** Quantos avisos a pessoa ainda não viu, por jogo: menu, aba Diário e Minhas fichas. */
@Injectable({ providedIn: 'root' })
export class MuralNovosService {
  private readonly api = inject(MuralApiService);
  private readonly tempo = inject(TempoRealService);

  private readonly _novos = signal<Record<number, number>>({});
  private readonly acompanhados = new Map<number, Subscription>();
  /** Só a resposta do último pedido vale: uma atrasada desfaria o que acabou de ser lido. */
  private readonly pedidos = new Map<number, number>();

  constructor() {
    const auth = inject(AuthService);
    let dono = auth.currentUser()?.id;
    // Outra conta no mesmo aparelho não herda o número
    effect(() => {
      const atual = auth.currentUser()?.id;
      if (dono !== undefined && atual !== dono) untracked(() => this.limpar());
      dono = atual;
    });
  }

  /** 0 enquanto não carregou. */
  novos(jogoId: number): number {
    return this._novos()[jogoId] ?? 0;
  }

  /** Falha não vira aviso: o número é um extra da tela. */
  carregar(jogoId: number): void {
    if (!this.acompanhados.has(jogoId)) {
      this.acompanhados.set(jogoId, this.tempo.mural(jogoId).subscribe(() => this.carregar(jogoId)));
    }
    const pedido = this.proximo(jogoId);
    this.api.contar(jogoId).pipe(emSilencio()).subscribe({
      next: (total) => {
        if (pedido === this.pedidos.get(jogoId)) this.guardar(jogoId, total);
      },
      error: () => undefined,
    });
  }

  zerar(jogoId: number): void {
    this.proximo(jogoId);
    this.guardar(jogoId, 0);
  }

  private limpar(): void {
    this.acompanhados.forEach((aoVivo) => aoVivo.unsubscribe());
    this.acompanhados.clear();
    // Resposta ainda em curso deixa de valer
    this.pedidos.forEach((_, jogoId) => this.proximo(jogoId));
    this._novos.set({});
  }

  private proximo(jogoId: number): number {
    const pedido = (this.pedidos.get(jogoId) ?? 0) + 1;
    this.pedidos.set(jogoId, pedido);
    return pedido;
  }

  private guardar(jogoId: number, total: number): void {
    this._novos.update((n) => ({ ...n, [jogoId]: total }));
  }
}

export const avisosNovos = (total: number) => (total === 1 ? '1 aviso novo' : `${total} avisos novos`);
