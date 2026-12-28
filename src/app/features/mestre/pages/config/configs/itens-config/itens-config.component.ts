import { ChangeDetectionStrategy, Component, computed, inject, signal, WritableSignal, ViewChild } from '@angular/core';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { primeiraLinhaDaLista } from '@shared/paginacao/primeira-linha';
import { buscaDoEndereco } from '@shared/components/base-config/busca-do-endereco';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { RouterLink } from '@angular/router';
import { Subscription, forkJoin, tap } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import { ConfigLoadState } from '@shared/components/base-config/config-load-state.service';
import { TABELA_EM_CARTOES } from '@shared/styles/tabela-em-cartoes.styles';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AuthService } from '@services/auth.service';
import { Agrupamento, ehGrupo, registrosNaTela, trilhaDaLinha } from '@shared/tags/agrupar';
import { CabecalhoGrupoComponent } from '@shared/tags/cabecalho-grupo.component';
import { CampoTagsComponent } from '@shared/tags/campo-tags.component';
import { FiltroTagsComponent } from '@shared/tags/filtro-tags.component';
import { achaPorTag, tagsUsadas, temTodas, textoDasTags } from '@shared/tags/tags';
import { CampoImagemComponent } from '@shared/components/campo-imagem/campo-imagem.component';
import { ImagemCadastro } from '@core/models/imagem-cadastro.model';
import { DecimalPipe } from '@angular/common';
import { TrazerItensPadraoComponent } from './trazer-itens-padrao/trazer-itens-padrao.component';
import { AtualizarItensProntosComponent } from './atualizar-itens-prontos/atualizar-itens-prontos.component';
import { separarEfeitoEspecial } from '@shared/components/efeito-especial/efeito-especial';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { CampoPrecoComponent } from '@shared/preco/campo-preco.component';
import { PrecoComponent } from '@shared/preco/preco.component';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { comparavel } from '@core/calculo/aparencia';
import { KitsLidosService } from '@core/services/regras/kits-lidos.service';
import { TELAS_CONFIG } from '../../config-telas';
import { acharAlvo, Alvo, CADASTRO_DO_REQUISITO, OpcaoDeAlvo, opcoesDeAlvo, pedeValor, TipoComAlvo } from './requisito-item';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ItemConfigService } from '@core/services/business/config/item-config.service';
import {
  ItemConfigResumo,
  ItemConfigResponse,
  ItemEfeitoResponse,
  ItemEfeitoRequest,
  ItemRequisitoResponse,
  ItemRequisitoRequest,
  TipoItemEfeito,
  TipoRequisito,
  TIPO_EFEITO_LABELS,
  TIPO_REQUISITO_LABELS,
} from '@core/models/item-config.model';
import { RaridadeItemConfig } from '@core/models/raridade-item-config.model';
import {
  TipoItemConfig,
  CATEGORIA_LABELS,
  CATEGORIA_SEVERITY,
  CategoriaItem,
  TagSeverity,
} from '@core/models/tipo-item-config.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { AtributoConfig } from '@core/models/atributo-config.model';
import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { BonusConfig } from '@core/models/config.models';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { menos } from '@shared/sinal-de-menos';
import { CamposDadivaComponent } from '@shared/components/campos-dadiva/campos-dadiva.component';
import {
  conferirDadiva, Dadiva, dadivaDe, dadivaVazia, ehDadiva, ErroDadiva, JA_DA_ISSO, mesmaDadiva, pedidoDaDadiva, textoDaDadiva,
} from '@shared/components/campos-dadiva/dadiva';
import { CondicaoConfig } from '@core/models/condicao.model';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { Parte } from '@core/services/regras/partes.catalogo';

/** Motivo da recusa do servidor */
type Recusa = { error?: { message?: string } };
const FALHA_AO_SALVAR = 'Não foi possível salvar. Confira a conexão e tente de novo.';

interface SelectOption {
  label: string;
  value: unknown;
}

/**
 * ItensConfigComponent — Catálogo de Itens do Jogo.
 *
 * Migrado para estender BaseConfigComponent.
 * Mantém tabela customizada (filtros, sub-recursos, abas).
 *
 * Endpoint: /api/v1/configuracoes/itens
 */
import { detalheAutomatico } from '@shared/components/detalhe/abertura-automatica';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { Descarte } from '@shared/components/config-dialogo/descarte';

@Component({
  selector: 'app-itens-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CamposDadivaComponent,
    VOLTAR_FECHA,
    AvisoNaoSalvoComponent,
    DetalheGavetaComponent,
    AjudaComponent,
    FormsModule,
    ReactiveFormsModule,
    BarraAcoesComponent,
    ButtonModule,
    CampoPrecoComponent,
    PrecoComponent,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    TableModule,
    TabsModule,
    TagModule,
    TextareaModule,
    TooltipModule,
    MessageModule,
    RouterLink,
    CampoImagemComponent,
    IconeItemComponent,
    DecimalPipe,
    TrazerItensPadraoComponent,
    AtualizarItensProntosComponent,
    CampoTagsComponent,
    FiltroTagsComponent,
    CabecalhoGrupoComponent,
  ],
  providers: [ConfirmationService],
  styles: [
    TABELA_EM_CARTOES,
    `
    :host ::ng-deep .p-inputnumber-horizontal .p-inputnumber-button {
      flex: 0 0 44px;
      width: 44px;
      min-height: 44px;
    }

    /* O número encolhe no lugar dos botões, sem rolagem lateral */
    :host ::ng-deep .p-inputnumber-horizontal .p-inputnumber-input {
      flex: 1 1 0;
      width: 0;
      min-width: 0;
      min-height: 44px;
    }

    @media (max-width: 767px) {
      :host ::ng-deep .p-datatable-tbody > tr > td {
        text-align: left;
      }

      /* O preço quebra entre moedas; o rótulo dele fica inteiro */
      :host ::ng-deep .p-datatable-tbody > tr > td[data-label='Valor']::before {
        flex-shrink: 0;
      }
    }
  `,
  ],
  template: `
      <div class="flex align-items-start">
      <div class="min-w-0" style="flex: 1000 1 0%"
        [style.max-width]="detalheId() !== null && tela.larga() ? null : '1280px'">


      @if (!hasGame()) {
        <div class="surface-100 flex align-items-center gap-3 p-4 border-round mb-4">
          <i class="pi pi-exclamation-triangle text-2xl text-orange-400"></i>
          <div>
            <p class="font-semibold m-0 mb-1">Nenhum jogo selecionado</p>
            <p class="text-sm text-color-secondary m-0">
              Selecione um jogo no cabeçalho para gerenciar o Catálogo de Itens.
            </p>
          </div>
        </div>
      }

      <!-- Header -->
      <div class="flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <div class="flex align-items-center gap-1">
            <h1 class="text-3xl md:text-4xl font-semibold m-0">Catálogo de Itens</h1>
            <app-ajuda chave="config.item.tela" />
          </div>
          <p class="text-sm text-color-secondary m-0">Os equipamentos que os personagens podem carregar</p>
          @if (hasGame() && comKits()) {
            <a routerLink="/mestre/config/kits" class="inline-flex align-items-center gap-2 font-semibold text-color no-underline" style="min-height: 44px">
              <i class="pi pi-briefcase" aria-hidden="true"></i>
              <span class="underline">Kits de aventureiro{{ nomesDosKits() ? ' (' + nomesDosKits()!.length + ')' : '' }}</span>
              <i class="pi pi-angle-right text-sm" aria-hidden="true"></i>
            </a>
          }
        </div>
        @if (hasGame()) {
          @if (!tela.celular()) {
            <div class="flex flex-wrap gap-2">
              <p-button
                label="Trazer itens do padrão"
                severity="secondary"
                [outlined]="true"
                (onClick)="trazendo.set(true)"
              />
              <p-button
                label="Atualizar itens prontos"
                severity="secondary"
                [outlined]="true"
                (onClick)="atualizando.set(true)"
              />
              <p-button
                label="Novo Item"
                icon="pi pi-plus"
                (onClick)="openDialog()"
              />
            </div>
          }
        }
      </div>

      @if (trazendo() && currentGameId(); as jogoId) {
        <app-trazer-itens-padrao
          [visivel]="true"
          (visivelChange)="trazendo.set($event)"
          [jogoId]="jogoId"
          [moedas]="moedas()"
          (trazidos)="aoTrazerItens()"
        />
      }
      @if (atualizando() && currentGameId(); as jogoId) {
        <app-atualizar-itens-prontos
          [visivel]="true"
          (visivelChange)="atualizando.set($event)"
          [jogoId]="jogoId"
          (atualizados)="aoTrazerItens()"
          (trazerNovos)="trazendo.set(true)"
        />
      }

      <!-- Filtros -->
      @if (hasGame()) {
        <div class="flex gap-2 mb-3 flex-wrap">
          <p-select
            [options]="raridadeFilterOptions()"
            [(ngModel)]="filtroRaridadeId"
            optionLabel="label"
            optionValue="value"
            placeholder="Filtrar por raridade..."
            [showClear]="true"
            class="w-full md:w-14rem"
            ariaLabel="Filtrar por raridade"
            (onChange)="aplicarFiltros()"
          />
          <p-select
            [options]="categoriaFilterOptions"
            [(ngModel)]="filtroCategoria"
            optionLabel="label"
            optionValue="value"
            placeholder="Filtrar por categoria..."
            [showClear]="true"
            class="w-full md:w-14rem"
            ariaLabel="Filtrar por categoria"
            (onChange)="aplicarFiltros()"
          />
          <input
            pInputText
            [(ngModel)]="filtroBusca"
            placeholder="Buscar por nome ou tag..."
            aria-label="Buscar item por nome ou tag"
            (input)="aplicarFiltros()"
            class="w-full md:w-14rem"
          />
          <app-filtro-tags class="w-full md:w-30rem" [opcoes]="tagsDoJogo()" [selecionadas]="filtroTags"
            (mudou)="mudarFiltroTags($event)" [agrupado]="agrupado()" [total]="itensFiltrados().length"
            (agrupar)="agrupamento.ligar($event)" />
          @if (filtroAtivo()) {
            @if (!tela.celular()) {
              <p-button
                label="Limpar filtros"
                icon="pi pi-times"
                severity="secondary"
                [outlined]="true"
                (onClick)="limparFiltros()"
              />
            }
          }
        </div>
      }

      <!-- Aviso: o que falta cadastrar antes -->
      @for (falta of faltaCadastrar(); track falta.rota) {
        <p-message severity="warn" styleClass="w-full mb-3">
          <span>
            Para criar itens, cadastre ao menos {{ falta.oQue }} em
            <a [routerLink]="falta.rota" class="text-primary font-semibold">{{ falta.tela }}</a>.
          </span>
        </p-message>
      }

      <!-- Erro de carga: nunca se parece com lista vazia -->
      @if (carga.erro()) {
        <p-message severity="error" styleClass="w-full mb-3">
          <div class="flex flex-wrap align-items-center gap-3">
            <span>Não foi possível carregar os dados de Itens.</span>
            <p-button
              label="Tentar novamente"
              icon="pi pi-refresh"
              severity="secondary"
              [outlined]="true"
              (onClick)="carga.tentarNovamente()"
            />
          </div>
        </p-message>
      }

      <!-- Tabela -->
      @if (!carga.erro()) {
        <p-table
          [value]="linhas()"
          [rowTrackBy]="trilhaDaLinha"
          [loading]="loadingTable() || carga.carregando()"
          [paginator]="!agrupado() && itensFiltrados().length > 10"
          [rows]="linhasPorPagina()"
          [first]="primeiraLinha()"
          (onPage)="primeiraLinha.set($event.first); linhasPorPagina.set($event.rows)"
          [rowsPerPageOptions]="[10, 25, 50]"
          styleClass="p-datatable-sm"
        >
          <ng-template #header>
            <tr>
              <th>Raridade</th>
              <th style="min-width: 8rem">Nome</th>
              <th>Tipo</th>
              @if (comPeso()) {
                <th style="width: 6rem">Peso</th>
              }
              <th [style.width]="detalheId() !== null && tela.larga() ? '6rem' : '26%'">Valor</th>
              <th style="width: 6rem">Nível mín.</th>
              <th style="width: 8rem">Ações</th>
            </tr>
          </ng-template>
          <ng-template #body let-item>
            @if (ehGrupo(item)) {
              <tr>
                <td colspan="7">
                  <app-cabecalho-grupo [grupo]="item" (alternar)="agrupamento.alternar($event)" />
                </td>
              </tr>
            } @else {
            <tr [class.p-datatable-row-selected]="item.id === detalheId()" [attr.aria-current]="item.id === detalheId() ? 'true' : null">
              <td data-label="Raridade">
                <div class="flex align-items-center gap-2">
                  <div
                    class="border-round flex-shrink-0 w-1rem h-1rem border-1 surface-border"
                    [style.background-color]="item.raridadeCor"
                  ></div>
                  <span class="text-sm font-semibold">{{ item.raridadeNome }}</span>
                </div>
              </td>
              <td class="font-semibold" data-label="Nome">
                <div class="flex align-items-start min-w-0">
                <app-icone-item class="mr-2 align-self-start mt-2" [imagem]="item.imagem" [icone]="item.icone" [categoria]="item.categoria" />
                <div class="flex-1 min-w-0" style="overflow-wrap: anywhere">
                  <button
                    type="button"
                    class="block w-full bg-transparent border-none p-0 text-left cursor-pointer"
                    style="font: inherit; color: inherit; min-height: 48px"
                    [attr.aria-label]="'Detalhes de ' + item.nome"
                    (click)="abrirDetalheDoItem(item)"
                  >
                    {{ item.nome }}&nbsp;<i class="pi pi-angle-right text-sm" aria-hidden="true"></i>
                  </button>
                  @if (efeitoEspecialDe(item.descricao); as especial) {
                    <span class="efeito-especial block text-sm font-normal">
                      <i class="pi pi-star-fill" aria-hidden="true"></i>
                      <span class="p-hidden-accessible">Efeito especial: </span>{{ especial.nome }}
                    </span>
                  }
                  @if (item.tags?.length) {
                    <span class="block text-sm font-normal text-color-secondary">{{ textoDasTags(item.tags) }}</span>
                  }
                </div>
                </div>
              </td>
              <td data-label="Tipo">
                <p-tag
                  [value]="getCategoriaLabel(item.categoria)"
                  [severity]="getCategoriaSeverity(item.categoria)"
                />
              </td>
              @if (comPeso()) {
                <td class="text-sm" data-label="Peso">{{ item.peso | number: '1.0-2' }} kg</td>
              }
              <td class="text-sm" data-label="Valor">
                @if (item.valor !== null && item.valor !== undefined) {
                  <app-preco [valor]="item.valor" [moedas]="moedas()" />
                } @else {
                  —
                }
              </td>
              <td class="text-sm" data-label="Nível mín.">{{ item.nivelMinimo }}</td>
              <td>
                <div class="flex gap-1 justify-content-end md:justify-content-start">
                  <p-button
                    icon="pi pi-pencil"
                    [ariaLabel]="'Editar ' + item.nome"
                    [rounded]="true"
                    [text]="true"
                    severity="secondary"
                    (onClick)="editItem(item)"
                    pTooltip="Editar"
                    tooltipPosition="top"
                  />
                  <p-button
                    icon="pi pi-trash"
                    [ariaLabel]="'Excluir ' + item.nome"
                    [rounded]="true"
                    [text]="true"
                    severity="danger"
                    (onClick)="confirmDelete(item.id!)"
                    pTooltip="Excluir"
                    tooltipPosition="top"
                  />
                </div>
              </td>
            </tr>
            }
          </ng-template>
          <ng-template #emptymessage>
            <tr>
              <td colspan="7">
                <div class="rpg-empty-state">
                  <i class="pi pi-inbox rpg-empty-state__icon"></i>
                  @if (kitsNoVazio(); as kits) {
                    <p class="rpg-empty-state__title">Nenhum item com “{{ filtrosAplicados().busca }}”</p>
                    <p class="rpg-empty-state__subtitle">{{ kits.frase }}</p>
                    <p-button label="Ver kits" icon="pi pi-briefcase" routerLink="/mestre/config/kits" [queryParams]="kits.endereco" />
                    <p-button label="Limpar filtros" severity="secondary" [outlined]="true" (onClick)="limparFiltros()" />
                  } @else if (filtroAtivo()) {
                    <p class="rpg-empty-state__title">Nenhum item encontrado com os filtros aplicados</p>
                    <p-button label="Limpar filtros" icon="pi pi-times" (onClick)="limparFiltros()" />
                  } @else {
                    <p class="rpg-empty-state__title">Nenhum item cadastrado</p>
                    <p class="rpg-empty-state__subtitle">
                      O catálogo é de onde saem os equipamentos da mochila dos personagens.
                    </p>
                    @for (falta of faltaCadastrar(); track falta.rota) {
                      <p-button
                        [label]="'Cadastrar ' + falta.tela"
                        icon="pi pi-arrow-right"
                        [routerLink]="falta.rota"
                      />
                    } @empty {
                      @if (!tela.celular()) {
                        <p-button label="Novo Item" icon="pi pi-plus" (onClick)="openDialog()" />
                      }
                    }
                  }
                </div>
              </td>
            </tr>
          </ng-template>
        </p-table>
      }


      </div>
      <app-detalhe-gaveta
        [editando]="dialogVisible()"
        tipo="item"
        [jogoId]="currentGameId()"
        [linhas]="detalheAberto()?.linhas ?? []"
        [itens]="items()"
        [indice]="detalheAberto()?.indice ?? null"
        [podeEditar]="true"
        [moedas]="moedas()"
        (indiceMudou)="irNoDetalhe($event)"
        (editar)="editItem($event)"
        (fechou)="fecharDetalhe()"
      />
      </div>

    @if (tela.celular() && hasGame() && !carga.erro()) {
      <app-barra-acoes [principal]="acaoNovo" [mais]="maisAcoes()" />
    }

    <!-- Dialog de criação/edição -->
    <p-dialog
      #dialogo
      [visible]="dialogVisible()"
      (visibleChange)="onDialogVisibleChange($event)"
      [header]="editMode() ? 'Editar Item' : 'Novo Item'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '56rem', maxWidth: '95vw' }"
    >
      <p-tabs [(value)]="activeTab">
        <p-tablist>
          <p-tab value="dados">Dados Básicos</p-tab>
          <p-tab value="efeitos">
            Efeitos
            @if (efeitos().length) {
              <span class="ml-1 badge-atributo">{{ efeitos().length }}</span>
            }
          </p-tab>
          <p-tab value="requisitos">
            Requisitos
            @if (requisitos().length) {
              <span class="ml-1 badge-atributo">{{ requisitos().length }}</span>
            }
          </p-tab>
        </p-tablist>

        <p-tabpanels>
          <!-- Aba 1: Dados Básicos -->
          <p-tabpanel value="dados">
            <form [formGroup]="form" (ngSubmit)="save()">
              <div class="flex flex-column gap-4 p-2">

                @for (falta of faltaCadastrar(); track falta.rota) {
                  <p-message severity="warn" styleClass="w-full">
                    <span>
                      Falta cadastrar {{ falta.oQue }}.
                      <a [routerLink]="falta.rota" class="text-primary font-semibold">Ir para {{ falta.tela }}</a>
                    </span>
                  </p-message>
                }

                <!-- Linha: Nome + Raridade -->
                <div class="grid">
                  <div class="col-12 md:col-6">
                    <div class="flex flex-column gap-2">
                      <label for="item-nome" class="font-semibold">
                        Nome <span class="text-red-400">*</span>
                      </label>
                      <input
                        pInputText
                        id="item-nome"
                        formControlName="nome"
                        placeholder="Nome do item..."
                        [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
                      />
                      @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
                        <small class="text-red-400">
                          @if (form.get('nome')?.errors?.['required']) { Campo obrigatório }
                          @if (form.get('nome')?.errors?.['minlength']) { Mínimo de 2 caracteres }
                        </small>
                      }
                    </div>
                  </div>
                  <div class="col-12 md:col-6">
                    <div class="flex flex-column gap-2">
                      <label for="item-raridade" class="font-semibold">
                        Raridade <span class="text-red-400">*</span>
                      </label>
                      <div class="flex align-items-center gap-2">
                        @if (raridadeSelecionadaCor()) {
                          <div
                            class="border-round flex-shrink-0 w-1rem h-1rem border-1 surface-border"
                            [style.background-color]="raridadeSelecionadaCor()"
                          ></div>
                        }
                        <p-select
                          inputId="item-raridade"
                          appendTo="body"
                          (onChange)="raridadeSelecionadaId.set($event.value)"
                          formControlName="raridadeId"
                          [invalid]="!!form.get('raridadeId')?.invalid && !!form.get('raridadeId')?.touched"
                          [options]="raridadesOptions()"
                          optionLabel="label"
                          optionValue="value"
                          placeholder="Selecione a raridade..."
                          class="flex-1"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Linha: Tipo + Nível Mínimo -->
                <div class="grid">
                  <div class="col-12 md:col-6">
                    <div class="flex flex-column gap-2">
                      <label for="item-tipo" class="font-semibold">
                        Tipo <span class="text-red-400">*</span>
                      </label>
                      <p-select
                        inputId="item-tipo"
                        appendTo="body"
                        [fluid]="true"
                        [filter]="tipos().length > 8"
                        emptyFilterMessage="Nada encontrado"
                        formControlName="tipoId"
                        [invalid]="!!form.get('tipoId')?.invalid && !!form.get('tipoId')?.touched"
                        [options]="tiposOptions()"
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Selecione o tipo..."
                        [group]="true"
                      >
                        <ng-template #group let-group>
                          <p-tag
                            [value]="group.label"
                            [severity]="group.severity"
                            class="text-xs"
                          />
                        </ng-template>
                      </p-select>
                    </div>
                  </div>
                  <div class="col-12 md:col-6">
                    <div class="flex flex-column gap-2">
                      <label for="item-nivelMinimo" class="font-semibold">
                        Nível Mínimo <span class="text-red-400">*</span>
                      </label>
                      <p-input-number
                        [fluid]="true"
                        inputId="item-nivelMinimo"
                        [maxFractionDigits]="0"
                        formControlName="nivelMinimo"
                        [invalid]="!!form.get('nivelMinimo')?.invalid && !!form.get('nivelMinimo')?.touched"
                        [min]="1"
                      />
                    </div>
                  </div>
                </div>

                <app-campo-preco inputId="item-valor" [moedas]="moedas()" formControlName="valor" />

                <!-- Peso, durabilidade e ordem -->
                <div class="grid">
                  @if (comPeso()) {
                    <div class="col-12 md:col-6">
                      <div class="flex flex-column gap-2">
                        <div class="flex align-items-center gap-1">
                          <label for="item-peso" class="font-semibold">
                          Peso (kg) <span class="text-red-400">*</span>
                        </label>
                          <app-ajuda chave="config.item.peso" />
                        </div>
                        <p-input-number
                          [fluid]="true"
                          inputId="item-peso"
                          formControlName="peso"
                          [invalid]="!!form.get('peso')?.invalid && !!form.get('peso')?.touched"
                          [min]="0"
                          [step]="0.1"
                          [minFractionDigits]="1"
                          [maxFractionDigits]="2"
                        />
                      </div>
                    </div>
                  }
                  @if (comDesgaste()) {
                    <div class="col-12 md:col-6">
                      <div class="flex flex-column gap-2">
                        <div class="flex align-items-center gap-1">
                          <label for="item-duracaoPadrao" class="font-semibold">
                          Durabilidade padrão
                          <span class="text-color-secondary text-xs ml-1">(deixe vazio para indestrutível)</span>
                        </label>
                          <app-ajuda chave="config.item.durabilidade" />
                        </div>
                        <p-input-number
                          [fluid]="true"
                          inputId="item-duracaoPadrao"
                          [maxFractionDigits]="0"
                          formControlName="duracaoPadrao"
                          [min]="1"
                        />
                      </div>
                    </div>
                  }
                  <div class="col-12 md:col-6">
                    <div class="flex flex-column gap-2">
                      <label for="item-ordemExibicao" class="font-semibold">
                        Ordem de Exibição
                      </label>
                      <p-input-number
                        [fluid]="true"
                        inputId="item-ordemExibicao"
                        [maxFractionDigits]="0"
                        formControlName="ordemExibicao"
                        [min]="1"
                      />
                    </div>
                  </div>
                </div>

                <!-- Propriedades -->
                <div class="flex flex-column gap-2">
                  <label for="item-propriedades" class="font-semibold">Propriedades</label>
                  <input
                    pInputText
                    id="item-propriedades"
                    formControlName="propriedades"
                    placeholder="Ex: versátil, finura, arremesso"
                  />
                </div>

                <!-- Descrição -->
                <div class="flex flex-column gap-2">
                  <label for="item-descricao" class="font-semibold">Descrição</label>
                  <textarea
                    pTextarea
                    id="item-descricao"
                    formControlName="descricao"
                    [rows]="3"
                    placeholder="Descrição do item..."
                    [autoResize]="true"
                    aria-describedby="item-descricao-ajuda"
                  ></textarea>
                  <small id="item-descricao-ajuda" class="text-color-secondary">Para destacar um efeito, escreva no fim, em um parágrafo só dele: Efeito especial · Nome: o que faz.</small>
                </div>

                <app-campo-tags inputId="item-tags" formControlName="tags" [sugestoes]="tagsDoJogo()"
                  exemplos="Loja de Pedravale, Tesouro do dragão, Clã do Norte."
                  ajudaTexto="Os jogadores também veem. Não escreva segredos." />

                <!-- Imagem: envia na hora, fora do formulário -->
                <!-- Fechar não destrói o conteúdo do diálogo: é este @if que solta o campo -->
                @if (editMode() && dialogVisible()) {
                  <app-campo-imagem
                    cadastro="itens"
                    [idDoCadastro]="currentEditId()!"
                    [nome]="nomeDoItem()"
                    [imagem]="imagemDoItem()"
                    (mudou)="aoMudarImagem(currentEditId()!, $event)"
                    [entregarDepois]="imagemChegou"
                  />
                } @else if (!editMode()) {
                  <small class="text-color-secondary">Depois de criar, abra o item para pôr uma imagem.</small>
                }

              </div>

              <!-- Enter salva: os botões visíveis ficam no rodapé do diálogo -->
              <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
            </form>
          </p-tabpanel>

          <!-- Aba 2: Efeitos -->
          <p-tabpanel value="efeitos">
            <div class="flex flex-column gap-3 p-2">
              <div class="flex align-items-center gap-1">
                <div class="text-xl font-semibold">Efeitos do Item</div>
                <app-ajuda chave="config.item.efeitos" />
              </div>

              @if (efeitos().length) {
                <div class="flex flex-column gap-2">
                  @for (efeito of efeitos(); track efeito.id) {
                    <div class="surface-100 flex justify-content-between align-items-start gap-2 p-3 border-round">
                      <div class="flex flex-column gap-1">
                        <p-tag [value]="getTipoEfeitoLabel(efeito.tipoEfeito)" severity="info" />
                        <span class="text-sm text-color-secondary">
                          {{ descreverEfeito(efeito) }}
                        </span>
                        @if (efeito.habilidadeNome) {
                          <span class="text-sm text-color-secondary">Só deste item</span>
                        }
                        @if (efeito.problema) {
                          <p-message severity="warn" icon="pi pi-exclamation-triangle">
                            {{ efeito.problema }} Edite ou remova.
                          </p-message>
                        }
                        @if (efeito.descricaoEfeito) {
                          <span class="text-xs text-color-secondary font-italic">{{ efeito.descricaoEfeito }}</span>
                        }
                      </div>
                      <div class="flex flex-shrink-0">
                        <p-button icon="pi pi-pencil" [rounded]="true" [text]="true" severity="secondary"
                          [style]="alvoDeToque" (onClick)="editarEfeito(efeito)" ariaLabel="Editar efeito" />
                        <p-button
                          icon="pi pi-trash"
                          [rounded]="true"
                          [text]="true"
                          severity="danger"
                          [style]="alvoDeToque"
                          (onClick)="confirmRemoveEfeito(efeito.id)"
                          ariaLabel="Remover efeito"
                          pTooltip="Remover efeito"
                        />
                      </div>
                    </div>
                  }
                </div>
              } @else {
                <div class="text-center p-4 text-color-secondary">
                  <i class="pi pi-bolt text-3xl mb-2 block"></i>
                  <p class="m-0">Nenhum efeito configurado</p>
                </div>
              }

              <!-- Formulário de novo efeito -->
              <div class="flex flex-column gap-3 border-top-1 surface-border pt-3 mt-2">
                <div class="text-sm font-semibold text-color-secondary">
                  {{ editandoEfeito() === null ? 'Adicionar Efeito' : 'Editar Efeito' }}
                </div>
                @if (alvoDoEfeitoSumiu()) {
                  <p-message severity="warn" icon="pi pi-exclamation-triangle">O alvo anterior foi excluído. Escolha outro.</p-message>
                }

                <div class="flex flex-column gap-2">
                  <label class="font-semibold text-sm">Tipo de Efeito <span class="text-red-400">*</span></label>
                  <p-select
                    appendTo="body"
                    [options]="tipoEfeitoOptions()"
                    [(ngModel)]="novoEfeitoTipo"
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Selecione o tipo..."
                    (onChange)="onTipoEfeitoChange()"
                  />
                </div>

                @if (novoEfeitoTipo()) {

                  @if (novoEfeitoTipo() === 'BONUS_ATRIBUTO') {
                    <div class="flex flex-column gap-2">
                      <label class="font-semibold text-sm">Atributo Alvo <span class="text-red-400">*</span></label>
                      <p-select
                        appendTo="body"
                        [options]="atributosOptions()"
                        [(ngModel)]="novoEfeitoAtributoId"
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Selecione o atributo..."
                      />
                    </div>
                  }

                  @if (novoEfeitoTipo() === 'BONUS_APTIDAO') {
                    <div class="flex flex-column gap-2">
                      <label class="font-semibold text-sm">Aptidão Alvo <span class="text-red-400">*</span></label>
                      <p-select
                        appendTo="body"
                        [options]="aptidoesOptions()"
                        [(ngModel)]="novoEfeitoAptidaoId"
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Selecione a aptidão..."
                      />
                    </div>
                  }

                  @if (novoEfeitoTipo() === 'BONUS_DERIVADO') {
                    <div class="flex flex-column gap-2">
                      <label class="font-semibold text-sm">Bônus Derivado Alvo <span class="text-red-400">*</span></label>
                      <p-select
                        appendTo="body"
                        [options]="bonusOptions()"
                        [(ngModel)]="novoEfeitoBonusId"
                        optionLabel="label"
                        optionValue="value"
                        placeholder="Selecione o bônus..."
                      />
                    </div>
                  }

                  @if (dadivaEscolhida(); as tipoDadiva) {
                    <app-campos-dadiva [tipo]="tipoDadiva" [valor]="novaDadiva()" (valorChange)="mudarDadiva($event)" [vantagens]="vantagens()"
                      [condicoes]="condicoes()" [habilidades]="habilidades()" [carregado]="apoioCarregado()"
                      [erro]="erroDaDadiva()" />
                  }

                  @if (alvoSemCadastro(); as alvo) {
                    <p-message severity="warn" styleClass="w-full">
                      <span>
                        Falta cadastrar {{ alvo.oQue }}.
                        <a [routerLink]="alvo.rota" class="text-primary font-semibold">Ir para {{ alvo.tela }}</a>
                      </span>
                    </p-message>
                  }

                  @if (novoEfeitoTipo() !== 'FORMULA_CUSTOMIZADA' && novoEfeitoTipo() !== 'EFEITO_DADO' && !dadivaEscolhida()) {
                    <div class="flex flex-column gap-2">
                      <label class="font-semibold text-sm">
                        Valor Fixo <span class="text-red-400">*</span>
                      </label>
                      <!-- Botões dos lados: o teclado do iOS não tem sinal de menos -->
                      <p-input-number
                        [fluid]="true"
                        [(ngModel)]="novoEfeitoValorFixo"
                        [maxFractionDigits]="0"
                        [showButtons]="true"
                        buttonLayout="horizontal"
                        incrementButtonIcon="pi pi-plus"
                        decrementButtonIcon="pi pi-minus"
                        inputStyleClass="text-center"
                        [min]="-999"
                        [max]="999"
                        placeholder="Ex: 2"
                      />
                    </div>
                  }

                  @if (novoEfeitoTipo() === 'EFEITO_DADO') {
                    <div class="grid">
                      <div class="col-12 md:col-6 flex flex-column gap-2">
                        <label for="dado-quantidade" class="font-semibold text-sm">Quantos dados <span class="text-red-400">*</span></label>
                        <p-input-number inputId="dado-quantidade" inputmode="numeric" [fluid]="true"
                          [min]="1" [max]="20" [maxFractionDigits]="0" [(ngModel)]="novoDadoQuantidade"
                          (onInput)="novoDadoQuantidade.set(inteiro($event.value))" />
                      </div>
                      <div class="col-12 md:col-6 flex flex-column gap-2">
                        <label for="dado-faces" class="font-semibold text-sm">Faces <span class="text-red-400">*</span></label>
                        <p-input-number inputId="dado-faces" inputmode="numeric" [fluid]="true"
                          [min]="2" [max]="100" [maxFractionDigits]="0" placeholder="Ex: 6" [(ngModel)]="novoDadoFaces"
                          (onInput)="novoDadoFaces.set(inteiro($event.value))" />
                      </div>
                    </div>
                    <div class="flex flex-column gap-2">
                      <label for="dado-nome" class="font-semibold text-sm">Nome do dado (opcional)</label>
                      <input id="dado-nome" pInputText maxlength="60" [(ngModel)]="novoDadoNome" placeholder="Ex: Fogo" />
                    </div>
                    @if (previaDado(); as previa) {
                      <span class="text-2xl font-bold">{{ previa }}</span>
                    }
                  }

                  @if (novoEfeitoTipo() === 'FORMULA_CUSTOMIZADA') {
                    <div class="flex flex-column gap-2">
                      <label for="onde-soma" class="font-semibold text-sm">Onde soma <span class="text-red-400">*</span></label>
                      <p-select inputId="onde-soma" appendTo="body" [options]="ondeSomaOptions()" [group]="true"
                        optionLabel="label" optionValue="value" optionGroupLabel="label" optionGroupChildren="items"
                        placeholder="Escolha" [(ngModel)]="novoEfeitoOndeSoma" />
                    </div>
                    <div class="flex flex-column gap-2">
                      <label class="font-semibold text-sm">Fórmula <span class="text-red-400">*</span></label>
                      <input
                        pInputText
                        [(ngModel)]="novoEfeitoFormula"
                        placeholder="Ex: FOR / 2 + nivel"
                      />
                      <small class="text-color-secondary">{{ siglas() }}</small>
                    </div>
                  }

                  @if (!dadivaEscolhida()) {
                    <div class="flex flex-column gap-2">
                      <label class="font-semibold text-sm">Descrição do Efeito</label>
                      <input
                        pInputText
                        [(ngModel)]="novoEfeitoDescricao"
                        placeholder="Ex: +2 de Força enquanto equipado"
                      />
                    </div>
                  }

                  @if (erroEfeito()) {
                    <p-message severity="error">{{ erroEfeito() }}</p-message>
                  }

                  <div class="flex flex-column md:flex-row gap-2">
                    <p-button
                      [icon]="editandoEfeito() === null ? 'pi pi-plus' : 'pi pi-check'"
                      [label]="editandoEfeito() === null ? 'Adicionar Efeito' : 'Salvar efeito'"
                      [style]="alvoDeToque"
                      [disabled]="!podeAdicionarEfeito()"
                      (onClick)="adicionarEfeito()"
                    />
                    <p-button label="Cancelar efeito" severity="secondary" [text]="true" [style]="alvoDeToque"
                      (onClick)="resetEfeitoForm()" />
                  </div>
                }
              </div>
            </div>
          </p-tabpanel>

          <!-- Aba 3: Requisitos -->
          <p-tabpanel value="requisitos">
            <div class="flex flex-column gap-3 p-2">
              <div class="text-xl font-semibold">Requisitos do Item</div>

              @if (requisitos().length) {
                <div class="flex flex-column gap-2">
                  @for (req of requisitos(); track req.id) {
                    <div class="surface-100 flex justify-content-between align-items-center gap-2 p-3 border-round">
                      <div class="flex flex-wrap align-items-center gap-2">
                        <p-tag [value]="getTipoRequisitoLabel(req.tipo)" severity="secondary" />
                        @if (req.alvo) {
                          <span class="font-semibold text-sm">{{ req.alvo }}</span>
                          @if (alvoExcluido(req)) {
                            <p-tag value="excluído" severity="warn" />
                          }
                        }
                        @if (req.valorMinimo !== null && req.valorMinimo !== undefined) {
                          <span class="text-sm text-color-secondary">&#8805; {{ req.valorMinimo }}</span>
                        }
                      </div>
                      <div class="flex flex-shrink-0">
                        <p-button icon="pi pi-pencil" [rounded]="true" [text]="true" severity="secondary"
                          [style]="alvoDeToque" (onClick)="editarRequisito(req)" ariaLabel="Editar requisito" />
                        <p-button
                          icon="pi pi-trash"
                          [rounded]="true"
                          [text]="true"
                          severity="danger"
                          [style]="alvoDeToque"
                          (onClick)="confirmRemoveRequisito(req.id)"
                          ariaLabel="Remover requisito"
                          pTooltip="Remover requisito"
                        />
                      </div>
                    </div>
                  }
                </div>
              } @else {
                <div class="text-center p-4 text-color-secondary">
                  <i class="pi pi-lock text-3xl mb-2 block"></i>
                  <p class="m-0">Nenhum requisito configurado</p>
                </div>
              }

              @if (falaDeUmaDestas()) {
                <p class="m-0 text-sm text-color-secondary">Várias raças (ou classes) valem como "uma destas": basta a ficha ter uma.</p>
              }

              <!-- Formulário de requisito -->
              <div class="flex flex-column gap-3 border-top-1 surface-border pt-3 mt-2">
                <div class="text-sm font-semibold text-color-secondary">
                  {{ editandoRequisito() === null ? 'Adicionar Requisito' : 'Editar Requisito' }}
                </div>

                <div class="flex flex-column gap-2">
                  <label for="req-tipo" class="font-semibold text-sm">Tipo <span class="text-red-400">*</span></label>
                  <p-select inputId="req-tipo" appendTo="body" [fluid]="true" [options]="tipoRequisitoOptions"
                    [ngModel]="novoRequisitoTipo()" (ngModelChange)="mudarTipoRequisito($event)"
                    optionLabel="label" optionValue="value" placeholder="Tipo..." />
                </div>

                @if (cadastroDoAlvo(); as cadastro) {
                  @if (alvoDoRequisitoSumiu()) {
                    <p-message severity="warn" icon="pi pi-exclamation-triangle">
                      {{ alvoDoRequisitoSumiu() }} (excluído). Escolha outro.
                    </p-message>
                  }
                  <div class="flex flex-column gap-2">
                    <label for="req-alvo" class="font-semibold text-sm">{{ cadastro.rotulo }} <span class="text-red-400">*</span></label>
                    <p-select inputId="req-alvo" appendTo="body" [fluid]="true" [options]="opcoesDoRequisito()"
                      [filter]="opcoesDoRequisito().length > 8" emptyFilterMessage="Nada encontrado"
                      [ngModel]="novoRequisitoAlvo() || null" (ngModelChange)="novoRequisitoAlvo.set($event ?? '')"
                      optionLabel="label" optionValue="value" optionDisabled="disabled" placeholder="Escolha" />
                  </div>
                  @if (cadastroVazio()) {
                    <p-message severity="warn" styleClass="w-full">
                      <span>
                        Falta cadastrar {{ cadastro.oQue }}.
                        <a [routerLink]="cadastro.rota" class="text-primary font-semibold">Ir para {{ cadastro.tela }}</a>
                      </span>
                    </p-message>
                  }
                }

                @if (novoRequisitoTipo() && pedeValor(novoRequisitoTipo()!)) {
                  <div class="flex flex-column gap-2">
                    <label for="req-valor" class="font-semibold text-sm">
                      {{ novoRequisitoTipo() === 'NIVEL' ? 'Nível' : 'Valor mínimo' }} <span class="text-red-400">*</span>
                    </label>
                    <p-input-number inputId="req-valor" inputmode="numeric" [fluid]="true" [min]="1" [maxFractionDigits]="0"
                      [ngModel]="novoRequisitoValorMinimo()" (ngModelChange)="novoRequisitoValorMinimo.set($event)"
                      (onInput)="novoRequisitoValorMinimo.set(inteiro($event.value))" />
                  </div>
                }

                @if (erroRequisito()) {
                  <p-message severity="error">{{ erroRequisito() }}</p-message>
                }
                @if (faltaNoRequisito(); as falta) {
                  <small class="text-color-secondary" role="status">{{ falta }}</small>
                }

                <div class="flex flex-column md:flex-row gap-2">
                  <p-button
                    [icon]="editandoRequisito() === null ? 'pi pi-plus' : 'pi pi-check'"
                    [label]="editandoRequisito() === null ? 'Adicionar' : 'Salvar requisito'"
                    [style]="alvoDeToque"
                    [disabled]="!!faltaNoRequisito()"
                    (onClick)="adicionarRequisito()"
                  />
                  @if (novoRequisitoTipo()) {
                    <p-button label="Cancelar requisito" severity="secondary" [text]="true" [style]="alvoDeToque"
                      (onClick)="resetRequisitoForm()" />
                  }
                </div>
              </div>
            </div>
          </p-tabpanel>
        </p-tabpanels>
      </p-tabs>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <app-aviso-nao-salvo />
          @if (erroSalvar()) {
            <p-message severity="error" styleClass="w-full">{{ erroSalvar() }}</p-message>
          }
          <div class="flex justify-content-end gap-2">
            @if (activeTab() === 'dados' || !editMode()) {
              <p-button label="Cancelar" severity="secondary" [outlined]="true" (onClick)="pedirParaFechar()" />
              <p-button
                [label]="editMode() ? 'Salvar Alterações' : 'Criar Item'"
                icon="pi pi-check"
                [loading]="salvando()"
                (onClick)="save()"
              />
            } @else {
              <p-button label="Fechar" severity="secondary" [outlined]="true" (onClick)="pedirParaFechar()" />
            }
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class ItensConfigComponent extends BaseConfigComponent<
  ItemConfigResumo,
  ItemConfigService
> {
  protected override service = inject(ItemConfigService);
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly authService = inject(AuthService);
  /** Campo escondido continua no formulário: salvar mantém o valor gravado */
  protected comPeso = computed(() => this.partes.ligada('PESO_CARGA', this.currentGameId()));
  protected comDesgaste = computed(() => this.partes.ligada('DURABILIDADE', this.currentGameId()));
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly carga = inject(ConfigLoadState);
  protected readonly tela = inject(TelaCelular);

  protected readonly acaoNovo: AcaoBarra = {
    id: 'novo-item',
    rotulo: 'Novo Item',
    icone: 'pi pi-plus',
    executar: () => this.openDialog(),
  };

  /** "Trazer itens do padrão" aberto */
  protected readonly trazendo = signal(false);
  /** "Atualizar itens prontos" aberto */
  protected readonly atualizando = signal(false);

  protected readonly maisAcoes = computed<AcaoBarra[]>(() => [
    { id: 'trazer-padrao', rotulo: 'Trazer itens do padrão', icone: 'pi pi-download', executar: () => this.trazendo.set(true) },
    { id: 'atualizar-prontos', rotulo: 'Atualizar itens prontos', icone: 'pi pi-refresh', executar: () => this.atualizando.set(true) },
    ...(this.filtroAtivo()
      ? [{ id: 'limpar-filtros', rotulo: 'Limpar filtros', icone: 'pi pi-times', executar: () => this.limparFiltros() }]
      : []),
  ]);

  /** Vieram itens e, com eles, talvez tipos e raridades */
  protected aoTrazerItens(): void {
    const jogoId = this.currentGameId();
    if (!jogoId) return;
    // É o aviso de sucesso que faz o menu recontar o catálogo
    this.toastService.success('Catálogo atualizado.');
    this.loadData();
    this.dadosDeApoio(jogoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
  }
  private edicaoEmCurso?: Subscription;

  // ---- Estado local de loading da tabela ----
  protected readonly loadingTable = signal(false);

  // ---- Estado do dialog ----
  protected readonly activeTab = signal<string | number | undefined>('dados');
  protected readonly raridadeSelecionadaId = signal<number | null>(null);

  // ---- Sub-recursos do item em edição ----
  protected readonly efeitos = signal<ItemEfeitoResponse[]>([]);
  protected readonly requisitos = signal<ItemRequisitoResponse[]>([]);

  // ---- Dados de apoio ----
  protected readonly raridades = signal<RaridadeItemConfig[]>([]);
  protected readonly tipos = signal<TipoItemConfig[]>([]);
  protected readonly atributos = signal<AtributoConfig[]>([]);
  protected readonly aptidoes = signal<AptidaoConfig[]>([]);
  protected readonly bonusConfigs = signal<BonusConfig[]>([]);
  private readonly racas = signal<Alvo[]>([]);
  private readonly classes = signal<Alvo[]>([]);
  protected readonly vantagens = signal<VantagemConfig[]>([]);
  protected readonly condicoes = signal<CondicaoConfig[]>([]);
  protected readonly habilidades = signal<HabilidadeConfig[]>([]);
  protected readonly moedas = signal<MoedaConfig[]>([]);
  private leituraDasMoedas?: Subscription;

  /** Só depois da resposta dá para afirmar que um cadastro está vazio */
  protected readonly apoioCarregado = signal(false);

  protected readonly faltaCadastrar = computed(() => {
    if (!this.apoioCarregado()) return [];
    return [
      ...(this.raridades().length
        ? []
        : [{ oQue: 'uma raridade', tela: 'Raridades', rota: '/mestre/config/raridades-item' }]),
      ...(this.tipos().length
        ? []
        : [{ oQue: 'um tipo de item', tela: 'Tipos de Item', rota: '/mestre/config/tipos-item' }]),
    ];
  });

  protected readonly alvoSemCadastro = computed(() => {
    if (!this.apoioCarregado()) return null;
    switch (this.novoEfeitoTipo()) {
      case 'BONUS_ATRIBUTO':
        return this.atributos().length
          ? null
          : { oQue: 'um atributo', tela: 'Atributos', rota: '/mestre/config/atributos' };
      case 'BONUS_APTIDAO':
        return this.aptidoes().length
          ? null
          : { oQue: 'uma aptidão', tela: 'Aptidões', rota: '/mestre/config/aptidoes' };
      case 'BONUS_DERIVADO':
        return this.bonusConfigs().length
          ? null
          : { oQue: 'um bônus', tela: 'Bônus', rota: '/mestre/config/bonus' };
      default:
        return null;
    }
  });

  // ---- Filtros ----
  protected filtroRaridadeId: number | null = null;
  protected filtroCategoria: CategoriaItem | null = null;
  private readonly endereco = buscaDoEndereco();
  protected filtroBusca = this.endereco.termo();
  protected filtroTags: string[] = [];
  protected readonly textoDasTags = textoDasTags;
  protected readonly ehGrupo = ehGrupo;
  readonly agrupamento = new Agrupamento('itens', () => `${this.authService.currentUser()?.id}:${this.currentGameId()}`);
  protected readonly tagsDoJogo = computed(() => tagsUsadas(this.items()));
  protected readonly filtrosAplicados = signal<{
    raridadeId: number | null;
    categoria: CategoriaItem | null;
    busca: string;
    tags: string[];
  }>({ raridadeId: null, categoria: null, busca: this.filtroBusca, tags: [] });

  // ---- Formulário de novo efeito ----
  protected novoEfeitoTipo = signal<TipoItemEfeito | null>(null);
  protected novoEfeitoAtributoId = signal<number | null>(null);
  protected novoEfeitoAptidaoId = signal<number | null>(null);
  protected novoEfeitoBonusId = signal<number | null>(null);
  protected novoEfeitoValorFixo = signal<number | null>(null);
  protected novoEfeitoFormula = signal<string>('');
  protected novoEfeitoDescricao = signal<string>('');
  /** "campo:valor" do pedido, ex.: "bonusAlvoId:3" ou "alvoFormula:VIDA" */
  protected novoEfeitoOndeSoma = signal<string | null>(null);
  protected novoDadoQuantidade = signal<number | null>(1);
  protected novoDadoFaces = signal<number | null>(null);
  protected novoDadoNome = signal<string>('');
  protected readonly erroEfeito = signal('');
  protected novaDadiva = signal(dadivaVazia());
  /** Vai abaixo do campo, não no pé do formulário */
  protected readonly erroDaDadiva = signal<ErroDadiva | null>(null);
  protected readonly dadivaEscolhida = computed(() => {
    const tipo = this.novoEfeitoTipo();
    return ehDadiva(tipo) ? tipo : null;
  });

  protected readonly ondeSomaOptions = computed(() => {
    const itens = (campo: string, lista: { id: number; nome: string }[]) =>
      lista.map((c) => ({ label: c.nome, value: `${campo}:${c.id}` }));
    return [
      { label: 'Atributos', items: itens('atributoAlvoId', this.atributos()) },
      { label: 'Aptidões', items: this.ligada('APTIDOES') ? itens('aptidaoAlvoId', this.aptidoes()) : [] },
      { label: 'Bônus', items: itens('bonusAlvoId', this.bonusConfigs()) },
      { label: 'Vida', items: [{ label: 'Vida', value: 'alvoFormula:VIDA' }] },
      { label: 'Essência', items: this.ligada('ESSENCIA') ? [{ label: 'Essência', value: 'alvoFormula:ESSENCIA' }] : [] },
    ].filter((g) => g.items.length > 0);
  });

  protected readonly siglas = computed(() => {
    const siglas = this.atributos().map((a) => a.abreviacao).filter(Boolean);
    return siglas.length ? `Use nivel e as siglas: ${siglas.join(', ')}.` : 'Use nivel.';
  });

  protected readonly previaDado = computed(() => {
    const faces = this.novoDadoFaces();
    const quantos = this.novoDadoQuantidade();
    return faces && quantos ? `${quantos}D${faces} ${this.novoDadoNome().trim()}`.trim() : '';
  });

  // ---- Formulário de novo requisito ----
  protected novoRequisitoTipo = signal<TipoRequisito | null>(null);
  protected novoRequisitoAlvo = signal<string>('');
  protected novoRequisitoValorMinimo = signal<number | null>(null);

  protected readonly editandoEfeito = signal<number | null>(null);
  protected readonly editandoRequisito = signal<number | null>(null);
  /** Alvo gravado que não está mais no cadastro, do que está sendo editado */
  protected readonly alvoDoEfeitoSumiu = signal(false);
  protected readonly alvoDoRequisitoSumiu = signal('');
  protected readonly erroRequisito = signal('');
  protected readonly erroSalvar = signal('');
  /** Efeito e requisito de item novo ainda não têm id no servidor */
  private idLocal = 0;

  protected readonly alvoDeToque = { 'min-height': '44px', 'min-width': '44px' };
  protected readonly pedeValor = pedeValor;

  private readonly alvosPorTipo = computed<Record<TipoComAlvo, OpcaoDeAlvo[]>>(() => ({
    ATRIBUTO: opcoesDeAlvo(this.atributos().map((a) => ({ nome: a.nome, sigla: a.abreviacao }))),
    BONUS: opcoesDeAlvo(this.bonusConfigs()),
    APTIDAO: opcoesDeAlvo(this.aptidoes()),
    VANTAGEM: opcoesDeAlvo(this.vantagens()),
    CLASSE: opcoesDeAlvo(this.classes()),
    RACA: opcoesDeAlvo(this.racas()),
  }));

  protected readonly cadastroDoAlvo = computed(() => {
    const tipo = this.novoRequisitoTipo();
    return tipo && tipo !== 'NIVEL' ? CADASTRO_DO_REQUISITO[tipo] : null;
  });

  protected readonly opcoesDoRequisito = computed(() => {
    const tipo = this.novoRequisitoTipo();
    return tipo && tipo !== 'NIVEL' ? this.alvosPorTipo()[tipo] : [];
  });

  protected readonly cadastroVazio = computed(() => this.apoioCarregado() && !this.opcoesDoRequisito().length);

  protected readonly faltaNoRequisito = computed(() => {
    const tipo = this.novoRequisitoTipo();
    if (!tipo) return 'Escolha o tipo.';
    const cadastro = this.cadastroDoAlvo();
    if (cadastro && !this.novoRequisitoAlvo()) return `Escolha ${cadastro.escolha}.`;
    if (!pedeValor(tipo) || (this.novoRequisitoValorMinimo() ?? 0) >= 1) return '';
    return tipo === 'NIVEL' ? 'Informe o nível.' : 'Informe o valor mínimo, a partir de 1.';
  });

  protected readonly falaDeUmaDestas = computed(() => [this.novoRequisitoTipo(), ...this.requisitos().map((r) => r.tipo)]
    .some((t) => t === 'RACA' || t === 'CLASSE'));

  // ---- Options para selects ----
  protected readonly tipoEfeitoOptions = computed<SelectOption[]>(() =>
    (Object.keys(TIPO_EFEITO_LABELS) as TipoItemEfeito[])
      .filter((k) => !(k === 'BONUS_APTIDAO' && !this.ligada('APTIDOES')) && !(k === 'BONUS_ESSENCIA' && !this.ligada('ESSENCIA'))
        && !(k === 'BONUS_CARGA' && !this.ligada('PESO_CARGA'))
        // o que está sendo editado continua escolhido, mesmo com a parte desligada
        && !(ehDadiva(k) && !!this.parteDesligadaDe(k) && k !== this.tipoGravado()))
      .map((k) => ({ label: TIPO_EFEITO_LABELS[k], value: k })));

  protected readonly tipoRequisitoOptions: SelectOption[] = (Object.keys(TIPO_REQUISITO_LABELS) as TipoRequisito[])
    .map((k) => ({ label: TIPO_REQUISITO_LABELS[k], value: k }));

  protected readonly categoriaFilterOptions = (Object.keys(CATEGORIA_LABELS) as CategoriaItem[])
    .map((k) => ({ label: CATEGORIA_LABELS[k], value: k }));

  // ---- Computed options ----
  protected readonly raridadesOptions = computed(() =>
    this.raridades().map((r) => ({ label: r.nome, value: r.id, cor: r.cor }))
  );

  protected readonly raridadeFilterOptions = computed(() => [
    ...this.raridades().map((r) => ({ label: r.nome, value: r.id })),
  ]);

  protected readonly tiposOptions = computed(() => {
    const grupos: { label: string; severity: string; items: SelectOption[] }[] = [];
    (Object.keys(CATEGORIA_LABELS) as CategoriaItem[]).forEach((cat) => {
      const tiposGrupo = this.tipos()
        .filter((t) => t.categoria === cat)
        .map((t) => ({ label: t.nome, value: t.id }));
      if (tiposGrupo.length > 0) {
        grupos.push({ label: CATEGORIA_LABELS[cat], severity: CATEGORIA_SEVERITY[cat], items: tiposGrupo });
      }
    });
    return grupos;
  });

  protected readonly atributosOptions = computed(() =>
    this.atributos().map((a) => ({ label: a.nome, value: a.id }))
  );

  protected readonly aptidoesOptions = computed(() =>
    this.aptidoes().map((a) => ({ label: a.nome, value: a.id }))
  );

  protected readonly bonusOptions = computed(() =>
    this.bonusConfigs().map((b) => ({ label: b.nome, value: b.id }))
  );

  protected readonly raridadeSelecionadaCor = computed(() => {
    const id = this.raridadeSelecionadaId();
    if (!id) return null;
    return this.raridades().find((r) => r.id === id)?.cor ?? null;
  });

  protected readonly filtroAtivo = computed(() => {
    const f = this.filtrosAplicados();
    return f.raridadeId != null || f.categoria != null || f.busca !== '' || f.tags.length > 0;
  });

  protected readonly itensFiltrados = computed(() => {
    const f = this.filtrosAplicados();
    return this.items().filter((item) => {
      if (f.raridadeId != null && item.raridadeId !== f.raridadeId) return false;
      if (f.categoria != null && item.categoria !== f.categoria) return false;
      if (f.busca && !item.nome.toLowerCase().includes(f.busca.toLowerCase()) && !achaPorTag(item, f.busca)) return false;
      if (!temTodas(item, f.tags)) return false;
      return true;
    });
  });

  private readonly kitsLidos = inject(KitsLidosService);
  /** O atalho aparece quando a tela de Kits aparece no menu */
  protected readonly comKits = computed(() => {
    const tela = TELAS_CONFIG.find((t) => t.rota === 'kits');
    return !!tela && (!tela.parte || this.partes.ligada(tela.parte, this.currentGameId()));
  });
  protected readonly nomesDosKits = computed(() => this.kitsLidos.nomes(this.currentGameId()));

  /** A busca não achou item, mas a pessoa pode estar atrás de um kit */
  protected readonly kitsNoVazio = computed(() => {
    const busca = comparavel(this.filtrosAplicados().busca);
    if (!busca || !this.comKits() || this.itensFiltrados().length) return null;
    const pediuKit = /\bkits?\b/.test(busca);
    // "kits" não está em "Kit do Viajante": quem digitou só a palavra vê todos
    const achados = /^kits?$/.test(busca) ? [] : (this.nomesDosKits() ?? []).filter((n) => comparavel(n).includes(busca));
    if (!achados.length) return pediuKit ? { frase: 'Os kits ficam em outra tela.', endereco: {} } : null;
    const nomes = achados.slice(0, 3).join(', ') + (achados.length > 3 ? ` e mais ${achados.length - 3}` : '');
    return {
      frase: `${achados.length === 1 ? 'Há um kit com esse nome' : 'Há kits com esse nome'}: ${nomes}.`,
      endereco: { busca: this.filtrosAplicados().busca.trim() },
    };
  });

  protected readonly trilhaDaLinha = trilhaDaLinha;
  protected readonly agrupado = computed(() => this.agrupamento.ligado() && this.tagsDoJogo().length > 0);
  protected readonly linhas = computed(() =>
    this.agrupado() ? this.agrupamento.linhas(this.itensFiltrados()) : this.itensFiltrados(),
  );

  protected readonly podeAdicionarEfeito = computed(() => {
    const tipo = this.novoEfeitoTipo();
    if (!tipo) return false;
    // O que falta aparece no campo ao tocar no botão
    if (ehDadiva(tipo)) return true;
    if (tipo === 'BONUS_ATRIBUTO' && !this.novoEfeitoAtributoId()) return false;
    if (tipo === 'BONUS_APTIDAO' && !this.novoEfeitoAptidaoId()) return false;
    if (tipo === 'BONUS_DERIVADO' && !this.novoEfeitoBonusId()) return false;
    if (tipo === 'FORMULA_CUSTOMIZADA') {
      return !!this.novoEfeitoOndeSoma() && !!this.novoEfeitoFormula().trim();
    }
    if (tipo === 'EFEITO_DADO') {
      const faces = this.novoDadoFaces() ?? 0;
      const quantos = this.novoDadoQuantidade() ?? 0;
      return faces >= 2 && faces <= 100 && quantos >= 1 && quantos <= 20;
    }
    if (this.novoEfeitoValorFixo() == null) return false;
    return true;
  });

  // ---- Métodos obrigatórios da base ----

  protected getEntityName(): string {
    return 'Item';
  }

  protected getEntityNamePlural(): string {
    return 'Itens';
  }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:          ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      raridadeId:    [null, [Validators.required]],
      tipoId:        [null, [Validators.required]],
      peso:          [0, [Validators.required, Validators.min(0)]],
      valor:         [null],
      duracaoPadrao: [null],
      nivelMinimo:   [1, [Validators.required, Validators.min(1)]],
      propriedades:  [''],
      descricao:     ['', [Validators.maxLength(2000)]],
      ordemExibicao: [null, [Validators.min(1)]],
      tags:          [[]],
      icone:         [null],
    });
  }

  // ---- Dados de apoio: a base carrega a cada troca de jogo ----

  protected override dadosDeApoio(jogoId: number) {
    return forkJoin({
      raridades: this.configApi.listRaridadesItem(jogoId),
      tipos: this.configApi.listTiposItem(jogoId),
      atributos: this.configApi.listAtributos(jogoId),
      aptidoes: this.configApi.listAptidoes(jogoId),
      bonus: this.configApi.listBonus(jogoId),
      moedas: this.configApi.listMoedas(jogoId),
      racas: this.configApi.listRacas(jogoId),
      classes: this.configApi.listClasses(jogoId),
      vantagens: this.configApi.listVantagens(jogoId),
      condicoes: this.configApi.listCondicoes(jogoId),
      habilidades: this.configApi.listHabilidades(jogoId),
    }).pipe(
      tap((r) => {
        this.raridades.set(r.raridades);
        this.tipos.set(r.tipos);
        this.atributos.set(r.atributos);
        this.aptidoes.set(r.aptidoes);
        this.bonusConfigs.set(r.bonus);
        this.moedas.set(r.moedas);
        this.racas.set(r.racas);
        this.classes.set(r.classes);
        this.vantagens.set(r.vantagens);
        this.condicoes.set(r.condicoes);
        this.habilidades.set(r.habilidades);
        this.apoioCarregado.set(true);
      }),
    );
  }

  /** Ao abrir o formulário: a relação antiga gravaria outro preço. Sem resposta, fica a que está. */
  private relerMoedas(): void {
    const jogoId = this.currentGameId();
    if (!jogoId) return;
    this.leituraDasMoedas?.unsubscribe();
    this.leituraDasMoedas = this.configApi.listMoedas(jogoId)
      .pipe(emSilencio(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (moedas) => {
          if (JSON.stringify(moedas) !== JSON.stringify(this.moedas())) this.moedas.set(moedas);
        },
        error: () => undefined,
      });
  }

  protected override limparDadosDeApoio(): void {
    this.leituraDasMoedas?.unsubscribe();
    this.trazendo.set(false);
    this.edicaoEmCurso?.unsubscribe();
    this.loadingTable.set(false);
    this.apoioCarregado.set(false);
    this.raridades.set([]);
    this.tipos.set([]);
    this.atributos.set([]);
    this.aptidoes.set([]);
    this.bonusConfigs.set([]);
    this.moedas.set([]);
    this.racas.set([]);
    this.classes.set([]);
    this.vantagens.set([]);
    this.condicoes.set([]);
    this.habilidades.set([]);
    this.efeitos.set([]);
    this.requisitos.set([]);
    // Roda também na primeira carga: a busca do endereço continua
    this.reiniciarFiltros(this.endereco.termo());
  }

  protected readonly imagemDoItem = signal<ImagemCadastro | null>(null);
  /** O nome salvo, para a confirmação: o do formulário pode estar sendo digitado */
  protected readonly nomeDoItem = signal('');

  /** A imagem já foi salva no servidor: só a tela acompanha, sem mexer no formulário */
  protected aoMudarImagem(itemId: number, imagem: ImagemCadastro | null): void {
    this.items.update((itens) => itens.map((i) => (i.id === itemId ? { ...i, imagem } : i)));
    if (this.currentEditId() === itemId) this.imagemDoItem.set(imagem);
  }

  protected readonly imagemChegou = (itemId: number, imagem: ImagemCadastro | null) =>
    this.aoMudarImagem(itemId, imagem);

  // ---- openDialog ----

  override openDialog(): void {
    this.relerMoedas();
    this.service.abrirEdicao?.(null);
    this.form = this.buildForm();
    this.editMode.set(false);
    this.currentEditId.set(null);
    this.activeTab.set('dados');
    this.efeitos.set([]);
    this.requisitos.set([]);
    this.resetEfeitoForm();
    this.resetRequisitoForm();
    this.erroSalvar.set('');
    this.form.reset({ nivelMinimo: 1, peso: 0, ordemExibicao: this.proximaOrdem(), tags: [] });
    this.raridadeSelecionadaId.set(null);
    this.imagemDoItem.set(null);
    this.nomeDoItem.set('');
    this.dialogVisible.set(true);
  }

  protected readonly linhasPorPagina = signal(10);
  protected readonly primeiraLinha = primeiraLinhaDaLista({
    total: () => this.itensFiltrados().length,
    porPagina: () => this.linhasPorPagina(),
    recorte: () => [this.currentGameId(), this.filtrosAplicados(), this.agrupado()],
  });

  /** "Próximo" no detalhe atravessa páginas: a lista vai junto */
  override irNoDetalhe(indice: number): void {
    super.irNoDetalhe(indice);
    const posicao = this.itensFiltrados().findIndex((item) => item.id === this.detalheId());
    if (posicao >= 0) this.primeiraLinha.set(posicao - (posicao % this.linhasPorPagina()));
  }

  private readonly automatico = detalheAutomatico({
    temDetalhe: () => true,
    pronta: () => !this.loadingTable() && !this.carga.carregando() && !this.carga.erro(),
    registros: () => this.agrupado() ? registrosNaTela<ItemConfigResumo>(this.linhas()) : this.itensFiltrados(),
    abertoId: () => this.detalheId(),
    abrir: (detalhe) => this.abrirDetalhe(detalhe),
  });

  protected abrirDetalheDoItem(item: ItemConfigResumo): void {
    this.automatico.tocou();
    const linhas = this.agrupado() ? registrosNaTela<ItemConfigResumo>(this.linhas()) : [...this.itensFiltrados()];
    this.abrirDetalhe({ linhas, indice: linhas.findIndex((linha) => linha.id === item.id) });
  }

  protected editItem(item: ItemConfigResumo): void {
    this.loadingTable.set(true);
    this.relerMoedas();
    this.edicaoEmCurso?.unsubscribe();
    this.edicaoEmCurso = this.service.getItem(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (full: ItemConfigResponse) => {
          this.loadingTable.set(false);
          this.editMode.set(true);
          this.currentEditId.set(full.id);
          this.activeTab.set('dados');
          this.resetEfeitoForm();
          this.resetRequisitoForm();
          this.erroSalvar.set('');
          this.service.abrirEdicao?.(full);
          this.efeitos.set(full.efeitos ?? []);
          this.requisitos.set(full.requisitos ?? []);
          this.form = this.buildForm();
          this.form.patchValue({
            nome:          full.nome,
            raridadeId:    full.raridadeId,
            tipoId:        full.tipoId,
            peso:          full.peso,
            valor:         full.valor,
            duracaoPadrao: full.duracaoPadrao,
            nivelMinimo:   full.nivelMinimo,
            propriedades:  full.propriedades,
            descricao:     full.descricao,
            ordemExibicao: full.ordemExibicao,
            tags:          full.tags ?? [],
            icone:         full.icone ?? null,
          });
          this.raridadeSelecionadaId.set(full.raridadeId);
          this.imagemDoItem.set(full.imagem ?? null);
          this.nomeDoItem.set(full.nome);
          this.dialogVisible.set(true);
        },
        error: () => this.loadingTable.set(false),
      });
  }

  override closeDialog(): void {
    this.dialogVisible.set(false);
    this.form.reset();
    this.resetEfeitoForm();
    this.resetRequisitoForm();
  }

  protected onDialogVisibleChange(visible: boolean): void {
    if (!visible && this.dialogVisible()) this.pedirParaFechar();
  }

  private readonly descarte = new Descarte(this.confirmationService, () => null);
  @ViewChild('dialogo') private dialogo?: Dialog;

  /**
   * Na edição, efeitos e requisitos já vão sendo gravados: só o formulário se perde.
   * No item novo eles só existem no diálogo.
   */
  protected pedirParaFechar(): void {
    const temOQuePerder = this.form.dirty || (!this.editMode()
      && (this.efeitos().length > 0 || this.requisitos().length > 0
        || !!this.novoEfeitoTipo() || !!this.novoRequisitoTipo()));
    if (!temOQuePerder) {
      this.closeDialog();
      return;
    }
    // Enviando, "Descartar" enganaria: o item seria gravado do mesmo jeito
    if (this.salvando()) return;
    this.descarte.perguntar(() => this.closeDialog());
    // o p-dialog já se escondeu sozinho: mostra de novo enquanto pergunta
    if (this.dialogo) this.dialogo.visible = true;
  }

  protected readonly salvando = signal(false);

  // ---- Sobrescreve save ----

  override save(): void {
    if (this.salvando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.activeTab.set('dados');
      this.toastService.warning('Confira os campos marcados', 'Atenção');
      return;
    }

    // Começado e não adicionado iria embora sem aviso
    const comecado = this.editMode() ? null : this.novoEfeitoTipo() ? 'efeito' : this.novoRequisitoTipo() ? 'requisito' : null;
    if (comecado) {
      this.activeTab.set(comecado === 'efeito' ? 'efeitos' : 'requisitos');
      this.erroSalvar.set(`Há um ${comecado} começado. Adicione ou cancele antes de criar o item.`);
      return;
    }

    const jogoId = this.currentGameId()!;
    const data = { ...this.form.value };
    data.ordemExibicao ??= this.proximaOrdem();
    // Não há escolha de ícone na tela: volta o que veio, e item sem ícone não manda o campo
    if (!data.icone) delete data.icone;

    const operation$ = this.editMode()
      ? this.service.updateItem(this.currentEditId()!, data)
      : this.service.createItem({ ...data, jogoId, ...this.postosNoItemNovo() });

    this.erroSalvar.set('');
    this.salvando.set(true);
    this.loadingTable.set(true);
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        const action = this.editMode() ? 'atualizado' : 'criado';
        this.toastService.success(`Item ${action} com sucesso`, 'Sucesso');
        this.salvando.set(false);
        this.loadingTable.set(false);
        this.closeDialog();
        this.loadData();
      },
      // O diálogo fica como está, com o motivo
      error: (erro: Recusa) => {
        this.salvando.set(false);
        this.loadingTable.set(false);
        this.erroSalvar.set(erro.error?.message ?? FALHA_AO_SALVAR);
      },
    });
  }

  /** Ausentes quando vazios: o pedido fica como sempre foi */
  private postosNoItemNovo() {
    const efeitos = this.efeitos().map(({ id: _id, problema: _problema, ...pedido }) => pedido);
    const requisitos = this.requisitos().map(({ id: _id, ...pedido }) => pedido);
    return { ...(efeitos.length && { efeitos }), ...(requisitos.length && { requisitos }) };
  }

  // ---- Sobrescreve confirmDelete para usar ConfirmationService ----

  override confirmDelete(id: number): void {
    this.automatico.excluindo(id);
    this.confirmationService.confirm({
      message: 'Tem certeza que deseja excluir este Item?',
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.delete(id),
    });
  }

  private proximaOrdem(): number {
    return Math.max(0, ...this.items().map((i) => i.ordemExibicao ?? 0)) + 1;
  }

  private confirmarRemocao(oQue: string, remover: () => void): void {
    this.confirmationService.confirm({
      message: `Remover este ${oQue} do item?`,
      header: 'Confirmar remoção',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: remover,
    });
  }

  // ===== Efeitos =====

  protected onTipoEfeitoChange(): void {
    this.novoEfeitoAtributoId.set(null);
    this.novoEfeitoAptidaoId.set(null);
    this.novoEfeitoBonusId.set(null);
    this.novoEfeitoValorFixo.set(null);
    this.novoEfeitoFormula.set('');
    this.limparFormulaEDado();
    this.limparDadiva();
    if (this.dadivaEscolhida()) this.novoEfeitoDescricao.set('');
  }

  /** Mexeu no campo, o erro dele sai */
  protected mudarDadiva(dadiva: Dadiva): void {
    this.novaDadiva.set(dadiva);
    this.erroDaDadiva.set(null);
  }

  private limparDadiva(): void {
    this.novaDadiva.set(dadivaVazia());
    this.erroDaDadiva.set(null);
  }

  protected inteiro(valor: unknown): number | null {
    const n = parseInt(String(valor ?? ''), 10);
    return Number.isFinite(n) ? n : null;
  }

  private limparFormulaEDado(): void {
    this.novoEfeitoOndeSoma.set(null);
    this.novoDadoQuantidade.set(1);
    this.novoDadoFaces.set(null);
    this.novoDadoNome.set('');
    this.erroEfeito.set('');
  }

  /** Fórmula e dado mandam só os campos deles */
  private pedidoDoEfeito(): ItemEfeitoRequest {
    const tipoEfeito = this.novoEfeitoTipo()!;
    const descricaoEfeito = this.novoEfeitoDescricao() || null;
    if (ehDadiva(tipoEfeito)) {
      return { tipoEfeito, ...pedidoDaDadiva(tipoEfeito, this.novaDadiva()), descricaoEfeito };
    }
    if (tipoEfeito === 'EFEITO_DADO') {
      return {
        tipoEfeito,
        dadoFaces: this.novoDadoFaces(),
        dadoQuantidade: this.novoDadoQuantidade(),
        dadoNome: this.novoDadoNome().trim() || null,
        descricaoEfeito,
      };
    }
    if (tipoEfeito === 'FORMULA_CUSTOMIZADA') {
      const [campo, valor] = this.novoEfeitoOndeSoma()!.split(':');
      return {
        tipoEfeito,
        formula: this.novoEfeitoFormula(),
        descricaoEfeito,
        [campo]: campo === 'alvoFormula' ? valor : Number(valor),
      };
    }
    return {
      tipoEfeito,
      atributoAlvoId: this.novoEfeitoAtributoId(),
      aptidaoAlvoId: this.novoEfeitoAptidaoId(),
      bonusAlvoId: this.novoEfeitoBonusId(),
      valorFixo: this.novoEfeitoValorFixo(),
      formula: null,
      descricaoEfeito,
    };
  }

  /** Também salva o que está em edição; no item novo, fica no diálogo */
  protected adicionarEfeito(): void {
    const itemId = this.currentEditId();
    const editando = this.editandoEfeito();
    const dto = this.pedidoDoEfeito();
    this.erroEfeito.set('');
    const tipoDadiva = this.dadivaEscolhida();
    if (tipoDadiva) {
      const erro = conferirDadiva(tipoDadiva, this.novaDadiva(), this.vantagens())
        ?? (this.efeitos().some((e) => e.id !== editando && e.tipoEfeito === tipoDadiva && mesmaDadiva(e, dto))
          ? { campo: 'alvo' as const, mensagem: JA_DA_ISSO }
          : null);
      this.erroDaDadiva.set(erro);
      if (erro) return;
    }

    if (!itemId) {
      this.porNaLista(this.efeitos, editando, { ...dto, id: editando ?? --this.idLocal });
      this.resetEfeitoForm();
      return;
    }

    const pedido$ = editando === null
      ? this.configApi.addItemEfeito(itemId, dto)
      : this.configApi.updateItemEfeito(itemId, editando, dto);
    pedido$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (gravado) => {
          this.porNaLista(this.efeitos, editando, gravado);
          this.resetEfeitoForm();
          this.toastService.success(editando === null ? 'Efeito adicionado' : 'Efeito salvo', 'Sucesso');
        },
        error: (erro: Recusa) => {
          const mensagem = erro.error?.message ?? FALHA_AO_SALVAR;
          if (tipoDadiva && erro.error?.message) this.erroDaDadiva.set({ campo: 'alvo', mensagem });
          else this.erroEfeito.set(mensagem);
        },
      });
  }

  private porNaLista<T extends { id: number }>(lista: WritableSignal<T[]>, editando: number | null, novo: T): void {
    lista.update((atual) => editando === null ? [...atual, novo] : atual.map((x) => (x.id === editando ? novo : x)));
  }

  /** Os mesmos campos, preenchidos */
  protected editarEfeito(efeito: ItemEfeitoResponse): void {
    this.resetEfeitoForm();
    this.editandoEfeito.set(efeito.id);
    this.novoEfeitoTipo.set(efeito.tipoEfeito);
    const existe = (lista: { id: number }[], id: number | null | undefined) =>
      lista.some((x) => x.id === id) ? id! : null;
    this.novoEfeitoAtributoId.set(existe(this.atributos(), efeito.atributoAlvoId));
    this.novoEfeitoAptidaoId.set(existe(this.aptidoes(), efeito.aptidaoAlvoId));
    this.novoEfeitoBonusId.set(existe(this.bonusConfigs(), efeito.bonusAlvoId));
    this.novoEfeitoValorFixo.set(efeito.valorFixo ?? null);
    this.novoEfeitoFormula.set(efeito.formula ?? '');
    this.novoEfeitoDescricao.set(efeito.descricaoEfeito ?? '');
    this.novoDadoQuantidade.set(efeito.dadoQuantidade ?? 1);
    this.novoDadoFaces.set(efeito.dadoFaces ?? null);
    this.novoDadoNome.set(efeito.dadoNome ?? '');
    if (ehDadiva(efeito.tipoEfeito)) {
      const d = dadivaDe(efeito);
      this.novaDadiva.set({
        ...d,
        vantagemId: existe(this.vantagens(), d.vantagemId),
        condicaoId: existe(this.condicoes(), d.condicaoId),
        habilidadeId: existe(this.habilidades(), d.habilidadeId),
      });
    }

    const ids = { atributoAlvoId: this.novoEfeitoAtributoId(), aptidaoAlvoId: this.novoEfeitoAptidaoId(), bonusAlvoId: this.novoEfeitoBonusId() };
    const gravado = (['atributoAlvoId', 'aptidaoAlvoId', 'bonusAlvoId'] as const).find((campo) => efeito[campo]);
    this.alvoDoEfeitoSumiu.set(!!gravado && ids[gravado] === null);
    if (efeito.tipoEfeito === 'FORMULA_CUSTOMIZADA') {
      this.novoEfeitoOndeSoma.set(efeito.alvoFormula ? `alvoFormula:${efeito.alvoFormula}`
        : gravado && ids[gravado] !== null ? `${gravado}:${ids[gravado]}` : null);
    }
  }

  protected confirmRemoveEfeito(efeitoId: number): void {
    const itemId = this.currentEditId();
    this.confirmarRemocao('efeito', () => itemId ? this.removerEfeito(itemId, efeitoId) : this.tirarEfeito(efeitoId));
  }

  private tirarEfeito(efeitoId: number): void {
    this.efeitos.update((lista) => lista.filter((e) => e.id !== efeitoId));
    if (this.editandoEfeito() === efeitoId) this.resetEfeitoForm();
  }

  private removerEfeito(itemId: number, efeitoId: number): void {
    this.configApi.removeItemEfeito(itemId, efeitoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.tirarEfeito(efeitoId);
          this.toastService.success('Efeito removido', 'Sucesso');
        },
      });
  }

  protected resetEfeitoForm(): void {
    this.editandoEfeito.set(null);
    this.alvoDoEfeitoSumiu.set(false);
    this.novoEfeitoTipo.set(null);
    this.novoEfeitoAtributoId.set(null);
    this.novoEfeitoAptidaoId.set(null);
    this.novoEfeitoBonusId.set(null);
    this.novoEfeitoValorFixo.set(null);
    this.novoEfeitoFormula.set('');
    this.novoEfeitoDescricao.set('');
    this.limparFormulaEDado();
    this.limparDadiva();
  }

  // ===== Requisitos =====

  protected mudarTipoRequisito(tipo: TipoRequisito | null): void {
    this.novoRequisitoTipo.set(tipo);
    this.novoRequisitoAlvo.set('');
    this.novoRequisitoValorMinimo.set(null);
    this.alvoDoRequisitoSumiu.set('');
    this.erroRequisito.set('');
    this.erroSalvar.set('');
  }

  /** Sem as listas carregadas, nada se afirma */
  protected alvoExcluido(req: ItemRequisitoResponse): boolean {
    return this.apoioCarregado() && req.tipo !== 'NIVEL' && !acharAlvo(this.alvosPorTipo()[req.tipo], req.alvo);
  }

  protected editarRequisito(req: ItemRequisitoResponse): void {
    this.mudarTipoRequisito(req.tipo);
    this.editandoRequisito.set(req.id);
    this.novoRequisitoValorMinimo.set(req.valorMinimo ?? null);
    if (req.tipo === 'NIVEL') return;
    const opcao = acharAlvo(this.alvosPorTipo()[req.tipo], req.alvo);
    this.novoRequisitoAlvo.set(opcao && !opcao.disabled ? opcao.value : '');
    this.alvoDoRequisitoSumiu.set(opcao ? '' : (req.alvo ?? ''));
  }

  protected adicionarRequisito(): void {
    if (this.faltaNoRequisito()) return;
    const itemId = this.currentEditId();
    const editando = this.editandoRequisito();
    const tipo = this.novoRequisitoTipo()!;
    const dto: ItemRequisitoRequest = {
      tipo,
      alvo: tipo === 'NIVEL' ? null : this.novoRequisitoAlvo(),
      valorMinimo: pedeValor(tipo) ? this.novoRequisitoValorMinimo() : null,
    };

    if (!itemId) {
      this.porNaLista(this.requisitos, editando, { ...dto, id: editando ?? --this.idLocal });
      this.resetRequisitoForm();
      return;
    }

    this.erroRequisito.set('');
    const pedido$ = editando === null
      ? this.configApi.addItemRequisito(itemId, dto)
      : this.configApi.updateItemRequisito(itemId, editando, dto);
    pedido$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (gravado) => {
          this.porNaLista(this.requisitos, editando, gravado);
          this.resetRequisitoForm();
          this.toastService.success(editando === null ? 'Requisito adicionado' : 'Requisito salvo', 'Sucesso');
        },
        error: (erro: Recusa) => this.erroRequisito.set(erro.error?.message ?? FALHA_AO_SALVAR),
      });
  }

  protected confirmRemoveRequisito(requisitoId: number): void {
    const itemId = this.currentEditId();
    this.confirmarRemocao('requisito', () =>
      itemId ? this.removerRequisito(itemId, requisitoId) : this.tirarRequisito(requisitoId));
  }

  private tirarRequisito(requisitoId: number): void {
    this.requisitos.update((lista) => lista.filter((r) => r.id !== requisitoId));
    if (this.editandoRequisito() === requisitoId) this.resetRequisitoForm();
  }

  private removerRequisito(itemId: number, requisitoId: number): void {
    this.configApi.removeItemRequisito(itemId, requisitoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.tirarRequisito(requisitoId);
          this.toastService.success('Requisito removido', 'Sucesso');
        },
      });
  }

  protected resetRequisitoForm(): void {
    this.editandoRequisito.set(null);
    this.mudarTipoRequisito(null);
  }

  // ===== Filtros =====

  protected aplicarFiltros(): void {
    this.endereco.mudou(this.filtroBusca);
    this.filtrosAplicados.set({
      raridadeId: this.filtroRaridadeId,
      categoria:  this.filtroCategoria,
      busca:      this.filtroBusca,
      tags:       this.filtroTags,
    });
  }

  protected mudarFiltroTags(tags: string[]): void {
    this.filtroTags = tags;
    this.aplicarFiltros();
  }

  protected limparFiltros(): void {
    this.endereco.mudou('');
    this.reiniciarFiltros('');
  }

  private reiniciarFiltros(busca: string): void {
    this.filtroRaridadeId = null;
    this.filtroCategoria = null;
    this.filtroBusca = busca;
    this.filtroTags = [];
    this.filtrosAplicados.set({ raridadeId: null, categoria: null, busca, tags: [] });
  }

  // ===== Helpers de display =====

  protected getCategoriaLabel(categoria: CategoriaItem): string {
    return CATEGORIA_LABELS[categoria] ?? categoria;
  }

  protected getCategoriaSeverity(categoria: CategoriaItem): TagSeverity {
    return CATEGORIA_SEVERITY[categoria] ?? 'secondary';
  }

  protected getTipoEfeitoLabel(tipo: TipoItemEfeito): string {
    return TIPO_EFEITO_LABELS[tipo] ?? tipo;
  }

  protected getTipoRequisitoLabel(tipo: TipoRequisito): string {
    return TIPO_REQUISITO_LABELS[tipo] ?? tipo;
  }

  private tipoGravado(): TipoItemEfeito | undefined {
    const id = this.editandoEfeito();
    return this.efeitos().find((e) => e.id === id)?.tipoEfeito;
  }

  /** A frase do que está desligado e cala este tipo; vazia quando vale */
  private parteDesligadaDe(tipo: TipoItemEfeito): string {
    if (!ehDadiva(tipo)) return '';
    if (!this.ligada('ITENS_QUE_DAO')) return 'itens que dão algo desligados';
    if (tipo === 'DA_CONDICAO' && !this.ligada('CONDICOES')) return 'condições desligadas';
    if (tipo === 'DA_HABILIDADE' && !this.ligada('HABILIDADES')) return 'habilidades desligadas';
    return '';
  }

  private ligada(parte: Parte): boolean {
    return this.partes.ligada(parte, this.currentGameId());
  }

  protected efeitoEspecialDe(descricao: string | null | undefined) {
    return separarEfeitoEspecial(descricao).especial;
  }

  protected descreverEfeito(efeito: ItemEfeitoResponse): string {
    return [this.oQueFaz(efeito), this.avisoSemEfeito(efeito)].filter(Boolean).join(' · ');
  }

  /** Efeito gravado continua na lista; a nota diz por que não vale agora */
  private avisoSemEfeito(e: ItemEfeitoResponse): string {
    if ((e.tipoEfeito === 'BONUS_APTIDAO' || e.aptidaoAlvoId) && !this.ligada('APTIDOES')) return 'sem efeito: aptidões desligadas';
    if ((e.tipoEfeito === 'BONUS_ESSENCIA' || e.alvoFormula === 'ESSENCIA') && !this.ligada('ESSENCIA')) return 'sem efeito: essência desligada';
    if (e.tipoEfeito === 'BONUS_CARGA' && !this.ligada('PESO_CARGA')) return 'sem efeito: peso e carga desligados';
    const desligada = this.parteDesligadaDe(e.tipoEfeito);
    return desligada ? `sem efeito: ${desligada}` : '';
  }

  private oQueFaz(efeito: ItemEfeitoResponse): string {
    if (ehDadiva(efeito.tipoEfeito)) {
      const habilidade = this.habilidades().find((h) => h.id === efeito.habilidadeAlvoId);
      return textoDaDadiva(efeito.tipoEfeito, efeito, {
        vantagem: efeito.vantagemAlvoNome ?? this.vantagens().find((v) => v.id === efeito.vantagemAlvoId)?.nome,
        condicao: efeito.condicaoAlvoNome ?? this.condicoes().find((c) => c.id === efeito.condicaoAlvoId)?.nome,
        habilidade: efeito.habilidadeAlvoNome ?? habilidade?.nome,
        dano: habilidade?.danoEfeito,
        custo: habilidade?.custoEssencia,
      }) ?? efeito.descricaoEfeito ?? 'Efeito configurado';
    }
    if (efeito.tipoEfeito === 'EFEITO_DADO' && efeito.dadoFaces) {
      return `Dado: ${efeito.dadoQuantidade ?? 1}D${efeito.dadoFaces} ${efeito.dadoNome ?? ''}`.trim();
    }
    const alvo = this.nomeDoAlvo(efeito);
    if (efeito.formula && alvo) return `${alvo}: ${efeito.formula}`;
    const partes: string[] = [];
    if (efeito.valorFixo != null) partes.push(`${efeito.valorFixo > 0 ? '+' : ''}${menos(efeito.valorFixo)}`);
    if (efeito.formula) partes.push(`fórmula: ${efeito.formula}`);
    if (efeito.tipoEfeito === 'BONUS_CARGA' && partes.length) return `${partes[0]} kg de carga máxima`;
    return partes.join(', ') || 'Efeito configurado';
  }

  private nomeDoAlvo(e: ItemEfeitoResponse): string | undefined {
    if (e.alvoFormula) return e.alvoFormula === 'VIDA' ? 'Vida' : 'Essência';
    return this.atributos().find((a) => a.id === e.atributoAlvoId)?.nome
      ?? this.aptidoes().find((a) => a.id === e.aptidaoAlvoId)?.nome
      ?? this.bonusConfigs().find((b) => b.id === e.bonusAlvoId)?.nome;
  }
}
