import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, OnInit, Output, computed, inject, signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { catchError, distinctUntilChanged, forkJoin, map, of, switchMap, timer } from 'rxjs';

import { GrupoDaLuta, Participante, PedidoConflito, PreviaConflito } from '@core/models/conflito.model';
import { Ficha } from '@core/models/ficha.model';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { GAVETA } from '@shared/gaveta/gaveta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ListaNpcsLutaComponent } from './lista-npcs-luta.component';

const ESPERA = 300;
const MAXIMO = 20;
const MONTAR = 0;
export const SEM_RESPOSTA = 'Sem resposta do servidor. Confira a lista antes de lutar de novo.';

interface Lado {
  /** Id do grupo, 0 em "Montar na hora", nulo sem escolha */
  grupoId: number | null;
  ids: number[];
  aberto: boolean;
}

const VAZIO: Lado = { grupoId: null, ids: [], aberto: false };

/** O servidor não respondeu: não dá para saber se fez */
const semResposta = (erro: HttpErrorResponse) => erro.status === 0 || erro.status >= 500;

/** A frase do servidor, sem o "O lado Lado A" */
const recusa = (erro: HttpErrorResponse): string | undefined => erro.error?.message?.replace('O lado Lado ', 'O Lado ');

/** Escolha dos dois lados, prévia e "Lutar". A tela não calcula nada: mostra o que volta. */
@Component({
  selector: 'app-novo-conflito',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, GAVETA, FormsModule, RouterLink, ButtonModule, DrawerModule, SelectModule,
    SkeletonModule, EmptyStateComponent, ListaNpcsLutaComponent],
  template: `
    <p-drawer [visible]="true" (visibleChange)="$event || fechou.emit()" appendTo="body" ariaCloseLabel="Fechar"
      header="Novo conflito" [position]="tela.celular() ? 'bottom' : 'right'" [closable]="!enviando()"
      [dismissible]="!enviando()" [style]="tela.celular() ? { height: '100dvh' } : { width: '448px' }">
      @if (erroDaCarga()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar os NPCs"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else if (npcs() === null) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) { <p-skeleton height="4rem" /> }
        </div>
      } @else {
        <div class="flex flex-column gap-4">
          @for (lado of lados(); track $index; let i = $index) {
            <section class="flex flex-column gap-2" [attr.aria-label]="'Lado ' + letra(i)">
              <h2 class="text-2xl font-semibold m-0">Lado {{ letra(i) }}</h2>
              <span [id]="'grupo-' + i" class="sr-only">Grupo do lado {{ letra(i) }}</span>
              <p-select class="w-full" style="min-height: 44px" [options]="opcoes()" optionLabel="nome" optionValue="id"
                [ariaLabelledBy]="'grupo-' + i" appendTo="body" placeholder="Grupo" [ngModel]="lado.grupoId"
                (ngModelChange)="escolherGrupo(i, $event)" [disabled]="enviando()" />
              @if (lado.grupoId !== null) {
                <p-button class="align-self-start" severity="secondary" [text]="true" [disabled]="enviando()"
                  [label]="(lado.aberto ? 'Fechar a lista' : 'Tirar ou acrescentar') + ' (' + lado.ids.length + ')'"
                  [ariaLabel]="(lado.aberto ? 'Fechar a lista' : 'Tirar ou acrescentar') + ' no lado ' + letra(i)"
                  (onClick)="abrirLista(i)" />
                @if (lado.aberto) {
                  <app-lista-npcs-luta [npcs]="npcs()!" [marcados]="lado.ids" [lado]="'lado ' + letra(i)"
                    (mudou)="marcar(i, $event)" />
                }
              }
              @if (lado.ids.length > maximo) {
                <p class="m-0" role="alert" style="color: var(--app-perda)">
                  Até {{ maximo }} por lado. Tire {{ lado.ids.length - maximo }}.
                </p>
              }
              @if (previaDoLado(i); as p) {
                <p class="m-0 font-semibold" role="status">{{ p.dePe }} de pé · Vida {{ p.vida }}</p>
                <ul class="list-none p-0 m-0">
                  @for (n of p.participantes; track n.fichaId) {
                    <li class="py-2 border-bottom-1 surface-border" style="overflow-wrap: anywhere">
                      <span class="block font-semibold">{{ n.nome }}</span>
                      <span class="block text-sm text-color-secondary">{{ linha(n) }}</span>
                      @if (n.magias > 0) {
                        <span class="block text-sm">Magia de grande porte: até {{ n.magias }}</span>
                      }
                    </li>
                  }
                  @for (n of p.deFora; track n.fichaId) {
                    <li class="py-2 border-bottom-1 surface-border text-color-secondary">
                      <span class="block">{{ n.nome }}</span>
                      <span class="block text-sm">Fica de fora: {{ n.motivo }}</span>
                    </li>
                  }
                </ul>
              }
            </section>
          }

          @if (carregandoPrevia()) {
            <p-skeleton height="3rem" />
          }
          @if (erroDaPrevia(); as erro) {
            <div role="alert">
              <p class="m-0" style="color: var(--app-perda)">{{ erro }}</p>
              @if (faltaRegra()) {
                <a routerLink="/mestre/config/regras" class="inline-flex align-items-center" style="min-height: 44px">
                  Abrir Regras do jogo
                </a>
              } @else {
                <p-button label="Tentar de novo" severity="secondary" [text]="true" (onClick)="tentarPrevia()" />
              }
            </div>
          }
          <p class="m-0 text-sm text-color-secondary">
            Não usa habilidade, condição nem parte do corpo. A essência só limita as magias de grande porte e não é
            gasta. Nada muda nas fichas até você aplicar.
          </p>
        </div>
      }

      <ng-template #footer>
        @if (faltaNpc()) {
          <p class="mt-0" role="status">Escolha ao menos um NPC de cada lado.</p>
        }
        @if (falha()) {
          <p class="mt-0" role="alert" style="color: var(--app-perda)">{{ falha() }}</p>
        }
        <p-button label="Lutar" icon="pi pi-bolt" [fluid]="true" [loading]="enviando()" [disabled]="!pronto()"
          (onClick)="lutar()" />
      </ng-template>
    </p-drawer>
  `,
})
export class NovoConflitoComponent implements OnInit {
  private readonly api = inject(ConflitoApiService);
  private readonly fichasApi = inject(FichasApiService);
  private readonly destruir = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  // Decorator: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) jogoId!: number;
  @Output() readonly fechou = new EventEmitter<void>();
  @Output() readonly lutou = new EventEmitter<number>();
  @Output() readonly semResposta = new EventEmitter<void>();

  protected readonly maximo = MAXIMO;
  protected readonly npcs = signal<Ficha[] | null>(null);
  protected readonly grupos = signal<GrupoDaLuta[]>([]);
  protected readonly erroDaCarga = signal(false);
  protected readonly lados = signal<Lado[]>([VAZIO, VAZIO]);
  protected readonly enviando = signal(false);
  protected readonly falha = signal('');
  private readonly tentativa = signal(0);
  /** A resposta guarda de que escolha é: com outra na tela, não vale */
  private readonly resposta = signal<{ chave: string; dados?: PreviaConflito; erro?: string } | null>(null);

  protected readonly opcoes = computed(() => [
    ...this.grupos().map(({ id, nome }) => ({ id, nome })),
    { id: MONTAR, nome: 'Montar na hora' },
  ]);

  private readonly pedido = computed<PedidoConflito | null>(() => {
    const [a, b] = this.lados();
    if ([a, b].some((l) => !l.ids.length || l.ids.length > MAXIMO)) return null;
    const lado = (l: Lado, i: number) => ({
      nome: this.grupos().find((g) => g.id === l.grupoId)?.nome ?? `Lado ${this.letra(i)}`,
      fichaIds: l.ids,
    });
    return { ladoA: lado(a, 0), ladoB: lado(b, 1) };
  });
  private readonly chave = computed(() => {
    const pedido = this.pedido();
    return pedido ? `${this.tentativa()}:${JSON.stringify(pedido)}` : '';
  });
  private readonly atual = computed(() => {
    const r = this.resposta();
    return r && r.chave === this.chave() ? r : null;
  });

  protected readonly faltaNpc = computed(() => this.npcs() !== null && this.lados().some((l) => !l.ids.length));
  protected readonly carregandoPrevia = computed(() => !!this.pedido() && !this.atual());
  protected readonly erroDaPrevia = computed(() => this.atual()?.erro ?? '');
  protected readonly faltaRegra = computed(() => this.erroDaPrevia().startsWith('Escolha de novo'));
  protected readonly pronto = computed(() => !!this.atual()?.dados && !this.enviando());

  constructor() {
    toObservable(this.chave).pipe(
      distinctUntilChanged(),
      // Outra escolha cancela a prévia anterior
      switchMap((chave) => !chave ? of(null) : timer(ESPERA).pipe(
        switchMap(() => this.api.previa(this.jogoId, this.pedido()!)),
        map((dados) => ({ chave, dados })),
        catchError((erro: HttpErrorResponse) => of({
          chave,
          erro: semResposta(erro) ? 'Sem resposta do servidor.' : recusa(erro) ?? 'Não foi possível conferir os lados.',
        })),
      )),
      takeUntilDestroyed(),
    ).subscribe((resposta) => this.resposta.set(resposta));
  }

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.erroDaCarga.set(false);
    forkJoin({
      npcs: this.fichasApi.listNpcs(this.jogoId),
      // Sem os grupos ainda dá para montar na hora
      grupos: this.api.grupos(this.jogoId).pipe(catchError(() => of<GrupoDaLuta[]>([]))),
    }).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: ({ npcs, grupos }) => {
        this.grupos.set(grupos);
        this.npcs.set([...npcs].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
      },
      error: () => this.erroDaCarga.set(true),
    });
  }

  protected letra(i: number): string {
    return i === 0 ? 'A' : 'B';
  }

  protected escolherGrupo(i: number, grupoId: number): void {
    const grupo = this.grupos().find((g) => g.id === grupoId);
    // Rascunho não luta: nem marcado na lista, nem vindo do grupo
    const existentes = new Set(this.npcs()!.filter((n) => n.status !== 'RASCUNHO').map((n) => n.id));
    this.mudar(i, {
      grupoId,
      ids: grupo ? grupo.fichaIds.filter((id) => existentes.has(id)) : this.lados()[i].ids,
      aberto: !grupo,
    });
  }

  protected abrirLista(i: number): void {
    this.mudar(i, { aberto: !this.lados()[i].aberto });
  }

  protected marcar(i: number, ids: number[]): void {
    this.mudar(i, { ids });
  }

  protected tentarPrevia(): void {
    this.tentativa.update((n) => n + 1);
  }

  protected previaDoLado(i: number) {
    const dados = this.atual()?.dados;
    if (!dados) return null;
    const lado = this.letra(i);
    const participantes = dados.participantes.filter((p) => p.lado === lado);
    return {
      participantes,
      deFora: dados.deFora.filter((p) => p.lado === lado),
      dePe: participantes.length,
      vida: participantes.reduce((soma, p) => soma + p.vidaAntes, 0),
    };
  }

  protected linha(n: Participante): string {
    const sinal = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);
    return [
      `Nível ${n.nivel}`,
      `Vida ${n.vidaAntes} de ${n.vidaTotal}`,
      `Ataque ${sinal(n.ataque)}${n.magico ? ' mágico' : ''}`,
      `Defesa ${sinal(n.defesa)}`,
      `Arma ${n.arma}`,
    ].join(' · ');
  }

  private mudar(i: number, parte: Partial<Lado>): void {
    this.falha.set('');
    this.lados.update((lados) => lados.map((l, j) => (j === i ? { ...l, ...parte } : l)));
  }

  protected lutar(): void {
    const pedido = this.pedido();
    if (!this.pronto() || !pedido) return;
    this.enviando.set(true);
    this.falha.set('');
    // Sem takeUntilDestroyed: a luta já pedida não se cancela
    this.api.lutar(this.jogoId, pedido).subscribe({
      next: (conflito) => this.lutou.emit(conflito.id),
      error: (erro: HttpErrorResponse) => {
        this.enviando.set(false);
        if (semResposta(erro)) {
          this.falha.set(SEM_RESPOSTA);
          this.semResposta.emit();
        } else {
          this.falha.set(recusa(erro) ?? 'Não foi possível lutar.');
        }
      },
    });
  }
}
