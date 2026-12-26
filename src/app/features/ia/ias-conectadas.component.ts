import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ConexaoIa, EstadoIa } from '@core/models/ia.model';
import { IaApiService } from '@core/services/api/ia-api.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FaixaComponent } from '@shared/components/tema/faixa.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { ConectarIaComponent, JogoDoMestre } from './conectar-ia.component';

/** As IAs que a pessoa conectou, de todos os jogos dela. */
@Component({
  selector: 'app-ias-conectadas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, DatePipe, ButtonModule, ConfirmDialogModule, SkeletonModule, TableModule, TagModule,
    BarraAcoesComponent, EmptyStateComponent, FaixaComponent, ConectarIaComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <app-faixa>
      <h1 titulo>IAs conectadas</h1>
      @if (podeConectar() && conexoes().length && !tela.celular()) {
        <p-button acoes label="Conectar IA" icon="pi pi-plus" (onClick)="conectando.set(true)" />
      }
    </app-faixa>

    <div class="p-3 md:p-4">
      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true" aria-label="Carregando as IAs conectadas">
          @for (i of [1, 2, 3]; track i) { <p-skeleton height="4rem" /> }
        </div>
      } @else if (erro()) {
        <div role="alert">
          <app-empty-state icon="pi pi-exclamation-circle" message="Não foi possível carregar as IAs conectadas"
            description="Confira a conexão e tente de novo." actionLabel="Tentar novamente" (action)="carregar()" />
        </div>
      } @else if (!estado()?.ligada) {
        <app-empty-state icon="pi pi-power-off" message="As conexões de IA estão desligadas"
          description="Nenhuma IA acessa os jogos enquanto isso."
          [actionLabel]="ehAdmin() ? 'Abrir na administração' : ''" (action)="abrirAdministracao()" />
      } @else {
        @if (conexoes().length === 0) {
          <app-empty-state icon="pi pi-sparkles" message="Nenhuma IA conectada"
            [description]="jogos().length
              ? 'Conecte a sua para ela ler as regras do jogo e propor mudanças.'
              : 'Só o Mestre de um jogo conecta uma IA a ele.'"
            [actionLabel]="podeConectar() && !tela.celular() ? 'Conectar IA' : ''" (action)="conectando.set(true)" />
        } @else if (tela.celular()) {
          <ul class="list-none p-0 m-0">
            @for (ia of conexoes(); track ia.id) {
              <li class="flex flex-column gap-2 py-3 border-bottom-1 surface-border">
                <div class="flex align-items-center gap-2">
                  <h2 class="flex-1 min-w-0 text-xl font-semibold m-0" style="overflow-wrap: anywhere">{{ ia.nome }}</h2>
                  @if (vencida(ia)) { <p-tag value="Vencida" severity="warn" /> }
                </div>
                <span style="overflow-wrap: anywhere">{{ ia.jogoNome }} · {{ nivel(ia) }}</span>
                <span class="text-sm text-color-secondary">
                  {{ ia.ultimoUso ? 'Último uso em ' + (ia.ultimoUso | date: formatoUso) : 'Ainda não usou' }}<br />
                  {{ vencida(ia) ? 'Venceu' : 'Vale até' }} {{ vencida(ia) ? 'em ' : '' }}{{ ia.expiraEm | date: 'dd/MM/yyyy' }}
                  @if (ia.final4) { · chave com final {{ ia.final4 }} }
                </span>
                <p-button label="Desconectar" severity="secondary" [outlined]="true" [fluid]="true" [style]="{ minHeight: '44px' }"
                  [ariaLabel]="'Desconectar ' + ia.nome" [loading]="saindo().has(ia.id)" (onClick)="confirmar(ia)" />
              </li>
            }
          </ul>
        } @else {
          <p-table [value]="conexoes()" dataKey="id">
            <ng-template #header>
              <tr>
                <th scope="col">IA</th>
                <th scope="col">Jogo</th>
                <th scope="col" class="white-space-nowrap">O que pode</th>
                <th scope="col">Último uso</th>
                <th scope="col">Vale até</th>
                <th scope="col" aria-label="Desconectar"></th>
              </tr>
            </ng-template>
            <ng-template #body let-ia>
              <tr>
                <td style="overflow-wrap: anywhere">
                  <span class="block text-xl font-semibold">{{ ia.nome }}</span>
                  @if (ia.final4) { <span class="text-sm text-color-secondary white-space-nowrap">Chave com final {{ ia.final4 }}</span> }
                </td>
                <td style="overflow-wrap: anywhere">{{ ia.jogoNome }}</td>
                <td class="white-space-nowrap">{{ nivel(ia) }}</td>
                <td class="white-space-nowrap">{{ ia.ultimoUso ? (ia.ultimoUso | date: formatoUso) : 'Ainda não usou' }}</td>
                <td>
                  <span class="flex align-items-center gap-2">
                    {{ ia.expiraEm | date: 'dd/MM/yyyy' }}
                    @if (vencida(ia)) { <p-tag value="Vencida" severity="warn" /> }
                  </span>
                </td>
                <td class="text-right">
                  <p-button label="Desconectar" severity="secondary" [outlined]="true" [ariaLabel]="'Desconectar ' + ia.nome"
                    [loading]="saindo().has(ia.id)" (onClick)="confirmar(ia)" />
                </td>
              </tr>
            </ng-template>
          </p-table>
        }

        <section class="mt-4" aria-labelledby="como-funciona">
          <h2 id="como-funciona" class="text-2xl font-semibold mt-0 mb-3">Como funciona</h2>
          <div class="grid">
            @for (regra of regras; track regra.titulo) {
              <div class="col-12 md:col-4">
                <h3 class="text-xl font-semibold mt-0 mb-2">{{ regra.titulo }}</h3>
                <p class="m-0 text-color-secondary line-height-3">{{ regra.texto }}</p>
              </div>
            }
          </div>
        </section>
      }
    </div>

    @if (podeConectar() && tela.celular()) { <app-barra-acoes [principal]="acaoConectar" /> }
    <!-- Fechar destrói o componente, e a chave vai junto -->
    @if (conectando()) {
      <app-conectar-ia [jogos]="jogos()" [jogoAtual]="jogoAtual()" [endereco]="estado()!.enderecoMcp"
        (criada)="entrou($event)" (fechou)="conectando.set(false)" />
    }
    <p-confirmDialog />
  `,
  styles: `:host { display: block; }`,
})
export class IasConectadasComponent {
  private readonly api = inject(IaApiService);
  private readonly auth = inject(AuthService);
  private readonly contexto = inject(ContextService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);
  protected readonly jogoAtual = inject(CurrentGameService).currentGameId;

  protected readonly formatoUso = "dd/MM/yyyy 'às' HH:mm";
  protected readonly regras = [
    { titulo: 'Você decide', texto: 'A IA nunca muda o jogo sozinha. Ela propõe, e só você aplica, aqui no site.' },
    { titulo: 'Uma conexão, um jogo', texto: 'A IA só vê o jogo escolhido. Se você deixar de ser Mestre dele, a conexão é cancelada de vez.' },
    { titulo: 'Desconectar vale na hora', texto: 'Se você parar de usar a IA ou alguém descobrir a chave dela, desconecte. Para voltar, conecte de novo.' },
  ];

  protected readonly carregando = signal(true);
  protected readonly erro = signal(false);
  protected readonly estado = signal<EstadoIa | null>(null);
  protected readonly conexoes = signal<ConexaoIa[]>([]);
  protected readonly conectando = signal(false);
  /** Conexões com o Desconectar a caminho */
  protected readonly saindo = signal<ReadonlySet<number>>(new Set<number>());

  protected readonly jogos = computed<JogoDoMestre[]>(() => this.contexto.contextOptions()
    .filter((o) => o.type === 'MESTRE' && o.jogoId !== undefined)
    .map((o) => ({ id: o.jogoId!, nome: o.label })));
  protected readonly ehAdmin = computed(() => this.auth.currentUser()?.tipoUsuario === 'ADMIN');
  protected readonly podeConectar = computed(() =>
    !this.carregando() && !this.erro() && !!this.estado()?.ligada && this.jogos().length > 0);

  protected readonly acaoConectar: AcaoBarra = {
    id: 'conectar-ia', rotulo: 'Conectar IA', icone: 'pi pi-plus', executar: () => this.conectando.set(true),
  };

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.erro.set(false);
    this.carregando.set(true);
    forkJoin([this.api.verEstado(), this.api.listar()]).pipe(
      finalize(() => this.carregando.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ([estado, conexoes]) => {
        this.estado.set(estado);
        this.conexoes.set(conexoes);
      },
      error: () => this.erro.set(true),
    });
  }

  protected nivel(ia: ConexaoIa): string {
    return ia.nivel === 'PROPOR' ? 'Lê e propõe' : 'Só lê';
  }

  protected vencida(ia: ConexaoIa): boolean {
    return new Date(ia.expiraEm).getTime() <= Date.now();
  }

  protected entrou(ia: ConexaoIa): void {
    this.conexoes.update((lista) => [ia, ...lista]);
  }

  protected abrirAdministracao(): void {
    this.router.navigate(['/admin/ia']);
  }

  protected confirmar(ia: ConexaoIa): void {
    this.confirmacao.confirm({
      header: 'Desconectar IA',
      message: `Desconectar "${ia.nome}" de "${ia.jogoNome}"? Ela perde o acesso na hora. Para voltar, será preciso conectar de novo.`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: 'Desconectar', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.desconectar(ia.id),
    });
  }

  private desconectar(id: number): void {
    if (this.saindo().has(id)) return;
    this.saindo.update((ids) => new Set(ids).add(id));
    this.api.desconectar(id).pipe(
      finalize(() => this.saindo.update((ids) => new Set([...ids].filter((i) => i !== id)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      // Só sai da lista com a confirmação do servidor: antes disso a IA ainda tem acesso
      next: () => this.conexoes.update((lista) => lista.filter((ia) => ia.id !== id)),
      error: () => undefined, // o aviso já saiu pelo interceptor
    });
  }
}
