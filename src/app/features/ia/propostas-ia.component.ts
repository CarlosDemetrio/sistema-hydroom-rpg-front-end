import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PaginatorModule } from 'primeng/paginator';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { PropostaIaResumo } from '@core/models/proposta-ia.model';
import { IaApiService } from '@core/services/api/ia-api.service';
import { PropostasIaApiService } from '@core/services/api/propostas-ia-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { FORMATO_DATA, SITUACOES } from './situacao-proposta';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ultimaPagina } from '@shared/paginacao/primeira-linha';

const POR_PAGINA = 20;

/** Histórico das propostas do jogo atual. O layout recria a tela quando o jogo muda. */
@Component({
  selector: 'app-propostas-ia',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, DatePipe, ButtonModule, MessageModule, PaginatorModule, SkeletonModule, TableModule, TagModule,
    EmptyStateComponent, FaixaComponent,
  ],
  template: `
    <app-faixa>
      <div titulo>
        <h1>Propostas da IA</h1>
        @if (jogo(); as j) { <p class="resumo" style="overflow-wrap: anywhere">{{ j.nome }}</p> }
      </div>
    </app-faixa>

    <div class="p-3 md:p-4">
      @if (erro()) {
        <p-message class="block mb-3" severity="error" icon="pi pi-times-circle">{{ erro() }}</p-message>
      }

      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true" aria-label="Carregando as propostas">
          @for (i of [1, 2, 3]; track i) { <p-skeleton height="4rem" /> }
        </div>
      } @else if (falhouCarga()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar as propostas"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else if (propostas().length === 0) {
        <app-empty-state icon="pi pi-sparkles" message="Nenhuma proposta ainda"
          description="O que uma IA conectada propuser para este jogo aparece aqui, para você conferir."
          [actionLabel]="ligada() ? 'Ver IAs conectadas' : ''" (action)="abrirConexoes()" />
      } @else if (tela.celular()) {
        <ul class="list-none p-0 m-0">
          @for (p of propostas(); track p.id) {
            <li class="flex flex-column gap-2 py-3 border-bottom-1 surface-border">
              <div class="flex align-items-center gap-2">
                <h2 class="flex-1 min-w-0 text-xl font-semibold m-0" style="overflow-wrap: anywhere">{{ p.origemNome }}</h2>
                <p-tag [value]="situacoes[p.status].nome" [severity]="situacoes[p.status].cor" />
              </div>
              @if (p.resumo) { <span style="overflow-wrap: anywhere">{{ p.resumo }}</span> }
              <span class="text-sm text-color-secondary">
                {{ p.dataCriacao | date: formatoData }}
                @if (p.aplicadaPor) { <br />Aplicada por {{ p.aplicadaPor }} }
              </span>
              <div class="flex gap-2">
                <p-button class="flex-1" [label]="p.status === 'PENDENTE' ? 'Conferir' : 'Abrir'" [outlined]="p.status !== 'PENDENTE'"
                  [severity]="p.status === 'PENDENTE' ? null : 'secondary'" [fluid]="true" [style]="{ minHeight: '44px' }"
                  [ariaLabel]="rotulo(p)" (onClick)="abrir(p.id)" />
                @if (p.podeDesfazer) {
                  <p-button class="flex-1" label="Desfazer" icon="pi pi-undo" severity="secondary" [outlined]="true" [fluid]="true"
                    [style]="{ minHeight: '44px' }" [loading]="desfazendo()" (onClick)="desfazer()" />
                }
              </div>
            </li>
          }
        </ul>
      } @else {
        <p-table [value]="propostas()" dataKey="id">
          <ng-template #header>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">IA</th>
              <th scope="col">Situação</th>
              <th scope="col" class="white-space-nowrap">Quem aplicou</th>
              <th scope="col" aria-label="Ações"></th>
            </tr>
          </ng-template>
          <ng-template #body let-p>
            <tr>
              <td class="white-space-nowrap">{{ p.dataCriacao | date: formatoData }}</td>
              <td style="overflow-wrap: anywhere">
                <span class="block text-xl font-semibold">{{ p.origemNome }}</span>
                @if (p.resumo) { <span class="text-sm text-color-secondary">{{ p.resumo }}</span> }
              </td>
              <td class="white-space-nowrap"><p-tag [value]="situacoes[$any(p).status].nome" [severity]="situacoes[$any(p).status].cor" /></td>
              <td style="overflow-wrap: anywhere">{{ p.aplicadaPor ?? 'Ninguém' }}</td>
              <td>
                <div class="flex justify-content-end gap-2">
                  @if (p.podeDesfazer) {
                    <p-button label="Desfazer" icon="pi pi-undo" severity="secondary" [outlined]="true"
                      [loading]="desfazendo()" (onClick)="desfazer()" />
                  }
                  <p-button [label]="p.status === 'PENDENTE' ? 'Conferir' : 'Abrir'" [outlined]="p.status !== 'PENDENTE'"
                    [severity]="p.status === 'PENDENTE' ? null : 'secondary'" [ariaLabel]="rotulo(p)" (onClick)="abrir(p.id)" />
                </div>
              </td>
            </tr>
          </ng-template>
        </p-table>
      }

      @if (total() > porPagina && !falhouCarga()) {
        <p-paginator [first]="pagina() * porPagina" [rows]="porPagina" [totalRecords]="total()"
          (onPageChange)="irPara($event.page ?? 0)" />
      }
    </div>
  `,
  styles: `:host { display: block; }`,
})
export class PropostasIaComponent {
  private readonly api = inject(PropostasIaApiService);
  private readonly router = inject(Router);
  private readonly jogos = inject(CurrentGameService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly ligada = inject(IaApiService).ligada;
  protected readonly tela = inject(TelaCelular);
  protected readonly jogo = this.jogos.currentGame;

  protected readonly situacoes: Record<string, (typeof SITUACOES)[keyof typeof SITUACOES]> = SITUACOES;
  protected readonly formatoData = FORMATO_DATA;
  protected readonly porPagina = POR_PAGINA;

  protected readonly carregando = signal(true);
  protected readonly falhouCarga = signal(false);
  protected readonly propostas = signal<PropostaIaResumo[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(0);
  protected readonly desfazendo = signal(false);
  protected readonly erro = signal('');

  constructor() {
    this.carregar();
  }

  protected rotulo(p: PropostaIaResumo): string {
    return `${p.status === 'PENDENTE' ? 'Conferir' : 'Abrir'} a proposta ${p.id}, de ${p.origemNome}`;
  }

  protected carregar(): void {
    const jogoId = this.jogos.currentGameId();
    if (jogoId === null) {
      this.carregando.set(false);
      return;
    }
    this.carregando.set(true);
    this.falhouCarga.set(false);
    this.api.listar(jogoId, this.pagina(), POR_PAGINA).pipe(
      finalize(() => this.carregando.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ content, totalElements }) => {
        this.total.set(totalElements);
        // A lista encolheu e a página pedida deixou de existir: pede a última que existe
        if (!content.length && this.pagina() > ultimaPagina(totalElements, POR_PAGINA)) {
          this.irPara(ultimaPagina(totalElements, POR_PAGINA));
          return;
        }
        this.propostas.set(content);
      },
      error: () => this.falhouCarga.set(true),
    });
  }

  protected irPara(pagina: number): void {
    this.pagina.set(pagina);
    this.carregar();
  }

  protected abrir(id: number): void {
    this.router.navigate(['/ia/propostas', id]);
  }

  protected abrirConexoes(): void {
    this.router.navigate(['/ia/conectadas']);
  }

  /** Cria a proposta inversa e a abre: quem desfaz também confere antes. */
  protected desfazer(): void {
    const jogoId = this.jogos.currentGameId();
    if (jogoId === null || this.desfazendo()) return;
    this.desfazendo.set(true);
    this.erro.set('');
    this.api.proporDesfazer(jogoId).pipe(
      finalize(() => this.desfazendo.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (p) => this.abrir(p.id),
      error: (e: HttpErrorResponse) => {
        this.erro.set((e.status >= 400 && e.status < 500 && e.error?.message)
          || 'O servidor não respondeu. Tente de novo em alguns segundos.');
        window.scrollTo?.({ top: 0 });
      },
    });
  }
}
