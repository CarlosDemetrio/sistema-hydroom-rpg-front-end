import {
  AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, computed, effect, inject, signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, catchError, map, of, switchMap, timer } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { AnotacaoAchada, BuscaDeAnotacoes, TipoDaBusca } from '@models/anotacao.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { Pedaco, realcar } from './realce';

const FILTROS: { id: TipoDaBusca; rotulo: string }[] = [
  { id: 'TODOS', rotulo: 'Todos' },
  { id: 'NPC', rotulo: 'NPCs' },
  { id: 'PERSONAGEM', rotulo: 'Personagens' },
  { id: 'COMPANHEIRO', rotulo: 'Companheiros' },
];
const DE_QUEM = { NPC: 'NPC', PERSONAGEM: 'Personagem', COMPANHEIRO: 'Companheiro' };
const ESPERA_AO_DIGITAR = 400;

type Estado =
  | { fase: 'parada' }
  | { fase: 'buscando' }
  | { fase: 'pronta'; busca: BuscaDeAnotacoes; termo: string }
  | { fase: 'erro'; motivo: string };

/** Busca do Mestre em todas as anotações e descrições do jogo. O que foi procurado mora no endereço. */
@Component({
  selector: 'app-busca-anotacoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, ButtonModule, InputTextModule, MessageModule, SkeletonModule, PageHeaderComponent],
  template: `
    <div class="p-3 md:p-4">
      <app-page-header title="Buscar anotações" ajuda="anotacoes.busca" backRoute="/mestre/npcs"
        class="-mx-3 -mt-3 md:-mx-4 md:-mt-4 mb-3" />

      <div class="flex flex-column gap-3" style="max-width: 60rem">
        <input #campo pInputText type="search" class="w-full" style="min-height: 44px; font-size: 16px" maxlength="100"
          placeholder="Ex: cemitério enterrou" aria-label="Buscar em todas as anotações"
          [value]="texto()" (input)="digitar(campo.value)" />

        <div class="grid m-0 gap-2 md:flex" role="group" aria-label="De quem" style="grid-template-columns: 1fr 1fr">
          @for (f of filtros; track f.id) {
            <p-button [label]="f.rotulo" [outlined]="tipo() !== f.id" [fluid]="true" [style]="{ 'min-height': '44px' }"
              [ariaPressed]="tipo() === f.id" (onClick)="filtrar(f.id)" />
          }
        </div>

        @switch (estado().fase) {
          @case ('parada') {
            <p class="m-0 text-color-secondary">Escreva ao menos 2 letras para procurar.</p>
          }
          @case ('buscando') {
            <div aria-busy="true" aria-label="Buscando">
              <p-skeleton height="5rem" styleClass="mb-2" />
              <p-skeleton height="5rem" />
            </div>
          }
          @case ('erro') {
            <div class="flex flex-column align-items-start gap-2">
              <p-message severity="error">{{ motivo() }}</p-message>
              <p-button label="Tentar novamente" icon="pi pi-refresh" [outlined]="true" [style]="{ 'min-height': '44px' }"
                (onClick)="buscar(0)" />
            </div>
          }
          @case ('pronta') {
            <p class="m-0 text-sm text-color-secondary" role="status">{{ quantos() }}</p>
            <ul class="list-none p-0 m-0 flex flex-column gap-2">
              @for (r of achados(); track $index) {
                <li>
                  <a class="block p-3 border-1 surface-border border-round no-underline text-color" style="min-height: 44px"
                    [routerLink]="['/mestre/fichas', r.fichaId]" [queryParams]="endereco(r)">
                    <span class="block font-semibold" style="overflow-wrap: anywhere">{{ r.fichaNome }} · {{ r.titulo }}</span>
                    <span class="block" style="overflow-wrap: anywhere">
                      @for (p of r.pedacos; track $index) {
                        @if (p.achado) { <mark>{{ p.texto }}</mark> } @else { <span>{{ p.texto }}</span> }
                      }
                    </span>
                    <span class="block text-sm text-color-secondary">
                      {{ deQuem[r.tipoFicha] }}@if (r.pasta) { · pasta {{ r.pasta }} }@if (r.atualizadaEm) { · {{ r.atualizadaEm | date: 'dd/MM/yyyy' }} }
                    </span>
                  </a>
                </li>
              }
            </ul>
          }
        }
      </div>
    </div>
  `,
})
export class BuscaAnotacoesComponent implements AfterViewInit {
  private readonly api = inject(FichasApiService);
  private readonly jogo = inject(CurrentGameService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('campo') private campoDeBusca?: ElementRef<HTMLInputElement>;

  protected readonly filtros = FILTROS;
  protected readonly deQuem = DE_QUEM;
  protected readonly texto = signal(this.rota.snapshot.queryParamMap.get('texto') ?? '');
  protected readonly tipo = signal<TipoDaBusca>(
    FILTROS.find((f) => f.id === this.rota.snapshot.queryParamMap.get('tipo'))?.id ?? 'NPC');
  protected readonly estado = signal<Estado>({ fase: 'parada' });
  private readonly pedidos = new Subject<number>();

  protected readonly motivo = computed(() => {
    const e = this.estado();
    return e.fase === 'erro' ? e.motivo : '';
  });

  protected readonly achados = computed<(AnotacaoAchada & { pedacos: Pedaco[] })[]>(() => {
    const e = this.estado();
    return e.fase === 'pronta' ? e.busca.resultados.map((r) => ({ ...r, pedacos: realcar(r.trecho, e.termo) })) : [];
  });

  protected readonly quantos = computed(() => {
    const e = this.estado();
    if (e.fase !== 'pronta') return '';
    const { total, resultados } = e.busca;
    if (!total) return 'Nada encontrado. Tente menos palavras ou outro filtro.';
    if (total > resultados.length) return `Mostrando ${resultados.length} de ${total}; mais palavras estreitam a busca.`;
    return total === 1 ? '1 resultado' : `${total} resultados`;
  });

  constructor() {
    // O switchMap larga o pedido anterior: resposta velha não passa por cima da nova
    this.pedidos.pipe(
      switchMap((espera) => {
        const jogoId = this.jogo.currentGameId();
        const termo = this.texto().trim();
        const tipo = this.tipo();
        if (!jogoId || termo.length < 2) return of<Estado>({ fase: 'parada' });
        this.estado.set({ fase: 'buscando' });
        return timer(espera).pipe(
          switchMap(() => {
            this.gravarNoEndereco();
            return this.api.buscarAnotacoes(jogoId, termo, tipo);
          }),
          map((busca): Estado => ({ fase: 'pronta', busca, termo })),
          catchError((e: HttpErrorResponse) => of<Estado>({
            fase: 'erro', motivo: e.error?.message ?? 'Não foi possível buscar. Confira a conexão.',
          })),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((estado) => this.estado.set(estado));

    // Na entrada e a cada troca de jogo
    effect(() => {
      this.jogo.currentGameId();
      untracked(() => this.buscar(0));
    });
  }

  ngAfterViewInit(): void {
    this.campoDeBusca?.nativeElement.focus();
  }

  protected buscar(espera: number): void {
    this.pedidos.next(espera);
  }

  protected digitar(valor: string): void {
    this.texto.set(valor);
    this.buscar(ESPERA_AO_DIGITAR);
  }

  protected filtrar(tipo: TipoDaBusca): void {
    this.tipo.set(tipo);
    this.gravarNoEndereco();
    this.buscar(0);
  }

  protected endereco(r: AnotacaoAchada) {
    return { aba: 'diario', anotacao: r.anotacaoId ?? 'descricao', daBusca: 1 };
  }

  private gravarNoEndereco(): void {
    void this.router.navigate([], {
      relativeTo: this.rota, replaceUrl: true,
      queryParams: { texto: this.texto().trim() || null, tipo: this.tipo() },
    });
  }
}
