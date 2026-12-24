import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { VantagemConfig, VantagemPreRequisito } from '@core/models/vantagem-config.model';
import { FichaVantagemResponse, VantagemDisponivel } from '@core/models/ficha.model';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BarraSaldoComponent } from '@shared/components/barra-saldo/barra-saldo.component';
import { semAcento } from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';

type Aba = 'comprar' | 'aindaNao' | 'minhas';

/** Uma vantagem do jogo com a situação dela nesta ficha */
interface Item {
  id: number;
  nome: string;
  categoria: string;
  config: VantagemConfig;
  situacao: VantagemDisponivel | null;
  /** Preenchida quando a ficha já tem a vantagem */
  minha: (FichaVantagemResponse & { origem?: string | null }) | null;
}

const POR_VEZ = 30;
const TODAS = 'Todas as categorias';

const pontos = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;

const ORIGENS: Record<string, string> = {
  JOGADOR: 'comprada',
  MESTRE: 'do Mestre',
  SISTEMA: 'da classe ou raça',
};

/**
 * Passo de vantagens. Usado no wizard e em diálogo na ficha: não depende de nenhum dos dois.
 *
 * O custo e o motivo de não poder comprar vêm prontos do servidor
 * (`GET /fichas/{id}/vantagens/disponiveis`); a tela não avalia fórmula nem pré-requisito.
 * O erro de compra é mostrado pelo interceptor HTTP: aqui não há segundo toast.
 */
@Component({
  selector: 'app-step-vantagens',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SelectButtonModule,
    SkeletonModule,
    TagModule,
    AjudaComponent,
    BarraSaldoComponent,
  ],
  providers: [ConfirmationService],
  styles: `
    :host {
      display: block;
    }

    :host ::ng-deep .p-button,
    :host ::ng-deep .p-togglebutton,
    :host ::ng-deep .p-select,
    :host ::ng-deep input.p-inputtext {
      min-height: 44px;
    }

    :host ::ng-deep input.p-inputtext {
      font-size: 16px;
    }

    .item {
      border: 1px solid var(--p-content-border-color);
      border-radius: var(--p-content-border-radius);
      background: var(--p-content-background);
    }

    .resumo {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .quebra {
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <div class="flex flex-column gap-3">
      <div class="flex align-items-center gap-1">
        <h3 class="text-xl font-bold m-0">Vantagens</h3>
        <app-ajuda chave="criacao.vantagens" />
      </div>

      @if (carregando()) {
        @for (i of [1, 2, 3]; track i) {
          <p-skeleton height="8rem" />
        }
      } @else if (falhou()) {
        <p-message severity="error">Não foi possível carregar as vantagens.</p-message>
        <p-button label="Tentar novamente" icon="pi pi-refresh" [fluid]="true" (onClick)="carregar()" />
      } @else if (itens().length === 0) {
        <p-message severity="info">Este jogo ainda não tem vantagens. Pode avançar.</p-message>
        @if (isMestre()) {
          <a pButton routerLink="/mestre/config/vantagens" class="justify-content-center">Criar vantagens</a>
        }
      } @else {
        @if (semLimite()) {
          <p class="m-0 font-semibold" role="status">NPC não tem limite de pontos. Gastos: {{ pontosGastosNoTotal() }}.</p>
        } @else {
          <app-barra-saldo rotulo="Pontos de vantagem" [restantes]="saldo()" [total]="totalDePontos()" />
        }

        @if (desatualizado()) {
          <p-message severity="warn">Não foi possível atualizar a lista de vantagens.</p-message>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [fluid]="true" (onClick)="carregar()" />
        }

        <p-selectbutton
          [options]="abas()"
          optionValue="valor"
          optionLabel="rotulo"
          [ngModel]="aba()"
          (ngModelChange)="trocarAba($event)"
          [allowEmpty]="false"
          [fluid]="true"
          ariaLabelledBy="vantagens-abas"
        >
          <ng-template #item let-opcao>
            <span class="flex flex-column align-items-center line-height-2">
              <span class="text-sm">{{ opcao.rotulo }}</span>
              <span class="font-bold">{{ opcao.total }}</span>
            </span>
          </ng-template>
        </p-selectbutton>
        <span id="vantagens-abas" class="hidden">Quais vantagens mostrar</span>

        <div class="grid">
          <div class="col-12 md:col-8">
            <input
              pInputText
              type="search"
              role="textbox"
              class="w-full"
              placeholder="Buscar vantagem"
              aria-label="Buscar vantagem"
              [value]="busca()"
              (input)="buscar($any($event.target).value)"
            />
          </div>
          @if (categorias().length > 2) {
            <div class="col-12 md:col-4">
              <p-select
                [options]="categorias()"
                [ngModel]="categoria()"
                (ngModelChange)="filtrar($event)"
                [fluid]="true"
                appendTo="body"
                ariaLabel="Categoria"
              />
            </div>
          }
        </div>

        @if (aba() === 'comprar' && semPontos()) {
          <p-message severity="info">
            Você não tem pontos de vantagem agora. Eles chegam ao subir de nível.
          </p-message>
        }

        @if (aba() === 'minhas' && gastos() > 0) {
          <div class="flex align-items-center gap-1 text-color-secondary">
            <span>Pontos gastos: {{ gastos() }}</span>
            <app-ajuda chave="vantagens.saldo" />
          </div>
        }

        @if (grupos().length === 0) {
          @if (!(aba() === 'comprar' && semPontos() && !filtrando())) {
            <p class="text-color-secondary text-center m-0 py-4">{{ textoVazio() }}</p>
          }
        }

        @for (grupo of grupos(); track grupo.titulo) {
          <section>
            <h4 class="text-sm font-semibold text-color-secondary uppercase m-0 mb-2">{{ grupo.titulo }}</h4>
            <div class="grid">
              @for (item of grupo.itens; track item.id) {
                <div class="col-12 md:col-6 xl:col-4">
                  <ng-container *ngTemplateOutlet="cartao; context: { $implicit: item }" />
                </div>
              }
            </div>
          </section>
        }

        @if (restantesNaLista() > 0) {
          <p-button
            [label]="'Mostrar mais (' + restantesNaLista() + ')'"
            severity="secondary"
            [outlined]="true"
            [fluid]="true"
            (onClick)="mostrarMais()"
          />
        }

        @if (aba() === 'aindaNao' && deOutroPerfil().length > 0) {
          <p-button
            [label]="(verOutras() ? 'Esconder' : 'Ver') + ' as de outras raças e classes (' + deOutroPerfil().length + ')'"
            [text]="true"
            [fluid]="true"
            (onClick)="verOutras.set(!verOutras())"
          />
          @if (verOutras()) {
            <div class="grid">
              @for (item of deOutroPerfil(); track item.id) {
                <div class="col-12 md:col-6 xl:col-4">
                  <ng-container *ngTemplateOutlet="cartao; context: { $implicit: item }" />
                </div>
              }
            </div>
          }
        }
      }
    </div>

    <ng-template #cartao let-item>
      <article class="item p-3 h-full flex flex-column gap-2 quebra">
        <div class="flex align-items-start justify-content-between gap-2">
          <span class="font-semibold">{{ item.nome }}</span>
          @if (!item.minha) {
            <span class="font-bold white-space-nowrap">{{ rotuloCusto(item) }}</span>
          }
        </div>

        @if (exclusividade(item); as etiqueta) {
          <div><p-tag [value]="etiqueta" severity="info" /></div>
        }

        @if (item.minha; as minha) {
          <span class="text-sm text-color-secondary">
            Nível {{ minha.nivelAtual }} de {{ minha.nivelMaximo }} · {{ pontosGastos(minha.custoPago) }}
            @if (origem(item); as de) {
              · {{ de }}
            }
          </span>
        }

        @if (item.config.descricaoEfeito || item.config.descricao) {
          <p class="resumo text-sm text-color-secondary m-0">
            {{ item.config.descricaoEfeito || item.config.descricao }}
          </p>
        }

        @if (item.situacao?.irregular) {
          <p-message severity="warn">
            Saiu do perfil do personagem e impede a conclusão. Peça ao Mestre para removê-la, ou volte à raça
            ou classe anterior.
          </p-message>
        }

        @if (motivos(item); as lista) {
          <ul class="list-none m-0 p-0 text-sm flex flex-column gap-1">
            @for (motivo of lista; track motivo) {
              <li class="flex gap-2">
                <i class="pi pi-lock mt-1 text-color-secondary" aria-hidden="true"></i>
                <span>{{ motivo }}</span>
              </li>
            }
          </ul>
        }

        <div class="flex gap-2 mt-auto pt-1">
          <p-button
            label="Detalhes"
            severity="secondary"
            [outlined]="true"
            class="flex-1"
            [fluid]="true"
            [ariaLabel]="'Detalhes de ' + item.nome"
            (onClick)="abrirDetalhes(item)"
          />
          @if (podeAgir(item)) {
            <p-button
              class="flex-1"
              [fluid]="true"
              [label]="item.minha ? 'Subir (' + rotuloCusto(item) + ')' : 'Comprar'"
              [ariaLabel]="item.minha ? 'Subir ' + item.nome + ' de nível' : 'Comprar ' + item.nome"
              [icon]="item.minha ? 'pi pi-arrow-up' : 'pi pi-plus'"
              [loading]="emAndamento() === item.id"
              [disabled]="emAndamento() !== null"
              (onClick)="pedirConfirmacao(item)"
            />
          }
        </div>
      </article>
    </ng-template>

    <p-dialog
      [header]="detalhe()?.nome ?? ''"
      [visible]="detalhe() !== null"
      (visibleChange)="fecharDetalhes()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem' }"
      appendTo="body"
    >
      @if (detalhe(); as item) {
        <div class="flex flex-column gap-3 quebra">
          <div class="flex align-items-center flex-wrap gap-2">
            @if (item.situacao?.custoProximoNivel !== null && item.situacao) {
              <span class="font-bold text-lg">{{ rotuloCusto(item) }}</span>
              <app-ajuda chave="vantagens.custo" />
            }
            <span class="text-color-secondary">
              @if (item.minha) {
                Nível {{ item.minha.nivelAtual }} de {{ item.config.nivelMaximo }}
              } @else {
                Vai até o nível {{ item.config.nivelMaximo }}
              }
            </span>
          </div>
          @if (exclusividade(item); as etiqueta) {
            <div><p-tag [value]="etiqueta" severity="info" /></div>
          }
          @if (item.config.descricao) {
            <p class="m-0 line-height-3">{{ item.config.descricao }}</p>
          }
          @if (item.config.descricaoEfeito) {
            <div>
              <h4 class="text-sm font-semibold m-0 mb-1">O que dá</h4>
              <p class="m-0 line-height-3">{{ item.config.descricaoEfeito }}</p>
            </div>
          }
          @if (requisitos(item); as lista) {
            <div>
              <h4 class="text-sm font-semibold m-0 mb-1">Pré-requisitos</h4>
              <ul class="m-0 pl-3">
                @for (requisito of lista; track requisito) {
                  <li>{{ requisito }}</li>
                }
              </ul>
            </div>
          }
          @if (motivos(item); as lista) {
            <div>
              <h4 class="text-sm font-semibold m-0 mb-1">O que falta</h4>
              <ul class="list-none m-0 p-0">
                @for (motivo of lista; track motivo) {
                  <li><i class="pi pi-times mr-2" aria-hidden="true"></i>{{ motivo }}</li>
                }
              </ul>
            </div>
          } @else if (requisitos(item)) {
            <span><i class="pi pi-check mr-2" aria-hidden="true"></i>Você atende o que é pedido.</span>
          }
        </div>
      }
      <ng-template #footer>
        <p-button label="Fechar" severity="secondary" [text]="true" (onClick)="fecharDetalhes()" />
        @if (detalhe(); as item) {
          @if (podeAgir(item)) {
            <p-button
              [label]="item.minha ? 'Subir de nível' : 'Comprar'"
              [disabled]="emAndamento() !== null"
              (onClick)="pedirConfirmacao(item)"
            />
          }
        }
      </ng-template>
    </p-dialog>

    <p-confirmdialog key="vantagens" [style]="{ width: 'min(28rem, 92vw)' }" />
  `,
})
export class StepVantagensComponent implements OnInit {
  private configApi = inject(ConfigApiService);
  private fichasApi = inject(FichasApiService);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private destroyRef = inject(DestroyRef);

  fichaId = input.required<number>();
  jogoId = input.required<number>();
  pontosDisponiveis = input.required<number>();

  pontosAtualizados = output<number>();
  /** O assistente só avança depois que a compra em andamento termina */
  comprando = output<boolean>();

  private readonly configs = signal<VantagemConfig[]>([]);
  private readonly compradas = signal<FichaVantagemResponse[]>([]);
  private readonly disponiveis = signal<VantagemDisponivel[]>([]);

  protected readonly carregando = signal(true);
  protected readonly falhou = signal(false);
  protected readonly emAndamento = signal<number | null>(null);
  protected readonly aba = signal<Aba>('comprar');
  protected readonly busca = signal('');
  protected readonly categoria = signal(TODAS);
  protected readonly verOutras = signal(false);
  protected readonly detalhe = signal<Item | null>(null);
  private readonly limite = signal(POR_VEZ);

  /** Saldo do servidor: começa no do pai e é atualizado depois de cada compra */
  private readonly saldoConfirmado = linkedSignal(() => this.pontosDisponiveis());
  /** Custo da compra em andamento, descontado já no toque */
  private readonly pendente = signal(0);
  private readonly npc = signal(false);
  /** A recarga depois da compra falhou: os custos na tela podem ser os antigos */
  protected readonly desatualizado = signal(false);

  protected readonly saldo = computed(() => this.saldoConfirmado() - this.pendente());

  protected readonly gastos = computed(() =>
    this.compradas().reduce((soma, v) => soma + (v.custoPago ?? 0), 0),
  );

  protected readonly totalDePontos = computed(() => this.saldoConfirmado() + this.gastos());

  /** NPC: o saldo só informa, o servidor deixa comprar além dele */
  protected readonly semLimite = computed(() => this.npc());

  protected readonly pontosGastosNoTotal = computed(() => pontos(this.gastos()));

  protected readonly isMestre = computed(() => this.authService.isMestre());

  /** As vantagens do jogo; Insólitus só quando o Mestre já deu */
  protected readonly itens = computed<Item[]>(() => {
    const situacoes = new Map(this.disponiveis().map((d) => [d.vantagemConfigId, d]));
    const minhas = new Map(this.compradas().map((v) => [v.vantagemConfigId, v]));
    return this.configs()
      .filter((c) => c.tipoVantagem !== 'INSOLITUS' || minhas.has(c.id))
      .map((c) => ({
        id: c.id,
        nome: c.nome,
        categoria: c.categoriaNome ?? 'Sem categoria',
        config: c,
        situacao: situacoes.get(c.id) ?? null,
        minha: minhas.get(c.id) ?? null,
      }))
      .filter((i) => i.situacao !== null || i.minha !== null);
  });

  private readonly porAba = computed<Record<Aba, Item[]>>(() => {
    const novas = this.itens().filter((i) => !i.minha && !i.situacao?.foraDoPerfil);
    return {
      comprar: novas.filter((i) => i.situacao?.podeComprar),
      aindaNao: novas.filter((i) => !i.situacao?.podeComprar),
      minhas: this.itens().filter((i) => i.minha),
    };
  });

  protected readonly abas = computed(() => {
    const porAba = this.porAba();
    return [
      { valor: 'comprar' as Aba, rotulo: 'Posso comprar', total: porAba.comprar.length },
      { valor: 'aindaNao' as Aba, rotulo: 'Ainda não', total: porAba.aindaNao.length },
      { valor: 'minhas' as Aba, rotulo: 'Minhas', total: porAba.minhas.length },
    ];
  });

  protected readonly categorias = computed(() => [TODAS, ...new Set(this.itens().map((i) => i.categoria))]);

  protected readonly filtrando = computed(() => this.busca().trim() !== '' || this.categoria() !== TODAS);

  protected readonly deOutroPerfil = computed(() =>
    this.filtrados(this.itens().filter((i) => !i.minha && i.situacao?.foraDoPerfil)),
  );

  private readonly daAba = computed(() => this.filtrados(this.porAba()[this.aba()]));

  protected readonly restantesNaLista = computed(() => Math.max(0, this.daAba().length - this.limite()));

  /** Exclusivas do personagem primeiro; o resto por categoria */
  protected readonly grupos = computed(() => {
    const destacar = (i: Item) => !i.minha && this.exclusividade(i) !== null;
    const ordenados = [...this.daAba()].sort((a, b) => Number(destacar(b)) - Number(destacar(a)));
    const grupos = new Map<string, Item[]>();
    for (const item of ordenados.slice(0, this.limite())) {
      const titulo = destacar(item) ? 'Exclusivas do seu personagem' : item.categoria;
      grupos.set(titulo, [...(grupos.get(titulo) ?? []), item]);
    }
    return [...grupos].map(([titulo, itens]) => ({ titulo, itens }));
  });

  protected readonly semPontos = computed(() => this.saldo() <= 0 && !this.semLimite());

  protected readonly textoVazio = computed(() => {
    if (this.filtrando()) return 'Nenhuma vantagem encontrada com essa busca.';
    if (this.aba() === 'minhas') return 'Você ainda não tem vantagens.';
    if (this.aba() === 'aindaNao') return 'Não há vantagens bloqueadas para este personagem.';
    if (this.semLimite()) return "Nada para comprar agora. Veja em 'Ainda não' o que falta.";
    return `Nada para comprar com ${pontos(Math.max(0, this.saldo()))}. Veja em 'Ainda não' o que falta.`;
  });

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.falhou.set(false);
    this.desatualizado.set(false);

    forkJoin({
      configs: this.configApi.listVantagens(this.jogoId()),
      compradas: this.fichasApi.listVantagens(this.fichaId()),
      disponiveis: this.fichasApi.listarVantagensDisponiveis(this.fichaId()),
      ficha: this.fichasApi.getFicha(this.fichaId()),
      // Sem o resumo vale o saldo que o pai passou
      resumo: this.fichasApi.getFichaResumo(this.fichaId()).pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ configs, compradas, disponiveis, ficha, resumo }) => {
          this.npc.set(ficha.isNpc);
          if (resumo) this.saldoConfirmado.set(resumo.pontosVantagemDisponiveis);
          this.configs.set(configs);
          this.compradas.set(compradas);
          this.disponiveis.set(disponiveis);
          this.carregando.set(false);
        },
        error: () => {
          this.carregando.set(false);
          this.falhou.set(true);
        },
      });
  }

  protected trocarAba(aba: Aba): void {
    this.aba.set(aba);
    this.limite.set(POR_VEZ);
  }

  protected buscar(termo: string): void {
    this.busca.set(termo);
    this.limite.set(POR_VEZ);
  }

  protected filtrar(categoria: string): void {
    this.categoria.set(categoria);
    this.limite.set(POR_VEZ);
  }

  protected mostrarMais(): void {
    this.limite.update((n) => n + POR_VEZ);
  }

  protected abrirDetalhes(item: Item): void {
    this.detalhe.set(item);
  }

  protected fecharDetalhes(): void {
    this.detalhe.set(null);
  }

  protected rotuloCusto(item: Item): string {
    const custo = item.situacao?.custoProximoNivel;
    if (custo === null || custo === undefined) return 'Sem custo definido';
    if (custo === 0) return 'Grátis';
    return `${custo} ${custo === 1 ? 'pt' : 'pts'}`;
  }

  protected pontosGastos(custo: number): string {
    return custo ? `${pontos(custo)} ${custo === 1 ? 'gasto' : 'gastos'}` : 'sem custo';
  }

  protected origem(item: Item): string | null {
    if (item.config.tipoVantagem === 'INSOLITUS') return 'Dado pelo Mestre';
    return ORIGENS[item.minha?.origem ?? ''] ?? null;
  }

  protected exclusividade(item: Item): string | null {
    const de = item.situacao?.exclusivaDe;
    if (!de || item.situacao?.foraDoPerfil) return null;
    const partes = [de.racas, de.classes].filter((nomes) => nomes.length).map((nomes) => nomes.join(' ou '));
    return partes.length ? `Exclusiva: ${partes.join(' + ')}` : null;
  }

  /** Nulo quando não há o que mostrar. "Já está no nível máximo" também é um motivo. */
  protected motivos(item: Item): string[] | null {
    return item.situacao?.motivos.length ? item.situacao.motivos : null;
  }

  protected podeAgir(item: Item): boolean {
    if (this.desatualizado() || item.config.tipoVantagem === 'INSOLITUS') return false;
    return item.situacao?.podeComprar === true;
  }

  /** Uma linha por tipo: do mesmo tipo vale qualquer um ("ou"), tipos diferentes valem juntos */
  protected requisitos(item: Item): string[] | null {
    const porTipo = new Map<string, VantagemPreRequisito[]>();
    for (const r of item.config.preRequisitos ?? []) {
      porTipo.set(r.tipo, [...(porTipo.get(r.tipo) ?? []), r]);
    }
    const linhas = [...porTipo.values()].map((grupo) => {
      const nomes = grupo.map((r) => this.nomeDoRequisito(r)).join(' ou ');
      if (grupo[0].tipo === 'RACA') return `Raça ${nomes}`;
      if (grupo[0].tipo === 'CLASSE') return `Classe ${nomes}`;
      return nomes;
    });
    return linhas.length ? linhas : null;
  }

  private nomeDoRequisito(r: VantagemPreRequisito): string {
    switch (r.tipo) {
      case 'VANTAGEM':
        return `${r.requisitoNome} nível ${r.nivelMinimo ?? 1}`;
      case 'RACA':
        return `${r.racaNome}`;
      case 'CLASSE':
        return `${r.classeNome}`;
      case 'ATRIBUTO':
        return `${r.atributoNome} ${r.valorMinimo}`;
      case 'APTIDAO':
        return `${r.aptidaoNome} ${r.valorMinimo}`;
      case 'NIVEL':
        return `Nível ${r.valorMinimo} do personagem`;
    }
  }

  protected pedirConfirmacao(item: Item): void {
    const custo = item.situacao?.custoProximoNivel ?? 0;
    const depois = this.saldo() - custo;
    const preco = custo === 0 ? 'sem gastar pontos' : `por ${pontos(custo)}`;
    const acao = item.minha
      ? `Subir ${item.nome} para o nível ${item.minha.nivelAtual + 1} ${preco}?`
      : `Comprar ${item.nome} ${preco}?`;
    const sobra = depois < 0 ? 'NPC não tem limite de pontos.' : `${depois === 1 ? 'Resta' : 'Restam'} ${depois} depois.`;

    this.fecharDetalhes();
    this.confirmationService.confirm({
      key: 'vantagens',
      header: item.minha ? 'Subir de nível' : 'Comprar vantagem',
      message: `${acao} ${sobra} Só o Mestre pode desfazer.`,
      acceptLabel: item.minha ? 'Subir' : 'Comprar',
      rejectLabel: 'Agora não',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.comprar(item),
    });
  }

  private comprar(item: Item): void {
    if (this.emAndamento() !== null) return;
    const custo = item.situacao?.custoProximoNivel ?? 0;
    this.emAndamento.set(item.id);
    this.pendente.set(custo);
    this.comprando.emit(true);

    const pedido = item.minha
      ? this.fichasApi.aumentarNivelVantagem(this.fichaId(), item.minha.id)
      : this.fichasApi.comprarVantagem(this.fichaId(), { vantagemConfigId: item.id });

    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toastService.success(
          item.minha ? `${item.nome} subiu de nível.` : `${item.nome} agora é sua.`,
          'Feito',
        );
        this.recarregar(this.saldoConfirmado() - custo);
      },
      error: () => {
        this.pendente.set(0);
        this.recarregar(null);
      },
    });
  }

  /** Depois de comprar (ou de uma recusa), o que dá para comprar muda: pergunta de novo */
  private recarregar(saldoEsperado: number | null): void {
    forkJoin({
      compradas: this.fichasApi.listVantagens(this.fichaId()).pipe(catchError(() => of(null))),
      disponiveis: this.fichasApi.listarVantagensDisponiveis(this.fichaId()).pipe(catchError(() => of(null))),
      resumo: this.fichasApi.getFichaResumo(this.fichaId()).pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ compradas, disponiveis, resumo }) => {
        if (compradas) this.compradas.set(compradas);
        if (disponiveis) this.disponiveis.set(disponiveis);
        this.desatualizado.set(!compradas || !disponiveis);
        // Na recusa não há saldo esperado: vale o que o servidor disser
        const saldo = resumo?.pontosVantagemDisponiveis ?? saldoEsperado;
        if (saldo !== null) {
          this.saldoConfirmado.set(saldo);
          this.pendente.set(0);
          this.pontosAtualizados.emit(saldo);
        }
        this.emAndamento.set(null);
        this.comprando.emit(false);
      });
  }

  private filtrados(itens: Item[]): Item[] {
    const termo = semAcento(this.busca().trim());
    const categoria = this.categoria();
    return itens.filter(
      (i) =>
        (categoria === TODAS || i.categoria === categoria) &&
        (!termo || semAcento(i.nome).includes(termo)),
    );
  }
}
