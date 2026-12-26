import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProspeccaoApiService } from '@core/services/api/prospeccao.api.service';
import { ProspeccaoUsoResponse, ProspeccaoUsoStatus } from '@core/models/ficha.model';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { LoadingSpinnerComponent } from '@shared/components/loading-spinner.component';
import { SESSAO_ACABOU } from '@features/jogador/pages/ficha-detail/components/prospeccao/prospeccao.textos';

/**
 * ProspeccaoPendentesComponent — Smart Component (Mestre)
 *
 * Painel de gerenciamento de usos de prospecção pendentes do jogo atual.
 * O Mestre pode confirmar ou reverter cada uso pendente registrado pelos Jogadores.
 *
 * Endpoints:
 * - GET   /api/v1/jogos/{jogoId}/prospeccao/pendentes
 * - PATCH /api/v1/fichas/{fichaId}/prospeccao/usos/{usoId}/confirmar
 * - PATCH /api/v1/fichas/{fichaId}/prospeccao/usos/{usoId}/reverter
 */
@Component({
  selector: 'app-prospeccao-pendentes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, EmptyStateComponent, LoadingSpinnerComponent],
  template: `
    <div class="p-3 md:p-4">
      <div class="flex flex-column md:flex-row md:align-items-center justify-content-between gap-3 mb-3">
        <div>
          <h1 class="text-2xl md:text-3xl font-bold m-0 mb-1">
            Prospecções pendentes
            @if (totalPendentes() > 0) {
              ({{ totalPendentes() }})
            }
          </h1>
          <p class="text-color-secondary m-0">
            Dados usados pelos jogadores que esperam você confirmar ou reverter
            @if (currentGameName()) {
              <span class="font-semibold text-primary"> — {{ currentGameName() }}</span>
            }
          </p>
        </div>
        <p-button
          label="Atualizar"
          icon="pi pi-refresh"
          severity="secondary"
          [outlined]="true"
          [loading]="isLoading()"
          [disabled]="!hasGame()"
          (onClick)="carregarPendentes()"
        />
      </div>

      @if (!hasGame()) {
        <p-message severity="warn">Nenhum jogo selecionado. Escolha um jogo no cabeçalho.</p-message>
      } @else if (isLoading()) {
        <app-loading-spinner message="Carregando prospecções pendentes..." />
      } @else if (erroCarga()) {
        <div class="flex flex-column align-items-start gap-3">
          <p-message severity="error">Não foi possível carregar os pedidos.</p-message>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [outlined]="true" (onClick)="carregarPendentes()" />
        </div>
      } @else if (pendentes().length === 0) {
        <app-empty-state
          icon="pi pi-check-circle"
          message="Nenhum uso pendente"
          description="Quando um jogador usar um dado de prospecção, o pedido aparece aqui."
        />
      } @else {
        <ul class="list-none m-0 p-0" aria-label="Usos de prospecção pendentes">
          @for (uso of pendentes(); track uso.usoId) {
            <li class="flex flex-column md:flex-row md:align-items-center gap-2 py-3 border-bottom-1 surface-border">
              <div class="flex flex-column flex-1 min-w-0">
                <span class="font-semibold" style="overflow-wrap: anywhere">{{ uso.personagemNome }}</span>
                <span class="text-sm text-color-secondary">{{ uso.dadoNome }} · {{ formatarData(uso.criadoEm) }}</span>
              </div>
              @if (uso.devolve === false) {
                <span class="text-sm text-color-secondary">{{ sessaoAcabou }}</span>
              }
              <div class="flex gap-2">
                <p-button
                  label="Confirmar"
                  icon="pi pi-check"
                  class="flex-1"
                  [fluid]="true"
                  [ariaLabel]="'Confirmar ' + uso.dadoNome + ' de ' + uso.personagemNome"
                  [loading]="confirmandoId() === uso.usoId"
                  [disabled]="confirmandoId() !== null || revertendoId() !== null"
                  (onClick)="confirmar(uso)"
                />
                <p-button
                  label="Reverter"
                  icon="pi pi-undo"
                  severity="danger"
                  class="flex-1"
                  [fluid]="true"
                  [outlined]="true"
                  [ariaLabel]="'Reverter ' + uso.dadoNome + ' de ' + uso.personagemNome"
                  [loading]="revertendoId() === uso.usoId"
                  [disabled]="confirmandoId() !== null || revertendoId() !== null"
                  (onClick)="reverter(uso)"
                />
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class ProspeccaoPendentesComponent implements OnInit {
  private readonly prospeccaoApi = inject(ProspeccaoApiService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sessaoAcabou = SESSAO_ACABOU;

  // Estado
  protected readonly pendentes = signal<ProspeccaoUsoResponse[]>([]);
  protected readonly isLoading = signal(false);
  protected readonly erroCarga = signal(false);
  protected readonly confirmandoId = signal<number | null>(null);
  protected readonly revertendoId = signal<number | null>(null);

  // Jogo atual
  protected readonly hasGame = this.currentGameService.hasCurrentGame;
  protected readonly currentGameId = this.currentGameService.currentGameId;
  protected readonly currentGameName = computed(() => this.currentGameService.currentGame()?.nome ?? null);

  // Computed
  protected readonly totalPendentes = computed(() => this.pendentes().length);

  ngOnInit(): void {
    if (this.hasGame()) {
      this.carregarPendentes();
    }
  }

  carregarPendentes(): void {
    const jogoId = this.currentGameId();
    if (!jogoId) return;

    this.isLoading.set(true);
    this.erroCarga.set(false);
    this.prospeccaoApi
      .listarPendentesJogo(jogoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.pendentes.set(lista);
          this.isLoading.set(false);
        },
        error: () => {
          // Interceptor exibe o toast de erro automaticamente
          this.erroCarga.set(true);
          this.isLoading.set(false);
        },
      });
  }

  confirmar(uso: ProspeccaoUsoResponse): void {
    if (this.confirmandoId() !== null) return;

    this.confirmandoId.set(uso.usoId);
    this.prospeccaoApi
      .confirmar(uso.fichaId, uso.usoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pendentes.update(lista => lista.filter(u => u.usoId !== uso.usoId));
          this.confirmandoId.set(null);
          this.toastService.success(
            `Uso de "${uso.dadoNome}" por ${uso.personagemNome} confirmado.`,
            'Uso confirmado',
          );
        },
        error: () => {
          // Interceptor exibe o toast de erro automaticamente
          this.confirmandoId.set(null);
        },
      });
  }

  reverter(uso: ProspeccaoUsoResponse): void {
    if (this.revertendoId() !== null) return;

    this.revertendoId.set(uso.usoId);
    this.prospeccaoApi
      .reverter(uso.fichaId, uso.usoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pendentes.update(lista => lista.filter(u => u.usoId !== uso.usoId));
          this.revertendoId.set(null);
          this.toastService.success(
            uso.devolve === false
              ? 'Uso revertido.'
              : `Uso de "${uso.dadoNome}" revertido. Quantidade restaurada para ${uso.personagemNome}.`,
            'Uso revertido',
          );
        },
        error: () => {
          // Interceptor exibe o toast de erro automaticamente
          this.revertendoId.set(null);
        },
      });
  }

  protected formatarData(isoString: string): string {
    if (!isoString) return '';
    try {
      return new Date(isoString).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  }

  protected labelStatus(status: ProspeccaoUsoStatus): string {
    const labels: Record<ProspeccaoUsoStatus, string> = {
      PENDENTE: 'Pendente',
      CONFIRMADO: 'Confirmado',
      REVERTIDO: 'Revertido',
    };
    return labels[status] ?? status;
  }
}
