import { Component, computed, inject, signal, OnInit, output, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ToolbarModule } from 'primeng/toolbar';
import { ButtonModule } from 'primeng/button';
import { AvatarModule } from 'primeng/avatar';
import { MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';
import { TooltipModule } from 'primeng/tooltip';
import { TagModule } from 'primeng/tag';
import { BadgeModule } from 'primeng/badge';
import { MenuItem } from 'primeng/api';
import { AuthService } from '@services/auth.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';
import { ThemeToggleComponent } from '@shared/components/theme-toggle/theme-toggle.component';

/**
 * Header Component (SMART)
 *
 * Uses PrimeNG 21 Menu with [popup]="true" for user menu.
 * Context switcher via ContextService (S027-T9):
 *  - Dropdown p-select quando há múltiplos contextos
 *  - Widget estático (nome + tag) quando há apenas um contexto
 *  - Badge "ADM" no avatar quando admin está em contexto alternativo
 */
@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ToolbarModule,
    ButtonModule,
    AvatarModule,
    MenuModule,
    SelectModule,
    TooltipModule,
    TagModule,
    BadgeModule,
    ThemeToggleComponent
  ],
  template: `
    <p-toolbar class="border-none border-bottom-1 surface-border shadow-1">
      <div class="flex align-items-center gap-3">
        <p-button
          icon="pi pi-bars"
          [text]="true"
          [rounded]="true"
          (onClick)="onMenuToggle()"
          class="lg:hidden"
        ></p-button>

        <div class="flex align-items-center gap-2 cursor-pointer" (click)="navigateHome()">
          <div class="flex align-items-center justify-content-center border-circle bg-primary w-3rem h-3rem">
            <i class="pi pi-book text-xl text-white"></i>
          </div>
          <h2 class="text-2xl font-bold m-0 text-primary hidden md:block">
            RPG Ficha Controlador
          </h2>
        </div>
      </div>

      <div class="flex align-items-center gap-3">
        <!-- Theme Toggle - Visível sempre -->
        <app-theme-toggle />

        @if (authService.isAuthenticated()) {
          <!-- Seletor de jogo - apenas para Mestre sem context switcher ativo -->
          @if (shouldShowGameSelector()) {
            <div class="hidden xl:flex align-items-center gap-3 px-3 py-2 border-round-lg surface-100 border-1 surface-border min-w-18rem">
              <div class="flex flex-column gap-1 flex-1">
                <span class="text-xs font-semibold uppercase text-color-secondary">
                  Jogo atual
                </span>
                <span class="text-sm font-semibold">
                  {{ currentGameName() }}
                </span>
                <p-select
                  [options]="availableGames()"
                  optionLabel="nome"
                  optionValue="id"
                  [ngModel]="selectedGameId()"
                  (ngModelChange)="onGameChange($event)"
                  [placeholder]="availableGames().length ? 'Selecione um jogo' : 'Nenhum jogo disponível'"
                  class="w-full"
                  appendTo="body"
                ></p-select>
              </div>

              @if (hasCurrentGame()) {
                <p-button
                  icon="pi pi-cog"
                  [text]="true"
                  [rounded]="true"
                  pTooltip="Abrir configurações do jogo atual"
                  tooltipPosition="bottom"
                  (onClick)="goToCurrentGameConfig()"
                ></p-button>
              }
            </div>
          }

          <!-- Context Switcher: múltiplos contextos → dropdown; único → widget estático -->
          @if (contextService.contextOptions().length > 0) {
            <div class="hidden md:flex align-items-center gap-2 px-3 py-2 border-round-lg surface-100 border-1 surface-border">
              @if (contextService.hasMultipleContexts()) {
                <p-select
                  [options]="contextService.contextOptions()"
                  optionLabel="label"
                  optionValue="key"
                  [ngModel]="activeContextKey()"
                  (ngModelChange)="contextService.switchContext($event)"
                  placeholder="Selecionar contexto"
                  appendTo="body"
                  styleClass="min-w-12rem"
                >
                  <ng-template #selectedItem let-opt>
                    <div class="flex align-items-center gap-2">
                      <i [class]="opt.tagIcon"></i>
                      <span class="font-semibold text-sm">{{ opt.label }}</span>
                      <p-tag
                        [value]="opt.tagLabel"
                        [severity]="opt.tagSeverity"
                        [style]="{'font-size': '0.65rem', 'padding': '0.1rem 0.4rem'}"
                      ></p-tag>
                    </div>
                  </ng-template>
                  <ng-template #item let-opt>
                    <div class="flex align-items-center gap-2 py-1">
                      <i [class]="opt.tagIcon"></i>
                      <span class="text-sm">{{ opt.label }}</span>
                      <p-tag
                        [value]="opt.tagLabel"
                        [severity]="opt.tagSeverity"
                        [style]="{'font-size': '0.65rem', 'padding': '0.1rem 0.4rem'}"
                        class="ml-auto"
                      ></p-tag>
                    </div>
                  </ng-template>
                </p-select>
              } @else {
                <!-- Único contexto: widget estático sem dropdown -->
                @if (contextService.activeContext(); as ctx) {
                  <div class="flex align-items-center gap-2">
                    <i [class]="ctx.tagIcon + ' text-sm'"></i>
                    <span class="font-semibold text-sm">{{ ctx.label }}</span>
                    <p-tag
                      [value]="ctx.tagLabel"
                      [severity]="ctx.tagSeverity"
                      [style]="{'font-size': '0.65rem', 'padding': '0.1rem 0.4rem'}"
                    ></p-tag>
                  </div>
                }
              }
            </div>
          }

          <div class="flex align-items-center gap-3 p-2 border-round-lg surface-100">
            <span class="hidden md:inline text-color font-semibold">
              {{ authService.currentUser()?.nome }}
            </span>

            <!-- Avatar com imagem do Google -->
            <!-- Badge "ADM" quando admin está em contexto alternativo -->
            <div class="relative">
              <p-avatar
                [label]="getInitials()"
                [image]="authService.currentUser()?.imagemUrl || undefined"
                [shape]="'circle'"
                [size]="'large'"
                (click)="userMenu.toggle($event)"
                class="cursor-pointer"
                [style]="{ 'background-color': authService.currentUser()?.imagemUrl ? 'transparent' : '#0ea5e9' }"
              ></p-avatar>
              @if (contextService.isAdminInAlternateContext()) {
                <span
                  class="absolute top-0 right-0 border-circle bg-red-600 text-white text-xs font-bold flex align-items-center justify-content-center"
                  style="width: 1.25rem; height: 1.25rem; font-size: 0.55rem; transform: translate(30%, -30%);"
                  title="Administrador em contexto alternativo"
                >ADM</span>
              }
            </div>

            <p-menu #userMenu [model]="userMenuItems()" [popup]="true"></p-menu>
          </div>
        } @else {
          <p-button
            [label]="'Entrar'"
            icon="pi pi-sign-in"
            (onClick)="login()"
            [raised]="true"
          ></p-button>
        }
      </div>
    </p-toolbar>
  `
})
export class HeaderComponent implements OnInit {
  authService = inject(AuthService);
  contextService = inject(ContextService);
  private currentGameService = inject(CurrentGameService);
  private jogoService = inject(JogoBusinessService);
  private router = inject(Router);

  menuToggle = output<void>();

  userMenuItems = signal<MenuItem[]>([]);
  availableGames = this.currentGameService.availableGames;
  hasCurrentGame = this.currentGameService.hasCurrentGame;
  currentGameName = computed(() => this.currentGameService.currentGame()?.nome ?? 'Nenhum jogo selecionado');
  selectedGameId = computed(() =>
    this.hasCurrentGame() ? this.currentGameService.currentGameId() : null
  );

  /** Chave do contexto ativo para binding do p-select. */
  activeContextKey = computed(() => this.contextService.activeContext()?.key ?? null);

  ngOnInit() {
    if (this.authService.isAuthenticated() && this.authService.isMestre()) {
      this.jogoService.loadJogos().subscribe({
        next: () => this.currentGameService.reconcileSelection(),
      });
    }

    const isAdmin = this.authService.currentUser()?.tipoUsuario === 'ADMIN';

    const menuItems: MenuItem[] = [
      {
        label: 'Perfil',
        icon: 'pi pi-user',
        command: () => {
          this.navigateToProfile();
        }
      },
    ];

    if (isAdmin) {
      menuItems.push(
        { separator: true },
        {
          label: 'Painel Admin',
          icon: 'pi pi-shield',
          command: () => {
            this.router.navigate(['/admin/usuarios']);
          }
        },
      );
    }

    menuItems.push(
      { separator: true },
      {
        label: 'Sair',
        icon: 'pi pi-sign-out',
        command: () => {
          this.logout();
        }
      }
    );

    this.userMenuItems.set(menuItems);
  }

  getInitials(): string {
    const name = this.authService.currentUser()?.nome || '';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  }

  /**
   * Exibe o seletor clássico de jogo apenas quando o usuário é Mestre
   * e não há context switcher com múltiplos contextos ativo (evitar UI duplicada).
   */
  shouldShowGameSelector(): boolean {
    return this.authService.isMestre() && !this.contextService.hasMultipleContexts();
  }

  onGameChange(gameId: number | null) {
    if (gameId === null) {
      this.currentGameService.clearGame();
      return;
    }
    this.currentGameService.selectGame(gameId);
  }

  goToCurrentGameConfig() {
    if (!this.hasCurrentGame()) return;
    this.router.navigate(['/mestre/config']);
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

  login() {
    this.authService.login();
  }

  logout() {
    this.authService.logout().subscribe(() => {
      this.router.navigate(['/login']);
    });
  }
}
