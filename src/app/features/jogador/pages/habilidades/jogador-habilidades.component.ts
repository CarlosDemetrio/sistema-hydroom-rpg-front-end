import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, switchMap } from 'rxjs';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { Subscription } from 'rxjs';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { AjudaComponent } from '../../../../shared/ajuda';

/**
 * Catálogo de habilidades do jogo, para o jogador consultar na mesa.
 * Criar, editar e excluir ficam na configuração do Mestre.
 */
import { FaixaComponent } from '../../../../shared/components/tema/faixa.component';

@Component({
  selector: 'app-jogador-habilidades',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaixaComponent, AjudaComponent, ButtonModule, SkeletonModule],
  styles: `
    .linha {
      min-height: 56px;
      border-bottom: 1px solid var(--p-content-border-color);
      overflow-wrap: anywhere;
    }

    .apoio {
      color: var(--p-text-muted-color);
    }

    .texto {
      white-space: pre-line;
    }
  `,
  template: `
    <div class="p-3 md:p-4">
      <app-faixa class="block -mx-3 -mt-3 md:-mx-4 md:-mt-4 mb-3">
        <div titulo class="flex align-items-center gap-1">
          <h1>Habilidades</h1>
          <app-ajuda chave="habilidades.tela" />
        </div>
      </app-faixa>

      @if (!currentGameId()) {
        <div class="flex flex-column align-items-center text-center gap-3 py-5">
          <p class="m-0">Escolha um jogo para ver as habilidades.</p>
          <p-button label="Ver jogos" [style]="toque" (onClick)="verJogos()" />
        </div>
      } @else if (loading()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (item of [1, 2, 3]; track item) {
            <p-skeleton height="3.5rem" />
          }
        </div>
      } @else if (erro()) {
        <div class="flex flex-column align-items-center text-center gap-3 py-5">
          <p class="m-0">Não foi possível carregar as habilidades.</p>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [style]="toque" (onClick)="recarregar()" />
        </div>
      } @else {
        <ul class="list-none p-0 m-0" style="max-width: 48rem">
          @for (habilidade of habilidades(); track habilidade.id) {
            <li class="linha py-3">
              <h2 class="text-lg font-semibold line-height-2 m-0">{{ habilidade.nome }}</h2>
              @if (habilidade.danoEfeito) {
                <p class="mt-1 mb-0">{{ habilidade.danoEfeito }}</p>
              }
              @if (habilidade.descricao) {
                <p class="texto apoio text-sm mt-1 mb-0">{{ habilidade.descricao }}</p>
              }
            </li>
          } @empty {
            <li class="py-3">O Mestre ainda não cadastrou habilidades.</li>
          }
        </ul>
      }
    </div>
  `,
})
export class JogadorHabilidadesComponent {
  /** Alvo de toque de 44 px */
  protected readonly toque = { 'min-height': '2.75rem' };
  private readonly configApi = inject(ConfigApiService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly currentGameId = this.currentGameService.currentGameId;
  protected readonly habilidades = signal<HabilidadeConfig[]>([]);
  protected readonly loading = signal(false);
  protected readonly erro = signal(false);
  private carga?: Subscription;

  constructor() {
    const tempo = inject(TempoRealService);
    toObservable(this.currentGameId)
      .pipe(switchMap((id) => (id ? tempo.doJogo('regras', id) : EMPTY)), takeUntilDestroyed())
      .subscribe(() => this.recarregar(true));
    effect(() => {
      this.currentGameId();
      untracked(() => this.recarregar());
    });
  }

  recarregar(silenciosa = false): void {
    this.carga?.unsubscribe();
    if (!silenciosa) this.habilidades.set([]);
    const jogoId = this.currentGameId();
    if (!jogoId) return;
    if (!silenciosa) {
      this.loading.set(true);
      this.erro.set(false);
    }
    this.carga = this.configApi
      .listHabilidades(jogoId)
      .pipe(emSilencio(silenciosa), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.habilidades.set(data);
          this.loading.set(false);
        },
        error: (erro: { status?: number }) => {
          // Perdeu o acesso: o que está na tela não é mais da pessoa
          const semAcesso = erro.status === 403 || erro.status === 404;
          if (semAcesso) this.habilidades.set([]);
          if (silenciosa && !semAcesso && !this.loading()) return;
          this.loading.set(false);
          this.erro.set(true);
        },
      });
  }

  protected verJogos(): void {
    this.router.navigate(['/jogador/jogos']);
  }
}
