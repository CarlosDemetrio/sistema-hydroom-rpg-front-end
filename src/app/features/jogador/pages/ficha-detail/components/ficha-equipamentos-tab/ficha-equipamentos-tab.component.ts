import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ConfirmationService } from 'primeng/api';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { FichaEquipamentosStore, toViewModel } from '@features/jogador/stores/ficha-equipamentos.store';
import {
  AdicionarFichaItemRequest,
  AdicionarFichaItemCustomizadoRequest,
  AlterarDurabilidadeRequest,
  FichaItemViewModel,
  FichaItemDadiva, ItemEfeitoProprio,
} from '@core/models/ficha-item.model';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { AlvosAjuste } from '../ficha-ajustes/ficha-ajustes.component';
import { FichaItemEfeitoDialogComponent } from './ficha-item-efeito-dialog/ficha-item-efeito-dialog.component';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { sobreOPersonagem } from '@shared/requisitos/irregular';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';
import { avisoDaCarga } from '@shared/components/carga/carga';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import {
  FichaItemAcaoComponent,
  FichaItemCardComponent,
  FichaItemMotivosComponent,
} from './ficha-item-card/ficha-item-card.component';
import { FichaItemDetalheDrawerComponent } from './ficha-item-detalhe-drawer/ficha-item-detalhe-drawer.component';
import { FichaItemAdicionarDialogComponent, KitEscolhido } from './ficha-item-adicionar-dialog/ficha-item-adicionar-dialog.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ComprasPendentes } from './compras-pendentes.service';
import { CarteiraComponent } from '../carteira/carteira.component';
import { PassarItemDialogComponent } from './passar-item-dialog/passar-item-dialog.component';
import { RegistroItensComponent } from './registro-itens/registro-itens.component';

const SEM_ALVOS: AlvosAjuste = { atributos: [], aptidoes: [], bonus: [], essencia: false, ameaca: false };

/**
 * Aba Mochila (container): carga, itens equipados, itens na mochila, detalhe e adição.
 */
@Component({
  selector: 'app-ficha-equipamentos-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [FichaEquipamentosStore, ConfirmationService],
  imports: [
    VOLTAR_FECHA,
    CarteiraComponent,
    DecimalPipe,
    NgTemplateOutlet,
    FichaItemMotivosComponent,
    FichaItemEfeitoDialogComponent,
    ButtonDirective,
    ButtonIcon,
    ButtonLabel,
    ConfirmDialogModule,
    MessageModule,
    ProgressBarModule,
    SkeletonModule,
    TableModule,
    TagModule,
    EmptyStateComponent,
    AjudaComponent,
    AvisoCargaComponent,
    BarraAcoesComponent,
    FormsModule,
    SelectButtonModule,
    FichaItemCardComponent,
    FichaItemAcaoComponent,
    FichaItemDetalheDrawerComponent,
    FichaItemAdicionarDialogComponent,
    PassarItemDialogComponent,
    RegistroItensComponent,
  ],
  styles: `
    button[pButton] {
      min-height: 44px;
    }

    /* Folga da barra e das abas fixas do celular ao rolar até o aviso */
    .aviso-uso {
      scroll-margin-bottom: 10rem;
    }

    .raridade {
      display: inline-block;
      width: 12px;
      height: 12px;
      margin-right: 7px;
      border: 1px solid var(--p-content-border-color);
    }

    .nome {
      border: 0;
      padding: 0;
      min-height: 44px;
      background: none;
      font-family: inherit;
      text-align: left;
      cursor: pointer;
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <p-confirmdialog />

    <app-carteira [fichaId]="fichaId()" [podeEditar]="podeAdicionar()" [ehDono]="ehDono()" />

    @if (store.loading()) {
      <div class="flex flex-column gap-3" aria-busy="true" aria-label="Carregando a mochila">
        @for (_ of [1, 2, 3]; track $index) {
          <p-skeleton height="4rem" />
        }
      </div>
    } @else if (store.erro()) {
      <div role="alert">
        <app-empty-state
          icon="pi pi-exclamation-circle"
          [message]="store.erro()!"
          description="Confira a conexão e tente de novo."
          actionLabel="Tentar novamente"
          (action)="store.carregar(fichaId())"
        />
      </div>
    } @else {
      <section class="flex flex-column gap-2 mb-4" aria-label="Carga">
        <div class="flex flex-wrap align-items-end justify-content-between gap-3">
          @if (comPeso()) {
            <div class="flex flex-column">
              <span class="flex align-items-center gap-2 text-sm text-color-secondary">
                {{ limite() > 0 ? 'Carga' : 'Peso' }}
                <app-ajuda chave="mochila.carga" [valores]="valoresCarga()" />
              </span>
              <span class="text-5xl md:text-6xl font-bold">
                {{ store.pesoTotal() | number: '1.0-2' }}
                @if (limite() > 0) {
                  de {{ limite() | number: '1.0-2' }}
                }
                kg
              </span>
            </div>
          }
          @if (!tela.celular() && store.totalItens() > 0 && podePegar()) {
            <button pButton type="button" (click)="store.abrirDialogAdicionar()">
              <i pButtonIcon class="pi pi-plus" aria-hidden="true"></i>
              <span pButtonLabel>Adicionar item</span>
            </button>
          }
        </div>
        @if (limite() > 0) {
          <p-progressbar
            [value]="percentual()"
            [showValue]="false"
            [style]="{ height: '8px' }"
            [color]="store.sobrecarregado() ? 'var(--app-perda)' : 'var(--p-primary-color)'"
            [attr.aria-label]="'Carga: ' + store.pesoTotal() + ' de ' + limite() + ' kg'"
          />
          @if (!store.sobrecarregado() && percentual() >= 80) {
            <span class="text-sm text-color-secondary">Perto do limite</span>
          }
        }
        @if (soOMestre()) {
          <p class="m-0 text-sm text-color-secondary">Neste jogo, o Mestre entrega os itens.</p>
        }
        @if (penalizado()) {
          <app-aviso-carga [carga]="store.carga()" />
        } @else if (store.sobrecarregado()) {
          <p-message severity="warn" icon="pi pi-exclamation-triangle">
            {{ ehDono() ? 'Você está carregando mais que o limite.' : 'Carregando mais que o limite.' }}
          </p-message>
        }
      </section>

      @if (avisoSemLinha()) {
        <ng-container *ngTemplateOutlet="avisoUso" />
      }

      @if (store.totalItens() === 0) {
        <app-empty-state
          message="A mochila está vazia."
          description="Armas, armaduras e tudo o que o personagem carrega aparecem aqui."
          [actionLabel]="!tela.celular() && podePegar() ? 'Adicionar item' : ''"
          (action)="store.abrirDialogAdicionar()"
        />
      }

      @if (temBloqueado() || soPossoUsar()) {
        <p-selectbutton
          class="block mb-3" [options]="filtros()" optionLabel="rotulo" optionValue="so" [allowEmpty]="false"
          ariaLabelledBy="filtro-itens" [ngModel]="soPossoUsar()" (ngModelChange)="soPossoUsar.set($event)"
        />
        <span id="filtro-itens" class="hidden">Quais itens mostrar</span>
        @if (grupos().length === 0) {
          <p class="text-color-secondary text-center m-0 py-4" role="status">Nenhum item que dê para usar agora. Em Todos, cada um diz o que falta.</p>
        }
      }

      @for (grupo of grupos(); track grupo.titulo) {
        <section class="mb-4">
          <div class="flex align-items-center gap-2">
            <h2 class="m-0 text-2xl font-semibold">{{ grupo.titulo }} ({{ grupo.itens.length }})</h2>
            @if (grupo.ajuda) {
              <app-ajuda chave="mochila.equipado" />
            }
          </div>

          @if (tela.celular()) {
            <ul class="list-none p-0 m-0">
              @for (item of grupo.itens; track item.id) {
                <li>
                  <app-ficha-item-card
                    [item]="item"
                    [podeEditar]="podeEditar()"
                    [ocupado]="store.ocupados().includes(item.id)"
                    [rascunho]="rascunho()"
                    [encerrada]="encerrada()"
                    (desequipar)="onDesequipar($event)"
                    (equipar)="onEquipar($event)"
                    (usar)="onUsar($event)"
                    (verDetalhes)="store.abrirDetalhe($event)"
                  />
                  @if (store.uso()?.itemId === item.id) {
                    <ng-container *ngTemplateOutlet="avisoUso" />
                  }
                </li>
              }
            </ul>
          } @else {
            <p-table [value]="grupo.itens" dataKey="id">
              <ng-template #header>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col" style="width: 20%">Raridade</th>
                  @if (comPeso()) {
                    <th scope="col" style="width: 12%">Peso</th>
                  }
                  <th scope="col" style="width: 8%">Qtd.</th>
                  <th scope="col" style="width: 10rem" aria-label="Ação"></th>
                </tr>
              </ng-template>
              <ng-template #body let-item>
                <tr>
                  <td>
                    <span class="flex flex-wrap align-items-center gap-2">
                      <button
                        type="button"
                        class="nome text-color text-xl font-semibold"
                        [attr.aria-label]="'Ver detalhes de ' + item.nome"
                        (click)="store.abrirDetalhe(item)"
                      >
                        {{ item.nome }}
                      </button>
                      @if (item.estaQuebrado) {
                        <p-tag severity="danger" value="Quebrado" />
                      }
                      @if (item.quantidade <= 0) {
                        <p-tag severity="secondary" value="Acabou" />
                      }
                    </span>
                    <app-ficha-item-motivos
                      [item]="item" [rascunho]="rascunho()" [idMotivos]="'motivos-item-' + item.id" />
                    @if (item.isCustomizado) {
                      <span class="text-sm text-color-secondary">Customizado</span>
                    }
                  </td>
                  <td>
                    @if (item.raridadeNome) {
                      <span class="raridade" aria-hidden="true" [style.background-color]="item.raridadeCorEfetiva"></span
                      >{{ item.raridadeNome }}
                    }
                  </td>
                  @if (comPeso()) {
                    <td>{{ item.pesoEfetivo | number: '1.0-2' }} kg</td>
                  }
                  <td>{{ item.quantidade }}</td>
                  <td>
                    <app-ficha-item-acao
                      [item]="item"
                      [podeEditar]="podeEditar()"
                      [ocupado]="store.ocupados().includes(item.id)"
                      [rascunho]="rascunho()"
                      [encerrada]="encerrada()"
                      [idMotivos]="'motivos-item-' + item.id"
                      (desequipar)="onDesequipar($event)"
                      (equipar)="onEquipar($event)"
                      (usar)="onUsar($event)"
                    />
                  </td>
                </tr>
                @if (store.uso()?.itemId === item.id) {
                  <tr>
                    <td [attr.colspan]="comPeso() ? 5 : 4"><ng-container *ngTemplateOutlet="avisoUso" /></td>
                  </tr>
                }
              </ng-template>
            </p-table>
          }
        </section>
      }

      <app-registro-itens
        [fichaId]="fichaId()"
        [podeDesfazer]="podeAdicionar() && !rascunho() && !encerrada()"
        [versao]="versao()"
        (desfeito)="aoMudarEfeito()"
      />
    }

    @if (ativa() && tela.celular() && podePegar() && !store.loading() && !store.erro()) {
      <app-barra-acoes [principal]="acaoAdicionar" />
    }

    <app-ficha-item-detalhe-drawer
      [jogoId]="jogoId()"
      [visivel]="store.drawerDetalheAberto()"
      (visivelChange)="onDrawerVisivelChange($event)"
      [item]="itemDetalhado()"
      [podeEditar]="podeEditar()"
      [isMestre]="isMestre()"
      [podeRepor]="podeRepor()"
      [ocupado]="store.ocupados().includes(store.itemDetalhado()?.id ?? -1)"
      [rascunho]="rascunho()"
      [encerrada]="encerrada()"
      (usar)="onUsar($event)"
      (gastar)="onGastar($event)"
      (passar)="passando.set($event)"
      (repor)="onRepor($event)"
      (darEfeito)="efeito.abrir($event, null)"
      (editarEfeito)="efeito.abrir($event.itemId, $event.efeito)"
      (retirarEfeito)="confirmarRetirada($event)"
      (editarDadiva)="efeito.abrir($event.itemId, null, $event.dadiva)"
      (retirarDadiva)="confirmarRetiradaDadiva($event)"
      (equipar)="onEquipar($event)"
      (desequipar)="onDesequipar($event)"
      (remover)="confirmarRemocao($event)"
      (alterarDurabilidade)="onAlterarDurabilidade($event)"
    />

    <app-ficha-item-efeito-dialog #efeito [fichaId]="fichaId()" [jogoId]="jogoId()" [alvos]="alvos()" (salvo)="aoMudarEfeito()" />

    @if (itemPassando(); as item) {
      <app-passar-item-dialog
        [fichaId]="fichaId()"
        [item]="item"
        (fechou)="passando.set(null)"
        (passou)="aoPassar($event)"
      />
    }

    <ng-template #avisoUso>
      @if (store.uso(); as uso) {
        <p-message
          class="aviso-uso block my-2"
          [severity]="uso.situacao === 'feito' ? 'success' : uso.situacao === 'falhou' ? 'error' : 'warn'"
        >
          <div class="flex flex-wrap align-items-center gap-2">
            <span>{{ uso.texto }}</span>
            @if (uso.situacao === 'falhou') {
              <button pButton type="button" severity="secondary" [outlined]="true" (click)="onRepetirUso()">
                <span pButtonLabel>Tentar de novo</span>
              </button>
            } @else if (uso.situacao === 'feito' && uso.acao.tipo === 'ITEM') {
              <button pButton type="button" severity="secondary" [outlined]="true" (click)="onDesfazerUso()">
                <i pButtonIcon class="pi pi-undo" aria-hidden="true"></i>
                <span pButtonLabel>Desfazer</span>
              </button>
            }
          </div>
        </p-message>
      }
    </ng-template>

    @if (store.dialogAdicionarAberto()) {
      <app-ficha-item-adicionar-dialog
        [visivel]="true"
        (visivelChange)="onDialogAdicionarVisivelChange($event)"
        [fichaId]="fichaId()"
        [jogoId]="jogoId()"
        [isMestre]="isMestre()"
        [salvando]="store.salvando()"
        [carga]="store.carga()"
        (adicionarKit)="onAdicionarKit($event)"
        (adicionarItem)="onAdicionarItem($event)"
        (adicionarCustomizado)="onAdicionarCustomizado($event)"
        (outraTela)="store.deixarEnvio()"
      />
    }
  `,
})
export class FichaEquipamentosTabComponent implements OnInit {
  fichaId = input.required<number>();
  jogoId = input.required<number>();
  podeEditar = input.required<boolean>();
  isMestre = input.required<boolean>();
  /** false quando quem vê não é o dono: o aviso fala da ficha, não de quem lê */
  ehDono = input(true);
  /** Falso quando a aba está escondida: o conteúdo continua no DOM e não pode deixar a barra */
  ativa = input(true);
  /** Rascunho não usa nem repõe */
  rascunho = input(false);
  /** Morta ou abandonada não recebe efeito */
  encerrada = input(false);
  /** O que um efeito próprio pode mudar */
  alvos = input<AlvosAjuste>(SEM_ALVOS);

  /** Peso, capacidade ou bônus de item mudaram: quem mostra o resumo da ficha deve relê-lo */
  inventarioAlterado = output<void>();

  protected readonly passando = signal<number | null>(null);
  protected readonly itemPassando = computed(() =>
    [...this.store.equipados(), ...this.store.inventario()].find((i) => i.id === this.passando()) ?? null);
  /** Muda quando a mochila é relida: o registro aberto acompanha */
  protected readonly versao = computed(() => [this.store.equipados(), this.store.inventario()]);
  private readonly carteira = viewChild(CarteiraComponent);
  protected store = inject(FichaEquipamentosStore);
  protected readonly tela = inject(TelaCelular);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private configStore = inject(ConfigStore);
  private itemService = inject(FichaItemService);
  private readonly partes = inject(PartesJogoService);
  private readonly compras = inject(ComprasPendentes);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // O item pode estar fora da tela (usar pelo detalhe): o que aconteceu vem à vista
    afterRenderEffect(() => {
      // Também quando a linha some e o aviso passa para o topo
      this.avisoSemLinha();
      if (this.store.uso()) host.querySelector('.aviso-uso')?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  protected readonly acaoAdicionar: AcaoBarra = {
    id: 'adicionar-item',
    rotulo: 'Adicionar item',
    icone: 'pi pi-plus',
    executar: () => this.store.abrirDialogAdicionar(),
  };

  protected podeAdicionar = computed(() => this.podeEditar() || this.isMestre());
  /** Jogo em que o jogador não pega item sozinho */
  protected soOMestre = computed(() =>
    !this.isMestre() && this.podeAdicionar() && this.partes.modoPegarItem(this.jogoId()) === 'SO_O_MESTRE');
  /** Repor é pegar mais do mesmo, sem pagar */
  protected podeRepor = computed(() => this.isMestre() || this.partes.modoPegarItem(this.jogoId()) === 'LIVRE');
  protected podePegar = computed(() => this.podeAdicionar() && !this.soOMestre());
  protected comPeso = computed(() => this.store.pesoTotal() !== null);
  protected limite = computed(() => this.store.capacidadeCarga() ?? 0);
  /** A resposta trouxe a carga e ela tem o que dizer */
  protected penalizado = computed(() => {
    const carga = this.store.carga();
    return !!carga && avisoDaCarga(carga) !== null;
  });
  protected percentual = computed(() =>
    this.limite() > 0 ? Math.min(100, ((this.store.pesoTotal() ?? 0) / this.limite()) * 100) : 0,
  );

  /** O nome só entra se as regras já foram carregadas */
  protected valoresCarga = computed(() => {
    const id = this.configStore.atributoCargaId();
    return { atributoCarga: this.configStore.atributos().find((a) => a.id === id)?.nome };
  });

  /** Só o que não falta requisito e está inteiro */
  protected readonly soPossoUsar = signal(false);
  private readonly todos = computed(() => [...this.store.equipadosViewModel(), ...this.store.inventarioViewModel()]);
  protected readonly temBloqueado = computed(() => this.todos().some((i) => !this.daParaUsar(i)));
  protected readonly filtros = computed(() => [
    { so: false, rotulo: `Todos (${this.todos().length})` },
    { so: true, rotulo: `Posso usar (${this.todos().filter((i) => this.daParaUsar(i)).length})` },
  ]);

  private daParaUsar(item: FichaItemViewModel): boolean {
    return item.podeEquipar !== false && !item.motivos?.length && !item.estaQuebrado && item.quantidade > 0;
  }

  private paraQuemLe(item: FichaItemViewModel): FichaItemViewModel {
    if (!this.isMestre() || !item.motivos?.length) return item;
    return { ...item, motivos: item.motivos.map(sobreOPersonagem) };
  }

  /** Só os grupos com item */
  protected grupos = computed(() =>
    [
      { titulo: 'Equipados', ajuda: true, itens: this.store.equipadosViewModel().map((i) => this.paraQuemLe(i)) },
      { titulo: 'Na mochila', ajuda: false, itens: this.store.inventarioViewModel().map((i) => this.paraQuemLe(i)) },
    ]
      .map((g) => ({ ...g, itens: this.soPossoUsar() ? g.itens.filter((i) => this.daParaUsar(i)) : g.itens }))
      .filter((g) => g.itens.length > 0),
  );

  /** O item do aviso já não está na lista */
  protected avisoSemLinha = computed(() => {
    const id = this.store.uso()?.itemId;
    return id !== undefined && ![...this.store.equipados(), ...this.store.inventario()].some((i) => i.id === id);
  });

  protected itemDetalhado = computed(() => {
    const item = this.store.itemDetalhado();
    return item ? this.paraQuemLe(toViewModel(item)) : null;
  });

  /** Outra pessoa mexeu: relê sem mostrar carregamento. */
  reler(): void {
    this.store.reler(this.fichaId());
    this.carteira()?.reler();
  }

  ngOnInit(): void {
    this.store.carregar(this.fichaId());
  }

  protected onEquipar(itemId: number): void {
    this.store.equipar(this.fichaId(), itemId, () => this.inventarioAlterado.emit());
  }

  protected onDesequipar(itemId: number): void {
    this.store.desequipar(this.fichaId(), itemId, () => this.inventarioAlterado.emit());
  }

  protected onUsar(itemId: number): void {
    this.store.usar(this.fichaId(), itemId, -1, () => this.inventarioAlterado.emit());
  }

  protected onRepor(event: { itemId: number; quantidade: number }): void {
    this.store.usar(this.fichaId(), event.itemId, event.quantidade, () => this.inventarioAlterado.emit());
  }

  protected onGastar(event: { itemId: number; quantidade: number }): void {
    this.store.usar(this.fichaId(), event.itemId, -event.quantidade, () => this.inventarioAlterado.emit());
  }

  protected aoPassar(mensagem: string): void {
    this.passando.set(null);
    this.store.fecharDetalhe();
    this.store.reler(this.fichaId());
    this.gravado(mensagem);
  }

  protected onRepetirUso(): void {
    this.store.repetirUso(this.fichaId(), () => this.inventarioAlterado.emit());
  }

  protected onDesfazerUso(): void {
    this.store.desfazerUso(this.fichaId(), () => this.inventarioAlterado.emit());
  }

  /** Os totais da ficha mudam junto com o efeito */
  protected aoMudarEfeito(): void {
    this.store.reler(this.fichaId());
    this.inventarioAlterado.emit();
  }

  protected confirmarRetirada({ itemId, efeito }: { itemId: number; efeito: ItemEfeitoProprio }): void {
    const volta = efeito.valor < 0
      ? `${efeito.alvoNome} recupera ${-efeito.valor}.`
      : `${efeito.alvoNome} perde ${efeito.valor}.`;
    this.confirmationService.confirm({
      header: 'Retirar efeito',
      message: `Retirar "${efeito.nome}"? ${volta}`,
      acceptButtonProps: { label: 'Retirar efeito', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () =>
        this.itemService.removerEfeito(this.fichaId(), itemId, efeito.id).subscribe({
          next: () => this.aoMudarEfeito(),
          // o interceptor avisa
          error: () => this.store.reler(this.fichaId()),
        }),
    });
  }

  protected confirmarRetiradaDadiva({ itemId, dadiva }: { itemId: number; dadiva: FichaItemDadiva }): void {
    this.confirmationService.confirm({
      header: 'Retirar efeito',
      message: `Retirar "${dadiva.texto}"?`,
      acceptButtonProps: { label: 'Retirar efeito', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () =>
        this.itemService.removerDadiva(this.fichaId(), itemId, dadiva.id).subscribe({
          next: () => this.aoMudarEfeito(),
          // o interceptor avisa
          error: () => this.store.reler(this.fichaId()),
        }),
    });
  }

  protected confirmarRemocao(itemId: number): void {
    const nome = this.store.itemDetalhado()?.nome ?? 'Item';
    const item = this.store.itemDetalhado();
    const comEfeito = item?.efeitosProprios?.length || item?.dadivas?.length
      ? ' Os efeitos dados a ele vão junto.' : '';
    this.confirmationService.confirm({
      header: 'Remover item',
      message: `Remover "${nome}" da mochila?${comEfeito} Não dá para desfazer.`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: 'Remover', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () =>
        this.store.remover(this.fichaId(), itemId, () => this.gravado(`"${nome}" removido da mochila.`)),
    });
  }

  protected onAdicionarItem(request: AdicionarFichaItemRequest): void {
    this.store.adicionar(this.fichaId(), request,
      () => this.entrou(request.compraId, 'Item adicionado à mochila.'), () => this.carteira()?.reler());
  }

  protected onAdicionarCustomizado(request: AdicionarFichaItemCustomizadoRequest): void {
    this.store.adicionarCustomizado(this.fichaId(), request, () =>
      this.gravado('Item adicionado à mochila.'),
    );
  }

  protected onAdicionarKit({ kitId, nome, itens, compra }: KitEscolhido): void {
    this.store.adicionarKit(this.fichaId(), kitId,
      () => this.entrou(compra?.compraId, `${nome} na mochila: ${itens} ${itens === 1 ? 'item' : 'itens'}.`),
      compra, () => this.carteira()?.reler());
  }

  /** Na compra, o aviso diz o preço e o dinheiro é relido */
  private entrou(compraId: string | undefined, aviso: string): void {
    if (compraId) this.carteira()?.reler();
    this.gravado((compraId ? this.compras.concluir(compraId) : undefined) ?? aviso);
  }

  protected onAlterarDurabilidade(event: { itemId: number; request: AlterarDurabilidadeRequest }): void {
    this.store.alterarDurabilidade(this.fichaId(), event.itemId, event.request, () =>
      this.gravado('Durabilidade atualizada.'),
    );
  }

  protected onDrawerVisivelChange(visivel: boolean): void {
    if (!visivel) this.store.fecharDetalhe();
  }

  protected onDialogAdicionarVisivelChange(visivel: boolean): void {
    if (!visivel) this.store.fecharDialogAdicionar();
  }

  private gravado(mensagem: string): void {
    this.toastService.success(mensagem);
    this.inventarioAlterado.emit();
  }
}
