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
import { CarregandoComponent } from '@shared/components/estados/carregando.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';

@Component({
  selector: 'app-jogador-habilidades',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CarregandoComponent, EmptyStateComponent, FaixaComponent, AjudaComponent],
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
        <app-empty-state
          icon="pi pi-book"
          message="Nenhum jogo escolhido"
          description="Escolha um jogo para ver as habilidades."
          actionLabel="Ver jogos"
          (action)="verJogos()"
        />
      } @else if (loading()) {
        <app-carregando rotulo="Carregando as habilidades" />
      } @else if (erro()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-triangle"
            message="Não foi possível carregar as habilidades"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            actionIcon="pi pi-refresh"
            (action)="recarregar()"
          />
        </div>
      } @else if (habilidades().length === 0) {
        <app-empty-state
          icon="pi pi-bolt"
          message="O Mestre ainda não cadastrou habilidades."
          description="Quando houver, aparecem aqui."
        />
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
          }
        </ul>
      }
    </div>
  `,
})
export class JogadorHabilidadesComponent {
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
    effect(() => {
      this.currentGameId();
      untracked(() => this.recarregar());
    });
  }

  recarregar(): void {
    this.carga?.unsubscribe();
    this.habilidades.set([]);
    const jogoId = this.currentGameId();
    if (!jogoId) return;
    this.loading.set(true);
    this.erro.set(false);
    this.carga = this.configApi
      .listHabilidades(jogoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.habilidades.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.erro.set(true);
        },
      });
  }

  protected verJogos(): void {
    this.router.navigate(['/jogador/jogos']);
  }
}
