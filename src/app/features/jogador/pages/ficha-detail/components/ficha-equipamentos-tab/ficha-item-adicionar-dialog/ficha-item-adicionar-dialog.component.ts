import {
  ChangeDetectionStrategy,
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  model,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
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
import { SelectButtonModule } from 'primeng/selectbutton';
import { HttpContext } from '@angular/common/http';
import { KitConfig } from '@core/models/kit-config.model';
import { AlvoEfeito, Carga, FaixaCarga } from '@core/models/carga.model';
import { Parte } from '@core/services/regras/partes.catalogo';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { avisoDaCarga } from '@shared/components/carga/carga';
import { SkeletonModule } from 'primeng/skeleton';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ItemConfigResponse, ItemConfigResumo } from '@core/models/item-config.model';
import { RaridadeItemConfig } from '@core/models/raridade-item-config.model';
import {
  AdicionarFichaItemRequest,
  AdicionarFichaItemCustomizadoRequest,
  Compra,
  FormaDePegar,
} from '@core/models/ficha-item.model';
import { Carteira } from '@core/models/carteira.model';
import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { ComprasPendentes } from '../compras-pendentes.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { DetalheConteudoComponent } from '@shared/components/detalhe/detalhe-conteudo.component';
import { detalheItem } from '@shared/components/detalhe/detalhe-item';
import { separarEfeitoEspecial } from '@shared/components/efeito-especial/efeito-especial';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { PrecoComponent } from '@shared/preco/preco.component';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { FonteDetalheService } from '@shared/components/detalhe/fonte-detalhe.service';
import { DadosRegras } from '@core/services/regras/regras-jogo.service';
import { passosNoVoltar } from '@shared/voltar-fecha/passos-no-voltar';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

export interface KitEscolhido {
  kitId: number;
  nome: string;
  /** Soma das quantidades, para o aviso */
  itens: number;
  /** Ausente é "ganhei" */
  compra?: Compra;
}

/** O que a confirmação diz e faz sobre o dinheiro */
export interface Cobranca {
  /** Há "Ganhei" e "Comprei" para escolher */
  escolhe: boolean;
  cobra: boolean;
  frase: string;
  /** Por que não dá para comprar agora */
  impedimento: string;
  total: number;
  moeda: string;
}

const NUMERO = new Intl.NumberFormat('pt-BR');

const KG = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
/** Penalidades que não existem com a parte desligada: o mesmo corte do servidor */
const PARTE_DO_ALVO: Partial<Record<AlvoEfeito, Parte>> = {
  APTIDAO: 'APTIDOES',
  ESSENCIA: 'ESSENCIA',
  AMEACA: 'AMEACA',
};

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
    NgTemplateOutlet,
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
    PrecoComponent,
    SelectButtonModule,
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

    .kit {
      min-height: 44px;
      padding: 7px 0;
      border: 0;
      background: none;
      font: inherit;
      text-align: left;
      cursor: pointer;
      overflow-wrap: anywhere;
    }

    ::ng-deep .mochila-quantidade .p-inputnumber-button {
      min-width: 44px;
      min-height: 44px;
    }

    ::ng-deep .mochila-forma p-togglebutton {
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
        } @else if (itemNaTela(); as item) {
          <button pButton type="button" class="align-self-start" [text]="true" (click)="voltarALista()">
            <i pButtonIcon class="pi pi-arrow-left" aria-hidden="true"></i>
            <span pButtonLabel>{{ itemSelecionado() ? 'Outro item' : 'Voltar para ' + pecaVista()!.kit }}</span>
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
              <span class="text-sm">Não foi possível carregar o que o item faz.@if (itemSelecionado()) { Dá para adicionar mesmo assim. }</span>
              <button pButton type="button" [outlined]="true" (click)="carregarDetalhe(item.id)">
                <i pButtonIcon class="pi pi-refresh" aria-hidden="true"></i>
                <span pButtonLabel>Tentar de novo</span>
              </button>
            </div>
          }
          @if (itemSelecionado()) {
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
          <ng-container *ngTemplateOutlet="dinheiro; context: { $implicit: cobranca() }" />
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
          }
        } @else if (proprio()) {
          <button pButton type="button" class="align-self-start" [text]="true" (click)="voltarALista()">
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
          @if (kits().length) {
            <p-selectbutton
              ariaLabel="O que adicionar"
              [options]="abas"
              optionLabel="rotulo"
              optionValue="valor"
              [allowEmpty]="false"
              [fluid]="true"
              [ngModel]="aba()"
              (ngModelChange)="trocarAba($event)"
            />
          }
          @if (aba() === 'KITS' && kits().length) {
            <p class="m-0 text-sm text-color-secondary">O kit chega em peças separadas.@if (ganha()) { O dinheiro não é descontado. }</p>
            <ul class="list-none p-0 m-0">
              @for (kit of kitsNaTela(); track kit.id) {
                <li class="border-bottom-1 surface-border">
                  <button type="button" class="kit flex align-items-center gap-2 w-full text-color"
                    [attr.aria-expanded]="kitAberto() === kit.id" (click)="abrirKit(kit.id)">
                    <app-icone-item [icone]="kit.icone" />
                    <span class="flex flex-column flex-1 min-w-0">
                      <span class="text-xl font-semibold">{{ kit.nome }}</span>
                      @if (kit.descricao) {
                        <span class="text-sm text-color-secondary">{{ kit.descricao }}</span>
                      }
                      @if (comPeso()) {
                        <span class="text-sm text-color-secondary">{{ kit.pesoTotal | number: '1.0-2' }} kg</span>
                      }
                      @if (kit.valorTotal !== null) {
                        <app-preco class="text-sm" [valor]="kit.valorTotal" [moedas]="moedas()" />
                      }
                      @if (kit.motivo) {
                        <span class="text-sm"><i class="pi pi-lock" aria-hidden="true"></i> {{ kit.motivo }}</span>
                      }
                    </span>
                    <i [class]="kitAberto() === kit.id ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true"></i>
                  </button>
                  @if (kitAberto() === kit.id) {
                    <div class="flex flex-column gap-2 pb-3">
                      <ul class="list-none p-0 m-0">
                        @for (peca of kit.pecas; track peca.itemConfigId) {
                          <li>
                            @if (peca.item; as item) {
                              <button type="button" class="kit flex align-items-center gap-2 w-full text-color"
                                (click)="verPeca(item, kit.nome, $event)">
                                <app-icone-item [imagem]="peca.imagem" [icone]="peca.icone" />
                                <span class="flex-1 min-w-0">{{ peca.quantidade }}× {{ peca.nome }}</span>
                                <i class="pi pi-angle-right" aria-hidden="true"></i>
                              </button>
                            } @else {
                              <span class="flex align-items-center gap-2 py-1">
                                <app-icone-item [imagem]="peca.imagem" [icone]="peca.icone" />
                                <span class="flex-1 min-w-0">{{ peca.quantidade }}× {{ peca.nome }}</span>
                              </span>
                            }
                          </li>
                        }
                      </ul>
                      @if (kit.mochila) {
                        <p class="m-0">{{ kit.mochila }}</p>
                      }
                      @if (kit.aviso) {
                        <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ kit.aviso }}</p-message>
                      }
                      @let conta = kit.motivo ? null : cobrancaDoKit(kit);
                      <ng-container *ngTemplateOutlet="dinheiro; context: { $implicit: conta }" />
                      @if (conta?.impedimento) {
                        <span class="text-sm" role="status">{{ conta!.impedimento }}</span>
                      }
                      <button pButton type="button" [disabled]="salvando() || !!kit.motivo || !!conta?.impedimento"
                        (click)="confirmarKit(kit)">
                        <i pButtonIcon [class]="salvando() ? 'pi pi-spin pi-spinner' : 'pi pi-check'" aria-hidden="true"></i>
                        <span pButtonLabel>{{ conta?.cobra ? 'Comprar' : 'Adicionar kit' }}</span>
                      </button>
                    </div>
                  }
                </li>
              }
            </ul>
          } @else {
          @if (isMestre()) {
            <button pButton type="button" class="align-self-start" [text]="true" (click)="abrirProprio($event)">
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
            @if (temTrancado()) {
              <p-selectbutton
                class="mochila-forma"
                ariaLabel="Quais itens mostrar"
                [options]="filtrosDeQuemPega"
                optionLabel="rotulo"
                optionValue="valor"
                [allowEmpty]="false"
                [fluid]="true"
                [ngModel]="soOsMeus()"
                (ngModelChange)="soOsMeus.set($event)"
              />
            }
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
            @if (soTrancados(); as quantos) {
              <div class="flex flex-column align-items-start gap-2" role="status">
                <span>Nenhum que você possa pegar. {{ quantos }} em Todos.</span>
                <button pButton type="button" severity="secondary" [outlined]="true" (click)="soOsMeus.set(false)">
                  <span pButtonLabel>Ver todos</span>
                </button>
              </div>
            } @else {
            <p-listbox
              ariaLabel="Itens do jogo"
              styleClass="mochila-catalogo w-full"
              scrollHeight="none"
              emptyMessage="Nenhum item com esse filtro."
              optionLabel="nome"
              [options]="itensFiltrados()"
              [optionDisabled]="bloqueado"
              (onChange)="selecionarItem($event.value, $event.originalEvent)"
            >
              <ng-template #item let-item>
                <span class="opcao">
                  <app-icone-item [imagem]="item.imagem" [icone]="item.icone" [categoria]="item.categoria" />
                  <span class="flex flex-column flex-1 min-w-0">
                    <span class="text-xl font-semibold">{{ item.nome }}</span>
                    @if (efeitoEspecialDe(item.descricao); as especial) {
                      <span class="text-sm">
                        <i class="pi pi-star-fill" aria-hidden="true"></i>
                        <span class="p-hidden-accessible">Efeito especial: </span>{{ especial.nome }}
                      </span>
                    }
                    <span class="text-sm text-color-secondary">
                      <span class="raridade" aria-hidden="true" [style.background-color]="item.raridadeCor"></span>
                      {{ item.raridadeNome }}@if (comPeso()) { · {{ item.peso | number: '1.0-2' }} kg }
                    </span>
                    @if (item.valor !== null && item.valor !== undefined) {
                      <app-preco class="text-sm" [valor]="item.valor" [moedas]="moedas()" />
                    }
                    @if (soPeloMestre(item)) {
                      <span class="text-sm"><i class="pi pi-lock" aria-hidden="true"></i> Só o Mestre entrega este item.</span>
                    }
                  </span>
                  @if (podeAdicionarItem(item)) {
                    <i class="pi pi-plus" aria-hidden="true"></i>
                  } @else if (!soPeloMestre(item)) {
                    <span class="text-sm flex-shrink-0">
                      <i class="pi pi-lock" aria-hidden="true"></i> Só o Mestre
                    </span>
                  }
                </span>
              </ng-template>
            </p-listbox>
            }
          }
          }
        }
      </div>

      <ng-template #footer>
        <div class="flex flex-wrap justify-content-end gap-2 w-full">
          @if (proprio() && raridades().length > 0 && faltaNoProprio(); as motivo) {
            <span id="motivoProprio" class="motivo text-sm">{{ motivo }}</span>
          }
          <button pButton type="button" severity="secondary" [text]="true" (click)="cancelar()">
            <span pButtonLabel>{{ itemSelecionado() || proprio() ? 'Cancelar' : 'Fechar' }}</span>
          </button>
          @if (itemSelecionado()) {
            @if (cobranca()?.impedimento; as motivo) {
              <span id="motivoCompra" class="motivo text-sm" role="status">{{ motivo }}</span>
            }
            <button pButton type="button" [disabled]="salvando() || !!cobranca()?.impedimento"
              [attr.aria-describedby]="cobranca()?.impedimento ? 'motivoCompra' : null" (click)="confirmarAdicao()">
              <i pButtonIcon [class]="salvando() ? 'pi pi-spin pi-spinner' : 'pi pi-check'" aria-hidden="true"></i>
              <span pButtonLabel>{{ cobranca()?.cobra ? 'Comprar' : 'Adicionar à mochila' }}</span>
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

    <ng-template #dinheiro let-conta>
      @if (conta) {
        <div class="flex flex-column gap-2">
          @if (conta.escolhe) {
            <div class="flex align-items-center gap-1">
              <p-selectbutton
                class="mochila-forma flex-1"
                ariaLabel="Como o item chega"
                [options]="formas()"
                optionLabel="rotulo"
                optionValue="valor"
                [allowEmpty]="false"
                [fluid]="true"
                [ngModel]="forma()"
                (ngModelChange)="forma.set($event)"
              />
              <app-ajuda chave="ficha.item.comprei" />
            </div>
          }
          @if (conta.frase) {
            <p class="m-0" aria-live="polite">{{ conta.frase }}</p>
          }
          @if (conta.impedimento && carteira() === 'erro') {
            <button pButton type="button" class="align-self-start" severity="secondary" [outlined]="true"
              (click)="lerCarteira()">
              <span pButtonLabel>Tentar de novo</span>
            </button>
          }
        </div>
      }
    </ng-template>
  `,
})
export class FichaItemAdicionarDialogComponent implements OnInit {
  private readonly configuracao = inject(FichaBusinessService);
  protected efeitoEspecialDe(descricao: string | null | undefined) {
    return separarEfeitoEspecial(descricao).especial;
  }
  /** A configuração abre no jogo do topo, que pode não ser o da ficha */
  protected irParaOJogoDaFicha(): void {
    this.configuracao.irParaConfiguracaoDoJogo(this.jogoId());
  }

  visivel = model.required<boolean>();
  /** De quem é a mochila: sem ela não há compra */
  fichaId = input(0);
  jogoId = input.required<number>();
  isMestre = input.required<boolean>();
  salvando = input(false);

  /** Peso e limite de agora; nulo com Peso e carga desligados */
  carga = input<Carga | null>(null);

  adicionarKit = output<KitEscolhido>();
  adicionarItem = output<AdicionarFichaItemRequest>();
  adicionarCustomizado = output<AdicionarFichaItemCustomizadoRequest>();
  /** Com um envio no ar, a pessoa foi para outra tela: a resposta não fecha mais a janela */
  outraTela = output<void>();

  private configApi = inject(ConfigApiService);
  private readonly compras = inject(ComprasPendentes);

  protected readonly abas = [
    { rotulo: 'Itens', valor: 'ITENS' },
    { rotulo: 'Kits', valor: 'KITS' },
  ];
  protected aba = signal<'ITENS' | 'KITS'>('ITENS');
  private readonly kitsDoJogo = signal<KitConfig[]>([]);
  protected readonly kits = this.kitsDoJogo.asReadonly();
  protected kitAberto = signal<number | null>(null);

  /** Cada kit com o que a lista diz dele e, para quem vai receber, a conta do peso */
  protected kitsNaTela = computed(() => {
    const porId = new Map(this.todosItens().map((i) => [i.id, i]));
    const fechadas = new Set(this.raridades().filter((r) => !r.podeJogadorAdicionar).map((r) => r.id));
    return this.kits().map((kit) => {
      const trancada = kit.pecas.map((p) => porId.get(p.itemConfigId)).find((i) => i && fechadas.has(i.raridadeId));
      const reservada = kit.pecas.map((p) => porId.get(p.itemConfigId)).find((i) => i?.soOMestreEntrega);
      const motivo = this.isMestre() || kit.jogadorPodeAbrir
        ? ''
        : trancada ? `Só o Mestre: ${trancada.nome} é ${trancada.raridadeNome}.`
          : reservada ? `Só o Mestre entrega este item: ${reservada.nome}.`
            : 'Só o Mestre pode entregar este kit.';
      const pecas = kit.pecas.map((p) => ({ ...p, item: porId.get(p.itemConfigId) }));
      return { ...kit, pecas, motivo, ...this.contaDoPeso(kit.pesoTotal) };
    });
  });

  private contaDoPeso(pesoDoKit: number): { mochila: string; aviso: string } {
    const carga = this.carga();
    if (!carga || !this.comPeso()) return { mochila: '', aviso: '' };
    const { limite, temFaixas } = carga;
    const peso = Math.round((carga.peso + pesoDoKit) * 100) / 100;
    const de = limite > 0 ? ` de ${KG.format(limite)}` : '';
    const mochila = `Mochila: ${KG.format(carga.peso)}${de} kg. Com o kit: ${KG.format(peso)} kg.`;
    if (limite <= 0 || peso <= limite) return { mochila, aviso: '' };

    const faixas = this.dadosDoJogo()?.['faixasCarga'] as FaixaCarga[] | undefined;
    // Sem as faixas não dá para dizer o que cai, só que passou
    if (temFaixas && !faixas) return { mochila, aviso: 'Com o kit passa do limite.' };
    const faixa = [...(faixas ?? [])]
      .sort((a, b) => b.aPartirDe - a.aPartirDe)
      // Em centésimos inteiros, como o servidor: 0,82 × 150% dá 1,2299… em ponto flutuante
      .find((f) => Math.round(peso * 100) * 100 > Math.round(limite * 100) * f.aPartirDe);
    const aviso = avisoDaCarga({
      peso,
      limite,
      temFaixas,
      faixa: faixa
        ? {
            ...faixa,
            penalidades: faixa.penalidades.filter((p) => {
              const parte = PARTE_DO_ALVO[p.alvo];
              return !parte || this.partes.ligada(parte, this.jogoId());
            }),
          }
        : null,
      aliviar: faixa ? Math.round((peso - (limite * faixa.aPartirDe) / 100) * 100) / 100 : null,
    });
    return { mochila, aviso: aviso ?? '' };
  }

  private deixarEnvioParaTras(): void {
    if (this.salvando()) this.outraTela.emit();
  }

  protected trocarAba(aba: 'ITENS' | 'KITS'): void {
    this.deixarEnvioParaTras();
    this.aba.set(aba);
    // As faixas de carga vêm no pacote de regras
    if (aba === 'KITS') this.carregarApoioDoDetalhe();
  }

  protected abrirKit(id: number): void {
    this.deixarEnvioParaTras();
    this.forma.set('GANHEI');
    this.kitAberto.update((aberto) => (aberto === id ? null : id));
  }

  protected confirmarKit(kit: KitConfig): void {
    const conta = this.cobrancaDoKit(kit);
    if (conta?.impedimento) return;
    this.adicionarKit.emit({
      kitId: kit.id,
      nome: kit.nome,
      itens: kit.pecas.reduce((soma, p) => soma + p.quantidade, 0),
      ...(conta?.cobra
        ? { compra: this.compra(`kit:${kit.id}`, `Compra feita: ${kit.nome} por ${NUMERO.format(conta.total)} de ${conta.moeda}.`) }
        : {}),
    });
  }

  private compra(oQue: string, aviso: string): Compra {
    return { forma: 'COMPREI', compraId: this.compras.id(`${this.fichaId()}:${oQue}`, aviso) };
  }

  /** `null` ainda não veio */
  protected readonly carteira = signal<Carteira | 'erro' | null>(null);
  protected readonly forma = signal<FormaDePegar>('GANHEI');
  /** O Mestre não tem modo: dá ou cobra */
  private readonly modo = computed(() => (this.isMestre() ? 'LIVRE' : this.partes.modoPegarItem(this.jogoId())));
  protected readonly formas = computed(() => [
    { rotulo: this.isMestre() ? 'Dar' : 'Ganhei', valor: 'GANHEI' },
    { rotulo: this.isMestre() ? 'Cobrar' : 'Comprei', valor: 'COMPREI' },
  ]);
  /** O item entra sem descontar nada */
  protected readonly ganha = computed(() => this.modo() !== 'PAGANDO' && !(this.kitAberto() !== null && this.forma() === 'COMPREI'));

  protected readonly cobranca = computed(() => {
    const item = this.itemSelecionado();
    if (!item) return null;
    return this.cobrar(item.valor == null ? null : item.valor * this.quantidade(), item.nome);
  });

  protected cobrancaDoKit(kit: KitConfig): Cobranca | null {
    const semPreco = kit.pecas.find((p) => p.valor == null)?.nome ?? kit.nome;
    return this.cobrar(kit.valorTotal, semPreco);
  }

  /** Nulo: nada de dinheiro na tela, e o pedido vai como sempre foi */
  private cobrar(total: number | null, semPreco: string): Cobranca | null {
    const pagando = this.modo() === 'PAGANDO';
    const carteira = this.carteira();
    const lida = carteira && carteira !== 'erro' ? carteira : null;
    const moeda = lida?.moedas.find((m) => m.precoCatalogo);
    const nada = { escolhe: false, cobra: pagando, frase: '', total: 0, moeda: '' };
    if (pagando) {
      if (!lida) {
        return { ...nada, impedimento: carteira === 'erro' ? 'Não foi possível carregar o dinheiro.' : 'Carregando o dinheiro…' };
      }
      if (!moeda) return { ...nada, impedimento: 'Este jogo não tem moeda para os preços.' };
      if (total === null) return { ...nada, impedimento: `${semPreco} não tem preço. Peça ao Mestre.` };
    }
    // Servidor antigo não diz `podeSomar`, e não sabe cobrar
    if (!moeda || total === null || lida!.podeSomar === undefined) return pagando ? { ...nada, impedimento: 'Este jogo não tem moeda para os preços.' } : null;

    const cobra = pagando || this.forma() === 'COMPREI';
    if (!cobra) return { ...nada, escolhe: true, cobra, impedimento: '' };
    const tem = moeda.quantidade;
    const temOutra = lida!.moedas.some((m) => m !== moeda && m.quantidade > 0);
    const quemTem = this.isMestre() ? 'O personagem tem' : 'Você tem';
    const sobra = !pagando && tem >= total ? ` Sobram ${NUMERO.format(tem - total)}.` : '';
    return {
      escolhe: !pagando,
      cobra,
      frase: `Custa ${NUMERO.format(total)} de ${moeda.nome}. ${quemTem} ${NUMERO.format(tem)}.${sobra}`,
      impedimento: tem < total ? `Faltam ${NUMERO.format(total - tem)} de ${moeda.nome}.${temOutra ? ' Troque as outras moedas no Dinheiro.' : ''}` : '',
      total,
      moeda: moeda.nome,
    };
  }

  protected lerCarteira(): void {
    if (!this.fichaId()) return;
    this.injector.get(CarteiraApiService).obter(this.fichaId()).subscribe({
      next: (carteira) => this.carteira.set(carteira),
      error: () => this.carteira.set('erro'),
    });
  }

  protected todosItens = signal<ItemConfigResumo[]>([]);
  protected totalNoJogo = signal(0);
  protected raridades = signal<RaridadeItemConfig[]>([]);
  protected carregando = signal(false);
  protected falhou = signal(false);

  protected filtroNome = signal('');
  protected filtroTipo = signal<string | null>(null);

  protected itemSelecionado = signal<ItemConfigResumo | null>(null);
  /** Peça de um kit aberta só para ler */
  protected pecaVista = signal<{ item: ItemConfigResumo; kit: string } | null>(null);
  protected itemNaTela = computed(() => this.itemSelecionado() ?? this.pecaVista()?.item ?? null);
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
  protected readonly moedas = signal<MoedaConfig[]>([]);
  private leituraDoItem?: Subscription;
  private apoioPedido = false;

  /** O que o item faz, o que exige e quanto custa, antes de adicionar */
  protected detalhe = computed(() => {
    const item = this.itemNaTela();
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

  /** O jogador abre no que pode pegar */
  protected readonly soOsMeus = signal(true);
  protected readonly filtrosDeQuemPega = [
    { rotulo: 'Posso pegar', valor: true },
    { rotulo: 'Todos', valor: false },
  ];
  protected readonly temTrancado = computed(() => this.todosItens().some((item) => !this.podeAdicionarItem(item)));
  private readonly itensDaBusca = computed(() => {
    const nome = this.filtroNome().toLowerCase().trim();
    const tipo = this.filtroTipo();
    return this.todosItens().filter(
      (item) => (!nome || item.nome.toLowerCase().includes(nome)) && (!tipo || item.tipoNome === tipo),
    );
  });
  protected itensFiltrados = computed(() =>
    this.itensDaBusca().filter((item) => !this.soOsMeus() || this.podeAdicionarItem(item)));
  /** Quantos a busca achou, quando nenhum dá para pegar */
  protected readonly soTrancados = computed(() => (this.itensFiltrados().length ? 0 : this.itensDaBusca().length));

  protected faltaNoProprio = computed(() => {
    if (!this.proprioNome().trim()) return 'Dê um nome ao item';
    return this.proprioRaridadeId() == null ? 'Escolha a raridade' : '';
  });

  constructor() {
    // Do item escolhido, do item próprio e da peça do kit se volta à lista, e não para fora da janela
    const foraDaLista = () => !!this.itemSelecionado() || this.proprio() || !!this.pecaVista();
    passosNoVoltar(() => (this.visivel() && foraDaLista() ? 1 : 0), () => this.voltarALista());
    // Envio que terminou com a janela aberta não deu certo: o dinheiro pode ter mudado
    let enviando = false;
    effect(() => {
      const agora = this.salvando();
      if (enviando && !agora) untracked(() => this.lerCarteira());
      enviando = agora;
    });
  }

  ngOnInit(): void {
    this.carregar();
    this.lerCarteira();
    // Sem resposta (ou servidor sem kits) a janela fica como era
    this.configApi.listKits(this.jogoId(), new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true)).subscribe({
      next: (kits) => this.kitsDoJogo.set(kits),
      error: () => this.kitsDoJogo.set([]),
    });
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

  protected readonly bloqueado = (item: ItemConfigResumo): boolean => !this.podeAdicionarItem(item);

  /** O que o item dá pode ser segredo: a frase não diz por quê */
  protected soPeloMestre(item: ItemConfigResumo): boolean {
    return !this.isMestre() && !!item.soOMestreEntrega;
  }

  protected podeAdicionarItem(item: ItemConfigResumo): boolean {
    if (this.isMestre()) return true;
    if (item.soOMestreEntrega) return false;
    return this.raridades().find((r) => r.id === item.raridadeId)?.podeJogadorAdicionar ?? false;
  }

  private readonly injector = inject(Injector);
  /** O que rola é o miolo do diálogo, que o app anexa ao `body`: vem do próprio toque */
  private lista: Element | null = null;
  private rolagemDaLista = 0;

  /** Na confirmação de um item e no item próprio, volta à lista; na lista ou enviando, fecha a janela */
  protected cancelar(): void {
    if (!this.salvando() && (this.itemSelecionado() || this.proprio())) this.voltarALista();
    else this.visivel.set(false);
  }

  protected voltarALista(): void {
    this.deixarEnvioParaTras();
    this.itemSelecionado.set(null);
    this.pecaVista.set(null);
    this.proprio.set(false);
    afterNextRender(
      () => {
        if (this.lista) this.lista.scrollTop = this.rolagemDaLista;
      },
      { injector: this.injector },
    );
  }

  private guardarRolagem(toque?: Event): void {
    this.lista = (toque?.target as Element | undefined)?.closest('.p-dialog-content') ?? null;
    this.rolagemDaLista = this.lista?.scrollTop ?? 0;
  }

  protected selecionarItem(item: ItemConfigResumo, toque: Event): void {
    this.guardarRolagem(toque);
    this.itemSelecionado.set(item);
    this.forma.set('GANHEI');
    this.quantidade.set(1);
    this.notas.set('');
    this.carregarApoioDoDetalhe();
    this.carregarDetalhe(item.id);
  }

  protected verPeca(item: ItemConfigResumo, kit: string, toque: Event): void {
    this.deixarEnvioParaTras();
    this.guardarRolagem(toque);
    this.pecaVista.set({ item, kit });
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

  protected abrirProprio(toque?: Event): void {
    this.guardarRolagem(toque);
    this.proprio.set(true);
    this.quantidade.set(1);
    this.notas.set('');
    const raridades = this.raridades();
    this.proprioRaridadeId.set(raridades.length === 1 ? raridades[0].id : null);
  }

  protected confirmarAdicao(): void {
    const item = this.itemSelecionado();
    const conta = this.cobranca();
    if (!item || conta?.impedimento) return;
    const quantidade = this.quantidade();
    this.adicionarItem.emit({
      itemConfigId: item.id,
      quantidade,
      notas: this.notas() || undefined,
      forcarAdicao: false,
      ...(conta?.cobra
        ? this.compra(`item:${item.id}:${quantidade}`, `Compra feita: ${item.nome} por ${NUMERO.format(conta.total)} de ${conta.moeda}.`)
        : {}),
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
