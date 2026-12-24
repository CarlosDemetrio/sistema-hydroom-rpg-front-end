import { Component, ChangeDetectionStrategy, inject, computed, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ConfirmationService } from 'primeng/api';
import { ToastService } from '@services/toast.service';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { JogoResumo } from '@core/models/jogo.model';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { LoadingSpinnerComponent } from '@shared/components/loading-spinner.component';
type Jogo = JogoResumo;

/**
 * Jogos List Component (Mestre)
 *
 * Jogos do Mestre, com busca.
 * SMART COMPONENT - usa JogoManagementFacadeService
 */
@Component({
  selector: 'app-jogos-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ButtonModule,
    ConfirmDialogModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    MessageModule,
    EmptyStateComponent,
    LoadingSpinnerComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <div class="p-3 md:p-4">
      <div class="flex flex-column md:flex-row md:align-items-center justify-content-between gap-3 mb-3">
        <h1 class="text-2xl md:text-3xl font-bold m-0">Meus Jogos</h1>
        <p-button label="Novo jogo" icon="pi pi-plus" (onClick)="criarJogo()" />
      </div>

      @if (carregando()) {
        <app-loading-spinner message="Carregando jogos..." />
      } @else if (erroCarga()) {
        <div class="flex flex-column align-items-start gap-3">
          <p-message severity="error">Não foi possível carregar os jogos.</p-message>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [outlined]="true" (onClick)="carregar()" />
        </div>
      } @else if (jogos().length === 0) {
        <app-empty-state
          icon="pi pi-book"
          message="Nenhum jogo criado"
          description="O jogo reúne as regras, os jogadores e as fichas da sua mesa."
          actionLabel="Criar jogo"
          (action)="criarJogo()"
        />
      } @else {
        <p-iconfield class="block mb-3">
          <p-inputicon class="pi pi-search" />
          <input
            pInputText
            type="search"
            class="w-full"
            aria-label="Buscar jogos"
            placeholder="Buscar por nome ou descrição"
            [ngModel]="searchTerm()"
            (ngModelChange)="searchTerm.set($event)"
          />
        </p-iconfield>

        @for (jogo of jogosFiltrados(); track jogo.id) {
          <div class="flex flex-column md:flex-row md:align-items-center gap-1 pb-2 border-bottom-1 surface-border">
            <button
              type="button"
              class="flex flex-column flex-1 min-w-0 gap-1 py-3 px-0 bg-transparent border-none cursor-pointer text-left text-color"
              (click)="verJogo(jogo.id)"
            >
              <span class="font-bold" style="overflow-wrap: anywhere">{{ jogo.nome }}</span>
              @if (jogo.descricao) {
                <span class="text-sm text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis w-full">
                  {{ jogo.descricao }}
                </span>
              }
              <span class="text-sm text-color-secondary">{{ jogadores(jogo) }}</span>
            </button>
            <div class="flex gap-2">
              <p-button
                label="Editar"
                icon="pi pi-pencil"
                severity="secondary"
                [text]="true"
                [ariaLabel]="'Editar ' + jogo.nome"
                (onClick)="editarJogo(jogo.id)"
              />
              <p-button
                label="Excluir"
                icon="pi pi-trash"
                severity="danger"
                [text]="true"
                [ariaLabel]="'Excluir ' + jogo.nome"
                (onClick)="confirmarExclusao(jogo)"
              />
            </div>
          </div>
        } @empty {
          <app-empty-state
            icon="pi pi-search"
            message="Nenhum resultado encontrado"
            description="Nenhum jogo combina com a busca."
            actionLabel="Limpar busca"
            (action)="limparFiltros()"
          />
        }
      }
    </div>

    <p-confirmDialog />
  `
})
export class JogosListComponent {
  private jogoFacade = inject(JogoManagementFacadeService);
  private router = inject(Router);
  private confirmationService = inject(ConfirmationService);
  private toastService = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  searchTerm = signal('');
  erroCarga = signal(false);
  carregando = signal(false);

  /** A API traz também os jogos em que o Mestre é só jogador */
  jogos = computed(() => this.jogoFacade.jogos().filter(j => j.meuRole === 'MESTRE'));

  jogosFiltrados = computed(() => {
    const busca = this.searchTerm().trim().toLowerCase();
    const jogos = this.jogos();
    if (!busca) return jogos;
    return jogos.filter(j =>
      j.nome.toLowerCase().includes(busca) || j.descricao?.toLowerCase().includes(busca)
    );
  });

  constructor() {
    this.carregar();
  }

  carregar() {
    this.erroCarga.set(false);
    this.carregando.set(true);
    this.jogoFacade.loadJogos().pipe(
      finalize(() => this.carregando.set(false)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({ error: () => this.erroCarga.set(true) });
  }

  /** O back já conta só os jogadores aprovados */
  jogadores(jogo: Jogo): string {
    const total = jogo.totalParticipantes || 0;
    return `${total} ${total === 1 ? 'jogador' : 'jogadores'}`;
  }

  // Navigation methods
  criarJogo() {
    this.router.navigate(['/mestre/jogos/novo']);
  }

  verJogo(id: number) {
    this.router.navigate(['/mestre/jogos', id]);
  }

  editarJogo(id: number) {
    this.router.navigate(['/mestre/jogos', id, 'edit']);
  }

  limparFiltros() {
    this.searchTerm.set('');
  }

  confirmarExclusao(jogo: Jogo) {
    this.confirmationService.confirm({
      header: 'Excluir jogo',
      message: `Excluir o jogo "${jogo.nome}"? Os jogadores perdem o acesso, e as fichas, NPCs e configurações dele deixam de aparecer. Não dá para desfazer.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.excluirJogo(jogo.id),
    });
  }

  excluirJogo(id: number) {
    this.jogoFacade.deleteJogo(id).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => this.toastService.success('Jogo excluído'),
      // O erro (inclusive o 409) já aparece pelo interceptor
      error: () => undefined,
    });
  }
}
