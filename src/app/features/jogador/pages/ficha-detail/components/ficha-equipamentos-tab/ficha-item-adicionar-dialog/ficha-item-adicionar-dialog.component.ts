import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, Subscription, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { ListboxModule } from 'primeng/listbox';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ItemConfigResponse, ItemConfigResumo } from '@core/models/item-config.model';
import { RaridadeItemConfig } from '@core/models/raridade-item-config.model';
import {
  AdicionarFichaItemRequest,
  AdicionarFichaItemCustomizadoRequest,
} from '@core/models/ficha-item.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { DetalheConteudoComponent } from '@shared/components/detalhe/detalhe-conteudo.component';
import { detalheItem } from '@shared/components/detalhe/detalhe-item';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { precoEmMoedas } from '@shared/preco/preco-em-moedas';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { FonteDetalheService } from '@shared/components/detalhe/fonte-detalhe.service';
import { DadosRegras } from '@core/services/regras/regras-jogo.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/**
 * Diálogo de adicionar item à mochila (semi-smart): carrega o catálogo e emite o pedido;
 * quem grava é o pai, que só fecha o diálogo quando dá certo.
 *
 * Três telas: a lista do catálogo, o item escolhido e, só para o Mestre, o item próprio.
 * O jogador só escolhe itens cuja raridade tenha `podeJogadorAdicionar`.
 */
@Component({
  selector: 'app-ficha-item-adicionar-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    DecimalPipe,
    FormsModule,
    RouterLink,
    ButtonDirective,
    ButtonIcon,
    ButtonLabel,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    ListboxModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
    AjudaComponent,
    DetalheConteudoComponent,
    IconeItemComponent,
  ],
  styles: `
    .opcao {
      flex: 1;
      min-height: 44px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      overflow-wrap: anywhere;
      white-space: normal;
    }

    ::ng-deep .mochila-catalogo.p-listbox {
      border: 0;
      box-shadow: none;
      background: transparent;
    }

    ::ng-deep .mochila-catalogo .p-listbox-list {
      padding: 0;
    }

    ::ng-deep .mochila-catalogo .p-listbox-option {
      padding-inline: 0;
      border-bottom: 1px solid var(--p-content-border-color);
    }

    .raridade {
      display: inline-block;
      width: 12px;
      height: 12px;
      margin-right: 7px;
      border: 1px solid var(--p-content-border-color);
    }

    button[pButton] {
      min-height: 44px;
    }

    ::ng-deep .mochila-quantidade .p-inputnumber-button {
      min-width: 44px;
      min-height: 44px;
    }

    .motivo {
      flex: 1 0 100%;
      text-align: right;
      color: var(--app-text-secondary);
    }
  `,
  template: `
    <p-dialog
      header="Adicionar item"
      [visible]="visivel()"
      (visibleChange)="visivel.set($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '38rem' }"
    >
      <div class="flex flex-column gap-3 pt-1">
        @if (carregando()) {
          @for (_ of [1, 2, 3]; track $index) {
            <p-skeleton height="44px" />
          }
        } @else if (falhou()) {
          <p class="m-0">Não foi possível carregar os itens do jogo.</p>
          <button pButton type="button" [outlined]="true" (click)="carregar()">
            <i pButtonIcon class="pi pi-refresh" aria-hidden="true"></i>
            <span pButtonLabel>Tentar novamente</span>
          </button>
        } @else if (itemSelecionado(); as item) {
          <button pButton type="button" class="align-self-start" [text]="true" (click)="itemSelecionado.set(null)">
            <i pButtonIcon class="pi pi-arrow-left" aria-hidden="true"></i>
            <span pButtonLabel>Outro item</span>
          </button>
          <div class="flex flex-column gap-2">
            <span class="font-semibold text-xl">{{ item.nome }}</span>
            <span class="text-sm text-color-secondary">
              <span class="raridade" aria-hidden="true" [style.background-color]="item.raridadeCor"></span>
              {{ item.raridadeNome }}@if (comPeso()) { · {{ item.peso | number: '1.0-2' }} kg }
            </span>
          </div>
          <app-detalhe-conteudo [detalhe]="detalhe()" />
          @if (itemCompleto() === null) {
            <div class="flex flex-column align-items-start gap-2" role="alert">
              <span class="text-sm">Não foi possível carregar o que o item faz. Dá para adicionar mesmo assim.</span>
              <button pButton type="button" [outlined]="true" (click)="carregarDetalhe(item.id)">
                <i pButtonIcon class="pi pi-refresh" aria-hidden="true"></i>
                <span pButtonLabel>Tentar de novo</span>
              </button>
            </div>
          }
          <div class="flex flex-column gap-2">
            <label for="quantidadeItem" class="font-semibold">Quantidade</label>
            <p-inputnumber
              inputId="quantidadeItem"
              styleClass="mochila-quantidade"
              [ngModel]="quantidade()"
              (ngModelChange)="quantidade.set($event ?? 1)"
              [min]="1"
              [max]="99"
              [showButtons]="true"
              buttonLayout="horizontal"
              incrementButtonIcon="pi pi-plus"
              decrementButtonIcon="pi pi-minus"
              inputmode="numeric"
              [inputStyle]="{ width: '5rem', 'text-align': 'center' }"
            />
          </div>
          <div class="flex flex-column gap-2">
            <label for="notasItem" class="font-semibold">Notas (opcional)</label>
            <input
              pInputText
              id="notasItem"
              type="text"
              maxlength="500"
              class="w-full"
              [ngModel]="notas()"
              (ngModelChange)="notas.set($event)"
            />
          </div>
        } @else if (proprio()) {
          <button pButton type="button" class="align-self-start" [text]="true" (click)="proprio.set(false)">
            <i pButtonIcon class="pi pi-arrow-left" aria-hidden="true"></i>
            <span pButtonLabel>Outro item</span>
          </button>
          @if (raridades().length === 0) {
            <p-message severity="warn" icon="pi pi-exclamation-triangle">
              Cadastre uma raridade antes de criar o item.
              <a routerLink="/mestre/config/raridades-item" class="font-semibold" (click)="irParaOJogoDaFicha()">Cadastrar raridades</a>
            </p-message>
          } @else {
            <div class="flex flex-column gap-2">
              <label for="nomeProprio" class="font-semibold">Nome *</label>
              <input
                pInputText
                id="nomeProprio"
                type="text"
                maxlength="100"
                class="w-full"
                [ngModel]="proprioNome()"
                (ngModelChange)="proprioNome.set($event)"
              />
            </div>
            <div class="flex flex-column gap-2">
              <label for="raridadeProprio" class="font-semibold">Raridade *</label>
              <p-select
                inputId="raridadeProprio"
                styleClass="w-full"
                appendTo="body"
                [options]="raridades()"
                optionLabel="nome"
                optionValue="id"
                placeholder="Escolha"
                [ngModel]="proprioRaridadeId()"
                (ngModelChange)="proprioRaridadeId.set($event)"
              />
            </div>
            @if (comPeso()) {
              <div class="flex flex-column gap-2">
                <label for="pesoProprio" class="font-semibold">Peso (kg)</label>
                <p-inputnumber
                  inputId="pesoProprio"
                  [ngModel]="proprioPeso()"
                  (ngModelChange)="proprioPeso.set($event)"
                  [min]="0"
                  [max]="999.99"
                  [maxFractionDigits]="2"
                  inputmode="decimal"
                  inputStyleClass="w-full"
                  styleClass="w-full"
                />
              </div>
            }
            <div class="flex flex-column gap-2">
              <label for="quantidadeProprio" class="font-semibold">Quantidade</label>
              <p-inputnumber
                inputId="quantidadeProprio"
                styleClass="mochila-quantidade"
                [ngModel]="quantidade()"
                (ngModelChange)="quantidade.set($event ?? 1)"
                [min]="1"
                [max]="99"
                [showButtons]="true"
                buttonLayout="horizontal"
                incrementButtonIcon="pi pi-plus"
                decrementButtonIcon="pi pi-minus"
                inputmode="numeric"
                [inputStyle]="{ width: '5rem', 'text-align': 'center' }"
              />
            </div>
            <div class="flex flex-column gap-2">
              <label for="notasProprio" class="font-semibold">Notas (opcional)</label>
              <input
                pInputText
                id="notasProprio"
                type="text"
                maxlength="500"
                class="w-full"
                [ngModel]="notas()"
                (ngModelChange)="notas.set($event)"
              />
            </div>
          }
        } @else {
          @if (isMestre()) {
            <button pButton type="button" class="align-self-start" [text]="true" (click)="abrirProprio()">
              <i pButtonIcon class="pi pi-pencil" aria-hidden="true"></i>
              <span pButtonLabel>Criar item só para esta ficha</span>
            </button>
          }
          @if (todosItens().length === 0) {
            <p class="m-0">Este jogo não tem itens cadastrados.</p>
            @if (isMestre()) {
              <a routerLink="/mestre/config/itens" class="font-semibold" (click)="irParaOJogoDaFicha()">Cadastrar itens</a>
            }
          } @else {
            <div class="flex align-items-center gap-1">
              <span class="font-semibold">Itens disponíveis</span>
              <app-ajuda chave="mochila.raridade" />
            </div>
            @if (todosItens().length > 8) {
            <input
              pInputText
              type="search"
              class="w-full"
              placeholder="Buscar pelo nome"
              aria-label="Buscar item pelo nome"
              [ngModel]="filtroNome()"
              (ngModelChange)="filtroNome.set($event)"
            />
            <p-select
              styleClass="w-full"
              appendTo="body"
              ariaLabel="Tipo de item"
              placeholder="Todos os tipos"
              [showClear]="true"
              [options]="tipos()"
              [ngModel]="filtroTipo()"
              (ngModelChange)="filtroTipo.set($event)"
            />
            }
            @if (totalNoJogo() > todosItens().length) {
              <div class="flex flex-column align-items-start gap-2" role="alert">
                <span class="text-sm">
                  Não foi possível carregar todos os itens: aparecem {{ todosItens().length }} de {{ totalNoJogo() }}.
                </span>
                <button pButton type="button" [outlined]="true" (click)="carregar()">
                  <i pButtonIcon class="pi pi-refresh" aria-hidden="true"></i>
                  <span pButtonLabel>Tentar de novo</span>
                </button>
              </div>
            }
            <p-listbox
              ariaLabel="Itens do jogo"
              styleClass="mochila-catalogo w-full"
              scrollHeight="none"
              emptyMessage="Nenhum item com esse filtro."
              optionLabel="nome"
              [options]="itensFiltrados()"
              [optionDisabled]="bloqueado"
              (onChange)="selecionarItem($event.value)"
            >
              <ng-template #item let-item>
                <span class="opcao">
                  <app-icone-item [imagem]="item.imagem" [icone]="item.icone" [categoria]="item.categoria" />
                  <span class="flex flex-column flex-1 min-w-0">
                    <span class="text-xl font-semibold">{{ item.nome }}</span>
                    <span class="text-sm text-color-secondary">
                      <span class="raridade" aria-hidden="true" [style.background-color]="item.raridadeCor"></span>
                      {{ item.raridadeNome }}@if (comPeso()) { · {{ item.peso | number: '1.0-2' }} kg }
                    </span>
                    @if (item.valor !== null && item.valor !== undefined) {
                      <span class="text-sm text-color-secondary">{{ preco(item.valor) }}</span>
                    }
                  </span>
                  @if (podeAdicionarItem(item)) {
                    <i class="pi pi-plus" aria-hidden="true"></i>
                  } @else {
                    <span class="text-sm flex-shrink-0">
                      <i class="pi pi-lock" aria-hidden="true"></i> Só o Mestre
                    </span>
                  }
                </span>
              </ng-template>
            </p-listbox>
          }
        }
      </div>

      <ng-template #footer>
        <div class="flex flex-wrap justify-content-end gap-2 w-full">
          @if (proprio() && raridades().length > 0 && faltaNoProprio(); as motivo) {
            <span id="motivoProprio" class="motivo text-sm">{{ motivo }}</span>
          }
          <button pButton type="button" severity="secondary" [text]="true" (click)="visivel.set(false)">
            <span pButtonLabel>{{ itemSelecionado() || proprio() ? 'Cancelar' : 'Fechar' }}</span>
          </button>
          @if (itemSelecionado()) {
            <button pButton type="button" [disabled]="salvando()" (click)="confirmarAdicao()">
              <i pButtonIcon [class]="salvando() ? 'pi pi-spin pi-spinner' : 'pi pi-check'" aria-hidden="true"></i>
              <span pButtonLabel>Adicionar à mochila</span>
            </button>
          } @else if (proprio() && raridades().length > 0) {
            <button
              pButton
              type="button"
              [disabled]="salvando() || !!faltaNoProprio()"
              [attr.aria-describedby]="faltaNoProprio() ? 'motivoProprio' : null"
              (click)="confirmarCustomizado()"
            >
              <i pButtonIcon [class]="salvando() ? 'pi pi-spin pi-spinner' : 'pi pi-check'" aria-hidden="true"></i>
              <span pButtonLabel>Criar e adicionar</span>
            </button>
          }
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class FichaItemAdicionarDialogComponent implements OnInit {
  private readonly configuracao = inject(FichaBusinessService);
  /** A configuração abre no jogo do topo, que pode não ser o da ficha */
  protected irParaOJogoDaFicha(): void {
    this.configuracao.irParaConfiguracaoDoJogo(this.jogoId());
  }

  visivel = model.required<boolean>();
  jogoId = input.required<number>();
  isMestre = input.required<boolean>();
  salvando = input(false);

  adicionarItem = output<AdicionarFichaItemRequest>();
  adicionarCustomizado = output<AdicionarFichaItemCustomizadoRequest>();

  private configApi = inject(ConfigApiService);

  protected todosItens = signal<ItemConfigResumo[]>([]);
  protected totalNoJogo = signal(0);
  protected raridades = signal<RaridadeItemConfig[]>([]);
  protected carregando = signal(false);
  protected falhou = signal(false);

  protected filtroNome = signal('');
  protected filtroTipo = signal<string | null>(null);

  protected itemSelecionado = signal<ItemConfigResumo | null>(null);
  protected quantidade = signal(1);
  protected notas = signal('');

  protected proprio = signal(false);
  protected proprioNome = signal('');
  protected proprioRaridadeId = signal<number | null>(null);
  protected proprioPeso = signal<number | null>(null);

  private readonly partes = inject(PartesJogoService);
  private readonly fonte = inject(FonteDetalheService);

  /** `undefined` ainda carrega, `null` falhou */
  protected itemCompleto = signal<ItemConfigResponse | null | undefined>(undefined);
  private readonly dadosDoJogo = signal<DadosRegras | null>(null);
  private readonly moedas = signal<MoedaConfig[]>([]);
  private leituraDoItem?: Subscription;
  private apoioPedido = false;

  /** O que o item faz, o que exige e quanto custa, antes de adicionar */
  protected detalhe = computed(() => {
    const item = this.itemSelecionado();
    if (!item) return null;
    return detalheItem(item, {
      dados: this.dadosDoJogo(),
      porNivel: false,
      ligada: (parte) => this.partes.ligada(parte, this.jogoId()),
      podeEditar: false,
      jogador: !this.isMestre(),
      moedas: this.moedas(),
      itemCompleto: this.itemCompleto(),
    });
  });
  /** O catálogo do jogo continua com peso: quem esconde é a tela */
  protected comPeso = computed(() => this.partes.ligada('PESO_CARGA', this.jogoId()));

  protected tipos = computed(() =>
    [...new Set(this.todosItens().map((i) => i.tipoNome).filter(Boolean))].sort(),
  );

  protected itensFiltrados = computed(() => {
    const nome = this.filtroNome().toLowerCase().trim();
    const tipo = this.filtroTipo();
    return this.todosItens().filter(
      (item) => (!nome || item.nome.toLowerCase().includes(nome)) && (!tipo || item.tipoNome === tipo),
    );
  });

  protected faltaNoProprio = computed(() => {
    if (!this.proprioNome().trim()) return 'Dê um nome ao item';
    return this.proprioRaridadeId() == null ? 'Escolha a raridade' : '';
  });

  ngOnInit(): void {
    this.carregar();
    // Sem as moedas os preços saem só com o número
    this.configApi.listMoedas(this.jogoId()).subscribe({
      next: (moedas) => this.moedas.set(moedas),
      error: () => this.moedas.set([]),
    });
  }

  protected carregar(): void {
    const jogoId = this.jogoId();
    this.carregando.set(true);
    this.falhou.set(false);
    // Juntos: sem as raridades o jogador veria tudo trancado
    forkJoin([
      this.catalogo(jogoId),
      this.configApi.listRaridadesItem(jogoId),
    ]).subscribe({
      next: ([catalogo, raridades]) => {
        this.todosItens.set(catalogo.itens);
        this.totalNoJogo.set(catalogo.total);
        this.raridades.set(raridades);
        this.carregando.set(false);
      },
      error: () => {
        this.falhou.set(true);
        this.carregando.set(false);
      },
    });
  }

  /** O catálogo inteiro, página por página; se uma das seguintes falhar, vem o que já chegou */
  private catalogo(jogoId: number): Observable<{ itens: ItemConfigResumo[]; total: number }> {
    const resto = (numero: number, itens: ItemConfigResumo[], total: number): Observable<{ itens: ItemConfigResumo[]; total: number }> =>
      total > itens.length
        ? this.configApi.listItens(jogoId, numero, 200).pipe(
            map((pagina) => pagina.content),
            catchError(() => of([] as ItemConfigResumo[])),
            switchMap((novos) =>
              novos.length ? resto(numero + 1, itens.concat(novos), total) : of({ itens, total }),
            ),
          )
        : of({ itens, total });
    return this.configApi
      .listItens(jogoId, 0, 200)
      .pipe(switchMap((primeira) => resto(1, primeira.content, primeira.totalElements)));
  }

  protected preco(valor: number): string {
    return precoEmMoedas(valor, this.moedas());
  }

  protected readonly bloqueado = (item: ItemConfigResumo): boolean => !this.podeAdicionarItem(item);

  protected podeAdicionarItem(item: ItemConfigResumo): boolean {
    if (this.isMestre()) return true;
    return this.raridades().find((r) => r.id === item.raridadeId)?.podeJogadorAdicionar ?? false;
  }

  protected selecionarItem(item: ItemConfigResumo): void {
    this.itemSelecionado.set(item);
    this.quantidade.set(1);
    this.notas.set('');
    this.carregarApoioDoDetalhe();
    this.carregarDetalhe(item.id);
  }

  protected carregarDetalhe(itemId: number): void {
    this.leituraDoItem?.unsubscribe();
    this.itemCompleto.set(undefined);
    this.leituraDoItem = this.fonte.item(this.jogoId(), itemId).subscribe({
      next: (completo) => this.itemCompleto.set(completo),
      error: () => this.itemCompleto.set(null),
    });
  }

  /** Nomes dos alvos: uma vez por abertura, e sem eles o diálogo segue */
  private carregarApoioDoDetalhe(): void {
    if (this.apoioPedido) return;
    this.apoioPedido = true;
    this.fonte.regras(this.jogoId()).subscribe((dados) => this.dadosDoJogo.set(dados));
  }

  protected abrirProprio(): void {
    this.proprio.set(true);
    this.quantidade.set(1);
    this.notas.set('');
    const raridades = this.raridades();
    this.proprioRaridadeId.set(raridades.length === 1 ? raridades[0].id : null);
  }

  protected confirmarAdicao(): void {
    const item = this.itemSelecionado();
    if (!item) return;
    this.adicionarItem.emit({
      itemConfigId: item.id,
      quantidade: this.quantidade(),
      notas: this.notas() || undefined,
      forcarAdicao: false,
    });
  }

  protected confirmarCustomizado(): void {
    const raridadeId = this.proprioRaridadeId();
    if (this.faltaNoProprio() || raridadeId == null) return;
    this.adicionarCustomizado.emit({
      nome: this.proprioNome().trim(),
      raridadeId,
      peso: this.proprioPeso() ?? 0,
      quantidade: this.quantidade(),
      notas: this.notas() || undefined,
    });
  }
}
