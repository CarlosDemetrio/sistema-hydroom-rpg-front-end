import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';

/**
 * Home: ponto de passagem. Com contexto, vai direto ao painel do papel;
 * sem jogo, mostra o próximo passo.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, ProgressSpinnerModule, TagModule],
  template: `
    <div class="flex flex-column align-items-center gap-3 px-3 py-5 mx-auto w-full max-w-30rem">
      @switch (estado()) {
        @case ('erro') {
          <i class="pi pi-exclamation-circle text-6xl text-primary" aria-hidden="true"></i>
          <h1 class="text-2xl font-bold text-center m-0 text-color">Não foi possível carregar seus jogos</h1>
          <p class="text-center text-color-secondary m-0">Confira sua conexão e tente de novo.</p>
          <p-button label="Tentar de novo" icon="pi pi-refresh" [fluid]="true" class="w-full" [style]="alvo" (onClick)="carregar()" />
        }
        @case ('pronto') {
          @if (jogos().length) {
            <h1 class="text-2xl font-bold m-0 text-color">Escolha o jogo</h1>
            @for (opcao of jogos(); track opcao.key) {
              <p-button severity="secondary" [outlined]="true" [fluid]="true" class="w-full" [style]="alvo" (onClick)="contexto.switchContext(opcao.key)">
                <span class="flex-1 min-w-0 text-left text-color white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ opcao.label }}</span>
                <p-tag [value]="opcao.tagLabel" [severity]="opcao.tagSeverity" [icon]="opcao.tagIcon" />
              </p-button>
            }
          } @else if (contexto.ehMestreAtivo()) {
            <i class="pi pi-book text-6xl text-primary" aria-hidden="true"></i>
            <h1 class="text-2xl font-bold text-center m-0 text-color">Crie seu primeiro jogo</h1>
            <p class="text-center text-color-secondary m-0">Depois é só configurar as regras e chamar os jogadores.</p>
            <p-button label="Criar jogo" icon="pi pi-plus" [fluid]="true" class="w-full" [style]="alvo" (onClick)="ir('/mestre/jogos/novo')" />
          } @else {
            <i class="pi pi-search text-6xl text-primary" aria-hidden="true"></i>
            <h1 class="text-2xl font-bold text-center m-0 text-color">Encontre um jogo e peça para entrar</h1>
            <p class="text-center text-color-secondary m-0">O Mestre aprova o seu pedido e você já pode criar a ficha.</p>
            <p-button label="Encontrar jogo" icon="pi pi-search" [fluid]="true" class="w-full" [style]="alvo" (onClick)="ir('/jogador/jogos')" />
          }
        }
        @default {
          <p-progressSpinner ariaLabel="Carregando seus jogos" />
        }
      }
    </div>
  `,
})
export class DashboardComponent implements OnInit {
  protected readonly contexto = inject(ContextService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly jogoService = inject(JogoBusinessService);
  private readonly router = inject(Router);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly alvo = { minHeight: '44px' };

  /** Só jogos ativos que o usuário pode abrir. */
  protected readonly jogos = computed(() => {
    const ativos = new Set(this.currentGameService.availableGames().map(j => j.id));
    return this.contexto.contextOptions().filter(o => o.jogoId !== undefined && ativos.has(o.jogoId));
  });

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.jogoService.loadJogos().subscribe({
      next: () => {
        this.currentGameService.reconcileSelection();
        const destino = this.destino();
        if (destino) {
          this.router.navigateByUrl(destino, { replaceUrl: true });
        } else {
          this.estado.set('pronto');
        }
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected ir(rota: string): void {
    this.router.navigate([rota]);
  }

  private destino(): string | null {
    if (this.contexto.isAdminMode()) return '/admin/usuarios';
    if (!this.currentGameService.hasCurrentGame()) return null;
    return this.contexto.ehMestreAtivo() ? '/mestre/dashboard' : '/jogador/fichas';
  }
}
