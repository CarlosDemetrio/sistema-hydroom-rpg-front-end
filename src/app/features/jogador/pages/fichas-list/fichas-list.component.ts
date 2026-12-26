import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { debounceTime, merge } from 'rxjs';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { MuralNovosService, avisosNovos } from '@core/services/business/mural-novos.service';
import { toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, switchMap } from 'rxjs';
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
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { Subscription } from 'rxjs';

import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import { Ficha } from '@core/models';
import { ehCompanheiro, miniaturaDoAvatar, npcTravado } from '@core/models/ficha.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { BaixarFichaVaziaComponent } from '@shared/components/baixar-ficha-vazia.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { EmblemaComponent } from '@shared/components/tema/emblema.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Com mais fichas que isto, aparece a busca. */
const MINIMO_PARA_BUSCA = 6;

@Component({
  selector: 'app-fichas-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, BaixarFichaVaziaComponent, BarraAcoesComponent, ButtonModule, CardModule, EmblemaComponent, EmptyStateComponent, FaixaComponent, InputTextModule, MenuModule, NgTemplateOutlet, SkeletonModule, TagModule],
  // Só PrimeFlex: a aparência é a do PrimeNG
  template: `
    <div class="p-3 md:p-5" style="max-width: 1280px">
      <app-faixa class="block -mx-3 -mt-3 md:-mx-5 md:-mt-5 mb-3">
        <h1 titulo>Minhas fichas</h1>
        @if (!tela.celular()) {
          <div acoes class="flex flex-wrap gap-2">
            <app-baixar-ficha-vazia />
            @if (hasGame() && fichasProprias() > 0) {
              <p-button label="Nova ficha" icon="pi pi-plus" (onClick)="criarFicha()" />
            }
          </div>
        }
      </app-faixa>

      @if (avisosDoMural(); as total) {
        <button type="button" class="novos-no-mural w-full flex align-items-center gap-3 px-3 mb-3 border-none border-round cursor-pointer text-left text-base text-color"
          (click)="verMural()">
          <i class="pi pi-megaphone" aria-hidden="true"></i>
          <span class="flex-1">{{ rotuloDoMural(total) }} no mural</span>
          <i class="pi pi-chevron-right" aria-hidden="true"></i>
        </button>
      }

      @if (!hasGame()) {
        <app-empty-state
          icon="pi pi-book"
          message="Escolha um jogo para ver suas fichas."
          actionLabel="Ver jogos"
          (action)="verJogos()"
        />
      } @else if (fichasDoJogo().length === 0 && carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (item of [1, 2, 3]; track item) {
            <p-skeleton height="7rem" />
          }
        </div>
      } @else if (fichasDoJogo().length === 0 && erro()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            message="Não foi possível carregar as fichas."
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="recarregar()"
          />
        </div>
      } @else {
        @if (fichasProprias() === 0) {
          <app-empty-state
            icon="pi pi-user-plus"
            message="Crie seu primeiro personagem. Leva poucos minutos."
            [actionLabel]="tela.celular() ? '' : 'Criar personagem'"
            (action)="criarFicha()"
          />
        }

        @if (fichasDoJogo().length > minimoParaBusca || searchTerm()) {
          <input
            pInputText
            type="search"
            class="w-full md:w-20rem mb-3"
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
            actionLabel="Limpar busca"
            (action)="searchTerm.set('')"
          />
        }

        <ul class="grid list-none p-0 my-0">
          @for (ficha of fichasFiltradas(); track ficha.id) {
            <li class="col-12 md:col-6 xl:col-4">
              <p-card styleClass="h-full">
                <div class="flex align-items-start gap-2">
                  <app-emblema [nome]="ficha.nome" [foto]="foto(ficha)" [tamanho]="48" />
                  @if (bloqueada(ficha)) {
                    <div class="flex-1 min-w-0">
                      <ng-container *ngTemplateOutlet="dados; context: { $implicit: ficha }" />
                    </div>
                  } @else {
                    <button
                      type="button"
                      class="flex-1 min-w-0 p-0 border-none bg-transparent text-color text-left cursor-pointer"
                      style="font: inherit; min-height: 44px"
                      (click)="verFicha(ficha.id)"
                    >
                      <ng-container *ngTemplateOutlet="dados; context: { $implicit: ficha }" />
                    </button>
                  }

                  @if (!ficha.isNpc && canEdit(ficha)) {
                    <p-button
                      icon="pi pi-ellipsis-v"
                      label="Ações"
                      class="flex-shrink-0"
                      severity="secondary"
                      [ariaLabel]="'Ações de ' + ficha.nome"
                      [text]="true"
                      (onClick)="abrirMenu(menu, $event, ficha)"
                    />
                  }
                </div>

                @if (!bloqueada(ficha)) {
                  @for (c of companheirosDe().get(ficha.id); track c.id) {
                    <button
                      type="button"
                      class="w-full flex align-items-center gap-2 p-0 border-none border-top-1 surface-border bg-transparent text-color text-left cursor-pointer mt-2"
                      style="font: inherit; min-height: 44px"
                      (click)="verFicha(c.id)"
                    >
                      <span class="flex-1 min-w-0" style="overflow-wrap: anywhere">{{ c.nome }} · {{ c.tipoCompanheiro }}</span>
                      <i class="pi pi-chevron-right text-color-secondary" aria-hidden="true"></i>
                    </button>
                  }
                }

                @if (ficha.status === 'RASCUNHO' && !ficha.isNpc) {
                  <div class="flex align-items-center justify-content-between gap-3 mt-3">
                    <span class="text-sm text-color-secondary">Falta finalizar</span>
                    <p-button label="Continuar" severity="secondary" [outlined]="true" (onClick)="retomar(ficha)" />
                  </div>
                }
              </p-card>
            </li>
          }
        </ul>
      }

      @if (tela.celular()) {
        <app-baixar-ficha-vazia class="block mt-3" />
      }
      @if (tela.celular() && temBarra()) {
        <app-barra-acoes [principal]="acaoCriar()" />
      }
    </div>

    <ng-template #dados let-ficha>
      <span class="flex align-items-center flex-wrap gap-2">
        <span class="nome-ficha text-xl font-semibold" style="overflow-wrap: anywhere">{{ ficha.nome }}</span>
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
      </span>
      @if (ficha.titulo) {
        <span class="block text-sm text-color-secondary" style="overflow-wrap: anywhere">{{ ficha.titulo }}</span>
      }
      @if (!ficha.isNpc && ficha.status !== 'RASCUNHO') {
        <span class="block mt-2">Nível {{ ficha.nivel }}</span>
      }
      @if (ficha.isNpc) {
        <span class="block mt-2">{{ ficha.jogadorTemAcessoStats === true ? 'NPC · Aliado' : 'NPC' }}</span>
      }
      @if (origem(ficha); as texto) {
        <span class="block text-sm text-color-secondary mt-2">{{ texto }}</span>
      }
      @if (bloqueada(ficha)) {
        <span class="block text-sm text-color-secondary mt-2">
          <i class="pi pi-lock mr-2" aria-hidden="true"></i><span>O Mestre ainda não liberou esta ficha</span>
        </span>
      }
      @if (!ficha.isNpc && ficha.status !== 'RASCUNHO') {
        <span class="block text-sm text-color-secondary mt-2">{{ xp(ficha) }}</span>
      }
    </ng-template>

    <p-menu #menu [model]="opcoes()" [popup]="true" appendTo="body" />
  `,
  styles: ['.novos-no-mural { min-height: 48px; background: var(--p-highlight-background); font-family: inherit; }'],
})
export class FichasListComponent {
  private fichaService = inject(FichaBusinessService);
  private currentGameService = inject(CurrentGameService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);
  private readonly mural = inject(MuralNovosService);
  protected readonly rotuloDoMural = avisosNovos;
  protected readonly avisosDoMural = computed(() => {
    const jogoId = this.currentGameService.currentGameId();
    return jogoId === null ? 0 : this.mural.novos(jogoId);
  });

  protected readonly minimoParaBusca = MINIMO_PARA_BUSCA;

  searchTerm = signal('');
  protected carregando = signal(false);
  protected erro = signal(false);
  protected opcoes = signal<MenuItem[]>([]);
  private carga?: Subscription;
  private readonly fichasApi = inject(FichasApiService);
  private cargaDosCompanheiros?: Subscription;
  private readonly partes = inject(PartesJogoService);
  private readonly companheiros = signal<Ficha[]>([]);
  /** Só os que estão em jogo, pelo dono */
  protected readonly companheirosDe = computed(() => {
    const jogoId = this.currentGameService.currentGameId();
    const porDono = new Map<number, Ficha[]>();
    for (const c of this.companheiros()) {
      if (c.jogoId !== jogoId || c.status !== 'ATIVA' || !this.partes.ligada('COMPANHEIROS', jogoId)) continue;
      porDono.set(c.donoFichaId!, [...(porDono.get(c.donoFichaId!) ?? []), c]);
    }
    return porDono;
  });

  currentGame = this.currentGameService.currentGame;
  hasGame = this.currentGameService.hasCurrentGame;

  /** As fichas do usuário e os NPCs que o back liberou; encerradas no fim. */
  fichasDoJogo = computed(() => {
    const gameId = this.currentGameService.currentGameId();
    const userId = this.authService.currentUser()?.id;
    if (!gameId || !userId) return [];
    return this.fichaService
      .fichas()
      .filter((f) => f.jogoId === gameId && !ehCompanheiro(f) && (f.isNpc || f.jogadorId === Number(userId)))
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
    const casa = (f: Ficha) => f.nome.toLocaleLowerCase('pt-BR').includes(search);
    // Buscando o companheiro, aparece o cartão do dono
    return fichas.filter((f) => casa(f) || this.companheirosDe().get(f.id)?.some(casa));
  });

  constructor() {
    const tempo = inject(TempoRealService);
    toObservable(this.currentGameService.currentGameId)
      .pipe(
        // fichasDoJogo: o título de um NPC chega como mudança na ficha
        switchMap((id) => (id ? merge(tempo.fichasDoJogo(id), tempo.doJogo('participantes', id)) : EMPTY)),
        debounceTime(100),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.recarregar(true));
    effect(() => {
      this.currentGameService.currentGameId();
      untracked(() => {
        this.searchTerm.set('');
        this.recarregar();
      });
    });
  }

  protected verMural(): void {
    this.router.navigate(['/jogador/mural']);
  }

  recarregar(silenciosa = false): void {
    const gameId = this.currentGameService.currentGameId();
    // A resposta atrasada do jogo anterior não pode substituir a lista do novo
    this.carga?.unsubscribe();
    this.cargaDosCompanheiros?.unsubscribe();
    if (!gameId) return;
    // À parte: falhar aqui não derruba a lista, e o que já estava na tela fica
    if (this.partes.ligada('COMPANHEIROS', gameId)) {
      this.cargaDosCompanheiros = this.fichasApi
        .listCompanheiros(gameId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: (lidos) => this.companheiros.set(lidos), error: () => {} });
    }
    this.mural.carregar(gameId);
    if (!silenciosa) {
      this.carregando.set(true);
      this.erro.set(false);
    }
    this.carga = this.fichaService
      .loadFichas(gameId)
      .pipe(emSilencio(silenciosa), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.carregando.set(false);
          this.erro.set(false);
        },
        // O aviso sai pelo interceptor; a tela mostra o estado
        error: (erro: { status?: number }) => {
          // Perdeu o acesso: a lista na tela não é mais da pessoa
          const semAcesso = erro.status === 403 || erro.status === 404;
          if (semAcesso) {
            this.fichaService.esquecerFichas();
            this.companheiros.set([]);
          }
          const calado = silenciosa && !semAcesso && !this.carregando();
          this.carregando.set(false);
          if (!calado) this.erro.set(true);
        },
      });
  }

  /** NPC que o Mestre mostra, mas cuja ficha não abre. */
  protected readonly bloqueada = npcTravado;
  protected readonly foto = miniaturaDoAvatar;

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
