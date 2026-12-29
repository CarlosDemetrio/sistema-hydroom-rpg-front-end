import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  DestroyRef,
  Injector,
  inject,
  input,
  linkedSignal,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { requisitoPorCumprir, situacaoParaOMestre } from '@shared/requisitos/irregular';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, Observable, of, Subscription } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { AccordionModule } from 'primeng/accordion';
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
import { Ficha, FichaResumo, FichaVantagemResponse, VantagemDisponivel, semLimiteDePontos } from '@core/models/ficha.model';
import { DadosDoJogo, Outra } from '@core/calculo/progressao-vantagem';
import { LeituraProgressao, ProgressaoVantagemService } from '@core/services/business/progressao-vantagem.service';
import { cartaoDe, devolverFoco } from '@shared/components/progressao/devolver-foco';
import { ProgressaoNivelComponent } from '@shared/components/progressao/progressao-nivel.component';
import { AuthService } from '@services/auth.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { BarraSaldoComponent } from '@shared/components/barra-saldo/barra-saldo.component';
import { semAcento } from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import { descricaoAlemDaConta, efeitosEmTexto, pontosTexto } from '@shared/components/desvantagem/desvantagem';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { quantasVidas } from '@shared/components/detalhe/pre-requisito';
import { Doadores, lerDoadores, quemDeu } from '../../../quem-deu';
import { nivelDaCompra, soDoItem, textoDaElevada } from '@shared/utils/pelos-itens';

type Aba = 'comprar' | 'aindaNao' | 'minhas';
type Acao = 'mais' | 'menos' | 'retirar';

/** Uma vantagem do jogo com a situação dela nesta ficha */
interface Item {
  id: number;
  nome: string;
  categoria: string;
  config: VantagemConfig;
  situacao: VantagemDisponivel | null;
  /** Preenchida quando a ficha já tem a vantagem */
  /** `nivelAtual` é o pago, sobre o qual os botões agem; `vale` é o que está valendo */
  minha: (FichaVantagemResponse & { origem?: string | null; vale: number }) | null;
}

/** Descrição maior que isto é cortada no cartão */
const LONGA = 140;
const EXCLUSIVAS = 'Exclusivas do seu personagem';
const SO_O_MESTRE = 'O Mestre concede';
const MOTIVOS_DE_BLOQUEIO = ['Faltam pontos', 'Falta requisito', SO_O_MESTRE];
const ORIGEM_EM_MINHAS = [
  ['JOGADOR', 'Compradas'],
  ['MESTRE', 'Do Mestre'],
  ['SISTEMA', 'Da classe ou raça'],
];
const SO_PONTOS = /^Faltam? \d+ pontos?$/;

interface Termo {
  sigla: string;
  nome: string;
}

/** Na primeira vez em que aparece no cartão, a sigla vem com o nome por extenso */
export function porExtenso(textos: string[], termos: Termo[]): string[] {
  const saida = [...textos];
  for (const { sigla, nome } of [...termos].sort((a, b) => b.sigla.length - a.sigla.length)) {
    if (!sigla || nome === sigla || saida.some((t) => t.includes(nome))) continue;
    const solta = new RegExp(
      `(?<![\\p{L}\\p{N}.])${sigla.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`,
      'u',
    );
    const onde = saida.findIndex((t) => solta.test(t));
    if (onde >= 0) saida[onde] = saida[onde].replace(solta, () => `${nome} (${sigla})`);
  }
  return saida;
}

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
    VOLTAR_FECHA,
    AccordionModule,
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
    ProgressaoNivelComponent,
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

    .resumo {
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .quebra {
      overflow-wrap: anywhere;
    }

    :host ::ng-deep .nivel .p-button {
      min-width: 44px;
    }
  `,
  template: `
    <div class="flex flex-column gap-3">
      @if (mostrarPlacar()) {
        <app-barra-saldo titulo="Vantagens" tipo="vantagem" [restantes]="saldo()" [total]="totalDePontos()" [semLimite]="semLimite()">
          <app-ajuda ajuda chave="criacao.vantagens" />
        </app-barra-saldo>
      } @else {
        <h2 class="text-2xl font-semibold m-0">Vantagens</h2>
      }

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
        @if (desatualizado()) {
          <p-message severity="warn">Não foi possível atualizar a lista de vantagens.</p-message>
          <p-button label="Tentar novamente" icon="pi pi-refresh" [fluid]="true" (onClick)="carregar()" />
        }

        <p-selectbutton
          [options]="abas()"
          optionValue="valor"
          optionLabel="rotulo"
          [ngModel]="abaVista()"
          (ngModelChange)="trocarAba($event)"
          [allowEmpty]="false"
          [fluid]="true"
          ariaLabelledBy="vantagens-abas"
        >
          <ng-template #item let-opcao>
            <span class="flex flex-column align-items-center text-center line-height-2">
              <span class="text-sm">{{ opcao.rotulo }}</span>
              <span class="font-bold">{{ opcao.total }}</span>
            </span>
          </ng-template>
        </p-selectbutton>
        <span id="vantagens-abas" class="hidden">Quais vantagens mostrar</span>

        <div class="grid">
          <div class="col-12" [class.md:col-8]="categorias().length > 2">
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
          <!-- No celular as categorias já estão logo abaixo, e a busca filtra -->
          @if (categorias().length > 2 && !tela.celular()) {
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

        @if (abaVista() === 'comprar' && semPontos()) {
          <p-message severity="info">
            Você não tem pontos de vantagem agora. Eles chegam ao subir de nível.
          </p-message>
        }

        @if (grupos().length === 0) {
          @if (!(abaVista() === 'comprar' && semPontos() && !filtrando())) {
            <p class="text-color-secondary text-center m-0 py-4">{{ textoVazio() }}</p>
          }
        } @else if (abaVista() === 'minhas') {
          @for (grupo of grupos(); track grupo.titulo) {
            <section>
              <h4 class="text-base font-semibold m-0">{{ grupo.titulo }} ({{ grupo.itens.length }})</h4>
              <ng-container *ngTemplateOutlet="linhas; context: { $implicit: grupo.itens }" />
            </section>
          }
        } @else {
          <p-accordion [multiple]="true" [value]="abertosAgora()" (valueChange)="aoAbrir($event)">
            @for (grupo of grupos(); track grupo.titulo) {
              <p-accordion-panel [value]="grupo.titulo">
                <p-accordion-header>
                  <span class="flex-1">{{ grupo.titulo }}</span>&ngsp;
                  <span class="mr-2">{{ grupo.itens.length }}</span>
                </p-accordion-header>
                <p-accordion-content>
                  <ng-container *ngTemplateOutlet="linhas; context: { $implicit: grupo.itens }" />
                </p-accordion-content>
              </p-accordion-panel>
            }
          </p-accordion>
        }

        @if (abaVista() === 'aindaNao' && deOutroPerfil().length > 0) {
          @if (!busca().trim()) {
            <p-button
              [label]="(verOutras() ? 'Esconder' : 'Ver') + ' as de outras raças e classes (' + deOutroPerfil().length + ')'"
              [text]="true"
              [fluid]="true"
              (onClick)="verOutras.set(!verOutras())"
            />
          }
          @if (verOutras() || busca().trim()) {
            <ng-container *ngTemplateOutlet="linhas; context: { $implicit: deOutroPerfil() }" />
          }
        }

        @if (desvantagens().length) {
          <p-accordion [multiple]="true" [value]="desvantagensAbertas()" (valueChange)="aoAbrirDesvantagens($event)">
            <p-accordion-panel value="desvantagens">
              <p-accordion-header>
                <span class="flex-1">Desvantagens</span>&ngsp;
                <span class="mr-2">{{ desvantagens().length }}</span>
              </p-accordion-header>
              <p-accordion-content>
                <div class="flex align-items-center gap-1 text-sm text-color-secondary">
                  @if (algumaDevolve()) {
                    <span>Assumir uma devolve pontos.</span>
                  }
                  <app-ajuda chave="criacao.desvantagens" />
                </div>
                <div class="grid">
                  @for (item of desvantagens(); track item.id) {
                    <div class="col-12 md:col-6 border-bottom-1 surface-border py-3">
                      <ng-container *ngTemplateOutlet="desvantagem; context: { $implicit: item }" />
                    </div>
                  }
                </div>
              </p-accordion-content>
            </p-accordion-panel>
          </p-accordion>
        }
      }
    </div>

    <ng-template #desvantagem let-item>
      <article class="h-full flex flex-column gap-2 quebra" tabindex="-1">
        <span class="text-xl font-semibold">{{ item.nome }}</span>
        @if (item.minha; as minha) {
          <span class="text-sm text-color-secondary">
            @if (!comControles(item)) {
              Nível {{ minha.vale }} de {{ minha.nivelMaximo }}{{ minha.pontosDevolvidos ? ' ·' : '' }}
            }
            @if (minha.pontosDevolvidos) {
              Devolveu {{ emPontos(minha.pontosDevolvidos) }}
            }
          </span>
        } @else if (item.config.pontosDevolvidos) {
          <span class="text-sm text-color-secondary">
            Devolve {{ emPontos(item.config.pontosDevolvidos) }}{{ item.config.nivelMaximo > 1 ? ' por nível' : '' }}
          </span>
        }
        @if (elevada(item); as texto) {
          <span class="text-sm text-color-secondary">{{ texto }}</span>
        }
        @for (efeito of efeitos(item); track $index) {
          <span class="font-semibold" [style.color]="efeito.penalidade ? 'var(--app-perda)' : null">{{ efeito.texto }}</span>
        }
        @if (item.minha && item.config.nivelMaximo > 1) {
          <app-progressao-nivel
            [config]="item.config"
            [nivelAtual]="item.minha.nivelAtual"
            [origem]="item.minha.origem"
            [leitura]="leitura()"
            [dadosDoJogo]="dadosDoJogo()"
            [outras]="vantagensDaFicha()"
          />
        }
        @if (textos().get(item.id); as t) {
          @if (t.descricao) {
            <p class="m-0">{{ t.descricao }}</p>
          }
          @if (descricaoDaConta(item, t.efeito); as outra) {
            <p class="m-0 text-sm">{{ outra }}</p>
          }
        }

        @if (item.situacao?.irregular) {
          <p-message severity="warn">
            @if (requisitoPorCumprir(item.situacao, isMestre()); as falta) {
              {{ falta }}
            } @else {
              Saiu do perfil do personagem e impede a conclusão. Peça ao Mestre para removê-la.
            }
          </p-message>
        }

        @if (item.minha?.origem === 'MESTRE') {
          <span class="font-semibold">Dada pelo Mestre</span>
        } @else if (item.minha?.origem === 'SISTEMA') {
          <span class="font-semibold">{{ deQuem(item) }}</span>
        } @else if (!item.minha && motivos(item); as lista) {
          <p-message severity="secondary" icon="pi pi-lock">
            <ul class="list-none m-0 p-0 text-sm">
              @for (motivo of lista; track motivo) {
                <li>{{ motivo }}</li>
              }
            </ul>
          </p-message>
        }

        <div class="flex flex-wrap align-items-center gap-2 mt-auto pt-1">
          @if (comControles(item)) {
            <ng-container *ngTemplateOutlet="controles; context: { $implicit: item }" />
          } @else if (!item.minha && podeAgir(item)) {
            <p-button
              label="Assumir"
              data-acao="mais"
              [ariaLabel]="'Assumir ' + item.nome"
              [outlined]="true"
              [loading]="emAndamento() === item.id"
              [disabled]="emAndamento() !== null"
              (onClick)="pedirConfirmacao(item, $event)"
            />
          }
        </div>
      </article>
    </ng-template>

    <ng-template #linhas let-lista>
      <div class="grid">
        @for (item of lista; track item.id) {
          <div class="col-12 md:col-6 border-bottom-1 surface-border py-3">
            <ng-container *ngTemplateOutlet="cartao; context: { $implicit: item }" />
          </div>
        }
      </div>
    </ng-template>

    <ng-template #controles let-item>
      @if (item.minha; as minha) {
        <div class="nivel flex align-items-center gap-2">
          @if (podeBaixar(item)) {
            <p-button
              icon="pi pi-minus"
              data-acao="menos"
              severity="secondary"
              [outlined]="true"
              [ariaLabel]="'Baixar ' + item.nome + (minha.nivelAtual > 1 ? ' para o nível ' + (minha.nivelAtual - 1) : '')"
              [loading]="fazendo(item, 'menos')"
              [disabled]="emAndamento() !== null || desatualizado() || minha.nivelAtual <= 1"
              (onClick)="baixar(item, $event)"
            />
          }
          <span class="font-semibold white-space-nowrap">Nível {{ minha.vale }} de {{ minha.nivelMaximo }}</span>
          <p-button
            icon="pi pi-plus"
            data-acao="mais"
            [outlined]="true"
            [ariaLabel]="'Subir ' + item.nome + ' para o nível ' + (minha.nivelAtual + 1)"
            [loading]="fazendo(item, 'mais')"
            [disabled]="emAndamento() !== null || !podeAgir(item)"
            (onClick)="pedirConfirmacao(item, $event)"
          />
        </div>
        @if (podeRetirar(item)) {
          <p-button
            label="Retirar"
            data-acao="retirar"
            severity="secondary"
            [text]="true"
            [ariaLabel]="'Retirar ' + item.nome"
            [loading]="fazendo(item, 'retirar')"
            [disabled]="emAndamento() !== null"
            (onClick)="retirar(item, $event)"
          />
        }
      }
    </ng-template>

    <ng-template #cartao let-item>
      <article class="h-full flex flex-column gap-2 quebra" tabindex="-1">
        <div class="flex align-items-start justify-content-between gap-2">
          <span class="text-xl font-semibold">{{ item.nome }}</span>
          @if (!item.minha && !soDoMestre(item)) {
            <span class="text-xl font-bold white-space-nowrap">{{ rotuloCusto(item) }}</span>
          }
        </div>

        @if (item.config.tipoVantagem === 'INSOLITUS') {
          <div><p-tag value="Insólitus" severity="secondary" /></div>
        }
        @if (exclusividade(item); as etiqueta) {
          <div><p-tag [value]="etiqueta" severity="secondary" /></div>
        }

        @if (item.minha; as minha) {
          <span class="text-sm text-color-secondary">
            @if (!comControles(item)) {
              Nível {{ minha.vale }} de {{ minha.nivelMaximo }} ·
            }
            {{ pontosGastos(minha.custoPago) }}
            @if (origem(item); as de) {
              · {{ de }}
            }
          </span>
        }

        @if (elevada(item); as texto) {
          <span class="text-sm text-color-secondary">{{ texto }}</span>
        }

        @if (textos().get(item.id); as t) {
          @if (t.descricao) {
            <p class="m-0" [class.resumo]="t.longa && !inteiras().has(item.id)">{{ t.descricao }}</p>
            @if (t.longa) {
              <div>
                <p-button
                  [label]="inteiras().has(item.id) ? 'Recolher' : 'Ler tudo'"
                  [ariaLabel]="(inteiras().has(item.id) ? 'Recolher ' : 'Ler tudo de ') + item.nome"
                  [text]="true"
                  (onClick)="alternarLeitura(item.id)"
                />
              </div>
            }
          }
        }

        <app-progressao-nivel
          [config]="item.config"
          [nivelAtual]="item.minha?.nivelAtual ?? 0"
          [origem]="item.minha?.origem"
          [custoProximo]="item.situacao?.custoProximoNivel"
          [leitura]="leitura()"
          [dadosDoJogo]="dadosDoJogo()"
          [outras]="vantagensDaFicha()"
        />
        @if (textos().get(item.id)?.efeito; as efeito) {
          @if (descricaoDaConta(item, efeito); as doMestre) {
            <p class="m-0 text-sm">{{ doMestre }}</p>
          }
        }

        @if (item.situacao?.irregular) {
          <p-message severity="warn">
            @if (requisitoPorCumprir(item.situacao, isMestre()); as falta) {
              {{ falta }}
            } @else {
              Saiu do perfil do personagem e impede a conclusão. Peça ao Mestre para removê-la, ou volte à raça
              ou classe anterior.
            }
          </p-message>
        }

        @if (soDoMestre(item)) {
          <p-message severity="secondary" icon="pi pi-lock">O Mestre concede.</p-message>
        } @else if (motivos(item); as lista) {
          <p-message severity="secondary" icon="pi pi-lock">
            <ul class="list-none m-0 p-0 text-sm">
              @for (motivo of lista; track motivo) {
                <li>{{ motivo }}</li>
              }
            </ul>
          </p-message>
        }

        <div class="flex flex-wrap align-items-center gap-2 mt-auto pt-1">
          @if (comControles(item)) {
            <ng-container *ngTemplateOutlet="controles; context: { $implicit: item }" />
          } @else if (podeAgir(item)) {
            <p-button
              [label]="item.minha ? 'Subir (' + rotuloCusto(item) + ')' : 'Comprar'"
              [ariaLabel]="item.minha ? 'Subir ' + item.nome + ' de nível' : 'Comprar ' + item.nome"
              [icon]="item.minha ? 'pi pi-arrow-up' : 'pi pi-plus'"
              data-acao="mais"
              [outlined]="true"
              [loading]="emAndamento() === item.id"
              [disabled]="emAndamento() !== null"
              (onClick)="pedirConfirmacao(item, $event)"
            />
          }
          <p-button
            label="Detalhes"
            severity="secondary"
            [text]="true"
            [ariaLabel]="'Detalhes de ' + item.nome"
            (onClick)="abrirDetalhes(item)"
          />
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
              <app-ajuda [chave]="chaveDoCusto()" />
            }
            <span class="text-color-secondary">
              @if (item.minha) {
                Nível {{ item.minha.vale }} de {{ item.config.nivelMaximo }}
              } @else {
                Vai até o nível {{ item.config.nivelMaximo }}
              }
            </span>
          </div>
          @if (exclusividade(item); as etiqueta) {
            <div><p-tag [value]="etiqueta" severity="info" /></div>
          }
          @if (elevada(item); as texto) {
            <span class="text-sm text-color-secondary">{{ texto }}</span>
          }
          @if (item.config.descricao) {
            <p class="m-0 line-height-3">{{ item.config.descricao }}</p>
          }
          <app-progressao-nivel
            [config]="item.config"
            [nivelAtual]="item.minha?.nivelAtual ?? 0"
            [custoPago]="item.minha?.custoPago ?? 0"
            [origem]="item.minha?.origem"
            [custoProximo]="item.situacao?.custoProximoNivel"
            [leitura]="leitura()"
            [dadosDoJogo]="dadosDoJogo()"
            [modo]="modoCusto()"
            [outras]="vantagensDaFicha()"
            [comEscada]="true"
          />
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
  comAptidoes = input(true);

  private readonly regrasDoJogo = inject(PartesJogoService);
  protected readonly chaveDoCusto = computed(() =>
    this.regrasDoJogo.modoCusto(this.jogoId()) === 'POR_NIVEL'
      ? ('vantagens.custoPorNivel' as const)
      : ('vantagens.custo' as const),
  );

  private readonly progressao = inject(ProgressaoVantagemService);
  /** Retrato da ficha para o "de → para"; sem ele a tela mostra só o que o nível soma */
  protected readonly leitura = signal<LeituraProgressao | null>(null);
  private lendoProgressao?: Subscription;
  private ficha: Ficha | null = null;
  protected readonly modoCusto = computed(() => this.regrasDoJogo.modoCusto(this.jogoId()));
  protected readonly dadosDoJogo = computed<DadosDoJogo>(
    () => this.leitura()?.dadosDoJogo ?? {
      dadosProspeccao: [],
      ligada: (parte) => this.regrasDoJogo.ligada(parte, this.jogoId()),
    },
  );
  protected readonly vantagensDaFicha = computed<Outra[]>(() => {
    const configs = new Map(this.configs().map((c) => [c.id, c]));
    return this.compradas().flatMap((v) => {
      const config = configs.get(v.vantagemConfigId);
      return config ? [{ config, nivel: v.nivelAtual, itens: v.pelosItens }] : [];
    });
  });

  pontosAtualizados = output<number>();
  /** O assistente só avança depois que a compra em andamento termina */
  comprando = output<boolean>();

  private readonly configs = signal<VantagemConfig[]>([]);
  private readonly compradas = signal<FichaVantagemResponse[]>([]);
  private readonly disponiveis = signal<VantagemDisponivel[]>([]);
  private readonly termos = signal<Termo[]>([]);
  /** Categorias que a pessoa abriu: continuam abertas depois de comprar */
  private readonly abertos = signal<string[]>([]);
  /** E as que fechou: com uma ou duas categorias, as outras nascem abertas */
  private readonly fechados = signal<string[]>([]);
  protected readonly tela = inject(TelaCelular);
  /** Descrições que a pessoa pediu para ler inteiras */
  protected readonly inteiras = signal(new Set<number>());

  protected readonly carregando = signal(true);
  protected readonly falhou = signal(false);
  protected readonly emAndamento = signal<number | null>(null);
  protected readonly requisitoPorCumprir = requisitoPorCumprir;
  protected readonly aba = signal<Aba>('comprar');
  protected readonly busca = signal('');
  protected readonly categoria = signal(TODAS);
  protected readonly verOutras = signal(false);
  protected readonly detalhe = signal<Item | null>(null);

  /** Saldo do servidor: começa no do pai e é atualizado depois de cada compra */
  private readonly saldoConfirmado = linkedSignal(() => this.pontosDisponiveis());
  /** Custo da compra em andamento, descontado já no toque */
  private readonly pendente = signal(0);
  private readonly rascunho = signal(false);
  private readonly acao = signal<Acao>('mais');
  private readonly injector = inject(Injector);
  private readonly desvantagensNoToque = signal<string[]>([]);
  private readonly doadores = signal<Doadores | null>(null);
  /** A recarga depois da compra falhou: os custos na tela podem ser os antigos */
  protected readonly desatualizado = signal(false);

  protected readonly saldo = computed(() => this.saldoConfirmado() - this.pendente());

  protected readonly gastos = computed(() =>
    this.compradas().reduce((soma, v) => soma + (v.custoPago ?? 0), 0),
  );

  protected readonly totalDePontos = computed(() => this.saldoConfirmado() + this.gastos());

  /** O Mestre liberou: o servidor deixa comprar além do saldo */
  protected readonly semLimite = signal(false);

  protected readonly isMestre = computed(() => this.authService.isMestre());

  /** As vantagens do jogo; Insólitus que o Mestre não deu fica só em "Ainda não" */
  protected readonly itens = computed<Item[]>(() => {
    const mestre = this.isMestre();
    const situacoes = new Map(this.disponiveis().map((d) => [d.vantagemConfigId, mestre ? situacaoParaOMestre(d) : d]));
    const minhas = new Map(this.compradas().filter((v) => !soDoItem(v.id))
      .map((v) => [v.vantagemConfigId, { ...v, nivelAtual: nivelDaCompra(v), vale: v.nivelAtual }]));
    return this.configs()
      // Título é só do Mestre, e não entra na criação
      .filter((c) => c.tipoVantagem !== 'TITULO')
      .map((c) => ({
        id: c.id,
        nome: c.nome,
        categoria: c.categoriaNome ?? 'Sem categoria',
        config: c,
        situacao: situacoes.get(c.id) ?? null,
        minha: minhas.get(c.id) ?? null,
      }))
      .filter((i) => i.situacao !== null || i.minha !== null || this.soDoMestre(i));
  });

  /** As vantagens e Insólitus: as desvantagens têm o grupo delas */
  private readonly semDesvantagens = computed(() => this.itens().filter((i) => !this.ehDesvantagem(i)));

  /** O jogador só vê as que pode escolher e as que já tem */
  protected readonly desvantagens = computed(() =>
    this.filtrados(
      this.itens().filter(
        (i) =>
          this.ehDesvantagem(i) &&
          (!!i.minha || (!i.situacao?.foraDoPerfil && (this.isMestre() || !!i.config.permiteEscolhaJogador))),
      ),
    ),
  );

  /** A frase só vale se há uma que dê para assumir agora e que devolva ponto */
  protected readonly algumaDevolve = computed(() =>
    this.desvantagens().some((i) => !i.minha && this.podeAgir(i) && (i.config.pontosDevolvidos ?? 0) > 0),
  );

  protected readonly desvantagensAbertas = computed(() =>
    this.filtrando() ? ['desvantagens'] : this.desvantagensNoToque(),
  );

  private readonly porAba = computed<Record<Aba, Item[]>>(() => {
    const novas = this.semDesvantagens().filter((i) => !i.minha && !i.situacao?.foraDoPerfil);
    const compravel = (i: Item) => !this.soDoMestre(i) && i.situacao?.podeComprar === true;
    // Na criação a comprada não some da lista: é ali que se sobe, baixa e retira
    const escolhida = (i: Item) => this.rascunho() && i.minha?.origem === 'JOGADOR' && i.config.tipoVantagem !== 'INSOLITUS';
    return {
      comprar: this.semDesvantagens().filter((i) => escolhida(i) || (!i.minha && !i.situacao?.foraDoPerfil && compravel(i))),
      aindaNao: novas.filter((i) => !compravel(i)),
      minhas: this.semDesvantagens().filter((i) => i.minha),
    };
  });

  protected readonly abas = computed(() => {
    const porAba = this.porAba();
    return [
      { valor: 'comprar' as Aba, rotulo: 'Disponíveis', total: porAba.comprar.length },
      { valor: 'aindaNao' as Aba, rotulo: 'Ainda não', total: porAba.aindaNao.length },
      { valor: 'minhas' as Aba, rotulo: 'Minhas', total: porAba.minhas.length },
    ];
  });

  protected readonly categorias = computed(() => [TODAS, ...new Set(this.itens().map((i) => i.categoria))]);

  protected readonly filtrando = computed(() => this.busca().trim() !== '' || this.categoria() !== TODAS);

  protected readonly deOutroPerfil = computed(() =>
    this.filtrados(this.semDesvantagens().filter((i) => !i.minha && i.situacao?.foraDoPerfil)),
  );

  /**
   * A aba na tela. Buscando sem resultado na escolhida, vai para a que tem; tocar numa aba durante
   * a busca vale até o texto mudar.
   */
  private readonly abaTocadaNaBusca = linkedSignal<string, Aba | null>({ source: () => this.busca(), computation: () => null });
  protected readonly abaVista = computed<Aba>(() => {
    const escolhida = this.aba();
    const tocada = this.abaTocadaNaBusca();
    if (tocada || !this.busca().trim()) return tocada ?? escolhida;
    const tem = (aba: Aba) => this.filtrados(this.porAba()[aba]).length > 0
      || (aba === 'aindaNao' && this.deOutroPerfil().length > 0);
    // Desvantagem aparece em todas as abas: achou nela, não há para onde ir
    if (tem(escolhida) || this.desvantagens().length) return escolhida;
    return (['comprar', 'aindaNao', 'minhas'] as Aba[]).find(tem) ?? escolhida;
  });

  private readonly daAba = computed(() => this.filtrados(this.porAba()[this.abaVista()]));

  /**
   * "Posso comprar" por categoria, com as exclusivas primeiro; "Ainda não" pelo motivo;
   * "Minhas" por quem deu.
   */
  protected readonly grupos = computed(() => {
    const aba = this.abaVista();
    const titulo = (i: Item) => {
      if (aba === 'aindaNao') return this.motivoDoGrupo(i);
      if (aba === 'minhas') {
        return ORIGEM_EM_MINHAS.find(([origem]) => origem === i.minha?.origem)?.[1] ?? 'Outras';
      }
      return this.exclusividade(i) !== null ? EXCLUSIVAS : i.categoria;
    };
    const grupos = new Map<string, Item[]>();
    for (const item of this.daAba()) {
      grupos.set(titulo(item), [...(grupos.get(titulo(item)) ?? []), item]);
    }
    const lista = [...grupos].map(([titulo, itens]) => ({ titulo, itens }));
    const ordem =
      aba === 'aindaNao' ? MOTIVOS_DE_BLOQUEIO : aba === 'comprar' ? [EXCLUSIVAS] : [];
    const posicao = (t: string) => (ordem.indexOf(t) + 1 || ordem.length + 1);
    return lista.sort((a, b) => posicao(a.titulo) - posicao(b.titulo));
  });

  /** Na busca abrem as que têm resultado; o que for fechado ali só vale para aquela busca */
  private readonly fechadosNaBusca = linkedSignal<string, string[]>({
    source: () => `${this.abaVista()}|${this.categoria()}|${this.busca()}`,
    computation: () => [],
  });

  protected readonly abertosAgora = computed(() => {
    const titulos = this.grupos().map((g) => g.titulo);
    if (this.filtrando()) return titulos.filter((t) => !this.fechadosNaBusca().includes(t));
    if (titulos.length <= 2) return titulos.filter((t) => !this.fechados().includes(t));
    return this.abertos();
  });

  protected readonly textos = computed(
    () =>
      new Map(
        this.itens().map((i) => {
          const [descricao, efeito] = porExtenso(
            [i.config.descricao ?? '', i.config.descricaoEfeito ?? ''],
            this.termos(),
          );
          return [i.id, { descricao, efeito, longa: descricao.length > LONGA }];
        }),
      ),
  );

  protected readonly mostrarPlacar = computed(() => !this.carregando() && !this.falhou() && this.itens().length > 0);

  protected readonly semPontos = computed(() => this.saldo() <= 0 && !this.semLimite());

  protected readonly textoVazio = computed(() => {
    if (this.filtrando()) return 'Nenhuma vantagem encontrada com essa busca.';
    if (this.abaVista() === 'minhas') return 'Você ainda não tem vantagens.';
    if (this.abaVista() === 'aindaNao') return 'Não há vantagens bloqueadas para este personagem.';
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
      // Só para escrever as siglas por extenso: sem eles o passo funciona
      bonus: this.configApi.listBonus(this.jogoId()).pipe(catchError(() => of([]))),
      atributos: this.configApi.listAtributos(this.jogoId()).pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ configs, compradas, disponiveis, ficha, resumo, bonus, atributos }) => {
          this.termos.set([
            ...bonus.map((b) => ({ sigla: b.sigla ?? '', nome: b.nome })),
            ...atributos.map((a) => ({ sigla: a.abreviacao, nome: a.nome })),
          ]);
          this.semLimite.set(semLimiteDePontos(ficha));
          this.rascunho.set(ficha.status === 'RASCUNHO');
          if (resumo) this.saldoConfirmado.set(resumo.pontosVantagemDisponiveis);
          this.configs.set(configs);
          this.compradas.set(compradas);
          this.disponiveis.set(disponiveis);
          this.carregando.set(false);
          this.ficha = ficha;
          this.lerProgressao(resumo);
          if (compradas.some((v) => (v as { origem?: string | null }).origem === 'SISTEMA')) {
            lerDoadores(this.configApi, ficha)
              .pipe(takeUntilDestroyed(this.destroyRef))
              .subscribe((doadores) => this.doadores.set(doadores));
          }
        },
        error: () => {
          this.carregando.set(false);
          this.falhou.set(true);
        },
      });
  }

  protected trocarAba(aba: Aba): void {
    this.aba.set(aba);
    if (this.busca().trim()) this.abaTocadaNaBusca.set(aba);
  }

  protected buscar(termo: string): void {
    this.busca.set(termo);
  }

  protected filtrar(categoria: string): void {
    this.categoria.set(categoria);
  }

  protected aoAbrir(valor: unknown): void {
    const abertos = ([] as unknown[]).concat(valor ?? []).map(String);
    if (this.filtrando()) {
      this.fechadosNaBusca.set(
        this.grupos()
          .map((g) => g.titulo)
          .filter((t) => !abertos.includes(t)),
      );
    } else {
      this.abertos.set(abertos);
      this.fechados.set(
        this.grupos()
          .map((g) => g.titulo)
          .filter((t) => !abertos.includes(t)),
      );
    }
  }

  protected alternarLeitura(id: number): void {
    this.inteiras.update((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(id)) novo.add(id);
      return novo;
    });
  }

  protected readonly emPontos = pontosTexto;

  protected elevada({ minha }: Item): string | null {
    return minha && minha.vale > minha.nivelAtual
      ? textoDaElevada(minha.pelosItens, minha.nivelAtual, this.isMestre())
      : null;
  }

  private ehDesvantagem(item: Item): boolean {
    return item.config.tipoVantagem === 'DESVANTAGEM';
  }

  protected efeitos(item: Item) {
    return efeitosEmTexto(item.config.efeitos);
  }

  /** O jogador só desfaz o que ele mesmo escolheu, e enquanto é rascunho */
  protected podeRetirar(item: Item): boolean {
    return item.minha?.origem === 'JOGADOR' && this.rascunho() && !this.desatualizado();
  }

  /** Na criação, quem já tem a vantagem sobe, baixa e retira no próprio cartão */
  protected comControles(item: Item): boolean {
    return this.rascunho() && !!item.minha && item.config.tipoVantagem !== 'INSOLITUS';
  }

  /**
   * Baixa o que comprou ou o que subiu do que a classe ou raça deu. A desvantagem da
   * classe ou raça só o Mestre baixa, pela ficha.
   */
  protected podeBaixar(item: Item): boolean {
    return item.minha?.origem === 'JOGADOR' || (item.minha?.origem === 'SISTEMA' && !this.ehDesvantagem(item));
  }

  protected fazendo(item: Item, acao: Acao): boolean {
    return this.emAndamento() === item.id && this.acao() === acao;
  }

  protected aoAbrirDesvantagens(valor: unknown): void {
    this.desvantagensNoToque.set(([] as unknown[]).concat(valor ?? []).map(String));
  }

  protected baixar(item: Item, evento?: Event): void {
    const id = item.minha?.id;
    if (id === undefined) return;
    this.desfazer(item, 'menos', () => this.fichasApi.baixarNivelVantagem(this.fichaId(), id), evento);
  }

  protected retirar(item: Item, evento?: Event): void {
    const id = item.minha?.id;
    if (id === undefined) return;
    this.desfazer(item, 'retirar', () => this.fichasApi.revogarVantagem(this.fichaId(), id), evento);
  }

  private desfazer(item: Item, acao: Acao, pedido: () => Observable<unknown>, evento?: Event): void {
    if (this.emAndamento() !== null) return;
    this.acao.set(acao);
    this.emAndamento.set(item.id);
    this.comprando.emit(true);
    const cartao = cartaoDe(evento);
    // O saldo é o que o servidor disser; a recusa vem com a mensagem dele, pelo interceptor
    const depois = () => this.recarregar(null, () => this.devolverFoco(cartao, acao));
    pedido().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: depois, error: depois });
  }

  private devolverFoco(cartao: HTMLElement | null, acao: Acao): void {
    afterNextRender(() => devolverFoco(cartao, acao), { injector: this.injector });
  }

  protected soDoMestre(item: Item): boolean {
    return item.config.tipoVantagem === 'INSOLITUS' && !item.minha;
  }

  private motivoDoGrupo(item: Item): string {
    if (this.soDoMestre(item)) return SO_O_MESTRE;
    const motivos = item.situacao?.motivos ?? [];
    return motivos.length && motivos.every((m) => SO_PONTOS.test(m)) ? 'Faltam pontos' : 'Falta requisito';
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
    if (custo === 0) return 'Sem custo';
    return `${custo} ${custo === 1 ? 'pt' : 'pts'}`;
  }

  protected pontosGastos(custo: number): string {
    return custo ? `${pontos(custo)} ${custo === 1 ? 'gasto' : 'gastos'}` : 'não gastou ponto';
  }

  protected descricaoDaConta(item: Item, texto: string): string | null {
    return descricaoAlemDaConta(texto, item.config.efeitos);
  }

  protected origem(item: Item): string | null {
    // A origem de verdade primeiro: raça e classe também dão insólitas
    if (item.minha?.origem === 'SISTEMA') return quemDeu(item.id, this.doadores(), item.minha.concedidaPor) ?? ORIGENS['SISTEMA'];
    if (item.config.tipoVantagem === 'INSOLITUS') return 'Dado pelo Mestre';
    return ORIGENS[item.minha?.origem ?? ''] ?? null;
  }

  /** No cartão da desvantagem, a mesma frase com maiúscula */
  protected deQuem(item: Item): string {
    const de = quemDeu(item.id, this.doadores(), item.minha?.concedidaPor) ?? ORIGENS['SISTEMA'];
    return de.charAt(0).toUpperCase() + de.slice(1);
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
      // Com a parte desligada o servidor não cobra o requisito
      if (r.tipo === 'APTIDAO' && !this.comAptidoes()) continue;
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
      case 'BONUS':
        return `${r.bonusNome} ${r.valorMinimo}`;
      case 'NIVEL':
        return `Nível ${r.valorMinimo} do personagem`;
      case 'RENASCIMENTO':
      case 'ASCENSAO':
        return quantasVidas(r.tipo, r.valorMinimo);
    }
  }

  protected pedirConfirmacao(item: Item, evento?: Event): void {
    // Na criação tudo se desfaz: age no toque
    if (this.rascunho()) {
      this.fecharDetalhes();
      this.comprar(item, evento);
      return;
    }
    const custo = item.situacao?.custoProximoNivel ?? 0;
    const depois = this.saldo() - custo;
    const preco = custo === 0 ? 'sem gastar pontos' : `por ${pontos(custo)}`;
    const acao = item.minha
      ? `Subir ${item.nome} para o nível ${item.minha.nivelAtual + 1} ${preco}?`
      : `Comprar ${item.nome} ${preco}?`;
    const sobra = depois < 0 ? `Passa ${pontos(-depois)} do total.` : `${depois === 1 ? 'Resta' : 'Restam'} ${depois} depois.`;
    const desvantagem = this.ehDesvantagem(item);
    const devolve = item.config.pontosDevolvidos ?? 0;

    this.fecharDetalhes();
    this.confirmationService.confirm({
      key: 'vantagens',
      header: desvantagem ? 'Assumir desvantagem' : item.minha ? 'Subir de nível' : 'Comprar vantagem',
      message: desvantagem
        ? `Assumir ${item.nome}?${devolve ? ` Devolve ${pontosTexto(devolve)}.` : ''}`
        : `${acao} ${sobra} Só o Mestre pode desfazer.`,
      acceptLabel: desvantagem ? 'Assumir' : item.minha ? 'Subir' : 'Comprar',
      rejectLabel: 'Agora não',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.comprar(item),
    });
  }

  private comprar(item: Item, evento?: Event): void {
    if (this.emAndamento() !== null) return;
    const cartao = cartaoDe(evento);
    this.acao.set('mais');
    const custo = item.situacao?.custoProximoNivel ?? 0;
    this.emAndamento.set(item.id);
    this.pendente.set(custo);
    this.comprando.emit(true);

    const pedido = item.minha
      ? this.fichasApi.aumentarNivelVantagem(this.fichaId(), item.minha.id)
      : this.fichasApi.comprarVantagem(this.fichaId(), { vantagemConfigId: item.id });

    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (this.rascunho()) {
          // O saldo e o nível na tela são a resposta
          this.recarregar(this.ehDesvantagem(item) ? null : this.saldoConfirmado() - custo,
            () => this.devolverFoco(cartao, 'mais'));
          return;
        }
        // Compra feita: a lista volta às categorias
        this.busca.set('');
        if (this.ehDesvantagem(item)) {
          this.toastService.success(`${item.nome} assumida.`);
          // O saldo é o que o servidor disser: a tela não soma a devolução
          this.recarregar(null);
          return;
        }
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
  private recarregar(saldoEsperado: number | null, depois?: () => void): void {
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
        const saldo = resumo ? resumo.pontosVantagemDisponiveis : saldoEsperado;
        if (saldo !== null) {
          this.saldoConfirmado.set(saldo);
          this.pendente.set(0);
          this.pontosAtualizados.emit(saldo);
        }
        this.emAndamento.set(null);
        this.comprando.emit(false);
        this.lerProgressao(resumo);
        depois?.();
      });
  }

  /** À parte: a compra nunca espera por isto */
  private lerProgressao(resumo: FichaResumo | null): void {
    this.lendoProgressao?.unsubscribe();
    if (!this.ficha || !resumo) {
      this.leitura.set(null);
      return;
    }
    this.lendoProgressao = this.progressao
      .ler(this.fichaId(), this.jogoId(), this.ficha, resumo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((leitura) => this.leitura.set(leitura));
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
