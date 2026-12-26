import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, Injector, afterNextRender, effect, inject, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { Subject, catchError, map, of, switchMap, timer } from 'rxjs';

import { ItemConflito } from '@core/models/conflito.model';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';
import { mesmosLados, quando, quemVenceu, rodadas } from './conflito.textos';
import { NovoConflitoComponent, SEM_RESPOSTA } from './novo-conflito.component';

const ESPERA = 300;

/** Histórico das lutas entre NPCs. Só o Mestre chega aqui. */
@Component({
  selector: 'app-conflitos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ButtonModule, IconFieldModule, InputIconModule, InputTextModule,
    SkeletonModule, TagModule, AjudaComponent, BarraAcoesComponent, EmptyStateComponent, NovoConflitoComponent],
  template: `
    <div class="p-3 md:p-5" style="max-width: 720px">
      <header class="flex align-items-center gap-2 mb-3">
        <div class="flex flex-1 align-items-center gap-1 min-w-0">
          <h1 class="text-3xl md:text-4xl font-semibold m-0">Conflitos</h1>
          <app-ajuda chave="conflito.tela" />
        </div>
        @if (!tela.celular()) {
          <p-button label="Novo conflito" icon="pi pi-plus" (onClick)="novo.set(true)" />
        }
      </header>

      @if (busca() || itens()?.length) {
        <p-iconfield class="block mb-3" style="max-width: 320px">
          <p-inputicon class="pi pi-search" />
          <input pInputText class="w-full" style="min-height: 44px" aria-label="Grupo ou NPC" placeholder="Grupo ou NPC"
            [ngModel]="busca()" (ngModelChange)="buscar($event)" />
        </p-iconfield>
      }

      @if (erro() && !itens()?.length) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar os conflitos"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="recarregar()" />
        </div>
      } @else if (itens() === null) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) { <p-skeleton height="4rem" /> }
        </div>
      } @else if (!itens()!.length) {
        @if (busca()) {
          <p>Nenhum conflito com “{{ busca() }}”</p>
          <p-button label="Limpar busca" severity="secondary" [text]="true" (onClick)="buscar('')" />
        } @else {
          <app-empty-state icon="pi pi-bolt" message="Nenhum conflito ainda"
            description="Escolha dois grupos de NPCs e veja quem vence." actionLabel="Novo conflito"
            (action)="novo.set(true)" />
        }
      } @else {
        <ul class="list-none p-0 m-0">
          @for (c of itens(); track c.id) {
            <li class="flex align-items-center gap-2 border-bottom-1 surface-border">
              <a [routerLink]="['/mestre/conflitos', c.id]" class="flex flex-1 min-w-0 align-items-center gap-3 py-2 no-underline text-color"
                style="min-height: 64px">
                <span class="flex-1 min-w-0" style="overflow-wrap: anywhere">
                  <span class="block text-xl font-semibold">{{ c.nomeA }} x {{ c.nomeB }}</span>
                  <span class="block text-sm text-color-secondary">{{ resumo(c) }}</span>
                </span>
                @if (c.estado === 'APLICADO') {
                  <p-tag value="Aplicado" severity="success" />
                } @else if (c.estado === 'DESFEITO') {
                  <p-tag value="Desfeito" severity="secondary" />
                }
              </a>
              <p-button label="Refazer" icon="pi pi-refresh" severity="secondary" [text]="true"
                [ariaLabel]="'Refazer ' + c.nomeA + ' x ' + c.nomeB" [loading]="refazendo() === c.id"
                [disabled]="refazendo() !== null" (onClick)="refazer(c)" />
            </li>
          }
        </ul>
        @if (falha()) {
          <p role="alert" style="color: var(--app-perda)">{{ falha() }}</p>
        }
        @if (erro()) {
          <p role="alert" style="color: var(--app-perda)">Não foi possível carregar. Tente de novo.</p>
        }
        @if (itens()!.length < total()) {
          <p-button class="block mt-3" label="Mostrar mais" severity="secondary" [outlined]="true"
            [loading]="carregando()" [disabled]="carregando()" (onClick)="mostrarMais()" />
        }
      }
    </div>

    @if (novo()) {
      <app-novo-conflito [jogoId]="jogoId()!" (fechou)="novo.set(false)" (lutou)="abrir($event)"
        (semResposta)="recarregar()" />
    }
    @if (tela.celular() && !novo() && itens()?.length) {
      <app-barra-acoes [principal]="principal" />
    }
  `,
})
export class ConflitosComponent {
  private readonly api = inject(ConflitoApiService);
  private readonly router = inject(Router);
  private readonly voltar = inject(VoltarFechaService);
  private readonly injetor = inject(Injector);
  protected readonly tela = inject(TelaCelular);
  protected readonly jogoId = inject(CurrentGameService).currentGameId;

  protected readonly itens = signal<ItemConflito[] | null>(null);
  protected readonly total = signal(0);
  protected readonly busca = signal('');
  protected readonly erro = signal(false);
  protected readonly carregando = signal(false);
  protected readonly novo = signal(false);
  protected readonly refazendo = signal<number | null>(null);
  protected readonly falha = signal('');
  private pagina = 0;

  protected readonly principal: AcaoBarra = {
    id: 'novo-conflito', rotulo: 'Novo conflito', icone: 'pi pi-plus', executar: () => this.novo.set(true),
  };

  private readonly pedidos = new Subject<{ jogoId: number; pagina: number; espera: number }>();

  constructor() {
    // Um pedido por vez: o que chegou atrasado de outra busca ou de outro jogo é descartado
    this.pedidos.pipe(
      switchMap(({ jogoId, pagina, espera }) => (espera ? timer(espera) : of(0)).pipe(
        switchMap(() => this.api.listar(jogoId, this.busca().trim(), pagina)),
        map((lista) => ({ lista, pagina })),
        catchError(() => of({ lista: null, pagina })),
      )),
      takeUntilDestroyed(),
    ).subscribe(({ lista, pagina }) => {
      this.carregando.set(false);
      this.erro.set(!lista);
      if (!lista) return;
      this.pagina = pagina;
      this.total.set(lista.total);
      this.itens.update((antes) => {
        if (!pagina || !antes) return lista.itens;
        const ja = new Set(antes.map((c) => c.id));
        return [...antes, ...lista.itens.filter((c) => !ja.has(c.id))];
      });
    });

    effect(() => {
      this.jogoId();
      untracked(() => {
        // Trocou de jogo: nada do anterior fica na tela
        this.itens.set(null);
        this.busca.set('');
        this.novo.set(false);
        this.refazendo.set(null);
        this.falha.set('');
        this.recarregar();
      });
    });
  }

  protected recarregar(): void {
    this.pedir(0);
  }

  protected buscar(texto: string): void {
    this.busca.set(texto);
    this.pedir(0, ESPERA);
  }

  protected mostrarMais(): void {
    this.pedir(this.pagina + 1);
  }

  protected resumo(c: ItemConflito): string {
    return `${quemVenceu(c)} · ${rodadas(c.rodadas)} · ${quando(c.criadoEm)}`;
  }

  /** Os mesmos lados, numa luta nova: a antiga continua no histórico */
  protected refazer(c: ItemConflito): void {
    const jogoId = this.jogoId()!;
    this.refazendo.set(c.id);
    this.falha.set('');
    this.api.buscar(jogoId, c.id).pipe(
      switchMap((antiga) => this.api.lutar(jogoId, mesmosLados(antiga))),
    ).subscribe({
      next: (nova) => {
        if (jogoId !== this.jogoId()) return;
        this.refazendo.set(null);
        this.abrir(nova.id);
      },
      error: (e: HttpErrorResponse) => {
        if (jogoId !== this.jogoId()) return;
        this.refazendo.set(null);
        this.falha.set(e.status >= 400 && e.status < 500 && e.error?.message ? e.error.message : SEM_RESPOSTA);
      },
    });
  }

  /** A gaveta sai antes: navegar com a entrada dela no histórico faria o "voltar" andar em falso */
  protected abrir(id: number): void {
    this.novo.set(false);
    afterNextRender(() => this.voltar.depois(() => void this.router.navigate(['/mestre/conflitos', id])),
      { injector: this.injetor });
  }

  private pedir(pagina: number, espera = 0): void {
    const jogoId = this.jogoId();
    if (!jogoId) return;
    this.erro.set(false);
    this.carregando.set(true);
    this.pedidos.next({ jogoId, pagina, espera });
  }
}
