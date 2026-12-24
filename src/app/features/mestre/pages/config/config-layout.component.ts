import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, NavigationSkipped, Router, RouterOutlet } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ButtonProps } from 'primeng/types/button';
import { SelectModule } from 'primeng/select';
import { EMPTY, filter, fromEvent } from 'rxjs';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { GAVETA } from '@shared/gaveta/gaveta';

/**
 * Layout das configurações do jogo: saída para o jogo, seletor e menu das telas.
 * O menu fica ao lado em telas largas (a partir do `lg` do PrimeFlex) e em gaveta nas menores.
 */
@Component({
  selector: 'app-config-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, FormsModule, SelectModule, ButtonModule, GAVETA, ConfigSidebarComponent],
  template: `
    <div class="flex flex-column surface-ground" style="min-height: 100dvh">
      <header class="surface-card border-bottom-1 surface-border flex align-items-center gap-2 px-3 py-2">
        @if (!telaLarga()) {
          <p-button
            icon="pi pi-bars"
            ariaLabel="Abrir menu de configurações"
            [text]="true"
            [rounded]="true"
            [style]="alvoDeToque"
            class="flex-shrink-0"
            (onClick)="abrirMenu()"
          />
        }
        <p-button
          icon="pi pi-arrow-left"
          [label]="telaLarga() ? 'Voltar ao jogo' : undefined"
          ariaLabel="Voltar ao jogo"
          [text]="true"
          [style]="alvoDeToque"
          class="flex-shrink-0"
          (onClick)="voltarAoJogo()"
        />
        @if (telaLarga()) {
          <h1 class="text-xl font-bold m-0 flex-1">Configurações do jogo</h1>
        }
        @if (jogosComoMestre().length > 1) {
          <p-select
            [options]="jogosComoMestre()"
            optionLabel="label"
            optionValue="key"
            [ngModel]="jogoSelecionado()"
            (ngModelChange)="trocarJogo($event)"
            placeholder="Escolha o jogo"
            ariaLabel="Jogo sendo configurado"
            appendTo="body"
            [panelStyle]="{ maxWidth: 'calc(100vw - 1rem)' }"
            styleClass="seletor-jogo min-w-0 flex-1 lg:flex-none lg:w-20rem align-items-center"
          />
        } @else {
          <span class="flex-1 lg:flex-none min-w-0 font-semibold white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ nomeDoJogo() }}</span>
        }
      </header>

      @if (!telaLarga()) {
        <p-drawer
          [visible]="menuAberto()"
          (visibleChange)="menuAberto.set($event)"
          position="left"
          header="Configurações"
          [style]="{ width: '20rem', maxWidth: '85vw' }"
          [closeButtonProps]="botaoFechar"
        >
          <!-- Nasce no primeiro toque: quem não abre o menu não baixa as contagens -->
          @if (menuUsado()) {
            <app-config-sidebar />
          }
        </p-drawer>
      }

      <div class="flex flex-1">
        @if (telaLarga()) {
          <aside class="menu-lateral flex-shrink-0 surface-card border-right-1 surface-border">
            <app-config-sidebar />
          </aside>
        }

        <main class="flex-1 min-w-0 p-3">
          <!-- As telas buscam os dados ao nascer: trocar o jogo recria a tela aberta -->
          @for (jogoId of [jogoId()]; track jogoId) {
            <router-outlet />
          }
        </main>
      </div>
    </div>
  `,
  styles: [`
    .menu-lateral {
      width: 18rem;
      position: sticky;
      top: 0;
      height: 100dvh;
      overflow-y: auto;
    }

    :host ::ng-deep .seletor-jogo {
      min-height: 44px;
    }
  `],
})
export class ConfigLayoutComponent {
  private readonly contexto = inject(ContextService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly router = inject(Router);

  protected readonly alvoDeToque = { minHeight: '44px', minWidth: '44px' };

  protected readonly jogoId = this.currentGameService.currentGameId;
  protected readonly nomeDoJogo = computed(() => this.currentGameService.currentGame()?.nome ?? '');

  /** Só o Mestre configura: jogos em que a pessoa é Jogador não entram na lista. */
  protected readonly jogosComoMestre = computed(() =>
    this.contexto.contextOptions().filter(o => o.type === 'MESTRE')
  );
  protected readonly jogoSelecionado = computed(() =>
    this.jogosComoMestre().find(o => o.jogoId === this.jogoId())?.key ?? null
  );

  private readonly consultaTelaLarga = globalThis.matchMedia?.('(min-width: 992px)');
  protected readonly telaLarga = signal(this.consultaTelaLarga?.matches ?? true);
  protected readonly botaoFechar: ButtonProps = {
    text: true, rounded: true, ariaLabel: 'Fechar menu', style: { minWidth: '44px', minHeight: '44px' },
  };
  protected readonly menuAberto = signal(false);
  protected readonly menuUsado = signal(false);

  constructor() {
    (this.consultaTelaLarga ? fromEvent<MediaQueryListEvent>(this.consultaTelaLarga, 'change') : EMPTY)
      .pipe(takeUntilDestroyed())
      .subscribe(e => {
        this.telaLarga.set(e.matches);
        this.menuAberto.set(false);
      });

    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd || e instanceof NavigationSkipped),
      takeUntilDestroyed(),
    ).subscribe(() => this.menuAberto.set(false));
  }

  protected abrirMenu(): void {
    this.menuUsado.set(true);
    this.menuAberto.set(true);
  }

  protected trocarJogo(key: string): void {
    const opcao = this.jogosComoMestre().find(o => o.key === key);
    if (opcao) this.contexto.selecionar(opcao);
  }

  protected voltarAoJogo(): void {
    const id = this.jogoId();
    this.router.navigate(id === null ? ['/mestre/jogos'] : ['/mestre/jogos', id]);
  }
}
