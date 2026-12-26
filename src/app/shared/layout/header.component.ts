import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { confirmarSaida } from '@shared/confirmar-saida';
import { Component, computed, effect, inject, input, OnInit, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ToolbarModule } from 'primeng/toolbar';
import { ButtonModule } from 'primeng/button';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { BadgeModule } from 'primeng/badge';
import { MenuModule } from 'primeng/menu';
import { Select, SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { MenuItem } from 'primeng/api';
import { AparenciaComponent } from '@shared/components/aparencia/aparencia.component';
import { AuthService } from '@services/auth.service';
import { AdminApiService } from '@core/services/api/admin-api.service';
import { IaApiService } from '@core/services/api/ia-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService, ContextOption } from '@core/services/context.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { filter } from 'rxjs';
import { GuiaPrimeirosPassosComponent } from '@shared/ajuda/guia-primeiros-passos.component';
import { GuiaService } from '@shared/ajuda/guia.service';
import { VoltarInstaladoComponent } from '@shared/components/instalar/voltar-instalado.component';
import { ThemeToggleComponent } from '@shared/components/theme-toggle/theme-toggle.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/**
 * Cabeçalho: menu, seletor de jogo e papel (ContextService) e menu do usuário.
 */
@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    VOLTAR_FECHA,
    ConfirmDialogModule,
    FormsModule,
    ToolbarModule,
    ButtonModule,
    FotoUsuarioComponent,
    BadgeModule,
    AparenciaComponent,
    MenuModule,
    SelectModule,
    TagModule,
    GuiaPrimeirosPassosComponent,
    ThemeToggleComponent,
    VoltarInstaladoComponent
  ],
  template: `
    <p-confirmDialog key="saida" />
    <p-toolbar class="topo">
      <div class="flex align-items-center gap-2 w-full">
        @if (mostrarMenu()) {
          <p-button
            icon="pi pi-bars"
            ariaLabel="Abrir menu"
            [text]="true"
            [rounded]="true"
            [style]="alvoDeToque"
            (onClick)="onMenuToggle()"
            class="lg:hidden flex-shrink-0"
          ></p-button>
        }

        <app-voltar-instalado class="flex-shrink-0" />

        <button
          type="button"
          class="marca hidden md:flex align-items-center gap-2 cursor-pointer border-none bg-transparent p-0 flex-shrink-0"
          [style]="alvoDeToque"
          aria-label="Ir para o início"
          (click)="navigateHome()"
        >
          <span class="flex align-items-center justify-content-center border-circle surface-100 text-color w-3rem h-3rem">
            <i class="pi pi-book text-xl" aria-hidden="true"></i>
          </span>
          <span class="text-xl font-bold hidden xl:block">RPG Ficha Controlador</span>
        </button>

        @if (authService.isAuthenticated()) {
          <!-- Único seletor de jogo e papel, visível em todas as larguras -->
          <div class="flex-1 min-w-0 flex md:justify-content-end">
            <p-select
              #seletor
              [options]="contextService.contextOptions()"
              optionLabel="label"
              optionValue="key"
              [ngModel]="activeContextKey()"
              (ngModelChange)="trocarContexto($event)"
              [placeholder]="contextService.contextOptions().length ? 'Escolha o jogo' : 'Nenhum jogo'"
              emptyMessage="Você ainda não participa de nenhum jogo"
              ariaLabel="Jogo atual"
              appendTo="body"
              scrollHeight="50vh"
              [panelStyle]="{ maxWidth: 'calc(100vw - 1rem)' }"
              styleClass="seletor-contexto w-full md:w-20rem align-items-center"
            >
              <ng-template #selectedItem let-opt>
                <span class="flex align-items-center gap-2 min-w-0">
                  <span class="font-semibold white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ opt.label }}</span>
                  <p-tag class="flex-shrink-0 papel-escolhido" [class.so-no-computador]="!doisPapeis(opt)"
                    [value]="opt.tagLabel" [severity]="opt.tagSeverity"></p-tag>
                </span>
              </ng-template>
              <ng-template #item let-opt>
                <span class="opcao flex align-items-center gap-2 w-full min-w-0">
                  <span class="flex-1 min-w-0 white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ opt.label }}</span>
                  <p-tag class="flex-shrink-0" [value]="opt.tagLabel" [severity]="opt.tagSeverity" [icon]="opt.tagIcon"></p-tag>
                </span>
              </ng-template>
              <ng-template #footer>
                <div class="flex flex-column p-2 border-top-1 surface-border">
                  <p-button
                    label="Encontrar jogo"
                    icon="pi pi-search"
                    [text]="true"
                    [fluid]="true"
                    [style]="alvoDeToque"
                    (onClick)="irDoSeletor(seletor, '/jogador/jogos')"
                  ></p-button>
                  @if (podeCriarJogo()) {
                    <p-button
                      label="Criar jogo"
                      icon="pi pi-plus"
                      [text]="true"
                      [fluid]="true"
                      [style]="alvoDeToque"
                      (onClick)="irDoSeletor(seletor, '/mestre/jogos/novo')"
                    ></p-button>
                  }
                </div>
              </ng-template>
            </p-select>
          </div>

          <!-- No celular, claro e escuro ficam em "Aparência", no menu do usuário -->
          <app-theme-toggle class="hidden md:block flex-shrink-0" />

          <button
            type="button"
            class="marca flex align-items-center justify-content-center gap-2 cursor-pointer border-none bg-transparent p-0 flex-shrink-0"
            [style]="alvoDeToque"
            [attr.aria-label]="pendentes() ? 'Menu do usuário (' + pendentes() + ' aguardando)' : 'Menu do usuário'"
            aria-haspopup="menu"
            (click)="userMenu.toggle($event)"
          >
            <span class="hidden lg:inline font-semibold">{{ authService.currentUser()?.nome }}</span>
            <!-- Administrador atuando dentro de um jogo. No celular, vai no menu da conta. -->
            @if (contextService.isAdminInAlternateContext()) {
              <span class="hidden lg:inline text-xs font-semibold" title="Administrador em contexto alternativo">ADM</span>
            }
            <span class="relative inline-flex">
              <app-foto-usuario
                tamanho="large"
                [nome]="authService.currentUser()?.nome"
                [foto]="authService.currentUser()?.imagemUrl"
              />
              <!-- Contas esperando o administrador liberar, sem precisar abrir o menu -->
              @if (pendentes()) {
                <span class="absolute bottom-0 right-0" style="transform: translate(20%, 20%);">
                  <p-badge [value]="pendentes()" severity="warn" />
                </span>
              }
            </span>
          </button>

          <p-menu #userMenu [model]="userMenuItems()" [popup]="true" appendTo="body" styleClass="menu-usuario">
            <ng-template #start>
              @if (contextService.isAdminInAlternateContext()) {
                <span class="selo-adm lg:hidden block px-3 pt-2 text-xs font-semibold text-color-secondary"
                      title="Administrador em contexto alternativo">ADM</span>
              }
            </ng-template>
          </p-menu>
        } @else {
          <span class="flex-1"></span>
          <app-theme-toggle />
          <p-button label="Entrar" icon="pi pi-sign-in" (onClick)="login()" [raised]="true"></p-button>
        }
      </div>
    </p-toolbar>

    <!-- A gaveta vem num pedaço à parte, adiantado quando o navegador fica livre -->
    @defer (when aparenciaAberta(); prefetch on idle) {
      @if (aparenciaAberta()) {
        <app-aparencia (fechar)="aparenciaAberta.set(false)" />
      }
    } @loading {
      <div role="status" class="fixed top-0 right-0 mt-7 mr-3 z-5 surface-card shadow-4 border-round p-3">
        <i class="pi pi-spin pi-spinner mr-2" aria-hidden="true"></i>Abrindo Aparência
      </div>
    } @error {
      <div role="status" class="fixed top-0 right-0 mt-7 mr-3 z-5 surface-card shadow-4 border-round p-3">
        Não deu para abrir Aparência. Recarregue a página.
      </div>
    }

    @if (guiaAqui()) {
      <app-guia-primeiros-passos />
    }
  `,
  styles: [`
    /* No celular a etiqueta do papel sai da vista e fica para o leitor de tela */
    @media (max-width: 767.98px) {
      .so-no-computador {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }

    /* Faixa verde do topo: tokens do toolbar e dos botões de texto, sem repintar o PrimeNG */
    .topo {
      --p-toolbar-background: var(--app-faixa);
      --p-toolbar-border-color: var(--app-faixa);
      --p-toolbar-color: var(--app-faixa-texto);
      --p-toolbar-border-radius: 0;
      --p-button-text-primary-color: var(--app-faixa-texto);
      --p-button-text-primary-hover-background: rgb(255 255 255 / .1);
      --p-button-text-primary-active-background: rgb(255 255 255 / .16);
      --p-button-text-secondary-color: var(--app-faixa-texto);
      --p-button-text-secondary-hover-background: rgb(255 255 255 / .1);
      --p-button-text-secondary-active-background: rgb(255 255 255 / .16);
      --p-button-primary-focus-ring-color: var(--app-traco);
      --p-button-secondary-focus-ring-color: var(--app-traco);
      --p-select-focus-border-color: var(--app-traco);
    }

    /* Foco de teclado que se vê sobre o verde: marca e conta não são botões do PrimeNG */
    .topo button:focus-visible,
    .topo a:focus-visible {
      outline: 2px solid var(--app-traco);
      outline-offset: 2px;
    }

    .marca {
      color: var(--app-faixa-texto);
    }

    /* A lista abre fora do componente, no body */
    ::ng-deep .menu-usuario .p-menu-item-link {
      min-height: 44px;
    }

    :host ::ng-deep .seletor-contexto {
      min-height: 44px;
    }

    .opcao {
      min-height: 36px; /* com o respiro da opção, passa de 44 px de toque */
    }
  `]
})
export class HeaderComponent implements OnInit {
  private readonly confirmacao = inject(ConfirmationService);
  readonly authService = inject(AuthService);
  readonly contextService = inject(ContextService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly jogoService = inject(JogoBusinessService);
  private readonly router = inject(Router);
  private readonly guia = inject(GuiaService);
  private readonly adminApi = inject(AdminApiService);
  private readonly iaApi = inject(IaApiService);

  readonly mostrarMenu = input(true);
  readonly menuToggle = output<void>();

  /** Guia aberto pelo menu, por cima da tela atual: fechar deixa a pessoa onde estava. */
  protected readonly guiaAqui = signal(false);
  protected readonly aparenciaAberta = signal(false);

  protected readonly alvoDeToque = { minHeight: '44px', minWidth: '44px' };

  /** Chave do contexto ativo para o seletor. */
  /** Só com dois papéis no mesmo jogo o papel distingue a escolha; no celular o nome precisa do espaço */
  protected doisPapeis(opcao: ContextOption): boolean {
    return opcao.jogoId !== undefined
      && this.contextService.contextOptions().filter((o) => o.jogoId === opcao.jogoId).length > 1;
  }

  protected readonly activeContextKey = computed(() => this.contextService.activeContext()?.key ?? null);

  protected readonly pendentes = computed(() =>
    this.authService.currentUser()?.tipoUsuario === 'ADMIN' ? this.adminApi.totalPendentes() : 0);

  protected readonly podeCriarJogo = computed(() => {
    const usuario = this.authService.currentUser();
    return usuario?.role === 'MESTRE' || usuario?.tipoUsuario === 'ADMIN';
  });

  /** Em qualquer jogo, não só no atual. */
  private readonly ehMestreDeAlgum = computed(() => this.contextService.contextOptions().some(o => o.type === 'MESTRE'));

  protected readonly userMenuItems = computed<MenuItem[]>(() => [
    {
      label: 'Perfil',
      icon: 'pi pi-user',
      command: () => this.navigateToProfile()
    },
    {
      label: 'Aparência',
      icon: 'pi pi-palette',
      command: () => this.aparenciaAberta.set(true)
    },
    ...(this.ehMestreDeAlgum() && this.iaApi.ligada() ? [{
      label: 'IAs conectadas',
      icon: 'pi pi-sparkles',
      command: () => this.router.navigate(['/ia/conectadas'])
    }] : []),
    ...(this.authService.currentUser()?.tipoUsuario === 'ADMIN' ? [
      { separator: true },
      {
        label: this.adminApi.totalPendentes()
          ? `Painel Admin (${this.adminApi.totalPendentes()} aguardando)`
          : 'Painel Admin',
        icon: 'pi pi-shield',
        command: () => this.router.navigate(['/admin/usuarios'])
      },
    ] : []),
    { separator: true },
    {
      label: 'Primeiros passos',
      icon: 'pi pi-question-circle',
      command: () => this.abrirGuia()
    },
    {
      label: 'Sair',
      icon: 'pi pi-sign-out',
      command: () => this.logout()
    }
  ]);

  constructor() {
    effect(() => {
      if (this.ehMestreDeAlgum()) untracked(() => this.iaApi.atualizarEstado());
    });

    // Sair da tela com o guia aberto o fecha; a home tem o próprio diálogo.
    this.router.events.pipe(
      filter(e => e instanceof NavigationStart && this.guiaAqui()),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.guia.fechar();
      this.guiaAqui.set(false);
    });
  }

  ngOnInit() {
    if (this.authService.currentUser()?.tipoUsuario === 'ADMIN') {
      this.adminApi.atualizarPendentes();
    }
    if (this.authService.isAuthenticated()) {
      this.jogoService.loadJogos({ reaproveitar: true }).subscribe({
        next: () => this.currentGameService.reconcileSelection(),
        error: () => undefined, // o aviso já saiu pelo interceptor
      });
    }
  }

  /** Indo para outro jogo como Mestre, a pessoa fica na tela quando ela existe nos dois. */
  protected trocarContexto(key: string): void {
    const opcao = this.contextService.contextOptions().find(o => o.key === key);
    const caminho = this.router.url.split(/[?#]/)[0];
    if (opcao?.type !== 'MESTRE') {
      this.contextService.switchContext(key);
    } else if (caminho.startsWith('/mestre/config')) {
      this.contextService.selecionar(opcao);
    } else if (/^\/mestre\/jogos\/\d+(\/edit)?$/.test(caminho)) {
      // O endereço diz o jogo: o guard seleciona
      this.router.navigate(['/mestre/jogos', opcao.jogoId]);
    } else if (/^\/mestre\/(dashboard|npcs|prospeccao-pendentes)$/.test(caminho)) {
      this.contextService.selecionar(opcao);
      // Mesmo endereço: o layout vê que o jogo mudou e recria a tela
      this.router.navigateByUrl(this.router.url);
    } else {
      this.contextService.switchContext(key);
    }
  }

  protected irDoSeletor(seletor: Select, rota: string) {
    seletor.hide();
    this.router.navigate([rota]);
  }

  onMenuToggle() {
    this.menuToggle.emit();
  }

  navigateHome() {
    this.router.navigate(['/']);
  }

  navigateToProfile() {
    this.router.navigate(['/profile']);
  }

  private abrirGuia() {
    this.guiaAqui.set(this.router.url.split(/[?#]/)[0] !== '/dashboard');
    this.guia.abrir(this.contextService.ehMestreAtivo() ? 'mestre' : 'jogador');
  }

  login() {
    this.authService.login();
  }

  logout() {
    confirmarSaida(this.confirmacao, this.authService.mudancasPorEnviar(), () => {
      this.authService.logout().subscribe(() => {
        this.router.navigate(['/login']);
      });
    });
  }
}
