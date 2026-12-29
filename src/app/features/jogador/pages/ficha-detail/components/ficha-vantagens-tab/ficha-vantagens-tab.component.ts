import { requisitoPorCumprir, situacaoParaOMestre } from '@shared/requisitos/irregular';
import { FichaResumo, semLimiteDePontos } from '@core/models/ficha.model';
import { Ficha } from '@core/models/ficha.model';
import { of } from 'rxjs';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  DestroyRef,
  effect,
  Injector,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, Observable, Subscription, tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TagModule } from 'primeng/tag';
import { SkeletonModule } from 'primeng/skeleton';

import { DadoVantagem, FichaVantagemResponse, VantagemDisponivel } from '@core/models/ficha.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { DadosDoJogo, Outra } from '@core/calculo/progressao-vantagem';
import { custoAposBaixar } from '@core/calculo/calculo-ficha';
import { LeituraProgressao, ProgressaoVantagemService } from '@core/services/business/progressao-vantagem.service';
import { NgTemplateOutlet } from '@angular/common';
import { cartaoDe, devolverFoco } from '@shared/components/progressao/devolver-foco';
import { ProgressaoNivelComponent } from '@shared/components/progressao/progressao-nivel.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { BarraSaldoComponent } from '@shared/components/barra-saldo/barra-saldo.component';
import { semAcento } from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import { descricaoAlemDaConta, efeitosEmTexto } from '@shared/components/desvantagem/desvantagem';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { GAVETA } from '@shared/gaveta/gaveta';
import { Doadores, lerDoadores, quemDeu } from '../../../quem-deu';
import { StepVantagensComponent } from '../../../ficha-form/steps/step-vantagens/step-vantagens.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { nivelDaCompra, pelosItens, soAsCompradas, soDoItem, textoDaElevada } from '@shared/utils/pelos-itens';

type Filtro = 'todas' | 'subir' | 'maximo';

interface Linha {
  id: number;
  nome: string;
  config: VantagemConfig | null;
  situacao: VantagemDisponivel | null;
  minha: FichaVantagemResponse;
  insolitus: boolean;
  desvantagem: boolean;
  exclusiva: string | null;
  /** Só vem de item: nada nela se compra, baixa ou revoga */
  emprestada: boolean;
  /** O nível pago, sobre o qual os botões agem */
  comprado: number;
}

const pontos = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;
const INSOLITUS = 'Insólitus';
const DESVANTAGENS = 'Desvantagens';
import { EditarNoCadastroComponent } from '@shared/components/editar-no-cadastro/editar-no-cadastro.component';
const ORIGENS: Record<string, string> = {
  JOGADOR: 'Comprada',
  MESTRE: 'Dada pelo Mestre',
  SISTEMA: 'Da classe ou raça',
};

const posicaoDoGrupo = (titulo: string) => [INSOLITUS, DESVANTAGENS].indexOf(titulo) + 1;

/**
 * Aba de vantagens da ficha: ler, subir de nível e comprar sem sair dela.
 * Custo e motivo vêm do servidor; a tela só cruza o custo com o saldo.
 * O erro de gravação é mostrado pelo interceptor HTTP.
 */
@Component({
  selector: 'app-ficha-vantagens-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EditarNoCadastroComponent,
    VOLTAR_FECHA,
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    IconFieldModule,
    InputIconModule,
    GAVETA,
    InputTextModule,
    MessageModule,
    RadioButtonModule,
    SelectButtonModule,
    SelectModule,
    SkeletonModule,
    TagModule,
    AjudaComponent,
    BarraAcoesComponent,
    BarraSaldoComponent,
    DetalheGavetaComponent,
    EmptyStateComponent,
    StepVantagensComponent,
    ProgressaoNivelComponent,
  ],
  providers: [ConfirmationService],
  styles: `
    :host {
      display: block;
    }

    :host ::ng-deep .p-button,
    :host ::ng-deep input.p-inputtext {
      min-height: 44px;
    }

    :host ::ng-deep input.p-inputtext {
      font-size: 16px;
    }

    .busca {
      display: block;
      max-width: 320px;
    }

    .linha {
      display: flex;
      align-items: center;
      width: 100%;
      min-height: 64px;
      padding-inline: 0;
      border: 0;
      border-bottom: 1px solid var(--p-content-border-color);
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .linha:focus-visible {
      outline: 2px solid var(--p-primary-color);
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

    .opcao {
      border-bottom: 1px solid var(--p-content-border-color);
    }

    :host ::ng-deep .nivel .p-button {
      min-width: 44px;
    }

    .opcao-nome {
      min-height: 56px;
      cursor: pointer;
    }
  `,
  template: `
    <div class="flex flex-column gap-3">
      @if (carregando()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) {
            <p-skeleton height="4rem" />
          }
        </div>
      } @else if (falhou()) {
        <div role="alert">
          <app-empty-state
            icon="pi pi-exclamation-circle"
            message="Não foi possível carregar as vantagens"
            description="Confira a conexão e tente de novo."
            actionLabel="Tentar novamente"
            (action)="carregar()"
          />
        </div>
      } @else {
        <app-barra-saldo tipo="vantagem" ajuda="vantagens.saldo" [restantes]="saldo()" [total]="total()" [semLimite]="semLimite()" />
          @if (!tela.celular()) {
            <div class="flex align-items-center gap-2 flex-wrap">
              @if (isMestre()) {
                <p-button label="Conceder Insólitus" icon="pi pi-gift" severity="secondary" [outlined]="true" (onClick)="abrirConcessao()" />
                @if (temDesvantagemNoJogo()) {
                  <p-button label="Dar desvantagem" severity="secondary" [outlined]="true" (onClick)="abrirDesvantagem()" />
                }
              }
              @if (podeAumentarNivel()) {
                <p-button label="Comprar vantagem" icon="pi pi-plus" [disabled]="!!motivoSemComprar()" (onClick)="compraAberta.set(true)" />
              }
            </div>
          }
        @if (tela.celular() && isMestre() && temDesvantagemNoJogo()) {
          <p-button label="Dar desvantagem" severity="secondary" [outlined]="true" [fluid]="true" (onClick)="abrirDesvantagem()" />
        }
        @if (!tela.celular() && podeAumentarNivel() && motivoSemComprar(); as motivo) {
          <small class="text-color-secondary">{{ motivo }}</small>
        }
        @if (comNivel().length) {
          <p-selectbutton
            [options]="filtros()" optionLabel="rotulo" optionValue="id"
            [allowEmpty]="false" [fluid]="true" ariaLabelledBy="filtro-vantagens"
            [ngModel]="filtro()" (ngModelChange)="filtro.set($event)"
          >
            <ng-template #item let-opcao>
              <span class="flex flex-column align-items-center text-center line-height-2">
                <span class="text-sm">{{ opcao.rotulo }}</span>&ngsp;
                <span class="font-bold">{{ opcao.total }}</span>
              </span>
            </ng-template>
          </p-selectbutton>
          <span id="filtro-vantagens" class="hidden">Quais vantagens mostrar</span>
        }

        @if (linhas().length > 8) {
          <p-iconfield class="busca">
            <p-inputicon styleClass="pi pi-search" />
            <input
              pInputText
              type="search"
              class="w-full"
              placeholder="Buscar vantagem"
              aria-label="Buscar vantagem"
              [value]="busca()"
              (input)="busca.set($any($event.target).value)"
            />
          </p-iconfield>
        }

        @if (linhas().length === 0) {
          <app-empty-state
            icon="pi pi-star"
            message="Nenhuma vantagem ainda"
            description="Vantagens são talentos que o personagem compra com pontos."
          />
        } @else if (grupos().length === 0 && !busca().trim()) {
          <p class="text-color-secondary text-center m-0 py-4" role="status">
            {{ filtro() === 'maximo' ? 'Nenhuma no nível máximo ainda.' : 'Nenhuma pode subir agora. Em Todas, cada uma diz o que falta.' }}
          </p>
        } @else if (grupos().length === 0) {
          <app-empty-state
            icon="pi pi-search"
            [message]="'Nenhuma vantagem com “' + busca() + '”'"
            actionLabel="Limpar busca"
            (action)="busca.set('')"
          />
        }

        <div class="grid m-0 lg:-mx-2">
          @for (grupo of grupos(); track grupo.titulo) {
            <section class="col-12 lg:col-6 px-0 lg:px-2 py-0 mb-4">
              <h2 class="text-2xl font-semibold m-0">{{ grupo.titulo }}</h2>
              <ul class="list-none p-0 m-0">
                @for (linha of grupo.linhas; track linha.id) {
                  <li>
                    <button type="button" class="linha py-2 gap-3" (click)="selecionada.set(linha.id)">
                      <span class="flex-1 min-w-0 flex flex-column gap-2 quebra">
                        <span class="text-xl font-semibold">{{ linha.nome }}</span>
                        @if (linha.desvantagem) {
                          <span><p-tag severity="danger" value="Desvantagem" /></span>
                          @for (efeito of efeitos(linha); track $index) {
                            <span class="font-semibold" [style.color]="efeito.penalidade ? 'var(--app-perda)' : null">{{
                              efeito.texto
                            }}</span>
                          }
                        }
                        @for (d of linha.minha.dados; track d.nome) {
                          <span class="flex flex-column" data-testid="dado">
                            <span><strong class="text-2xl">{{ d.dado }}</strong> · {{ d.nome }}</span>
                            @if (d.proximoDado) {
                              <span class="text-sm text-color-secondary">{{ proximoDoDado(linha, d) }}</span>
                            }
                          </span>
                        }
                        @if (apoio(linha); as dados) {
                          <span class="text-sm text-color-secondary">{{ dados }}</span>
                        }
                        @if (doItem(linha); as texto) {
                          <span class="text-sm text-color-secondary">{{ texto }}</span>
                        }
                        @if (proximo(linha); as passo) {
                          <span data-testid="proximo" class="flex align-items-center gap-2" [class.font-semibold]="passo.pode" [class.text-color-secondary]="!passo.pode">
                            <i [class]="passo.icone" aria-hidden="true"></i>
                            <span>{{ passo.texto }}</span>
                          </span>
                        }
                        @if (descricaoDoEfeito(linha) || linha.config?.descricao; as texto) {
                          <span class="resumo text-sm text-color-secondary">{{ texto }}</span>
                        }
                        @if (linha.situacao?.irregular) {
                          <p-message severity="warn" icon="pi pi-exclamation-triangle">
                            @if (requisitoPorCumprir(linha.situacao, isMestre()); as falta) {
                              {{ falta }}
                            } @else {
                              Saiu do perfil do personagem e impede a conclusão. Peça ao Mestre para removê-la.
                            }
                          </p-message>
                        }
                      </span>
                      <i class="pi pi-chevron-right text-color-secondary" aria-hidden="true"></i>
                    </button>
                  </li>
                }
              </ul>
            </section>
          }
        </div>
      }
    </div>

    @if (acaoPrincipal(); as principal) {
      @if (tela.celular() && ativa() && !carregando() && !falhou()) {
        <app-barra-acoes [principal]="principal" [secundaria]="acaoSecundaria()" />
      }
    }

    <p-drawer
      position="bottom"
      appendTo="body"
      [header]="detalhe()?.nome ?? ''"
      ariaCloseLabel="Fechar"
      [style]="{ height: 'auto', maxHeight: '85dvh' }"
      [modal]="true"
      [blockScroll]="true"
      [visible]="detalhe() !== null"
      (visibleChange)="$event || selecionada.set(null)"
    >
      <ng-template #content>
        @if (detalhe(); as linha) {
          <div class="flex flex-column gap-3 quebra" tabindex="-1">
            <div class="flex flex-wrap align-items-center column-gap-3">
              <span>{{ nivelEscrito(linha) }}</span>
              @if (linha.desvantagem) {
                @if (linha.minha.pontosDevolvidos) {
                  <span>Devolveu {{ emPontos(linha.minha.pontosDevolvidos) }}</span>
                }
              } @else if (!linha.insolitus && !linha.emprestada) {
                <span>{{ gasto(linha) }}</span>
              }
              @if (linha.exclusiva) {
                <span>{{ linha.exclusiva }}</span>
              }
              @if (origem(linha); as de) {
                <span class="flex align-items-center">{{ de }} <app-ajuda chave="vantagens.origem" /></span>
              }
            </div>
            @if (linha.desvantagem) {
              @for (efeito of efeitos(linha); track $index) {
                <span class="font-semibold" [style.color]="efeito.penalidade ? 'var(--app-perda)' : null">{{ efeito.texto }}</span>
              }
            }
            @if (linha.config?.descricao) {
              <p class="m-0 line-height-3">{{ linha.config!.descricao }}</p>
            }
            @if (descricaoDoEfeito(linha); as efeito) {
              <div>
                <h3 class="text-xl font-semibold m-0 mb-2">O que dá</h3>
                <p class="m-0 line-height-3">{{ efeito }}</p>
              </div>
            }
            @if (linha.situacao?.irregular) {
              <p-message severity="warn">
                @if (requisitoPorCumprir(linha.situacao, isMestre()); as falta) {
                  {{ falta }}
                } @else {
                  Saiu do perfil do personagem e impede a conclusão. Peça ao Mestre para removê-la, ou volte à raça ou
                  classe anterior.
                }
              </p-message>
            }

            @if (!linha.emprestada && linha.config; as config) {
              <app-progressao-nivel
                [config]="config"
                [nivelAtual]="linha.comprado"
                [custoPago]="linha.minha.custoPago"
                [origem]="linha.minha.origem"
                [custoProximo]="linha.situacao?.custoProximoNivel"
                [leitura]="leitura()"
                [dadosDoJogo]="dadosDoJogo()"
                [modo]="modoCusto()"
                [outras]="vantagensDaFicha()"
                [comEscada]="true"
              />
            }

            @if (rascunho() && comControles(linha)) {
              <div class="nivel flex flex-column gap-1">
                <div class="flex align-items-center gap-2">
                  @if (podeBaixar(linha)) {
                    <ng-container *ngTemplateOutlet="baixarBotao; context: { $implicit: linha }" />
                  }
                  <span class="font-semibold white-space-nowrap">Nível {{ linha.minha.nivelAtual }} de {{ linha.minha.nivelMaximo }}</span>
                  @if (podeAumentarNivel()) {
                    <p-button
                      icon="pi pi-plus"
                      data-acao="mais"
                      [outlined]="true"
                      [ariaLabel]="'Subir ' + linha.nome + ' para o nível ' + (linha.comprado + 1)"
                      [loading]="fazendo(linha, 'mais')"
                      [disabled]="emAndamento() !== null || !podeSubir(linha) || !!motivoSemSubir(linha).length"
                      (onClick)="pedirSubida(linha, $event)"
                    />
                  }
                </div>
                @if (podeSubir(linha)) {
                  @for (motivo of motivoSemSubir(linha); track motivo) {
                    <small class="text-color-secondary">{{ motivo }}</small>
                  }
                }
              </div>
            } @else {
              @if (podeSubir(linha)) {
                <div class="flex flex-column gap-1">
                  <div class="flex align-items-center gap-1">
                    <p-button
                      class="flex-1"
                      [fluid]="true"
                      icon="pi pi-arrow-up"
                      [label]="rotuloSubir(linha)"
                      [loading]="emAndamento() === linha.id"
                      [disabled]="emAndamento() !== null || !!motivoSemSubir(linha).length"
                      (onClick)="pedirSubida(linha)"
                    />
                    @if (!linha.desvantagem) {
                      <app-ajuda [chave]="chaveDoCusto()" />
                    }
                  </div>
                  @for (motivo of motivoSemSubir(linha); track motivo) {
                    <small class="text-color-secondary">{{ motivo }}</small>
                  }
                </div>
              }
              @if (isMestre() && comControles(linha)) {
                <div class="nivel flex">
                  <ng-container *ngTemplateOutlet="baixarBotao; context: { $implicit: linha }" />
                </div>
              }
            }
            @if (linha.desvantagem) {
              @if (podeRetirar(linha)) {
                <p-button
                  label="Retirar"
                  severity="secondary"
                  [text]="true"
                  [fluid]="true"
                  [loading]="revogando()"
                  (onClick)="pedirRevogacao(linha)"
                />
              }
            } @else if (!isMestre() && rascunho() && podeRetirar(linha)) {
              <p-button
                label="Retirar"
                severity="secondary"
                [text]="true"
                [fluid]="true"
                [loading]="revogando()"
                (onClick)="pedirRevogacao(linha)"
              />
            } @else if (isMestre() && !linha.emprestada) {
              <p-button
                label="Revogar"
                icon="pi pi-trash"
                severity="secondary"
                [text]="true"
                [fluid]="true"
                [loading]="revogando()"
                (onClick)="pedirRevogacao(linha)"
              />
            }
            @if (linha.minha.pelosItens?.length) {
              @if (linha.emprestada) {
                <p class="m-0 text-sm text-color-secondary">
                  Sai da ficha quando o item for desequipado. Não gasta pontos e não cumpre requisito de outra vantagem ou item.
                </p>
              }
              <p-button label="Ver o item" severity="secondary" [outlined]="true" [fluid]="true" (onClick)="irAoItem()" />
            }
            <app-editar-no-cadastro [jogoId]="jogoId()" tela="vantagens" [nome]="linha.config?.nome ?? null" />
          </div>
        }
      </ng-template>
    </p-drawer>

    <ng-template #baixarBotao let-linha>
      <p-button
        icon="pi pi-minus"
        data-acao="menos"
        severity="secondary"
        [outlined]="true"
        [ariaLabel]="'Baixar ' + linha.nome + (linha.comprado > 1 ? ' para o nível ' + (linha.comprado - 1) : '')"
        [loading]="fazendo(linha, 'menos')"
        [disabled]="emAndamento() !== null || linha.comprado <= 1"
        (onClick)="pedirBaixa(linha, $event)"
      />
    </ng-template>

    <p-dialog
      #compra
      header="Comprar vantagem"
      [visible]="compraAberta()"
      (visibleChange)="$event || aoFecharCompra(compra)"
      [modal]="true"
      [closable]="!comprando()"
      [closeOnEscape]="!comprando()"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '56rem', maxWidth: '95vw' }"
      appendTo="body"
    >
      @if (compraAberta()) {
        <app-step-vantagens
          [fichaId]="fichaId()"
          [jogoId]="jogoId()"
          [pontosDisponiveis]="saldo()"
          (pontosAtualizados)="aoComprar($event)"
          (comprando)="comprando.set($event)"
        />
      }
      <ng-template #footer>
        <p-button label="Fechar" severity="secondary" [outlined]="true" [disabled]="comprando()" (onClick)="fecharCompra()" />
      </ng-template>
    </p-dialog>

    <p-dialog
      header="Conceder Insólitus"
      [visible]="concessaoAberta()"
      (visibleChange)="concessaoAberta.set($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '38rem', maxWidth: '95vw' }"
      appendTo="body"
    >
      <div class="flex flex-column gap-2">
        <div class="flex align-items-center gap-1 text-color-secondary">
          <span>Sem custo de pontos.</span>
          <app-ajuda chave="vantagens.insolitus" />
        </div>
        @if (paraConceder().length === 0) {
          <app-empty-state icon="pi pi-gift" [message]="textoSemInsolitus()" />
          <a pButton routerLink="/mestre/config/vantagens" (click)="irParaOJogoDaFicha()" class="justify-content-center" severity="secondary" [outlined]="true">
            Cadastrar Insólitus
          </a>
        } @else {
          <input
            pInputText
            type="search"
            class="w-full"
            placeholder="Buscar pelo nome"
            aria-label="Buscar Insólitus"
            [value]="buscaInsolitus()"
            (input)="buscaInsolitus.set($any($event.target).value)"
          />
          @for (v of insolitusFiltrados(); track v.id) {
            <div class="opcao flex align-items-center gap-2">
            <label class="opcao-nome flex flex-1 align-items-center gap-3 py-2 quebra min-w-0" [for]="'insolitus-' + v.id">
              <p-radiobutton
                name="insolitus"
                [inputId]="'insolitus-' + v.id"
                [value]="v.id"
                [ngModel]="escolhido()"
                (ngModelChange)="escolhido.set($event)"
              />
              <span class="flex flex-column min-w-0">
                <span class="font-semibold">{{ v.nome }}</span>
                @if (v.descricaoEfeito) {
                  <span class="resumo text-sm text-color-secondary">{{ v.descricaoEfeito }}</span>
                }
              </span>
            </label>
            <p-button label="Detalhes" severity="secondary" [text]="true" [ariaLabel]="'Detalhes de ' + v.nome"
              (onClick)="verAntes(insolitusFiltrados(), v.id)" />
            </div>
          } @empty {
            <p class="text-color-secondary m-0 py-2">Nenhum Insólitus com esse nome.</p>
          }
        }
      </div>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="concessaoAberta.set(false)" />
        <p-button label="Conceder" icon="pi pi-gift" [disabled]="escolhido() === null" [loading]="concedendo()" (onClick)="conceder()" />
      </ng-template>
    </p-dialog>

    <p-dialog
      header="Dar desvantagem"
      [visible]="dandoAberto()"
      (visibleChange)="$event || fecharDesvantagem()"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '38rem', maxWidth: '95vw' }"
      appendTo="body"
    >
      <div class="flex flex-column gap-2">
        <div class="flex align-items-center gap-1 text-color-secondary">
          <span>Sem custo, e pode devolver pontos.</span>
          <app-ajuda chave="config.vantagem.desvantagem" />
        </div>
        @if (paraDar().length === 0) {
          <p class="m-0">Todas as desvantagens do jogo já foram dadas.</p>
        } @else {
          <label for="desvantagem" class="font-semibold">Desvantagem</label>
          <p-select
            inputId="desvantagem"
            [options]="paraDar()"
            optionLabel="nome"
            optionValue="id"
            [filter]="true"
            filterBy="nome"
            placeholder="Escolha"
            appendTo="body"
            [fluid]="true"
            [ngModel]="escolhida()"
            (ngModelChange)="escolhida.set($event)"
          />
          <p-button class="align-self-start" [label]="escolhida() === null ? 'Ver as desvantagens' : 'Ver detalhes'"
            severity="secondary" [text]="true" (onClick)="verAntes(paraDar(), escolhida())" />
        }
      </div>
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fecharDesvantagem()" />
        <p-button label="Dar" ariaLabel="Dar" [disabled]="escolhida() === null" [loading]="dando()" (onClick)="darDesvantagem()" />
      </ng-template>
    </p-dialog>

    <app-detalhe-gaveta [sobreposta]="true" [jogoId]="jogoId()" tipo="vantagem" [linhas]="vistas()" [itens]="vistas()"
      [indice]="vista()" (indiceMudou)="vista.set($event)" (fechou)="vista.set(null)" />

    <p-confirmdialog key="vantagensAba" [style]="{ width: 'min(28rem, 92vw)' }" />
  `,
})
export class FichaVantagensTabComponent {
  private readonly configuracao = inject(FichaBusinessService);
  /** A configuração abre no jogo do topo, que pode não ser o da ficha */
  protected irParaOJogoDaFicha(): void {
    this.configuracao.irParaConfiguracaoDoJogo(this.jogoId());
  }

  private fichasApi = inject(FichasApiService);
  private configApi = inject(ConfigApiService);
  private toastService = inject(ToastService);
  private confirmationService = inject(ConfirmationService);
  private destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  fichaId = input.required<number>();
  jogoId = input.required<number>();

  private readonly regrasDoJogo = inject(PartesJogoService);
  protected readonly chaveDoCusto = computed(() =>
    this.regrasDoJogo.modoCusto(this.jogoId()) === 'POR_NIVEL'
      ? ('vantagens.custoPorNivel' as const)
      : ('vantagens.custo' as const),
  );
  private readonly progressao = inject(ProgressaoVantagemService);
  /** Retrato da ficha para o "de → para"; sem ele a gaveta mostra só o que o nível soma */
  protected readonly leitura = signal<LeituraProgressao | null>(null);
  private lendoProgressao?: Subscription;
  protected readonly modoCusto = computed(() => this.regrasDoJogo.modoCusto(this.jogoId()));
  protected readonly dadosDoJogo = computed<DadosDoJogo>(
    () => this.leitura()?.dadosDoJogo ?? {
      dadosProspeccao: [],
      ligada: (parte) => this.regrasDoJogo.ligada(parte, this.jogoId()),
    },
  );
  protected readonly vantagensDaFicha = computed<Outra[]>(() =>
    this.linhas().flatMap((l) =>
      l.config ? [{ config: l.config, nivel: l.minha.nivelAtual, itens: l.minha.pelosItens }] : []));
  isMestre = input(false);
  /** Quem pode editar a ficha compra e sobe de nível */
  podeAumentarNivel = input(false);
  /** Falso enquanto a aba está escondida: não carrega nem mostra a barra */
  ativa = input(true);

  /** Comprou, subiu, concedeu ou revogou: quem mostra o resumo deve relê-lo */
  vantagensAlteradas = output<void>();
  /** "Ver o item": quem segura as abas leva à Mochila */
  verItem = output<void>();

  protected readonly carregando = signal(true);
  protected readonly falhou = signal(false);
  protected readonly requisitoPorCumprir = requisitoPorCumprir;
  protected readonly busca = signal('');
  protected readonly selecionada = signal<number | null>(null);
  protected readonly emAndamento = signal<number | null>(null);
  protected readonly revogando = signal(false);
  protected readonly compraAberta = signal(false);
  protected readonly comprando = signal(false);
  protected readonly concessaoAberta = signal(false);
  protected readonly concedendo = signal(false);
  protected readonly escolhido = signal<number | null>(null);
  protected readonly buscaInsolitus = signal('');
  protected readonly dandoAberto = signal(false);
  protected readonly dando = signal(false);
  protected readonly escolhida = signal<number | null>(null);
  /** O detalhe visto antes de conceder ou dar: não mexe na escolha */
  protected readonly vistas = signal<VantagemConfig[]>([]);
  protected readonly vista = signal<number | null>(null);
  /** Muda ao abrir e ao fechar: resposta de um diálogo já fechado não mexe no atual */
  private sessao = 0;
  protected readonly rascunho = signal(false);
  private readonly acao = signal<'mais' | 'menos'>('mais');
  private readonly injector = inject(Injector);
  private readonly doadores = signal<Doadores | null>(null);
  private leuDoadores = false;

  private readonly compradas = signal<FichaVantagemResponse[]>([]);
  private readonly disponiveis = signal<VantagemDisponivel[]>([]);
  private readonly configs = signal<VantagemConfig[]>([]);
  protected readonly saldo = signal(0);
  protected readonly semLimite = signal(false);
  protected readonly filtro = signal<Filtro>('todas');
  protected readonly total = computed(() => this.saldo() + this.compradas().reduce((s, v) => s + (v.custoPago ?? 0), 0));
  private readonly fichaNome = signal('');
  private iniciado = false;

  protected readonly linhas = computed<Linha[]>(() => {
    const configs = new Map(this.configs().map((c) => [c.id, c]));
    const mestre = this.isMestre();
    const situacoes = new Map(this.disponiveis().map((d) => [d.vantagemConfigId, mestre ? situacaoParaOMestre(d) : d]));
    // Título tem o bloco dele na aba Ficha
    const vantagens = this.compradas().filter(
      (v) => (configs.get(v.vantagemConfigId)?.tipoVantagem ?? v.tipoVantagem) !== 'TITULO',
    );
    return vantagens.map((minha) => {
      const config = configs.get(minha.vantagemConfigId) ?? null;
      const situacao = situacoes.get(minha.vantagemConfigId) ?? null;
      const de = situacao?.exclusivaDe;
      const partes = de ? [de.racas, de.classes].filter((n) => n.length).map((n) => n.join(' ou ')) : [];
      return {
        id: minha.id,
        nome: config ? minha.nomeVantagem : `${minha.nomeVantagem} (excluído)`,
        config,
        situacao,
        minha,
        insolitus: (config?.tipoVantagem ?? minha.tipoVantagem) === 'INSOLITUS',
        desvantagem: (config?.tipoVantagem ?? minha.tipoVantagem) === 'DESVANTAGEM',
        exclusiva: partes.length ? `Exclusiva: ${partes.join(' + ')}` : null,
        emprestada: soDoItem(minha.id),
        comprado: nivelDaCompra(minha),
      };
    });
  });

  protected proximoDoDado(linha: Linha, d: DadoVantagem): string {
    const outra = d.proximaVantagem && d.proximaVantagem !== linha.minha.nomeVantagem;
    const quando = outra ? `com ${d.proximaVantagem} nível ${d.proximoNivel}` : `no nível ${d.proximoNivel}`;
    return `${quando} vira ${d.proximoDado}`;
  }

  /** Por categoria, com Insólitus e Desvantagens no fim */
  protected readonly grupos = computed(() => {
    const termo = semAcento(this.busca().trim());
    const grupos = new Map<string, Linha[]>();
    for (const linha of this.linhas()) {
      if (termo && !semAcento(linha.nome).includes(termo)) continue;
      if (!this.passaNoFiltro(linha)) continue;
      const titulo = linha.desvantagem
        ? DESVANTAGENS
        : linha.insolitus
          ? INSOLITUS
          : (linha.config?.categoriaNome ?? 'Outras');
      grupos.set(titulo, [...(grupos.get(titulo) ?? []), linha]);
    }
    return [...grupos]
      .sort(([a], [b]) => posicaoDoGrupo(a) - posicaoDoGrupo(b))
      .map(([titulo, linhas]) => ({ titulo, linhas }));
  });

  /** Insólitus e desvantagem não entram: não se sobe gastando ponto */
  protected readonly comNivel = computed(() => this.linhas().filter((l) => !l.insolitus && !l.desvantagem));

  protected readonly filtros = computed(() => {
    const quantas = (id: Filtro) => this.linhas().filter((l) => this.passaNoFiltro(l, id)).length;
    return [
      { id: 'todas' as Filtro, rotulo: 'Todas', total: quantas('todas') },
      ...(this.podeAumentarNivel() ? [{ id: 'subir' as Filtro, rotulo: 'Posso subir agora', total: quantas('subir') }] : []),
      { id: 'maximo' as Filtro, rotulo: 'No máximo', total: quantas('maximo') },
    ];
  });

  private passaNoFiltro(linha: Linha, filtro = this.filtro()): boolean {
    if (filtro === 'todas') return true;
    if (linha.insolitus || linha.desvantagem) return false;
    if (filtro === 'maximo') return linha.minha.nivelAtual >= linha.minha.nivelMaximo;
    return this.podeSubir(linha) && !this.motivoSemSubir(linha).length;
  }

  protected readonly detalhe = computed(() => this.linhas().find((l) => l.id === this.selecionada()) ?? null);

  protected readonly motivoSemComprar = computed(() =>
    !this.semLimite() && this.saldo() <= 0 ? 'Sem pontos de vantagem. Eles chegam ao subir de nível.' : null,
  );

  protected readonly paraConceder = computed(() => {
    const tem = new Set(soAsCompradas(this.compradas()).map((v) => v.vantagemConfigId));
    return this.configs().filter((c) => c.tipoVantagem === 'INSOLITUS' && !tem.has(c.id));
  });
  protected readonly insolitusFiltrados = computed(() => {
    const termo = semAcento(this.buscaInsolitus().trim());
    return this.paraConceder().filter((v) => !termo || semAcento(v.nome).includes(termo));
  });
  protected readonly textoSemInsolitus = computed(() =>
    this.configs().some((c) => c.tipoVantagem === 'INSOLITUS')
      ? 'Todos os Insólitus do jogo já foram concedidos.'
      : 'Nenhum Insólitus cadastrado.',
  );

  protected readonly emPontos = pontos;
  protected efeitos(linha: Linha) {
    return efeitosEmTexto(linha.config?.efeitos);
  }

  protected readonly temDesvantagemNoJogo = computed(() =>
    this.configs().some((c) => c.tipoVantagem === 'DESVANTAGEM'),
  );
  protected readonly paraDar = computed(() => {
    const tem = new Set(soAsCompradas(this.compradas()).map((v) => v.vantagemConfigId));
    return this.configs().filter((c) => c.tipoVantagem === 'DESVANTAGEM' && !tem.has(c.id));
  });

  private readonly acaoComprar = computed<AcaoBarra | null>(() =>
    this.podeAumentarNivel()
      ? {
          id: 'comprar',
          rotulo: 'Comprar vantagem',
          icone: 'pi pi-plus',
          desabilitada: this.motivoSemComprar() ?? undefined,
          executar: () => this.compraAberta.set(true),
        }
      : null,
  );
  private readonly acaoConceder = computed<AcaoBarra | null>(() =>
    this.isMestre()
      ? { id: 'conceder', rotulo: 'Conceder Insólitus', icone: 'pi pi-gift', executar: () => this.abrirConcessao() }
      : null,
  );
  protected readonly acaoPrincipal = computed(() => this.acaoComprar() ?? this.acaoConceder());
  protected readonly acaoSecundaria = computed(() => (this.acaoComprar() ? this.acaoConceder() : null));

  constructor() {
    effect(() => {
      if (!this.ativa() || this.iniciado) return;
      this.iniciado = true;
      untracked(() => this.carregar());
    });
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.falhou.set(false);
    this.ler().subscribe({
      next: () => this.carregando.set(false),
      error: () => {
        this.carregando.set(false);
        this.falhou.set(true);
      },
    });
  }

  private ler(ficha?: Ficha, resumo?: FichaResumo): Observable<unknown> {
    const id = this.fichaId();
    return forkJoin({
      ficha: ficha ? of(ficha) : this.fichasApi.getFicha(id),
      resumo: resumo ? of(resumo) : this.fichasApi.getFichaResumo(id),
      compradas: this.fichasApi.listVantagens(id),
      disponiveis: this.fichasApi.listarVantagensDisponiveis(id),
      configs: this.configApi.listVantagens(this.jogoId()),
    }).pipe(
      tap(({ ficha, resumo, compradas, disponiveis, configs }) => {
        this.semLimite.set(semLimiteDePontos(ficha));
        this.rascunho.set(ficha.status === 'RASCUNHO');
        this.fichaNome.set(ficha.nome);
        this.saldo.set(resumo.pontosVantagemDisponiveis);
        this.compradas.set(compradas);
        this.disponiveis.set(disponiveis);
        this.configs.set(configs);
        this.lerProgressao(ficha, resumo);
        if (!this.leuDoadores && compradas.some((v) => (v as { origem?: string | null }).origem === 'SISTEMA')) {
          this.leuDoadores = true;
          lerDoadores(this.configApi, ficha)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((doadores) => this.doadores.set(doadores));
        }
      }),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  /** À parte: a lista nunca espera por isto */
  private lerProgressao(ficha: Ficha, resumo: FichaResumo): void {
    this.lendoProgressao?.unsubscribe();
    this.lendoProgressao = this.progressao
      .ler(this.fichaId(), this.jogoId(), ficha, resumo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((leitura) => this.leitura.set(leitura));
  }

  /** Relê sem esqueleto: a lista continua na tela */
  reler(depois: () => void = () => undefined): void {
    this.ler().subscribe({
      next: () => depois(),
      error: () => {
        // O que está aberto ficou velho: fecha em vez de oferecer o custo antigo
        this.selecionada.set(null);
        this.falhou.set(true);
        depois();
      },
    });
  }

  /** Outra pessoa mexeu: com falha, o que está na tela continua valendo. */
  relerDeFora(ficha: Ficha, resumo: FichaResumo): void {
    this.ler(ficha, resumo).pipe(emSilencio()).subscribe({
      next: () => this.falhou.set(false),
      error: () => {},
    });
  }

  private mudou(depois?: () => void): void {
    this.reler(depois);
    this.vantagensAlteradas.emit();
  }

  protected nivelEscrito(linha: Linha): string {
    const sufixo = !linha.emprestada && linha.minha.pelosItens?.length ? ', pelo item' : '';
    return `Nível ${linha.minha.nivelAtual} de ${linha.minha.nivelMaximo}${sufixo}`;
  }

  /** A linha própria do que vem de item; nulo nas outras */
  protected doItem(linha: Linha): string | null {
    if (linha.emprestada) return pelosItens(linha.minha.pelosItens);
    return linha.minha.pelosItens?.length ? textoDaElevada(linha.minha.pelosItens, linha.comprado, this.isMestre()) : null;
  }

  protected irAoItem(): void {
    this.selecionada.set(null);
    this.verItem.emit();
  }

  /** Dada pelo Mestre ou pela classe não gasta; a que depois subiu diz o que gastou */
  protected gasto(linha: Linha): string {
    const pago = linha.minha.custoPago ?? 0;
    if (pago) return `gastou ${pontos(pago)}`;
    const de = linha.minha.origem === 'JOGADOR' ? null : this.origemDaCompra(linha);
    return de ? `${de}: não gastou ponto` : 'não gastou ponto';
  }

  /** O próximo passo da vantagem: quanto custa subir ou o que falta */
  protected proximo(linha: Linha): { texto: string; icone: string; pode: boolean } | null {
    if (linha.insolitus || linha.desvantagem || !linha.config) return null;
    if (linha.emprestada) return null;
    if (linha.comprado >= linha.minha.nivelMaximo) return { texto: 'Nível máximo', icone: 'pi pi-check', pode: false };
    const motivos = this.motivoSemSubir(linha);
    if (!motivos.length) return { texto: `Subir custa ${this.custo(linha)}`, icone: 'pi pi-arrow-up', pode: true };
    const texto = motivos.map((m) => m.replace(/^Requer /, 'Falta: ').replace(/\.$/, '')).join(' · ');
    return { texto, icone: 'pi pi-lock', pode: false };
  }

  /** Segunda linha do item: nível, quanto gastou e para quem é */
  protected apoio(linha: Linha): string {
    const dados = linha.insolitus
      ? (this.doItem(linha) ? [] : [this.origem(linha)!])
      : [this.nivelEscrito(linha)];
    if (!linha.insolitus && !linha.desvantagem && !linha.emprestada) dados.push(this.gasto(linha));
    if (linha.desvantagem && linha.minha.pontosDevolvidos) dados.push(`Devolveu ${pontos(linha.minha.pontosDevolvidos)}`);
    if (linha.exclusiva) dados.push(linha.exclusiva);
    return dados.join(' · ');
  }

  /** O Mestre retira qualquer uma; o jogador, no rascunho, a que ele escolheu */
  protected podeRetirar(linha: Linha): boolean {
    if (linha.emprestada) return false;
    return this.isMestre() || (this.podeAumentarNivel() && this.rascunho() && linha.minha.origem === 'JOGADOR');
  }

  /** Sem escolha, começa pela primeira */
  protected verAntes(lista: VantagemConfig[], id: number | null): void {
    this.vistas.set(lista);
    this.vista.set(Math.max(0, lista.findIndex((v) => v.id === id)));
  }

  protected abrirDesvantagem(): void {
    this.sessao++;
    this.escolhida.set(null);
    this.dando.set(false);
    this.dandoAberto.set(true);
  }

  protected fecharDesvantagem(): void {
    this.sessao++;
    this.dandoAberto.set(false);
  }

  protected darDesvantagem(): void {
    const id = this.escolhida();
    if (id === null || this.dando()) return;
    const sessao = this.sessao;
    this.dando.set(true);
    this.fichasApi
      .comprarVantagem(this.fichaId(), { vantagemConfigId: id })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // Gravou: a ficha é relida mesmo que o diálogo já seja outro
        next: () => {
          this.toastService.success('Desvantagem dada.');
          this.mudou();
          if (sessao !== this.sessao) return;
          this.dando.set(false);
          this.fecharDesvantagem();
        },
        error: () => {
          if (sessao === this.sessao) this.dando.set(false);
        },
      });
  }

  /** Na desvantagem a conta já está à vista: a descrição só entra se disser outra coisa */
  protected descricaoDoEfeito(linha: Linha): string | null {
    const texto = linha.config?.descricaoEfeito;
    return linha.desvantagem ? descricaoAlemDaConta(texto, linha.config?.efeitos) : (texto ?? null);
  }

  protected origem(linha: Linha): string | null {
    return this.doItem(linha) ?? this.origemDaCompra(linha);
  }

  private origemDaCompra(linha: Linha): string | null {
    // Raça e classe também dão insólitas: só é do Mestre o que não veio do sistema
    if (linha.insolitus && linha.minha.origem !== 'SISTEMA') return 'Dado pelo Mestre';
    if (linha.desvantagem && linha.minha.origem === 'JOGADOR') return 'Escolhida na criação';
    if (linha.minha.origem === 'SISTEMA') {
      const de = quemDeu(linha.minha.vantagemConfigId, this.doadores(), linha.minha.concedidaPor);
      if (de) return `D${de.slice(1)}`;
    }
    return ORIGENS[linha.minha.origem ?? ''] ?? null;
  }

  protected podeSubir(linha: Linha): boolean {
    return (
      this.podeAumentarNivel() &&
      !linha.insolitus &&
      !linha.emprestada &&
      linha.config !== null &&
      linha.comprado < linha.minha.nivelMaximo
    );
  }

  private custo(linha: Linha): number | null {
    return linha.situacao?.custoProximoNivel ?? null;
  }

  protected rotuloSubir(linha: Linha): string {
    const custo = this.custo(linha);
    const preco = !custo || linha.desvantagem ? '' : ` (${custo} ${custo === 1 ? 'pt' : 'pts'})`;
    return `Subir para o nível ${linha.comprado + 1}${preco}`;
  }

  /** Vazio quando pode subir */
  protected motivoSemSubir(linha: Linha): string[] {
    const custo = this.custo(linha);
    if (custo === null) return ['Custo indisponível. Avise o Mestre.'];
    if (linha.situacao && !linha.situacao.podeComprar && linha.situacao.motivos.length) {
      return linha.situacao.motivos;
    }
    const falta = this.semLimite() ? 0 : custo - this.saldo();
    if (falta > 0) return [`${falta === 1 ? 'Falta' : 'Faltam'} ${pontos(falta)}.`];
    return linha.situacao?.podeComprar ? [] : ['Indisponível no momento.'];
  }

  protected comControles(linha: Linha): boolean {
    return !linha.insolitus && !linha.emprestada && linha.config !== null && (this.isMestre() || (this.rascunho() && this.podeAumentarNivel()));
  }

  /** O Mestre baixa qualquer uma; o jogador, no rascunho, o que comprou ou subiu */
  protected podeBaixar(linha: Linha): boolean {
    return this.isMestre() || linha.minha.origem === 'JOGADOR'
      || (linha.minha.origem === 'SISTEMA' && !linha.desvantagem);
  }

  protected fazendo(linha: Linha, acao: 'mais' | 'menos'): boolean {
    return this.emAndamento() === linha.id && this.acao() === acao;
  }

  protected pedirBaixa(linha: Linha, evento?: Event): void {
    const nivel = linha.comprado - 1;
    // Baixar desvantagem tira pontos; a da classe ou raça não tinha devolvido nenhum
    const saem = linha.desvantagem
      ? Math.max(0, (linha.minha.pontosDevolvidos ?? 0) - (linha.config?.pontosDevolvidos ?? 0) * nivel)
      : 0;
    const fica = this.isMestre() && !this.semLimite() && saem > 0 && saem > this.saldo();
    if (this.rascunho() && !fica) {
      this.baixar(linha, evento);
      return;
    }
    const efeito = !linha.desvantagem ? this.oQueDevolve(linha, nivel)
      : saem ? ` ${saem === 1 ? 'Sai' : 'Saem'} ${pontos(saem)}.` : '';
    this.confirmationService.confirm({
      key: 'vantagensAba',
      header: 'Baixar nível',
      message: `Baixar ${linha.nome} para o nível ${nivel}?${efeito}${fica ? ' O saldo de pontos de vantagem ficará negativo.' : ''}`,
      acceptLabel: 'Baixar',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.baixar(linha),
    });
  }

  /** Devolve só o que foi pago: comprada no modo antigo pode não ter o que devolver */
  private oQueDevolve(linha: Linha, nivel: number): string {
    const pago = linha.minha.custoPago ?? 0;
    const fica = custoAposBaixar({
      formula: linha.config?.formulaCusto, custoBase: 0, tipo: linha.config?.tipoVantagem, modo: this.modoCusto(),
      nivel, custoPago: pago, primeiroPago: linha.minha.origem === 'JOGADOR' ? 1 : 2,
    });
    if (fica === null) return ' Devolve os pontos desse nível.';
    return pago > fica ? ` Devolve ${pontos(pago - fica)}.` : ' Não devolve ponto: esse nível não gastou nenhum.';
  }

  private baixar(linha: Linha, evento?: Event): void {
    this.mudarNivel(linha, 'menos', () => this.fichasApi.baixarNivelVantagem(this.fichaId(), linha.id), '', evento);
  }

  protected pedirSubida(linha: Linha, evento?: Event): void {
    // Na criação tudo se desfaz: age no toque
    if (this.rascunho()) {
      this.subir(linha, evento);
      return;
    }
    const custo = this.custo(linha) ?? 0;
    const depois = this.saldo() - custo;
    const preco = custo === 0 ? 'sem gastar pontos' : `por ${pontos(custo)}`;
    const sobra = depois < 0 ? ` Passa ${pontos(-depois)} do total.` : ` ${depois === 1 ? 'Resta' : 'Restam'} ${depois} depois.`;
    const devolve = linha.config?.pontosDevolvidos ?? 0;
    this.confirmationService.confirm({
      key: 'vantagensAba',
      header: linha.desvantagem ? 'Subir desvantagem' : 'Subir de nível',
      message: linha.desvantagem
        ? `Subir ${linha.nome} para o nível ${linha.comprado + 1}?${devolve ? ` Devolve mais ${pontos(devolve)}.` : ''}`
        : `Subir ${linha.nome} ${preco}?${sobra} Só o Mestre pode desfazer.`,
      acceptLabel: 'Subir',
      rejectLabel: 'Agora não',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.subir(linha),
    });
  }

  private subir(linha: Linha, evento?: Event): void {
    const aviso = this.rascunho() ? '' : `${linha.nome} subiu de nível.`;
    this.mudarNivel(linha, 'mais', () => this.fichasApi.aumentarNivelVantagem(this.fichaId(), linha.id), aviso, evento);
  }

  private mudarNivel(
    linha: Linha, acao: 'mais' | 'menos', pedido: () => Observable<unknown>, aviso: string, evento?: Event,
  ): void {
    if (this.emAndamento() !== null) return;
    this.acao.set(acao);
    this.emAndamento.set(linha.id);
    const area = cartaoDe(evento);
    const liberar = () => {
      this.emAndamento.set(null);
      afterNextRender(() => devolverFoco(area, acao), { injector: this.injector });
    };
    pedido().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      // O botão só libera depois da releitura: antes dela o rótulo e o custo são os velhos
      next: () => {
        if (aviso) this.toastService.success(aviso);
        this.mudou(liberar);
      },
      // Recusa: o que a tela mostrava pode estar velho
      error: () => this.reler(liberar),
    });
  }

  /** Na criação, o que o jogador escolheu sai no toque */
  private saiNoToque(linha: Linha): boolean {
    if (!this.rascunho() || linha.minha.origem !== 'JOGADOR') return false;
    // Do Mestre ficam a confirmação do "Revogar" e a do saldo que fica negativo
    if (!this.isMestre()) return true;
    return linha.desvantagem && (this.semLimite() || (linha.minha.pontosDevolvidos ?? 0) <= this.saldo());
  }

  protected pedirRevogacao(linha: Linha): void {
    if (this.saiNoToque(linha)) {
      this.revogar(linha);
      return;
    }
    const verbo = linha.desvantagem ? 'Retirar' : 'Revogar';
    // Só o Mestre passa daqui com saldo negativo: ao jogador o servidor recusa. NPC não tem saldo.
    const fica =
      linha.desvantagem && this.isMestre() && !this.semLimite() && (linha.minha.pontosDevolvidos ?? 0) > this.saldo();
    this.confirmationService.confirm({
      key: 'vantagensAba',
      header: linha.desvantagem ? 'Retirar desvantagem' : 'Revogar vantagem',
      message: `${verbo} ${linha.nome} de ${this.fichaNome()}?${fica ? ' O saldo de pontos de vantagem ficará negativo.' : ''}`,
      acceptLabel: verbo,
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.revogar(linha),
    });
  }

  private revogar(linha: Linha): void {
    const noToque = this.saiNoToque(linha);
    this.revogando.set(true);
    this.fichasApi
      .revogarVantagem(this.fichaId(), linha.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.revogando.set(false);
          this.selecionada.set(null);
          if (!noToque) this.toastService.success(`${linha.nome} foi ${linha.desvantagem ? 'retirada' : 'revogada'}.`);
          this.mudou();
        },
        error: () => this.revogando.set(false),
      });
  }

  protected abrirConcessao(): void {
    this.escolhido.set(null);
    this.buscaInsolitus.set('');
    this.concessaoAberta.set(true);
  }

  protected conceder(): void {
    const id = this.escolhido();
    if (id === null) return;
    this.concedendo.set(true);
    this.fichasApi
      .concederInsolitus(this.fichaId(), id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.concedendo.set(false);
          this.concessaoAberta.set(false);
          this.toastService.success('Insólitus concedido.');
          this.mudou();
        },
        error: () => this.concedendo.set(false),
      });
  }

  protected aoComprar(saldo: number): void {
    this.saldo.set(saldo);
    this.mudou();
  }

  /** O p-dialog liga o Esc só ao abrir e não relê o closeOnEscape: desfaz o fechamento */
  protected aoFecharCompra(dialogo: Dialog): void {
    if (this.comprando()) dialogo.visible = true;
    else this.fecharCompra();
  }

  protected fecharCompra(): void {
    this.compraAberta.set(false);
  }
}
