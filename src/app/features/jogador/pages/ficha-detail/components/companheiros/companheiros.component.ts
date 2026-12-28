import {
  ChangeDetectionStrategy, Component, Input, OnChanges, OnDestroy, SimpleChanges, computed, inject, signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { EMPTY, Subject, Subscription, catchError, debounceTime, filter, merge, of, switchMap } from 'rxjs';

import { ateQuando, FichaCondicao } from '@core/models/condicao.model';
import { Ficha, FichaEstadoCombate } from '@core/models/ficha.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ContextService } from '@core/services/context.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { PainelLeituraService } from '../../../../../mestre/pages/dashboard/painel-leitura.service';
import { PainelVidaComponent } from '../../../../../mestre/pages/dashboard/painel-vida.component';
import { pelosItens, soDoItem } from '@shared/utils/pelos-itens';

interface Leitura {
  estado: FichaEstadoCombate | null;
  falhou: boolean;
}

const SEM_LEITURA: Leitura = { estado: null, falhou: false };

/** Os companheiros em jogo de um personagem, com a vida de cada um. Sem nenhum, não desenha nada. */
@Component({
  selector: 'app-companheiros',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, ProgressBarModule, SkeletonModule, PainelVidaComponent],
  template: `
    @if (linhas().length) {
      <section aria-labelledby="sessao-companheiros" class="caixa flex flex-column gap-2">
        <h3 id="sessao-companheiros" class="titulo">Companheiros</h3>
        <ul class="list-none p-0 m-0">
          @for (l of linhas(); track l.ficha.id) {
            <li class="flex flex-wrap align-items-center column-gap-3 row-gap-2 py-2 border-top-1 surface-border">
              <div class="min-w-0" style="flex: 1 1 8rem">
                <a [routerLink]="[area(), 'fichas', l.ficha.id]" class="nome inline-flex align-items-center text-xl font-semibold text-color">{{ l.ficha.nome }}</a>
                <span class="block text-sm text-color-secondary" style="overflow-wrap: anywhere">{{ l.ficha.tipoCompanheiro }} · Nível {{ l.ficha.nivel }}</span>
              </div>
              @if (l.estado; as e) {
                <div class="flex flex-column gap-2" style="flex: 1 1 8rem">
                  <span class="font-semibold">Vida {{ e.vidaAtual }}/{{ e.vidaTotal }}</span>
                  <p-progressbar [value]="percentual(e)" [showValue]="false" [style]="barra"
                    [attr.aria-label]="'Vida de ' + l.ficha.nome + ': ' + e.vidaAtual + ' de ' + e.vidaTotal" />
                </div>
                @if (e.condicoes?.length) {
                  <ul class="flex flex-wrap column-gap-3 row-gap-2 list-none p-0 m-0">
                    @for (c of e.condicoes; track c.id) {
                      <li class="flex align-items-center gap-2">
                        <span class="quadrado" [style.background-color]="c.cor" aria-hidden="true"></span>
                        <span>{{ condicao(c) }}</span>
                      </li>
                    }
                  </ul>
                }
                @if (podeAgir && e.podeEditar !== false) {
                  <p-button class="ml-auto" label="Dano ou cura" severity="secondary" [outlined]="true"
                    [style]="{ minHeight: '44px' }" [ariaLabel]="'Dano ou cura de ' + l.ficha.nome"
                    (onClick)="painel.abrir({ id: l.ficha.id, nome: l.ficha.nome })" />
                }
              } @else if (l.falhou) {
                <span class="text-sm" role="alert">Não carregou</span>
                <p-button class="ml-auto" label="Tentar de novo" severity="secondary" [text]="true"
                  [style]="{ minHeight: '44px' }" [ariaLabel]="'Tentar de novo: ' + l.ficha.nome"
                  (onClick)="tentarDeNovo(l.ficha.id)" />
              } @else {
                <p-skeleton height="2.75rem" styleClass="w-full" />
              }
            </li>
          }
        </ul>
      </section>
      <app-painel-vida #painel [jogoId]="jogoId" (mudou)="reler($event)" />
    }
  `,
  styles: [`
    /* A mesma caixa e o mesmo título das outras partes da Sessão */
    .caixa {
      min-width: 0;
      padding: 0.75rem;
      background: var(--app-surface-card);
      border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius);
    }
    .titulo { margin: 0; font-size: 1.125rem; font-weight: 600; }
    .nome { min-height: 44px; min-width: 44px; overflow-wrap: anywhere; }
    .quadrado { width: 12px; height: 12px; flex: none; }
  `],
})
export class CompanheirosComponent implements OnChanges, OnDestroy {
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) donoId!: number;
  @Input({ required: true }) jogoId!: number;
  @Input() podeAgir = false;

  private readonly api = inject(FichasApiService);
  private readonly leitura = inject(PainelLeituraService);
  private readonly tempo = inject(TempoRealService);
  private readonly contexto = inject(ContextService);

  protected readonly barra = { height: '0.75rem', '--p-progressbar-value-background': 'var(--app-vida)' };

  private readonly fichas = signal<Ficha[]>([]);
  private readonly leituras = signal<ReadonlyMap<number, Leitura>>(new Map());
  protected readonly linhas = computed(() =>
    this.fichas().map((ficha) => ({ ficha, ...(this.leituras().get(ficha.id) ?? SEM_LEITURA) })));

  private lista?: Subscription;
  private readonly porFicha = new Map<number, Subscription>();
  private readonly pedidos = new Subject<number>();

  ngOnChanges(mudancas: SimpleChanges): void {
    if (!mudancas['donoId'] && !mudancas['jogoId']) return;
    this.desligar();
    this.fichas.set([]);
    this.leituras.set(new Map());
    const { jogoId, donoId } = this;
    this.lista = merge(of(null), this.tempo.fichasDoJogo(jogoId).pipe(debounceTime(300)))
      .pipe(
        // Falhou: o que está na tela fica; sem nada, o bloco não aparece
        switchMap(() => this.api.listCompanheiros(jogoId, donoId).pipe(catchError(() => EMPTY))),
      )
      .subscribe((lidos) => this.receber(lidos.filter((f) => f.status === 'ATIVA' && f.donoFichaId === donoId)));
  }

  ngOnDestroy(): void {
    this.desligar();
  }

  protected area(): '/mestre' | '/jogador' {
    return this.contexto.ehMestreAtivo() ? '/mestre' : '/jogador';
  }

  protected percentual(e: FichaEstadoCombate): number {
    return e.vidaTotal > 0 ? Math.max(0, Math.min(100, (e.vidaAtual / e.vidaTotal) * 100)) : 0;
  }

  protected condicao(c: FichaCondicao): string {
    const nome = c.acumulos > 1 ? `${c.nome} (×${c.acumulos})` : c.nome;
    const doItem = pelosItens(c.pelosItens);
    if (soDoItem(c.id)) return `${nome}. ${doItem}. Sai ao desequipar.`;
    return `${nome}, ${ateQuando(c.duracaoTipo, c.rodadasRestantes)}${doItem ? `. ${doItem}` : ''}`;
  }

  protected reler(id: number): void {
    this.pedidos.next(id);
  }

  protected tentarDeNovo(id: number): void {
    this.anotar(id, SEM_LEITURA);
    this.reler(id);
  }

  private receber(fichas: Ficha[]): void {
    const ids = new Set(fichas.map((f) => f.id));
    for (const [id, assinatura] of this.porFicha) {
      if (ids.has(id)) continue;
      assinatura.unsubscribe();
      this.porFicha.delete(id);
    }
    this.fichas.set(fichas);
    for (const id of ids) {
      if (!this.porFicha.has(id)) this.porFicha.set(id, this.acompanhar(id));
    }
  }

  private acompanhar(id: number): Subscription {
    return merge(of(null), this.tempo.ficha(id), this.pedidos.pipe(filter((pedido) => pedido === id)))
      .pipe(switchMap(() => this.leitura.getEstadoCombate(id).pipe(catchError(() => of(null)))))
      .subscribe((estado) => {
        const antes = this.leituras().get(id)?.estado ?? null;
        this.anotar(id, { estado: estado ?? antes, falhou: !estado && !antes });
      });
  }

  private anotar(id: number, leitura: Leitura): void {
    this.leituras.update((mapa) => new Map(mapa).set(id, leitura));
  }

  private desligar(): void {
    this.lista?.unsubscribe();
    this.porFicha.forEach((assinatura) => assinatura.unsubscribe());
    this.porFicha.clear();
  }
}
