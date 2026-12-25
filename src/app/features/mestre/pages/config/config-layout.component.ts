import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationSkipped, Router, RouterOutlet } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ButtonProps } from 'primeng/types/button';
import { EMPTY, filter, fromEvent } from 'rxjs';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { vigiarParteDaRota } from '../../../../guards/parte.guard';
import { HeaderComponent } from '@shared/layout/header.component';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { TELAS_CONFIG } from './config-telas';
import { esquecerUltimaTela, lerUltimaTela } from '@core/services/ultima-tela';
import { GAVETA } from '@shared/gaveta/gaveta';

/**
 * Layout das configurações do jogo: o topo do app e o menu das telas, que começa pela volta ao jogo.
 * O menu fica ao lado em telas largas (a partir do `lg` do PrimeFlex) e em gaveta nas menores.
 */
import { VoltarDaTelaDirective } from '@shared/components/instalar/voltar-da-tela';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
@Component({
  selector: 'app-config-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, VoltarDaTelaDirective, NgTemplateOutlet, RouterOutlet, ButtonModule, GAVETA, HeaderComponent, ConfigSidebarComponent],
  template: `
    <div class="flex flex-column surface-ground" style="min-height: 100dvh">
      <app-header (menuToggle)="abrirMenu()" />

      <ng-template #voltar>
        <div class="p-2">
          <p-button
            appVoltarDaTela
            label="Voltar ao jogo"
            icon="pi pi-arrow-left"
            severity="secondary"
            [text]="true"
            [fluid]="true"
            [style]="alvoDeToque"
            (onClick)="voltarAoJogo()"
          />
        </div>
      </ng-template>

      @if (!telaLarga()) {
        <p-drawer
          [visible]="menuAberto()"
          (visibleChange)="menuAberto.set($event)"
          position="left"
          header="Configurações do jogo"
          [style]="{ width: '20rem', maxWidth: '85vw' }"
          [closeButtonProps]="botaoFechar"
        >
          <ng-container [ngTemplateOutlet]="voltar" />
          <p class="font-semibold m-0 px-3 pb-2">{{ nomeDoJogo() }}</p>
          <!-- Nasce no primeiro toque: quem não abre o menu não baixa as contagens -->
          @if (menuUsado()) {
            <app-config-sidebar />
          }
        </p-drawer>
      }

      <div class="flex flex-1">
        @if (telaLarga()) {
          <aside class="menu-lateral flex-shrink-0 surface-card border-right-1 surface-border">
            <ng-container [ngTemplateOutlet]="voltar" />
            <h2 class="text-xl font-semibold m-0 px-3 pt-1">Configurações</h2>
            <p class="font-semibold m-0 px-3 white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ nomeDoJogo() }}</p>
            <app-config-sidebar class="flex-1" />
          </aside>
        }

        <div class="flex-1 min-w-0 flex flex-column">
          <!-- Fora do main: a faixa de cada tela sobe sobre o respiro dele -->
          @if (!telaLarga()) {
            <div class="flex align-items-center gap-2 px-3 surface-card border-bottom-1 surface-border"
              data-testid="jogo-das-configuracoes">
              <span class="flex-1 min-w-0">
                <span class="block text-sm text-color-secondary">Configurações</span>
                <span class="block font-semibold white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ nomeDoJogo() }}</span>
              </span>
              <ng-container [ngTemplateOutlet]="voltar" />
            </div>
          }
          <main class="flex-1 min-w-0 p-3">
            <!-- As telas buscam os dados ao nascer: trocar o jogo recria a tela aberta -->
            @for (jogoId of [jogoId()]; track jogoId) {
              <router-outlet />
            }
          </main>
        </div>
      </div>
    </div>
  `,
  styles: [`
    /* Sem caixa própria, o topo gruda no alto da página inteira e o guia dele segue por cima de tudo */
    app-header {
      display: contents;
    }

    /* Abaixo das camadas do PrimeNG (gaveta, diálogo e listas começam em 1000) */
    :host ::ng-deep app-header > p-toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
    }

    .menu-lateral {
      display: flex;
      flex-direction: column;
      width: 16rem;
      position: sticky;
      top: var(--topo-altura, 0px);
      height: calc(100dvh - var(--topo-altura, 0px));
    }
  `],
})
export class ConfigLayoutComponent {
  private readonly currentGameService = inject(CurrentGameService);
  private readonly router = inject(Router);
  private readonly partes = inject(PartesJogoService);

  protected readonly alvoDeToque = { minHeight: '44px', minWidth: '44px' };

  protected readonly jogoId = this.currentGameService.currentGameId;
  protected readonly nomeDoJogo = computed(() => this.currentGameService.currentGame()?.nome ?? '');
  private readonly endereco = signal(this.router.url);

  private readonly consultaTelaLarga = globalThis.matchMedia?.('(min-width: 992px)');
  protected readonly telaLarga = signal(this.consultaTelaLarga?.matches ?? true);
  protected readonly botaoFechar: ButtonProps = {
    text: true, rounded: true, ariaLabel: 'Fechar menu', style: { minWidth: '44px', minHeight: '44px' },
  };
  protected readonly menuAberto = signal(false);
  protected readonly menuUsado = signal(false);

  constructor() {
    vigiarParteDaRota();

    let anterior = this.jogoId();
    effect(() => {
      const jogoId = this.jogoId();
      // Trocou de jogo aqui dentro: a tela de onde se veio não serve mais
      if (jogoId !== anterior) esquecerUltimaTela();
      anterior = jogoId;
      if (jogoId !== null) untracked(() => this.partes.reler(jogoId));
    });

    this.titularAba();

    (this.consultaTelaLarga ? fromEvent<MediaQueryListEvent>(this.consultaTelaLarga, 'change') : EMPTY)
      .pipe(takeUntilDestroyed())
      .subscribe(e => {
        this.telaLarga.set(e.matches);
        this.menuAberto.set(false);
      });

    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd || e instanceof NavigationSkipped),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.menuAberto.set(false);
      this.endereco.set(this.router.url);
    });

    this.acompanharTopo();
  }

  protected abrirMenu(): void {
    this.menuUsado.set(true);
    this.menuAberto.set(true);
  }

  protected voltarAoJogo(): void {
    const id = this.jogoId();
    if (id === null) {
      this.router.navigate(['/mestre/jogos']);
      return;
    }
    const tela = lerUltimaTela();
    this.router.navigateByUrl(tela?.jogoId === id ? tela.url : '/mestre/dashboard');
  }

  /** Aba do navegador: tela e jogo, para achar entre várias abertas. */
  private titularAba(): void {
    const titulo = inject(Title);
    const original = titulo.getTitle();
    effect(() => {
      const rota = this.endereco().split(/[?#]/)[0].split('/').pop();
      const tela = TELAS_CONFIG.find(i => i.rota === rota)?.label ?? 'Configurações';
      titulo.setTitle([tela, this.nomeDoJogo()].filter(Boolean).join(' · '));
    });
    inject(DestroyRef).onDestroy(() => titulo.setTitle(original));
  }

  /** O menu lateral começa abaixo do topo, e o campo focado não para atrás dele. */
  private acompanharTopo(): void {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const pagina = host.ownerDocument.documentElement;
    const aoSair = inject(DestroyRef);

    afterNextRender(() => {
      const topo = host.querySelector<HTMLElement>('p-toolbar');
      if (!topo || !globalThis.ResizeObserver) return;
      const observador = new ResizeObserver(() => {
        const altura = `${topo.offsetHeight}px`;
        host.style.setProperty('--topo-altura', altura);
        pagina.style.scrollPaddingTop = altura;
      });
      observador.observe(topo);
      aoSair.onDestroy(() => {
        observador.disconnect();
        pagina.style.scrollPaddingTop = '';
      });
    });
  }
}
