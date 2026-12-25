import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { vigiarParteDaRota } from '../../guards/parte.guard';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel, NavigationCancellationCode, NavigationEnd, NavigationSkipped, Router, RouterOutlet,
} from '@angular/router';
import { ButtonProps } from 'primeng/types/button';
import { EMPTY, filter, fromEvent } from 'rxjs';
import { CurrentGameService } from '@core/services/current-game.service';
import { guardarUltimaTela } from '@core/services/ultima-tela';
import { HeaderComponent } from '@shared/layout/header.component';
import { SidebarComponent } from '@shared/layout/sidebar.component';
import { GAVETA } from '@shared/gaveta/gaveta';
import { ConviteInstalarComponent } from '@shared/components/instalar/convite-instalar.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Uma tela que está mostrando algo que só existe nela pede para não ser recriada */
interface TelaAberta {
  seguraTela?(): boolean;
  /** Jogo do que a tela mostra, quando ele vem dos dados e não do seletor */
  jogoDaTela?(): number | null;
}

/**
 * Layout das telas autenticadas: cabeçalho, menu e conteúdo.
 * O menu é um só: fixo ao lado em telas largas, gaveta nas menores.
 */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, RouterOutlet, HeaderComponent, SidebarComponent, GAVETA, ConviteInstalarComponent],
  template: `
    <div class="flex flex-column surface-ground" style="min-height: 100dvh">
      <app-header (menuToggle)="abrirMenu()"></app-header>

      <p-drawer
        [visible]="menuAberto()"
        (visibleChange)="menuAberto.set($event)"
        position="left"
        [style]="{ width: '18rem', maxWidth: '85vw' }"
        [closeButtonProps]="botaoFechar"
        header="Menu"
        styleClass="lg:hidden"
      >
        <!-- Nasce no primeiro toque, para não repetir as buscas do menu lateral -->
        @if (menuUsado()) {
          <app-sidebar></app-sidebar>
        }
      </p-drawer>

      <div class="flex flex-1">
        <aside class="hidden lg:block w-16rem flex-shrink-0 surface-card border-right-1 surface-border">
          <app-sidebar></app-sidebar>
        </aside>

        <main class="flex-1 min-w-0">
          <app-convite-instalar />
          @for (versao of [versaoDaTela()]; track versao) {
            <router-outlet (activate)="aoCriarTela($event)"></router-outlet>
          }
        </main>
      </div>
    </div>
  `
})
export class MainLayoutComponent {
  protected readonly botaoFechar: ButtonProps = {
    text: true, rounded: true, ariaLabel: 'Fechar menu', style: { minWidth: '44px', minHeight: '44px' },
  };
  protected readonly menuAberto = signal(false);
  protected readonly menuUsado = signal(false);

  private readonly router = inject(Router);
  private readonly currentGameService = inject(CurrentGameService);

  /** Mudar a versão recria a tela aberta. */
  protected readonly versaoDaTela = signal(0);
  private telaCriadaPara = '';
  private tela?: TelaAberta;

  constructor() {
    vigiarParteDaRota();

    // Do `lg` para cima o menu é fixo e a gaveta some por CSS: aberta, deixaria a máscara presa.
    const telaLarga = globalThis.matchMedia?.('(min-width: 992px)');
    (telaLarga ? fromEvent(telaLarga, 'change') : EMPTY)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.menuAberto.set(false));

    // NavigationSkipped: tocar no item da tela em que já se está também fecha.
    this.router.events.pipe(
      filter(e =>
        e instanceof NavigationEnd || e instanceof NavigationSkipped ||
        // A tela pediu para ficar ("Continuar aqui"): o menu não continua por cima dela
        (e instanceof NavigationCancel && e.code === NavigationCancellationCode.GuardRejected),
      ),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.menuAberto.set(false);
      const jogoId = this.currentGameService.currentGameId();
      // A ficha diz de que jogo é; o seletor pode estar em outro até ela ser lida
      const jogoDaUrl = /^\/mestre\/fichas\/\d/.test(this.router.url) ? this.tela?.jogoDaTela?.() ?? null : jogoId;
      if (jogoDaUrl !== null) guardarUltimaTela(jogoDaUrl, this.router.url);
      // Recriar apagaria o que ela ainda mostra: ao banir, o jogo do topo muda e o
      // fechamento do editor gera um evento destes
      if (this.tela?.seguraTela?.()) return;
      // As telas buscam os dados ao nascer. O roteador reaproveita a que já está aberta
      // quando só o jogo ou o :id muda: sem recriar, ela seguiria com o anterior.
      const contexto = this.contextoDaTela();
      if (this.telaCriadaPara === contexto) return;
      // O seletor acompanhou a ficha aberta: ela já é do jogo novo
      if (jogoId !== null && this.tela?.jogoDaTela?.() === jogoId
        && this.telaCriadaPara.split('/')[1] === contexto.split('/')[1]) {
        this.telaCriadaPara = contexto;
        return;
      }
      this.versaoDaTela.update(v => v + 1);
    });
  }

  protected aoCriarTela(tela: TelaAberta): void {
    this.tela = tela;
    this.telaCriadaPara = this.contextoDaTela();
  }

  /** Aquilo de que a tela aberta depende: o jogo atual e o :id do endereço. */
  private contextoDaTela(): string {
    let rota = this.router.routerState.snapshot.root;
    while (rota.firstChild) rota = rota.firstChild;
    return `${this.currentGameService.currentGameId()}/${rota.params['id']}`;
  }

  protected abrirMenu(): void {
    this.menuUsado.set(true);
    this.menuAberto.set(true);
  }
}
