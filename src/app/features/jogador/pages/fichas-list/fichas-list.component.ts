import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';

import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import { Ficha } from '@core/models';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { CarregandoComponent } from '@shared/components/estados/carregando.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';

/** Com mais fichas que isto, aparece a busca. */
const MINIMO_PARA_BUSCA = 6;

@Component({
  selector: 'app-fichas-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CarregandoComponent, EmptyStateComponent, FaixaComponent, BarraAcoesComponent, ButtonModule, InputTextModule, MenuModule, NgTemplateOutlet, TagModule],
  styles: `
    .linha {
      min-height: 56px;
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .nome {
      overflow-wrap: anywhere;
    }

    .apoio {
      color: var(--p-text-muted-color);
    }

    /* A linha inteira é um botão, sem cara de botão */
    .abrir {
      min-height: 56px;
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .abrir:focus-visible {
      outline: 2px solid var(--p-primary-color);
    }

    .rodape {
      background: var(--app-bg-solid);
      border-top: 1px solid var(--p-content-border-color);
    }
  `,
  template: `
    <div class="p-3 md:p-4">
      <app-faixa class="block -mx-3 -mt-3 md:-mx-4 md:-mt-4 mb-3">
        <div titulo>
          <h1>Minhas fichas</h1>
          @if (currentGame(); as jogo) {
            <p class="resumo nome">{{ jogo.nome }}</p>
          }
        </div>
      </app-faixa>

      @if (!hasGame()) {
        <app-empty-state
          icon="pi pi-book"
          message="Nenhum jogo escolhido"
          description="Escolha um jogo para ver suas fichas."
          actionLabel="Ver jogos"
          (action)="verJogos()"
        />
      } @else if (fichasDoJogo().length === 0 && carregando()) {
        <app-carregando rotulo="Carregando suas fichas" />
      } @else if (fichasDoJogo().length === 0 && erro()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-triangle"
            message="Não foi possível carregar as fichas"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            actionIcon="pi pi-refresh"
            (action)="recarregar()"
          />
        </div>
      } @else {
        @if (fichasProprias() === 0) {
          <app-empty-state
            icon="pi pi-id-card"
            message="Nenhum personagem ainda"
            description="Crie seu primeiro personagem. Leva poucos minutos."
            [actionLabel]="tela.celular() ? '' : 'Criar personagem'"
            actionIcon="pi pi-plus"
            (action)="criarFicha()"
          />
        }

        @if (fichasDoJogo().length > minimoParaBusca || searchTerm()) {
          <input
            pInputText
            type="search"
            class="w-full sm:w-auto mb-2"
            aria-label="Buscar ficha"
            placeholder="Buscar ficha"
            [value]="searchTerm()"
            (input)="buscar($event)"
          />
        }

        @if (fichasDoJogo().length > 0 && fichasFiltradas().length === 0) {
          <app-empty-state
            icon="pi pi-search"
            message="Nenhuma ficha com esse nome."
            description="A busca olha o nome do personagem."
            actionLabel="Limpar busca"
            [discreto]="true"
            (action)="searchTerm.set('')"
          />
        }

        <ul class="grid list-none p-0 my-0">
          @for (ficha of fichasFiltradas(); track ficha.id) {
            <li class="col-12 md:col-6 xl:col-4 py-0">
              <div class="linha py-2">
                <div class="flex align-items-start gap-2">
                  @if (bloqueada(ficha)) {
                    <div class="flex-1 min-w-0">
                      <ng-container *ngTemplateOutlet="dados; context: { $implicit: ficha }" />
                    </div>
                  } @else {
                    <button type="button" class="abrir flex-1 min-w-0" (click)="verFicha(ficha.id)">
                      <ng-container *ngTemplateOutlet="dados; context: { $implicit: ficha }" />
                    </button>
                  }

                  @if (!ficha.isNpc && ficha.status !== 'RASCUNHO') {
                    <span class="flex-shrink-0 font-semibold">Nv {{ ficha.nivel }}</span>
                  }
                  @if (!ficha.isNpc && canEdit(ficha)) {
                    <p-button
                      icon="pi pi-ellipsis-v"
                      class="flex-shrink-0"
                      severity="secondary"
                      [ariaLabel]="'Opções de ' + ficha.nome"
                      [text]="true"
                      [rounded]="true"
                      [style]="{ 'min-width': '2.75rem', 'min-height': '2.75rem' }"
                      (onClick)="abrirMenu(menu, $event, ficha)"
                    />
                  }
                </div>

                @if (ficha.status === 'RASCUNHO' && !ficha.isNpc) {
                  <div class="flex flex-column sm:flex-row sm:align-items-center justify-content-between gap-2 mt-2">
                    <span class="apoio text-sm">Falta concluir</span>
                    <p-button
                      label="Continuar"
                      class="block"
                      [style]="toque"
                      [fluid]="true"
                      (onClick)="retomar(ficha)"
                    />
                  </div>
                }
              </div>
            </li>
          }
        </ul>
      }

      @if (tela.celular()) {
        @if (temBarra()) {
          <app-barra-acoes [principal]="acaoCriar()" />
        }
      } @else if (hasGame() && fichasProprias() > 0) {
        <div class="rodape sticky bottom-0 flex justify-content-end py-2">
          <div class="w-full sm:w-auto">
            <p-button label="Nova ficha" icon="pi pi-plus" [style]="toque" [fluid]="true" (onClick)="criarFicha()" />
          </div>
        </div>
      }
    </div>

    <ng-template #dados let-ficha>
                    <span class="flex align-items-center flex-wrap gap-2">
                      <span class="nome text-lg font-semibold line-height-2">{{ ficha.nome }}</span>
                      @switch (ficha.status) {
                        @case ('RASCUNHO') {
                          <p-tag severity="warn" value="Rascunho" />
                        }
                        @case ('MORTA') {
                          <p-tag severity="danger" value="Morta" />
                        }
                        @case ('ABANDONADA') {
                          <p-tag severity="secondary" value="Abandonada" />
                        }
                      }
                      @if (ficha.isNpc) {
                        <p-tag severity="info" value="NPC" />
                        @if (ficha.jogadorTemAcessoStats === true) {
                          <p-tag severity="success" value="Aliado" />
                        }
                      }
                    </span>
                    @if (origem(ficha); as texto) {
                      <span class="block apoio text-sm mt-1">{{ texto }}</span>
                    }
                    @if (bloqueada(ficha)) {
                      <span class="block apoio text-sm mt-1">
                        <i class="pi pi-lock mr-1" aria-hidden="true"></i><span>O Mestre ainda não liberou esta ficha</span>
                      </span>
                    }
                    @if (!ficha.isNpc && ficha.status !== 'RASCUNHO') {
                      <span class="block apoio text-sm mt-1">{{ xp(ficha) }}</span>
                    }
    </ng-template>

    <p-menu #menu [model]="opcoes()" [popup]="true" appendTo="body" />
  `,
})
export class FichasListComponent {
  /** Alvo de toque de 44 px */
  protected readonly toque = { 'min-height': '2.75rem' };
  private fichaService = inject(FichaBusinessService);
  private currentGameService = inject(CurrentGameService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  protected readonly minimoParaBusca = MINIMO_PARA_BUSCA;

  searchTerm = signal('');
  protected carregando = signal(false);
  protected erro = signal(false);
  protected opcoes = signal<MenuItem[]>([]);
  private carga?: Subscription;

  currentGame = this.currentGameService.currentGame;
  hasGame = this.currentGameService.hasCurrentGame;

  /** As fichas do usuário e os NPCs que o back liberou; encerradas no fim. */
  fichasDoJogo = computed(() => {
    const gameId = this.currentGameService.currentGameId();
    const userId = this.authService.currentUser()?.id;
    if (!gameId || !userId) return [];
    return this.fichaService
      .fichas()
      .filter((f) => f.jogoId === gameId && (f.isNpc || f.jogadorId === Number(userId)))
      .sort((a, b) => Number(!this.canEdit(a)) - Number(!this.canEdit(b)));
  });

  protected fichasProprias = computed(() => this.fichasDoJogo().filter((f) => !f.isNpc).length);

  /** Sem jogo, ou sem saber o que há nele, não há o que oferecer */
  protected temBarra = computed(
    () => this.hasGame() && (this.fichasDoJogo().length > 0 || (!this.carregando() && !this.erro())),
  );

  protected acaoCriar = computed<AcaoBarra>(() => ({
    id: 'nova-ficha',
    rotulo: this.fichasProprias() === 0 ? 'Criar personagem' : 'Nova ficha',
    icone: 'pi pi-plus',
    executar: () => this.criarFicha(),
  }));

  fichasFiltradas = computed(() => {
    const fichas = this.fichasDoJogo();
    const search = this.searchTerm().toLocaleLowerCase('pt-BR').trim();
    if (!search) return fichas;
    return fichas.filter((f) => f.nome.toLocaleLowerCase('pt-BR').includes(search));
  });

  constructor() {
    effect(() => {
      this.currentGameService.currentGameId();
      untracked(() => {
        this.searchTerm.set('');
        this.recarregar();
      });
    });
  }

  recarregar(): void {
    const gameId = this.currentGameService.currentGameId();
    // A resposta atrasada do jogo anterior não pode substituir a lista do novo
    this.carga?.unsubscribe();
    if (!gameId) return;
    this.carregando.set(true);
    this.erro.set(false);
    this.carga = this.fichaService
      .loadFichas(gameId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.carregando.set(false),
        // O aviso sai pelo interceptor; a tela mostra o estado
        error: () => {
          this.carregando.set(false);
          this.erro.set(true);
        },
      });
  }

  /** NPC que o Mestre mostra, mas cuja ficha não abre. */
  protected bloqueada(ficha: Ficha): boolean {
    return ficha.isNpc && ficha.jogadorTemAcessoStats === false;
  }

  protected origem(ficha: Ficha): string {
    return [ficha.racaNome, ficha.classeNome].filter(Boolean).join(' · ');
  }

  protected xp(ficha: Ficha): string {
    return `${ficha.xp.toLocaleString('pt-BR')} XP`;
  }

  protected buscar(evento: Event): void {
    this.searchTerm.set((evento.target as HTMLInputElement).value);
  }

  protected abrirMenu(
    menu: { toggle(evento: Event): void },
    evento: Event,
    ficha: Ficha,
  ): void {
    this.opcoes.set([
      { label: 'Editar', icon: 'pi pi-pencil', command: () => this.editarFicha(ficha.id) },
    ]);
    menu.toggle(evento);
  }

  protected verJogos(): void {
    this.router.navigate(['/jogador/jogos']);
  }

  criarFicha(): void {
    this.router.navigate(['/jogador/fichas/nova']);
  }

  retomar(ficha: Ficha): void {
    this.router.navigate(['/jogador/fichas/criar'], { queryParams: { fichaId: ficha.id } });
  }

  verFicha(id: number): void {
    this.router.navigate(['/jogador/fichas', id]);
  }

  editarFicha(id: number): void {
    this.router.navigate(['/jogador/fichas', id, 'edit']);
  }

  /** MORTA e ABANDONADA são estados finais: não se editam. */
  canEdit(ficha: Ficha): boolean {
    return ficha.status !== 'MORTA' && ficha.status !== 'ABANDONADA';
  }
}
