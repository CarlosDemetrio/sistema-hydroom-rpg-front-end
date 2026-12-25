import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ConfirmationService } from 'primeng/api';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { FichaEquipamentosStore, toViewModel } from '@features/jogador/stores/ficha-equipamentos.store';
import {
  AdicionarFichaItemRequest,
  AdicionarFichaItemCustomizadoRequest,
  AlterarDurabilidadeRequest,
} from '@core/models/ficha-item.model';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';
import { avisoDaCarga } from '@shared/components/carga/carga';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { FichaItemAcaoComponent, FichaItemCardComponent } from './ficha-item-card/ficha-item-card.component';
import { FichaItemDetalheDrawerComponent } from './ficha-item-detalhe-drawer/ficha-item-detalhe-drawer.component';
import { FichaItemAdicionarDialogComponent } from './ficha-item-adicionar-dialog/ficha-item-adicionar-dialog.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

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
    DecimalPipe,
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
    FichaItemCardComponent,
    FichaItemAcaoComponent,
    FichaItemDetalheDrawerComponent,
    FichaItemAdicionarDialogComponent,
  ],
  styles: `
    button[pButton] {
      min-height: 44px;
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
          @if (!tela.celular() && store.totalItens() > 0) {
            <button pButton type="button" [disabled]="!podeAdicionar()" (click)="store.abrirDialogAdicionar()">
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
        @if (penalizado()) {
          <app-aviso-carga [carga]="store.carga()" />
        } @else if (store.sobrecarregado()) {
          <p-message severity="warn" icon="pi pi-exclamation-triangle">
            {{ ehDono() ? 'Você está carregando mais que o limite.' : 'Carregando mais que o limite.' }}
          </p-message>
        }
      </section>

      @if (store.totalItens() === 0) {
        <app-empty-state
          message="A mochila está vazia."
          description="Armas, armaduras e tudo o que o personagem carrega aparecem aqui."
          [actionLabel]="!tela.celular() && podeAdicionar() ? 'Adicionar item' : ''"
          (action)="store.abrirDialogAdicionar()"
        />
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
                    (desequipar)="onDesequipar($event)"
                    (equipar)="onEquipar($event)"
                    (verDetalhes)="store.abrirDetalhe($event)"
                  />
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
                    </span>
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
                      (desequipar)="onDesequipar($event)"
                      (equipar)="onEquipar($event)"
                    />
                  </td>
                </tr>
              </ng-template>
            </p-table>
          }
        </section>
      }
    }

    @if (ativa() && tela.celular() && podeAdicionar() && !store.loading() && !store.erro()) {
      <app-barra-acoes [principal]="acaoAdicionar" />
    }

    <app-ficha-item-detalhe-drawer
      [visivel]="store.drawerDetalheAberto()"
      (visivelChange)="onDrawerVisivelChange($event)"
      [item]="itemDetalhado()"
      [podeEditar]="podeEditar()"
      [isMestre]="isMestre()"
      [ocupado]="store.ocupados().includes(store.itemDetalhado()?.id ?? -1)"
      (equipar)="onEquipar($event)"
      (desequipar)="onDesequipar($event)"
      (remover)="confirmarRemocao($event)"
      (alterarDurabilidade)="onAlterarDurabilidade($event)"
    />

    @if (store.dialogAdicionarAberto()) {
      <app-ficha-item-adicionar-dialog
        [visivel]="true"
        (visivelChange)="onDialogAdicionarVisivelChange($event)"
        [jogoId]="jogoId()"
        [isMestre]="isMestre()"
        [salvando]="store.salvando()"
        (adicionarItem)="onAdicionarItem($event)"
        (adicionarCustomizado)="onAdicionarCustomizado($event)"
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

  /** Peso, capacidade ou bônus de item mudaram: quem mostra o resumo da ficha deve relê-lo */
  inventarioAlterado = output<void>();

  protected store = inject(FichaEquipamentosStore);
  protected readonly tela = inject(TelaCelular);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private configStore = inject(ConfigStore);

  protected readonly acaoAdicionar: AcaoBarra = {
    id: 'adicionar-item',
    rotulo: 'Adicionar item',
    icone: 'pi pi-plus',
    executar: () => this.store.abrirDialogAdicionar(),
  };

  protected podeAdicionar = computed(() => this.podeEditar() || this.isMestre());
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

  /** O multiplicador e a sigla FOR são fixos no back; o nome só entra se já foi carregado */
  protected valoresCarga = computed(() => ({
    multiplicador: 3,
    atributoCarga: this.configStore.atributos().find((a) => a.abreviacao === 'FOR')?.nome,
  }));

  /** Só os grupos com item */
  protected grupos = computed(() =>
    [
      { titulo: 'Equipados', ajuda: true, itens: this.store.equipadosViewModel() },
      { titulo: 'Na mochila', ajuda: false, itens: this.store.inventarioViewModel() },
    ].filter((g) => g.itens.length > 0),
  );

  protected itemDetalhado = computed(() => {
    const item = this.store.itemDetalhado();
    return item ? toViewModel(item) : null;
  });

  /** Outra pessoa mexeu: relê sem mostrar carregamento. */
  reler(): void {
    this.store.reler(this.fichaId());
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

  protected confirmarRemocao(itemId: number): void {
    const nome = this.store.itemDetalhado()?.nome ?? 'Item';
    this.confirmationService.confirm({
      header: 'Remover item',
      message: `Remover "${nome}" da mochila? Não dá para desfazer.`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: 'Remover', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () =>
        this.store.remover(this.fichaId(), itemId, () => this.gravado(`"${nome}" removido da mochila.`)),
    });
  }

  protected onAdicionarItem(request: AdicionarFichaItemRequest): void {
    this.store.adicionar(this.fichaId(), request, () => this.gravado('Item adicionado à mochila.'));
  }

  protected onAdicionarCustomizado(request: AdicionarFichaItemCustomizadoRequest): void {
    this.store.adicionarCustomizado(this.fichaId(), request, () =>
      this.gravado('Item adicionado à mochila.'),
    );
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
