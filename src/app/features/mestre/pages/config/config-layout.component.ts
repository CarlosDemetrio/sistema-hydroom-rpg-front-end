import { Component, ChangeDetectionStrategy, computed, inject, OnInit, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { ButtonModule } from 'primeng/button';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { CurrentGameService } from '@core/services/current-game.service';
import { JogoBusinessService } from '@core/services/business/jogo-business.service';

/**
 * Config Layout Component (SMART Container)
 *
 * Layout principal do módulo de configurações (MESTRE ONLY)
 *
 * Estrutura:
 * ┌──────────────────────────────────────────────┐
 * │  Header (título + seletor de jogo)            │
 * ├─────────────┬──────────────────────────────────┤
 * │  Sidebar    │  Content Area                    │
 * │  (Menu)     │  (router-outlet)                 │
 * └─────────────┴──────────────────────────────────┘
 *
 * Features:
 * - Seletor de jogo proeminente no header — Mestre troca o jogo editado aqui
 * - Sidebar com itens de configuração
 * - Área de conteúdo dinâmica (router-outlet)
 * - Responsive (sidebar collapse em mobile)
 */
@Component({
  selector: 'app-config-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    FormsModule,
    SelectModule,
    TagModule,
    TooltipModule,
    ButtonModule,
    ConfigSidebarComponent,
  ],
  template: `
    <div class="min-h-screen surface-ground">
      <!-- Header com seletor de jogo -->
      <div class="surface-card shadow-2 p-4 mb-4">
        <div class="flex flex-column gap-3">

          <!-- Título + botão hamburguer mobile — BUG-004 -->
          <div class="flex align-items-center gap-3">
            <!-- Botão hamburguer visível apenas em telas pequenas (lg:hidden) -->
            <p-button
              icon="pi pi-bars"
              severity="secondary"
              [text]="true"
              [rounded]="true"
              class="lg:hidden"
              ariaLabel="Abrir menu de configurações"
              (onClick)="toggleSidebar()"
            />
            <div>
              <h1 class="text-3xl font-bold m-0 mb-1">
                <i class="pi pi-cog text-primary mr-2"></i>
                Configurações do Sistema
              </h1>
              <p class="text-color-secondary m-0 text-sm">
                Configure as regras e mecânicas do seu jogo
              </p>
            </div>
          </div>

          <!-- Linha 2: Seletor de jogo — sempre visível -->
          <div class="flex align-items-center gap-3 p-3 border-round-lg border-1 surface-border surface-50">
            <i class="pi pi-book text-primary text-xl flex-shrink-0"></i>

            <div class="flex flex-column gap-1 flex-1">
              <label
                for="config-jogo-select"
                class="text-xs font-semibold uppercase text-color-secondary"
              >
                Jogo sendo configurado
              </label>

              @if (availableGames().length === 0) {
                <span class="text-sm text-color-secondary">
                  Nenhum jogo ativo disponível. Crie um jogo primeiro.
                </span>
              } @else {
                <p-select
                  inputId="config-jogo-select"
                  [options]="availableGames()"
                  optionLabel="nome"
                  optionValue="id"
                  [ngModel]="selectedGameId()"
                  (ngModelChange)="onGameChange($event)"
                  placeholder="Selecione o jogo a configurar"
                  appendTo="body"
                  styleClass="w-full"
                  aria-label="Selecionar jogo para configurar"
                ></p-select>
              }
            </div>

            <!-- Badge de status do jogo selecionado -->
            @if (hasCurrentGame()) {
              <p-tag
                value="Ativo"
                severity="success"
                icon="pi pi-check-circle"
                [rounded]="true"
                pTooltip="Este jogo está ativo e pode ser configurado"
                tooltipPosition="left"
              ></p-tag>
            } @else {
              <p-tag
                value="Sem jogo"
                severity="warn"
                icon="pi pi-exclamation-triangle"
                [rounded]="true"
                pTooltip="Selecione um jogo para habilitar as configurações"
                tooltipPosition="left"
              ></p-tag>
            }
          </div>

        </div>
      </div>

      <!-- Layout: sidebar + conteúdo — BUG-004 -->
      <div class="config-layout-body">

        <!--
          Sidebar: sempre visível em desktop (lg+).
          Em mobile: sobreposta com posição fixed quando sidebarVisivel() = true.
          BUG-001 + BUG-004
        -->
        <aside
          class="config-sidebar-wrapper"
          [class.sidebar-mobile-open]="sidebarVisivel()"
          aria-label="Menu lateral de configurações"
        >
          <app-config-sidebar
            (closeRequest)="fecharSidebar()"
          ></app-config-sidebar>
        </aside>

        <!-- Overlay escuro em mobile quando sidebar está aberta — BUG-004 -->
        @if (sidebarVisivel()) {
          <div
            class="sidebar-overlay lg:hidden"
            role="presentation"
            aria-hidden="true"
            (click)="fecharSidebar()"
          ></div>
        }

        <!-- Área de conteúdo principal -->
        <main class="config-content-area">
          <router-outlet></router-outlet>
        </main>

      </div>
    </div>
  `,
  styles: [`
    /* BUG-004: layout flex para sidebar + conteúdo com altura mínima total */
    .config-layout-body {
      display: flex;
      min-height: calc(100vh - var(--config-header-height, 160px));
      position: relative;
    }

    /* Sidebar desktop: largura fixa, sempre visível */
    .config-sidebar-wrapper {
      width: 260px;
      flex-shrink: 0;
      /* BUG-001: altura que preenche o container e permite scroll interno */
      height: calc(100vh - var(--config-header-height, 160px));
      position: sticky;
      top: 0;
      overflow: hidden; /* scroll é controlado pelo nav interno */
    }

    /* BUG-004: conteúdo ocupa o espaço restante */
    .config-content-area {
      flex: 1;
      min-width: 0;
      padding: 1rem;
    }

    /* BUG-004: em mobile o sidebar fica oculto por padrão */
    @media (max-width: 991px) {
      .config-sidebar-wrapper {
        position: fixed;
        top: 0;
        left: 0;
        height: 100vh;
        z-index: 1000;
        transform: translateX(-100%);
        transition: transform 0.25s ease;
        /* Largura total em mobile para facilitar o toque */
        width: 280px;
      }

      /* Sidebar visível quando sidebarVisivel() = true */
      .config-sidebar-wrapper.sidebar-mobile-open {
        transform: translateX(0);
      }

      /* Conteúdo ocupa 100% em mobile (sidebar fica sobreposta) */
      .config-content-area {
        width: 100%;
      }
    }

    /* Overlay escuro por trás do sidebar em mobile */
    .sidebar-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.5);
      z-index: 999;
    }
  `],
})
export class ConfigLayoutComponent implements OnInit {
  private readonly currentGameService = inject(CurrentGameService);
  private readonly jogoService = inject(JogoBusinessService);

  protected readonly availableGames = this.currentGameService.availableGames;
  protected readonly hasCurrentGame = this.currentGameService.hasCurrentGame;
  protected readonly selectedGameId = computed(() =>
    this.currentGameService.currentGameId()
  );

  /** BUG-004: controla visibilidade do sidebar em mobile */
  protected readonly sidebarVisivel = signal(false);

  ngOnInit(): void {
    // Garante que a lista de jogos está carregada ao entrar nas configs.
    // O header global também carrega, mas este layout é acessado diretamente
    // e precisa ser autossuficiente.
    if (this.availableGames().length === 0) {
      this.jogoService.loadJogos().subscribe({
        next: () => this.currentGameService.reconcileSelection(),
      });
    }
  }

  protected onGameChange(gameId: number | null): void {
    if (gameId === null) {
      this.currentGameService.clearGame();
    } else {
      this.currentGameService.selectGame(gameId);
    }
  }

  /** BUG-004: alterna visibilidade do sidebar em mobile */
  protected toggleSidebar(): void {
    this.sidebarVisivel.update(v => !v);
  }

  /** BUG-004: fecha o sidebar (chamado ao clicar em link ou overlay) */
  protected fecharSidebar(): void {
    this.sidebarVisivel.set(false);
  }
}
