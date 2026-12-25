import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { EMPTY, Observable, catchError, filter, map, merge, switchMap } from 'rxjs';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { PARTES } from '@core/services/regras/partes.catalogo';
import { GRUPOS_CONFIG, TELAS_CONFIG, acharTelas, type ItemConfig } from './config-telas';

/** Lembrado no aparelho: os grupos que o Mestre fechou. */
const CHAVE_FECHADOS = 'config:gruposFechados';

function lerFechados(): string[] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_FECHADOS) ?? '[]');
  } catch {
    return [];
  }
}

/** Menu das configurações: busca, grupos que abrem e fecham e a contagem de cada tela. */
@Component({
  selector: 'app-config-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, ButtonModule, IconFieldModule, InputIconModule, InputTextModule],
  template: `
    <div class="p-2 flex-shrink-0">
      <p-iconfield>
        <p-inputicon class="pi pi-search" />
        <input
          pInputText
          type="text"
          class="w-full"
          autocomplete="off"
          aria-label="Buscar configuração"
          placeholder="Buscar configuração"
          [value]="busca()"
          (input)="busca.set($any($event.target).value)"
          (keydown.enter)="abrirPrimeiro()"
          (keydown.escape)="busca.set('')"
        />
      </p-iconfield>
    </div>

    <nav class="lista px-2 pb-2" aria-label="Menu de configurações">
      @if (busca().trim()) {
        @for (item of achadas(); track item.rota) {
          @if (ligada(item)) {
            <a [routerLink]="'/mestre/config/' + item.rota" routerLinkActive="item-ativo" ariaCurrentWhenActive="page"
              class="item-menu flex align-items-center gap-3 px-3 border-round text-color no-underline">
              <i [class]="item.icon + ' flex-shrink-0'" aria-hidden="true"></i>
              <span class="flex-1 min-w-0">{{ item.label }}</span>
              <span class="total text-sm text-color-secondary">{{ contagens()[item.rota] }}</span>
            </a>
          } @else {
            <a routerLink="/mestre/config/regras"
              class="item-menu flex align-items-center gap-3 px-3 border-round text-color-secondary no-underline">
              <i [class]="item.icon + ' flex-shrink-0'" aria-hidden="true"></i>
              <span class="flex-1 min-w-0">{{ item.label }}</span>
              <span class="text-sm">Desligada</span>
            </a>
          }
        } @empty {
          <p class="px-3 m-0 py-2" role="status">Nenhuma configuração com “{{ busca().trim() }}”</p>
          <p-button label="Limpar busca" [text]="true" (onClick)="busca.set('')" />
        }
      } @else {
        @for (grupo of visiveis(); track grupo.nome) {
          @let aberto = estaAberto(grupo);
          <div role="group" [attr.aria-label]="grupo.nome" class="mb-2">
            <button type="button" class="titulo-grupo flex align-items-center justify-content-between w-full px-3 border-none bg-transparent border-round cursor-pointer text-sm font-semibold text-color-secondary"
              [attr.aria-expanded]="aberto" (click)="alternar(grupo.nome)">
              {{ grupo.nome }}
              <i [class]="aberto ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" aria-hidden="true"></i>
            </button>
            @if (aberto) {
              @for (item of grupo.itens; track item.rota) {
                @let total = contagens()[item.rota];
                @let falta = item.obrigatorio && total === 0;
                <a [routerLink]="'/mestre/config/' + item.rota" routerLinkActive="item-ativo" ariaCurrentWhenActive="page"
                  class="item-menu flex align-items-center gap-3 px-3 border-round text-color no-underline">
                  <i [class]="item.icon + ' flex-shrink-0'" aria-hidden="true"></i>
                  <span class="flex-1 min-w-0">
                    <span class="block white-space-nowrap overflow-hidden text-overflow-ellipsis">{{ item.label }}</span>
                    @if (falta) {
                      <span class="descricao block text-sm text-color-secondary">Falta para criar fichas</span>
                    }
                  </span>
                  @if (total || falta) {
                    <span class="total descricao text-sm text-color-secondary">{{ total }}</span>
                  }
                </a>
              }
            }
          </div>
        }
        @if (desligadas()) {
          <a routerLink="/mestre/config/regras" class="item-menu flex align-items-center px-3 border-round text-sm text-color-secondary">
            Desligadas: {{ desligadas() }}
          </a>
        }
      }
    </nav>
  `,
  styles: [`
    /* Ao lado, com altura fixa, a busca fica parada e só a lista rola; em página, tudo corre junto */
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }

    .lista {
      overflow-y: auto;
      min-height: 0;
    }

    .item-menu,
    .titulo-grupo {
      min-height: 44px;
    }

    @media (pointer: fine) {
      .item-menu,
      .titulo-grupo {
        min-height: 32px;
      }
    }

    .item-menu:hover,
    .titulo-grupo:hover {
      background: var(--app-surface-100);
    }

    .item-ativo,
    .item-ativo:hover {
      background: var(--app-apoio);
      color: var(--app-texto) !important;
      font-weight: 600;
    }

    .item-ativo .descricao {
      color: inherit !important;
    }
  `]
})
export class ConfigSidebarComponent {
  private readonly api = inject(ConfigApiService);
  private readonly currentGameService = inject(CurrentGameService);
  private readonly router = inject(Router);
  private readonly partes = inject(PartesJogoService);

  /** Quantidade por tela; sem valor enquanto não chegou ou se a busca falhou. */
  protected readonly contagens = signal<Partial<Record<string, number>>>({});

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly busca = signal('');
  protected readonly achadas = computed(() => acharTelas(this.busca().trim()));
  private readonly fechados = signal(lerFechados());
  private readonly telaAtual = signal(this.rotaAberta());

  protected readonly visiveis = computed(() => GRUPOS_CONFIG
    .map(g => ({ ...g, itens: g.itens.filter(i => this.ligada(i)) }))
    .filter(g => g.itens.length));

  protected ligada(item: ItemConfig): boolean {
    return !item.parte || this.partes.ligada(item.parte);
  }

  /** O grupo da tela atual aparece sempre aberto. */
  protected estaAberto(grupo: { nome: string; itens: ItemConfig[] }): boolean {
    return !this.fechados().includes(grupo.nome) || grupo.itens.some(i => i.rota === this.telaAtual());
  }

  protected alternar(nome: string): void {
    this.fechados.update(f => f.includes(nome) ? f.filter(n => n !== nome) : [...f, nome]);
    try {
      localStorage.setItem(CHAVE_FECHADOS, JSON.stringify(this.fechados()));
    } catch {
      // bloqueado
    }
  }

  protected abrirPrimeiro(): void {
    const primeira = this.busca().trim() ? this.achadas()[0] : undefined;
    if (!primeira) return;
    this.busca.set('');
    this.router.navigateByUrl(`/mestre/config/${this.ligada(primeira) ? primeira.rota : 'regras'}`);
  }

  private rotaAberta(): string {
    return this.router.url.split(/[?#]/)[0].split('/').pop()!;
  }

  protected readonly desligadas = computed(() =>
    PARTES.filter(p => !this.partes.ligada(p.chave)).map(p => p.nome).sort().join(', '));

  constructor() {
    // Abrir uma tela limpa a busca
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => {
      this.telaAtual.set(this.rotaAberta());
      this.busca.set('');
    });

    // A tela atual fica à vista ao abrir o menu
    afterNextRender(() => this.host.querySelector('.item-ativo')?.scrollIntoView?.({ block: 'nearest' }));

    toObservable(this.currentGameService.currentGameId).pipe(
      switchMap(jogoId => {
        this.contagens.set({});
        return jogoId === null ? EMPTY : merge(...TELAS_CONFIG.map(item => this.contar(item, jogoId)));
      }),
      takeUntilDestroyed(),
    ).subscribe();

    // As telas avisam "salvo" ou "excluído" por toast de sucesso: é a hora de recontar a aberta.
    inject(MessageService).messageObserver.pipe(
      filter(m => [m].flat().some(aviso => aviso.severity === 'success')),
      switchMap(() => {
        const item = TELAS_CONFIG.find(i => i.rota === this.rotaAberta());
        const jogoId = this.currentGameService.currentGameId();
        return item && jogoId !== null ? this.contar(item, jogoId) : EMPTY;
      }),
      takeUntilDestroyed(),
    ).subscribe();
  }

  /** Falha em uma contagem só deixa aquele item sem número. */
  private contar(item: ItemConfig, jogoId: number): Observable<unknown> {
    if (!item.contar) return EMPTY;
    return item.contar(this.api, jogoId).pipe(
      map(total => this.contagens.update(c => ({ ...c, [item.rota]: total }))),
      catchError(() => EMPTY),
    );
  }
}
