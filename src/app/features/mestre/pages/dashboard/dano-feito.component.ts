import {
  ChangeDetectionStrategy, Component, DestroyRef, inject, input, linkedSignal, output, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonDirective } from 'primeng/button';
import { timeout } from 'rxjs';

import type { Dano } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { novoId } from '@features/jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';
import { PRAZO_DO_ENVIO_MS, motivoDaRecusa, podeTerGravado } from '@shared/components/mesa/envio';
import { MesaStore } from '@shared/components/mesa/mesa.store';

/** "12 de dano em Bram · Desfazer": embaixo da jogada, ou na lista dos danos sem jogada. */
@Component({
  selector: 'app-dano-feito',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective],
  styles: `
    :host { display: block; }
    button { min-height: 44px; }
  `,
  template: `
    <div class="flex align-items-center flex-wrap gap-2">
      <span class="flex-1" style="min-width: 0; overflow-wrap: anywhere">
        @if (atual().desfeito) {
          <s class="text-color-secondary">{{ atual().valor }} de dano em {{ atual().nome }}</s>
          <span class="ml-2" role="status">Desfeito</span>
        } @else {
          {{ atual().valor }} de dano em {{ atual().nome }}
        }
      </span>
      @if (envio() === 'semResposta') {
        <button pButton type="button" severity="secondary" [outlined]="true" (click)="enviar()">Tentar de novo</button>
      } @else if (atual().podeDesfazer && !atual().desfeito) {
        <button pButton type="button" severity="secondary" [text]="true" [loading]="envio() === 'enviando'"
          [disabled]="envio() === 'enviando'" (click)="desfazer()">Desfazer</button>
      }
    </div>
    @if (envio() === 'semResposta') {
      <p class="m-0 text-sm" role="alert">Sem resposta do servidor. Tentar de novo não conta duas vezes.</p>
    } @else if (recusa(); as texto) {
      <p class="m-0 text-sm" role="alert">{{ texto }}</p>
    }
  `,
})
export class DanoFeitoComponent {
  readonly jogoId = input.required<number>();
  readonly dano = input.required<Dano>();
  readonly danoGravado = output<number>();

  private readonly api = inject(MesaApiService);
  private readonly store = inject(MesaStore);
  private readonly destroyRef = inject(DestroyRef);

  /** A resposta do desfazer vale até a mesa ser relida */
  protected readonly atual = linkedSignal(() => this.dano());
  protected readonly envio = signal<'parado' | 'enviando' | 'semResposta'>('parado');
  protected readonly recusa = signal<string | null>(null);
  private acaoId = '';

  /** Um id por toque; tentar de novo repete o mesmo */
  protected desfazer(): void {
    this.acaoId = novoId();
    this.enviar();
  }

  protected enviar(): void {
    const { acaoId, fichaId } = this.atual();
    this.envio.set('enviando');
    this.recusa.set(null);
    this.api.desfazerDano(this.jogoId(), acaoId, this.acaoId)
      .pipe(timeout(PRAZO_DO_ENVIO_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dano) => {
          this.envio.set('parado');
          this.atual.set(dano);
          this.recusa.set(dano.motivo ?? null);
          this.store.reler();
          this.danoGravado.emit(fichaId);
        },
        error: (erro: unknown) => {
          if (podeTerGravado(erro)) return this.envio.set('semResposta');
          this.envio.set('parado');
          this.recusa.set(motivoDaRecusa(erro));
        },
      });
  }
}
