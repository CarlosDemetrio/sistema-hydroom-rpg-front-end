import { Component, computed, effect, inject, Injector, runInInjectionContext, signal, untracked, viewChild } from '@angular/core';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, catchError, concatMap, finalize, forkJoin, from, map, of, tap, throwError, toArray } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { FieldsetModule } from 'primeng/fieldset';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';

import { ConfigLoadState } from '../../../../../../shared/components/base-config/config-load-state.service';
import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { FormulaEditorComponent } from '../../../../../../shared/components/formula-editor/formula-editor.component';
import { valoresDaFormula } from '@shared/components/detalhe/custo';
import { RequisitosDoTextoComponent } from './requisitos-do-texto.component';
import { textoDoPreRequisito } from '@shared/components/detalhe/pre-requisito';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { AjudaComponent } from '../../../../../../shared/ajuda/ajuda.component';
import { VantagemConfig, CategoriaVantagem } from '@core/models';
import {
  VantagemPreRequisito,
  AddPreRequisitoDto,
  TipoPreRequisito,
  TipoVantagem,
} from '@core/models/vantagem-config.model';
import { AtributoConfig } from '@core/models/atributo-config.model';
import { AptidaoConfig } from '@core/models/aptidao-config.model';
import {
  BonusConfig,
  ClassePersonagem,
  DadoProspeccaoConfig,
  MembroCorpoConfig,
  Raca,
} from '@core/models/config.models';
import { VantagemEfeito, CriarVantagemEfeitoDto } from '@core/models/vantagem-efeito.model';
import { VantagemConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { uniqueNameValidator } from '@shared/validators/config-validators';
import { EfeitoFormComponent, rotuloTipoEfeito } from './efeito-form/efeito-form.component';
import { OpcaoQuemPode, QuemPodeComponent } from './quem-pode.component';
import { mudancasQuemPode, rotuloQuemPode } from './quem-pode';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';

interface TipoPreRequisitoOpcao {
  label: string;
  value: TipoPreRequisito;
}
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { menos } from '@shared/sinal-de-menos';
import { EdicaoAtrasada } from '@core/services/business/config/edicao-atrasada';
import { Descarte } from '@shared/components/config-dialogo/descarte';

@Component({
  selector: 'app-vantagens-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AvisoNaoSalvoComponent,
    DetalheGavetaComponent,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    FieldsetModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SelectButtonModule,
    ToggleSwitchModule,
    SkeletonModule,
    TagModule,
    TextareaModule,
    AjudaComponent,
    BaseConfigTableComponent,
    EfeitoFormComponent,
    FormulaEditorComponent,
    QuemPodeComponent,
    RequisitosDoTextoComponent,
  ],
  providers: [ConfirmationService],
  styles: `
    /* Três tipos lado a lado cabem em 360 px sem cortar o nome */
    ::ng-deep p-selectbutton.tipo-vantagem p-togglebutton.p-togglebutton {
      min-height: 44px;
      flex: 1 1 auto;
      padding-inline: 1px;
    }

    ::ng-deep .tipo-vantagem .p-togglebutton-content {
      padding-inline: 0;
    }

    ::ng-deep .botoes-44 .p-inputnumber-button {
      min-width: 44px;
      min-height: 44px;
    }
  `,
  template: `

      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Vantagens.
        </p-message>
      }

      @if (apoioCarregado() && !categoriasVantagem().length) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          <span>
            Toda vantagem precisa de uma categoria, e este jogo não tem nenhuma.
            <a routerLink="/mestre/config/categorias-vantagem" class="font-semibold">Cadastrar categorias</a>
          </span>
        </p-message>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Vantagens'"
        [subtitulo]="'Poderes e talentos que o personagem compra com pontos de vantagem.'"
        ajuda="config.vantagem.tela"
        [labelNovo]="'Nova Vantagem'"
        [items]="filteredItems()"
        [columns]="columns"
        [canReorder]="!filtrando()"
        [filtrado]="filtrando()"
        [rowsPerPage]="15"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onReorder)="handleReorder($event)"
        [recorte]="[filtroRaca(), filtroClasse()]"
        (onSearch)="searchQuery.set($event)"
      >
        <div filtros>
        <app-requisitos-do-texto (aplicados)="loadData()" />
        @if (racas().length || classes().length) {
          <div class="flex flex-column sm:flex-row gap-2 mb-3">
            @if (racas().length) {
              <p-select
                ariaLabel="Filtrar por raça"
                [options]="racas()"
                [ngModel]="filtroRaca()"
                (ngModelChange)="filtroRaca.set($event)"
                optionLabel="nome"
                optionValue="id"
                placeholder="Exclusivas de qualquer raça"
                [showClear]="true"
                styleClass="w-full"
                class="w-full sm:w-18rem"
              />
            }
            @if (classes().length) {
              <p-select
                ariaLabel="Filtrar por classe"
                [options]="classes()"
                [ngModel]="filtroClasse()"
                (ngModelChange)="filtroClasse.set($event)"
                optionLabel="nome"
                optionValue="id"
                placeholder="Exclusivas de qualquer classe"
                [showClear]="true"
                styleClass="w-full"
                class="w-full sm:w-18rem"
              />
            }
          </div>
        }
        </div>
        <ng-template #customCell let-item let-col="col">
          @if (col.field === 'resumo' && item.semFormula) {
            <p-tag severity="warn" value="Sem fórmula" />
          } @else if (col.field === 'quemPode' && item.quemPode) {
            <p-tag severity="info" [value]="item.quemPode" />
          } @else if (col.field === 'nome' && item.tipoVantagem === 'DESVANTAGEM') {
            {{ item.nome }} <p-tag severity="danger" value="Desvantagem" />
          } @else if (col.field === 'nome' && item.tipoVantagem === 'TITULO') {
            {{ item.nome }} <p-tag severity="secondary" value="Título" />
          }
        </ng-template>
      </app-base-config-table>

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="vantagem"
        [jogoId]="currentGameId()"
        [linhas]="detalheAberto()?.linhas ?? []"
        [itens]="items()"
        [indice]="detalheAberto()?.indice ?? null"
        [podeEditar]="true"
        (indiceMudou)="irNoDetalhe($event)"
        (editar)="openDrawer($event)"
        (fechou)="fecharDetalhe()"
      />
      </div>


    <!-- DIALOG -->
    <p-dialog
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Vantagem' : 'Nova Vantagem'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [focusOnShow]="!editMode()"
      [style]="{ width: '56rem', maxWidth: '95vw' }"
    >
      @if (drawerVisible()) {
        <div class="flex flex-column gap-3">
          <form [formGroup]="form" (ngSubmit)="save()">
            <div class="grid m-0">
              <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pr-2 mb-3">
                <label for="nome" class="font-semibold">Nome <span class="text-red-500">*</span></label>
                <input
                  pInputText
                  id="nome"
                  formControlName="nome"
                  maxlength="100"
                  class="w-full"
                  placeholder="Ex: Treinamento Ofensivo"
                  [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
                />
                @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
                  <small class="text-red-500">
                    @if (form.get('nome')?.errors?.['required']) { Escreva o nome. }
                    @if (form.get('nome')?.errors?.['minlength']) { Use pelo menos 3 letras. }
                    @if (form.get('nome')?.errors?.['uniqueName']) { Este nome já está em uso. }
                  </small>
                }
              </div>

              <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pl-2 mb-3">
                <label for="categoriaVantagemId" class="font-semibold">
                  Categoria <span class="text-red-500">*</span>
                </label>
                <p-select
                  inputId="categoriaVantagemId"
                  formControlName="categoriaVantagemId"
                  [invalid]="!!form.get('categoriaVantagemId')?.invalid && !!form.get('categoriaVantagemId')?.touched"
                  [options]="categoriasVantagem()"
                  optionLabel="nome"
                  optionValue="id"
                  placeholder="Selecione a categoria..."
                  [emptyMessage]="apoioCarregado() ? 'Nenhuma categoria cadastrada' : 'Não carregou'"
                  appendTo="body"
                  styleClass="w-full"
                  class="w-full"
                />
                @if (apoioCarregado() && !categoriasVantagem().length) {
                  <small>
                    <a routerLink="/mestre/config/categorias-vantagem" class="font-semibold">Cadastrar categorias</a>
                  </small>
                } @else if (form.get('categoriaVantagemId')?.invalid && form.get('categoriaVantagemId')?.touched) {
                  <small class="text-red-500">Escolha a categoria.</small>
                }
              </div>

              <div class="col-12 flex flex-column gap-2 p-0 mb-3">
                <div class="flex align-items-center gap-1">
                  <span id="tipo-vantagem" class="font-semibold">Tipo</span>
                  <app-ajuda [chave]="chaveDoTipo()" />
                </div>
                @if (tela.celular()) {
                  <!-- quatro botões não cabem na largura do celular -->
                  <p-select
                    class="w-full"
                    styleClass="w-full"
                    [options]="tipos"
                    optionLabel="label"
                    optionValue="value"
                    [ngModel]="tipo()"
                    (ngModelChange)="tipo.set($event)"
                    [ngModelOptions]="{ standalone: true }"
                    appendTo="body"
                    ariaLabelledBy="tipo-vantagem"
                  />
                } @else {
                  <p-selectbutton
                    class="tipo-vantagem"
                    [options]="tipos"
                    optionLabel="label"
                    optionValue="value"
                    [ngModel]="tipo()"
                    (ngModelChange)="tipo.set($event)"
                    [ngModelOptions]="{ standalone: true }"
                    [allowEmpty]="false"
                    [fluid]="true"
                    ariaLabelledBy="tipo-vantagem"
                  />
                }
                @if (tipo() === 'INSOLITUS') {
                  <small class="text-color-secondary">Só o Mestre concede, sem custo de pontos.</small>
                } @else if (tipo() === 'DESVANTAGEM') {
                  <small class="text-color-secondary">Não custa pontos. O Mestre dá, ou o jogador escolhe.</small>
                } @else if (tipo() === 'TITULO') {
                  <small class="text-color-secondary">Só o Mestre dá. Aparece junto do nome, sem custo e com um nível só.</small>
                }
              </div>

              <!-- Insólitus e Título já são só do Mestre -->
              @if (tipo() === 'VANTAGEM' || tipo() === 'DESVANTAGEM') {
                <div class="col-12 flex align-items-center justify-content-between gap-3 p-0 mb-3" style="min-height: 44px">
                  <div class="flex flex-column gap-1">
                    <label for="soDeItem" class="font-semibold">Só por item</label>
                    <small id="soDeItem-apoio" class="text-color-secondary">Não aparece para o jogador comprar. Chega por item ou pelo Mestre.</small>
                  </div>
                  <p-toggleswitch class="flex-shrink-0" inputId="soDeItem" formControlName="soDeItem" ariaDescribedBy="soDeItem-apoio" />
                </div>
              }

              @if (tipo() === 'DESVANTAGEM') {
                <div class="col-12 flex align-items-center justify-content-between gap-3 p-0 mb-3" style="min-height: 44px">
                  <label for="permiteEscolhaJogador" class="font-semibold">O jogador pode escolher na criação</label>
                  <p-toggleswitch inputId="permiteEscolhaJogador" formControlName="permiteEscolhaJogador" />
                </div>
                <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pr-2 mb-3">
                  <label for="pontosDevolvidos" class="font-semibold">Pontos de vantagem que devolve, por nível</label>
                  <p-inputnumber
                    inputId="pontosDevolvidos"
                    formControlName="pontosDevolvidos"
                    [showButtons]="true"
                    buttonLayout="horizontal"
                    incrementButtonIcon="pi pi-plus"
                    decrementButtonIcon="pi pi-minus"
                    inputmode="numeric"
                    [min]="0"
                    [max]="100"
                    styleClass="w-full botoes-44"
                    inputStyleClass="w-full text-center"
                  />
                </div>
              }

              @if (tipo() !== 'TITULO') {
                <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pr-2 mb-3">
                  <div class="flex align-items-center gap-1">
                    <label for="nivelMaximo" class="font-semibold">Nível máximo <span class="text-red-500">*</span></label>
                    <app-ajuda chave="config.vantagem.nivelMaximo" />
                  </div>
                  <p-inputnumber
                    inputId="nivelMaximo"
                    formControlName="nivelMaximo"
                    [invalid]="!!form.get('nivelMaximo')?.invalid && !!form.get('nivelMaximo')?.touched"
                    [showButtons]="true"
                    buttonLayout="horizontal"
                    incrementButtonIcon="pi pi-plus"
                    decrementButtonIcon="pi pi-minus"
                    [min]="1"
                    [max]="99"
                    styleClass="w-full"
                    inputStyleClass="w-full text-center"
                  />
                </div>
              }

              @if (tipo() === 'VANTAGEM') {
                <div class="col-12 p-0 mb-2 relative">
                  <app-ajuda class="absolute top-0 right-0 z-1" [chave]="chaveDaFormula()" />
                  <app-formula-editor
                    label="Fórmula de custo *"
                    [formula]="formulaCusto()"
                    (formulaChange)="definirFormula($event)"
                    (validationChange)="formulaValida.set($event)"
                    [variaveisFixas]="variaveisCusto()"
                    [tabelaNiveis]="tabelaCusto()"
                    [arredondarParaCima]="true"
                    placeholder="Ex: nivel_vantagem * 2"
                    [fraseResultado]="porNivel() ? 'o nível custa' : 'o custo é'"
                    textoVazio="Sem fórmula não dá para salvar: ela diz quantos pontos a vantagem custa."
                  />
                </div>
              }
            </div>
            <!-- Enter no teclado salva: os botões visíveis ficam no rodapé -->
            <button type="submit" hidden></button>
          </form>

          <app-quem-pode
            [carregado]="apoioCarregado()"
            [falhou]="carga.erroApoio()"
            (tentarNovamente)="carga.tentarNovamente()"
            [racas]="opcoesRaca()"
            [classes]="opcoesClasse()"
            [(racasMarcadas)]="quemRacas"
            [(classesMarcadas)]="quemClasses"
          />

          <div class="flex flex-column gap-1" [formGroup]="form">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" maxlength="1000" [rows]="3" class="w-full"
              placeholder="O que o jogador lê antes de comprar" [autoResize]="true"></textarea>
          </div>

          <!-- Efeitos -->
          <p-fieldset
            [legend]="'Efeitos (' + efeitos().length + ')'"
            [pt]="semLarguraMinima"
            [toggleable]="true"
            [collapsed]="efeitosFechado()"
            (collapsedChange)="efeitosFechado.set($event)"
          >
            <div class="flex flex-column gap-3">
              <div class="flex align-items-center gap-1">
                <span class="text-color-secondary text-sm">O que a vantagem muda na ficha.</span>
                <app-ajuda chave="config.vantagem.efeitos" />
              </div>

              @if (!selectedVantagem()) {
                <small class="text-color-secondary">Salve a vantagem para adicionar efeitos.</small>
              } @else if (loadingEfeitos()) {
                <p-skeleton height="3rem" />
              } @else {
                @for (efeito of efeitos(); track efeito.id) {
                  <div class="flex justify-content-between align-items-center gap-2 p-3 surface-100 border-round">
                    <div class="flex flex-column gap-1 flex-1 min-w-0" style="overflow-wrap: anywhere">
                      <span class="font-semibold">{{ tituloEfeito(efeito) }}</span>
                      <span class="text-sm text-color-secondary">{{ detalheEfeito(efeito) }}</span>
                      @if (soDescricao(efeito)) {
                        <p-tag class="align-self-start" severity="secondary" value="Só descrição, não altera a ficha" />
                      }
                    </div>
                    <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger"
                      [ariaLabel]="'Remover efeito ' + tituloEfeito(efeito)"
                      (onClick)="confirmarDelecaoEfeito(efeito)" />
                  </div>
                } @empty {
                  <small class="text-color-secondary">Sem efeito, a vantagem não muda a ficha.</small>
                }

                @if (mostrarFormAdicionarEfeito()) {
                  <div class="p-3 border-1 border-round surface-border">
                    <p class="font-semibold mb-3 mt-0">Novo efeito</p>
                    <app-efeito-form
                      [vantagemId]="selectedVantagem()!.id"
                      [dadosCarregados]="apoioCarregado()"
                      [salvando]="salvandoEfeito()"
                      (tentarNovamente)="carga.tentarNovamente()"
                      [nivelMaximoVantagem]="selectedVantagem()!.nivelMaximo"
                      [atributosDisponiveis]="atributosConfig()"
                      [aptidoesDisponiveis]="aptidoesConfig()"
                      [bonusDisponiveis]="bonusConfig()"
                      [membrosDisponiveis]="membrosConfig()"
                      [dadosDisponiveis]="dadosConfig()"
                      (efeitoSalvo)="onEfeitoSalvo($event)"
                      (cancelar)="cancelarEfeito()"
                    />
                  </div>
                } @else {
                  <p-button label="Adicionar efeito" icon="pi pi-plus" [outlined]="true"
                    (onClick)="mostrarFormAdicionarEfeito.set(true)" />
                }
              }
            </div>
          </p-fieldset>

          <!-- Outros pré-requisitos -->
          <p-fieldset
            [legend]="'Outros pré-requisitos (' + outrosPreRequisitos().length + ')'"
            [toggleable]="true"
            [collapsed]="requisitosFechado()"
            (collapsedChange)="requisitosFechado.set($event)"
          >
            <div class="flex flex-column gap-3">
              <div class="flex align-items-center gap-1">
                <span class="text-color-secondary text-sm" data-testid="hint-or-and">
                  Do mesmo tipo, basta um. De tipos diferentes, precisa de todos.
                </span>
                <app-ajuda chave="config.vantagem.preRequisitos" />
              </div>

              @if (!selectedVantagem()) {
                <small class="text-color-secondary">Salve a vantagem para exigir nível, atributo, aptidão ou outra vantagem.</small>
              } @else {
                <div class="flex flex-column gap-2" data-testid="lista-prerequisitos">
                  @for (pr of outrosPreRequisitos(); track pr.id) {
                    <div class="flex justify-content-between align-items-center gap-2 p-2 surface-100 border-round">
                      <span class="font-semibold">{{ labelPreRequisito(pr) }}</span>
                      <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger"
                        [ariaLabel]="'Remover pré-requisito ' + labelPreRequisito(pr)"
                        (onClick)="confirmarRemocaoPreRequisito(pr)" />
                    </div>
                  } @empty {
                    <small class="text-color-secondary" data-testid="estado-vazio-prerequisitos">
                      Nenhum: não precisa de mais nada para comprar.
                    </small>
                  }
                </div>

                @if (mostrarFormAdicionarPreRequisito()) {
                  <div class="flex flex-column gap-3 p-3 border-1 border-round surface-border" data-testid="form-adicionar-prerequisito">
                    <div class="grid m-0">
                      <div class="col-12 md:col-4 flex flex-column gap-1 p-0 md:pr-2 mb-2">
                        <label for="pr-tipo" class="text-sm font-semibold">Exigir</label>
                        <p-select
                          inputId="pr-tipo"
                          [options]="tiposPreRequisito"
                          [ngModel]="novoPreRequisitoTipo()"
                          (ngModelChange)="novoPreRequisitoTipo.set($event); onTipoPreRequisitoChange()"
                          optionLabel="label"
                          optionValue="value"
                          placeholder="O quê?"
                          appendTo="body"
                          styleClass="w-full"
                          class="w-full"
                          data-testid="select-tipo-prerequisito"
                        />
                      </div>

                      @switch (novoPreRequisitoTipo()) {
                        @case ('VANTAGEM') {
                          <div class="col-12 md:col-8 flex flex-column gap-1 p-0" data-testid="campos-tipo-VANTAGEM">
                            <label for="pr-vantagem" class="text-sm font-semibold">Vantagem</label>
                            <p-select
                              inputId="pr-vantagem"
                              [options]="vantagensDisponiveis()"
                              [ngModel]="novoPreRequisitoVantagemId()"
                              (ngModelChange)="novoPreRequisitoVantagemId.set($event)"
                              optionLabel="nome"
                              optionValue="id"
                              placeholder="Selecione a vantagem..."
                              emptyMessage="Nenhuma outra vantagem cadastrada"
                              [filter]="true"
                              appendTo="body"
                              styleClass="w-full"
                              class="w-full"
                              data-testid="select-vantagem-prerequisito"
                            />
                            <label for="pr-nivel-vantagem" class="text-sm font-semibold mt-2">Nível mínimo dela</label>
                            <p-inputnumber inputId="pr-nivel-vantagem" [ngModel]="novoPreRequisitoNivelMinimo()"
                              (ngModelChange)="novoPreRequisitoNivelMinimo.set($event ?? 1)" [showButtons]="true"
                              buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                              [min]="1" [max]="99" styleClass="w-full" inputStyleClass="w-full text-center" />
                          </div>
                        }
                        @case ('ATRIBUTO') {
                          <div class="col-12 md:col-8 flex flex-column gap-1 p-0" data-testid="campos-tipo-ATRIBUTO">
                            <label for="pr-atributo" class="text-sm font-semibold">Atributo</label>
                            <p-select inputId="pr-atributo" [options]="atributosConfig()"
                              [ngModel]="novoPreRequisitoAtributoId()" (ngModelChange)="novoPreRequisitoAtributoId.set($event)"
                              optionLabel="nome" optionValue="id" placeholder="Selecione o atributo..."
                              [emptyMessage]="apoioCarregado() ? 'Nenhum atributo cadastrado' : 'Não carregou'" appendTo="body" styleClass="w-full" class="w-full" />
                          </div>
                        }
                        @case ('BONUS') {
                          <div class="col-12 md:col-8 flex flex-column gap-1 p-0" data-testid="campos-tipo-BONUS">
                            <div class="flex align-items-center gap-1">
                              <label for="pr-bonus" class="text-sm font-semibold">Bônus</label>
                              <app-ajuda chave="config.vantagens.requisitoBonus" />
                            </div>
                            <p-select inputId="pr-bonus" [options]="bonusConfig()"
                              [ngModel]="novoPreRequisitoBonusId()" (ngModelChange)="novoPreRequisitoBonusId.set($event)"
                              optionLabel="nome" optionValue="id" placeholder="Selecione o bônus..."
                              [emptyMessage]="apoioCarregado() ? 'Nenhum bônus cadastrado' : 'Não carregou'" appendTo="body" styleClass="w-full" class="w-full" />
                          </div>
                        }
                        @case ('APTIDAO') {
                          <div class="col-12 md:col-8 flex flex-column gap-1 p-0" data-testid="campos-tipo-APTIDAO">
                            <label for="pr-aptidao" class="text-sm font-semibold">Aptidão</label>
                            <p-select inputId="pr-aptidao" [options]="aptidoesConfig()"
                              [ngModel]="novoPreRequisitoAptidaoId()" (ngModelChange)="novoPreRequisitoAptidaoId.set($event)"
                              optionLabel="nome" optionValue="id" placeholder="Selecione a aptidão..."
                              [emptyMessage]="apoioCarregado() ? 'Nenhuma aptidão cadastrada' : 'Não carregou'" appendTo="body" [filter]="true"
                              styleClass="w-full" class="w-full" />
                          </div>
                        }
                      }

                      @if (pedeValor()) {
                        <div class="col-12 md:col-8 flex flex-column gap-1 p-0 mt-2" [attr.data-testid]="novoPreRequisitoTipo() === 'NIVEL' ? 'campos-tipo-NIVEL' : null">
                          <label for="pr-valor" class="text-sm font-semibold">
                            {{ rotuloDoValor() }}
                          </label>
                          <p-inputnumber inputId="pr-valor" [ngModel]="novoPreRequisitoValorMinimo()"
                            (ngModelChange)="novoPreRequisitoValorMinimo.set($event)" [showButtons]="true"
                            buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                            [min]="1" [max]="contaVidas() ? 20 : 999999" styleClass="w-full" inputStyleClass="w-full text-center" />
                        </div>
                      }
                    </div>

                    <div class="flex flex-wrap gap-2">
                      <p-button label="Adicionar" icon="pi pi-plus" [loading]="adicionandoRequisito()"
                        [disabled]="!preRequisitoFormValido() || adicionandoRequisito()"
                        (onClick)="addPreRequisito()" data-testid="btn-confirmar-adicionar-prerequisito" />
                      <p-button label="Cancelar" severity="secondary" [outlined]="true"
                        (onClick)="cancelarAdicionarPreRequisito()" />
                    </div>
                  </div>
                } @else {
                  <p-button label="Adicionar pré-requisito" icon="pi pi-plus" [outlined]="true"
                    (onClick)="mostrarFormAdicionarPreRequisito.set(true)" data-testid="btn-adicionar-prerequisito" />
                }
              }
            </div>
          </p-fieldset>

          <p-fieldset legend="Mais opções" [toggleable]="true" [collapsed]="opcoesFechado()"
            (collapsedChange)="opcoesFechado.set($event)">
            <div class="grid m-0" [formGroup]="form">
              <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pr-2 mb-3">
                <div class="flex align-items-center gap-1">
                  <label for="sigla" class="font-semibold">Sigla</label>
                  <app-ajuda chave="config.sigla" />
                </div>
                <input pInputText id="sigla" formControlName="sigla" class="w-full" maxlength="5"
                  autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Ex: TCO" />
                @if (form.get('sigla')?.errors?.['minlength']) {
                  <small class="text-red-500">A sigla tem de 2 a 5 letras.</small>
                } @else {
                  <small class="text-color-secondary">Opcional. De 2 a 5 letras.</small>
                }
              </div>
              <div class="col-12 md:col-6 flex flex-column gap-1 p-0 md:pl-2 mb-3">
                <div class="flex align-items-center gap-1">
                  <label for="ordemExibicao" class="font-semibold">Ordem de exibição</label>
                  <app-ajuda chave="config.ordemExibicao" />
                </div>
                <p-inputnumber inputId="ordemExibicao" formControlName="ordemExibicao" [showButtons]="true"
                  buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                  [min]="1" styleClass="w-full" inputStyleClass="w-full text-center" />
              </div>
              <div class="col-12 flex flex-column gap-1 p-0">
                <label for="descricaoEfeito" class="font-semibold">Resumo do efeito</label>
                <textarea pTextarea id="descricaoEfeito" formControlName="descricaoEfeito" maxlength="500" [rows]="2" class="w-full"
                  placeholder="Ex: +1 em BBA por nível" [autoResize]="true"></textarea>
              </div>
            </div>
          </p-fieldset>
        </div>
      }

      <ng-template #footer>
        <div class="flex flex-column w-full gap-2">
          <app-aviso-nao-salvo />
          @if (errosApi().length) {
            <p-message severity="error" styleClass="w-full">
              <div class="flex flex-column text-left">
                @for (erro of errosApi(); track erro) { <span>{{ erro }}</span> }
              </div>
            </p-message>
          }
          @if (motivoSalvar()) {
            <small class="text-left text-red-500" role="status">{{ motivoSalvar() }}</small>
          }
          <div class="flex flex-column-reverse sm:flex-row sm:justify-content-end gap-2 w-full">
            <p-button [label]="editMode() ? 'Fechar' : 'Cancelar'" severity="secondary" [outlined]="true"
              styleClass="w-full" (onClick)="pedirFechar()" />
            @if (!editMode()) {
              <p-button label="Salvar e criar outro" severity="secondary" styleClass="w-full"
                [disabled]="loading()" (onClick)="save(true)" />
            }
            <p-button label="Salvar" icon="pi pi-check" styleClass="w-full" [loading]="loading()"
              (onClick)="save()" />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class VantagensConfigComponent extends BaseConfigComponent<
  VantagemConfig,
  VantagemConfigService
> {
  protected service = inject(VantagemConfigService);
  private confirmationService = inject(ConfirmationService);
  private configApi = inject(ConfigApiService);
  private partes = inject(PartesJogoService);
  private injector = inject(Injector);
  protected carga = inject(ConfigLoadState);
  protected adicionandoRequisito = signal(false);
  protected salvandoEfeito = signal(false);

  protected drawerVisible            = signal(false);
  protected loading                  = signal(false);
  protected searchQuery              = signal('');
  protected efeitosFechado           = signal(true);
  /** O fieldset nasce com a largura mínima do conteúdo e passava da janela no celular */
  protected readonly semLarguraMinima = {
    root: { class: 'min-w-0' },
    contentWrapper: { class: 'min-w-0' },
    content: { class: 'min-w-0' },
  };
  protected requisitosFechado        = signal(true);
  protected opcoesFechado            = signal(true);
  protected apoioCarregado           = signal(false);
  protected errosApi                 = signal<string[]>([]);
  protected formulaCusto             = signal('');
  protected formulaValida            = signal(true);
  protected quemRacas                = signal<number[]>([]);
  protected quemClasses              = signal<number[]>([]);
  protected filtroRaca               = signal<number | null>(null);
  protected filtroClasse             = signal<number | null>(null);
  protected selectedVantagem         = signal<VantagemConfig | null>(null);
  protected categoriasVantagem       = signal<CategoriaVantagem[]>([]);
  protected readonly tela            = inject(TelaCelular);
  protected tipo                     = signal<TipoVantagem>('VANTAGEM');
  protected readonly tipos: { label: string; value: TipoVantagem }[] = [
    { label: 'Vantagem', value: 'VANTAGEM' },
    { label: 'Insólitus', value: 'INSOLITUS' },
    { label: 'Desvantagem', value: 'DESVANTAGEM' },
    { label: 'Título', value: 'TITULO' },
  ];

  // Efeitos
  protected efeitos                  = signal<VantagemEfeito[]>([]);
  protected loadingEfeitos           = signal(false);
  protected mostrarFormAdicionarEfeito = signal(false);

  // Pré-requisitos — formulário de adição
  protected mostrarFormAdicionarPreRequisito = signal(false);
  protected novoPreRequisitoTipo     = signal<TipoPreRequisito | null>(null);
  protected novoPreRequisitoVantagemId  = signal<number | null>(null);
  protected novoPreRequisitoNivelMinimo = signal<number>(1);
  protected novoPreRequisitoAtributoId = signal<number | null>(null);
  protected novoPreRequisitoAptidaoId  = signal<number | null>(null);
  protected novoPreRequisitoBonusId    = signal<number | null>(null);
  protected novoPreRequisitoValorMinimo = signal<number | null>(null);

  // Dados de configuração para os dropdowns
  protected atributosConfig  = signal<AtributoConfig[]>([]);
  protected aptidoesConfig   = signal<AptidaoConfig[]>([]);
  protected bonusConfig      = signal<BonusConfig[]>([]);
  protected membrosConfig    = signal<MembroCorpoConfig[]>([]);
  protected dadosConfig      = signal<DadoProspeccaoConfig[]>([]);
  protected racas            = signal<Raca[]>([]);
  protected classes          = signal<ClassePersonagem[]>([]);

  private readonly todosPreRequisitos: TipoPreRequisitoOpcao[] = [
    { label: 'Vantagem',  value: 'VANTAGEM'  },
    { label: 'Atributo',  value: 'ATRIBUTO'  },
    { label: 'Bônus',     value: 'BONUS'     },
    { label: 'Nível',     value: 'NIVEL'     },
    { label: 'Aptidão',   value: 'APTIDAO'   },
    { label: 'Renascimento', value: 'RENASCIMENTO' },
    { label: 'Ascensão',     value: 'ASCENSAO'     },
  ];
  private readonly preRequisitosDoJogo = computed(() => this.todosPreRequisitos.filter(
    (t) => {
      const parte = t.value === 'APTIDAO' ? 'APTIDOES'
        : t.value === 'RENASCIMENTO' || t.value === 'ASCENSAO' ? 'RENASCIMENTO' : null;
      return !parte || this.partes.ligada(parte, this.currentGameId());
    }));
  get tiposPreRequisito(): TipoPreRequisitoOpcao[] {
    return this.preRequisitosDoJogo();
  }

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome',     header: 'Nome' },
    { field: 'sigla',    header: 'Sigla', width: '6rem' },
    { field: 'resumo',   header: 'Resumo' },
    { field: 'quemPode', header: 'Quem pode ter' },
  ];

  protected filtrando = computed(() => this.filtroRaca() != null || this.filtroClasse() != null);

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const raca = this.filtroRaca();
    const classe = this.filtroClasse();

    return this.items()
      .filter(
        (v) =>
          (raca == null || v.preRequisitos?.some((p) => p.tipo === 'RACA' && p.racaId === raca)) &&
          (classe == null || v.preRequisitos?.some((p) => p.tipo === 'CLASSE' && p.classeId === classe)),
      )
      .map((v) => {
        const insolitus = v.tipoVantagem === 'INSOLITUS';
        const titulo = v.tipoVantagem === 'TITULO';
        const semCusto = insolitus || titulo || v.tipoVantagem === 'DESVANTAGEM';
        const prs = v.preRequisitos ?? [];
        return {
          ...v,
          tipoVantagemLabel: insolitus ? 'Insólitus' : titulo ? 'Título' : semCusto ? 'Desvantagem' : '—',
          semFormula: !semCusto && !v.formulaCusto?.trim(),
          resumo: this.resumoDe(v),
          quemPode: rotuloQuemPode(
            prs.filter((p) => p.tipo === 'RACA').map((p) => p.racaNome ?? '(excluído)'),
            prs.filter((p) => p.tipo === 'CLASSE').map((p) => p.classeNome ?? '(excluído)'),
          ),
        };
      })
      .filter(
        (v) =>
          !q ||
          [v.nome, v.sigla, v.categoriaNome, v.quemPode].some((t) => t?.toLowerCase().includes(q)),
      );
  });

  private resumoDe(v: VantagemConfig): string {
    const categoria = v.categoriaNome ?? (v.categoriaVantagemId ? '(excluído)' : 'Sem categoria');
    if (v.tipoVantagem === 'INSOLITUS') return `${categoria} · Insólitus, só o Mestre concede`;
    if (v.tipoVantagem === 'TITULO') return `${categoria} · Título, só o Mestre dá`;
    const partes = [categoria, `até nível ${v.nivelMaximo}`];
    if (v.tipoVantagem === 'DESVANTAGEM') {
      if (v.pontosDevolvidos) partes.push(`devolve ${v.pontosDevolvidos} por nível`);
      return partes.join(' · ');
    }
    const custo = this.custoPorNivel(v.formulaCusto, Math.min(v.nivelMaximo, 3));
    if (custo) partes.push(`${this.porNivel() ? 'custo por nível' : 'custo'} ${custo}${v.nivelMaximo > 3 ? '…' : ''}`);
    return partes.join(' · ');
  }

  /** "2, 4, 6"; se a conta não fechar aqui (custo base, fórmula antiga), mostra a fórmula */
  private custoPorNivel(formula: string | null, ate: number): string {
    if (!formula?.trim()) return '';
    return valoresDaFormula(formula, ate)?.join(', ') ?? formula;
  }

  protected porNivel = computed(() => this.partes.modoCusto(this.currentGameId()) === 'POR_NIVEL');

  protected chaveDaFormula = computed(() =>
    this.porNivel() ? ('config.vantagem.formulaCusto.porNivel' as const) : ('config.vantagem.formulaCusto' as const),
  );

  protected chaveDoTipo = computed(() =>
    this.tipo() === 'TITULO'
      ? ('ficha.titulos' as const)
      : this.tipo() === 'DESVANTAGEM' ? ('config.vantagem.desvantagem' as const) : ('config.vantagem.insolitus' as const),
  );

  /** "nivel" é sinônimo aceito pelo back; só aparece para quem já o usa. Custo base espera o BE-6. */
  protected variaveisCusto = computed(() => {
    const formula = this.formulaCusto();
    return [
      'nivel_vantagem',
      ...['nivel', 'custo_base'].filter((nome) => new RegExp(`\\b${nome}\\b`).test(formula)),
    ];
  });

  private nivelMaximo = signal(1);

  protected tabelaCusto = computed(() => ({
    variavel: /\bnivel_vantagem\b/.test(this.formulaCusto()) || !/\bnivel\b/.test(this.formulaCusto())
      ? 'nivel_vantagem'
      : 'nivel',
    ate: this.nivelMaximo(),
  }));

  protected opcoesRaca = computed(() => this.comExcluidos(this.racas(), 'RACA'));
  protected opcoesClasse = computed(() => this.comExcluidos(this.classes(), 'CLASSE'));

  /** Restrição que aponta para raça ou classe excluída continua visível para ser desmarcada */
  private comExcluidos(opcoes: OpcaoQuemPode[], tipo: 'RACA' | 'CLASSE'): OpcaoQuemPode[] {
    if (!this.apoioCarregado()) return opcoes;
    const existentes = new Set(opcoes.map((o) => o.id));
    const excluidos = (this.selectedVantagem()?.preRequisitos ?? [])
      .filter((p) => p.tipo === tipo)
      .map((p) => ({
        id: (tipo === 'RACA' ? p.racaId : p.classeId)!,
        nome: `${(tipo === 'RACA' ? p.racaNome : p.classeNome) ?? (tipo === 'RACA' ? 'Raça' : 'Classe')} (excluído)`,
      }))
      .filter((o) => !existentes.has(o.id));
    return [...opcoes, ...excluidos];
  }

  protected outrosPreRequisitos = computed(() =>
    (this.selectedVantagem()?.preRequisitos ?? []).filter((p) => p.tipo !== 'RACA' && p.tipo !== 'CLASSE'),
  );

  protected pedeValor = computed(() =>
    ['ATRIBUTO', 'BONUS', 'APTIDAO', 'NIVEL', 'RENASCIMENTO', 'ASCENSAO'].includes(this.novoPreRequisitoTipo() ?? ''),
  );

  /** Renascimentos e ascensões se contam: de 1 a 20 */
  protected contaVidas = computed(() => ['RENASCIMENTO', 'ASCENSAO'].includes(this.novoPreRequisitoTipo() ?? ''));
  protected rotuloDoValor = computed(() => {
    switch (this.novoPreRequisitoTipo()) {
      case 'NIVEL': return 'Nível mínimo do personagem';
      case 'RENASCIMENTO': return 'Quantos';
      case 'ASCENSAO': return 'Quantas';
      default: return 'Valor mínimo';
    }
  });

  protected vantagensDisponiveis = computed(() => {
    const self = this.selectedVantagem()?.id;
    const jaIds = new Set(
      (this.selectedVantagem()?.preRequisitos ?? [])
        .filter((p) => p.tipo === 'VANTAGEM')
        .map((p) => p.requisitoId),
    );
    return this.items().filter((v) => v.id !== self && !jaIds.has(v.id));
  });

  /** Valida se os campos obrigatórios do tipo selecionado estão preenchidos. */
  protected preRequisitoFormValido = computed((): boolean => {
    const tipo = this.novoPreRequisitoTipo();
    if (!tipo) return false;
    switch (tipo) {
      case 'VANTAGEM':  return this.novoPreRequisitoVantagemId() != null;
      case 'ATRIBUTO':  return this.novoPreRequisitoAtributoId() != null && this.novoPreRequisitoValorMinimo() != null;
      case 'BONUS':     return this.novoPreRequisitoBonusId() != null && this.novoPreRequisitoValorMinimo() != null;
      case 'NIVEL':     return this.novoPreRequisitoValorMinimo() != null;
      case 'RENASCIMENTO':
      case 'ASCENSAO': {
        const n = this.novoPreRequisitoValorMinimo();
        return n != null && n >= 1 && n <= 20;
      }
      case 'APTIDAO':   return this.novoPreRequisitoAptidaoId() != null && this.novoPreRequisitoValorMinimo() != null;
      default:          return false;
    }
  });

  protected getEntityName(): string { return 'Vantagem'; }
  protected getEntityNamePlural(): string { return 'Vantagens'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:                ['', [Validators.required, Validators.maxLength(100)]],
      sigla:               ['', [Validators.minLength(2), Validators.maxLength(5)]],
      categoriaVantagemId: [null, [Validators.required]],
      nivelMaximo:         [1,    [Validators.required, Validators.min(1)]],
      formulaCusto:        ['',   [Validators.maxLength(100)]],
      descricaoEfeito:     ['',   [Validators.maxLength(500)]],
      descricao:           ['',   [Validators.maxLength(1000)]],
      ordemExibicao:       [null, [Validators.min(1)]],
      tipoVantagem:        ['VANTAGEM'],
      permiteEscolhaJogador: [false],
      pontosDevolvidos:    [0],
      soDeItem:            [false],
    });
  }

  private setupTipoEffect(): void {
    runInInjectionContext(this.injector, () => {
      effect(() => {
        const tipo = this.tipo();
        this.form.patchValue({ tipoVantagem: tipo });
        const formulaCusto = this.form.get('formulaCusto');
        if (tipo !== 'VANTAGEM') {
          // a fórmula digitada fica guardada: desmarcar devolve
          formulaCusto?.disable();
        } else {
          formulaCusto?.enable();
          // o que vale é o que o editor mostra, nunca o "0" gravado para quem não tem custo
          formulaCusto?.setValue(untracked(() => this.formulaCusto()));
        }
      });
    });
  }

  override ngOnInit(): void {
    super.ngOnInit();
    this.setupTipoEffect();
    this.form.get('sigla')!.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((sigla: string | null) => {
        if (sigla && sigla !== sigla.toUpperCase()) {
          this.form.get('sigla')!.setValue(sigla.toUpperCase(), { emitEvent: false });
        }
      });
    this.form.get('nivelMaximo')!.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((nivel: number | null) => this.nivelMaximo.set(nivel ?? 1));
  }

  protected override dadosDeApoio(jogoId: number): Observable<unknown> {
    return forkJoin({
      categorias: this.configApi.listCategoriasVantagem(jogoId),
      atributos: this.configApi.listAtributos(jogoId),
      aptidoes: this.configApi.listAptidoes(jogoId),
      bonus: this.configApi.listBonus(jogoId),
      membros: this.configApi.listMembrosCorpo(jogoId),
      dados: this.configApi.listDadosProspeccao(jogoId),
      racas: this.configApi.listRacas(jogoId),
      classes: this.configApi.listClasses(jogoId),
    }).pipe(
      tap((r) => {
        this.categoriasVantagem.set(r.categorias);
        this.atributosConfig.set(r.atributos);
        this.aptidoesConfig.set(r.aptidoes);
        this.bonusConfig.set(r.bonus);
        this.membrosConfig.set(r.membros);
        this.dadosConfig.set(r.dados);
        this.racas.set(r.racas);
        this.classes.set(r.classes);
        this.apoioCarregado.set(true);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.apoioCarregado.set(false);
    [
      this.categoriasVantagem, this.atributosConfig, this.aptidoesConfig, this.bonusConfig,
      this.membrosConfig, this.dadosConfig, this.racas, this.classes,
    ].forEach((lista) => lista.set([]));
    this.limparFiltros();
  }

  protected limparFiltros(): void {
    this.filtroRaca.set(null);
    this.filtroClasse.set(null);
  }

  protected definirFormula(formula: string): void {
    this.formulaCusto.set(formula);
    this.form.get('formulaCusto')!.setValue(formula);
  }

  /** O que impede salvar, por escrito (no celular não há dica ao passar o mouse) */
  protected motivoSalvar(): string {
    if (this.tipo() !== 'VANTAGEM') return '';
    const formula = this.formulaCusto();
    if (!formula.trim()) return 'Escreva a fórmula de custo para salvar.';
    if (formula.length > 100) return 'A fórmula de custo passa de 100 caracteres.';
    return this.formulaValida() ? '' : 'Corrija a fórmula de custo para salvar.';
  }

  private formEfeito = viewChild(EfeitoFormComponent);
  /** Muda ao abrir e ao fechar: resposta de um diálogo já fechado não mexe no atual */
  private sessao = 0;
  private dialogo = viewChild(Dialog);

  /** Chame antes do pedido; depois diz se a resposta ainda é deste diálogo e deste jogo */
  private guardaDoDialogo(): () => boolean {
    const sessao = this.sessao;
    const jogoId = this.currentGameId();
    return () => sessao === this.sessao && jogoId === this.currentGameId();
  }

  openDrawer(item?: VantagemConfig): void {
    this.sessao++;
    this.openDialog(item);
    this.selectedVantagem.set(item ?? null);
    const tipo = item?.tipoVantagem ?? 'VANTAGEM';
    this.tipo.set(tipo);
    this.form.patchValue({
      tipoVantagem: tipo,
      permiteEscolhaJogador: item?.permiteEscolhaJogador ?? false,
      pontosDevolvidos: item?.pontosDevolvidos ?? 0,
      soDeItem: item?.soDeItem ?? false,
    });
    this.formulaCusto.set(tipo === 'VANTAGEM' ? (item?.formulaCusto ?? '') : '');
    this.formulaValida.set(true);
    this.nivelMaximo.set(item?.nivelMaximo ?? 1);
    this.marcarQuemPode(item ?? null);
    this.errosApi.set([]);
    this.efeitosFechado.set(true);
    this.requisitosFechado.set(true);
    this.opcoesFechado.set(true);
    this.efeitos.set([]);
    this.mostrarFormAdicionarEfeito.set(false);
    this.resetFormPreRequisito();
    this.adicionandoRequisito.set(false);
    this.salvandoEfeito.set(false);
    this.loadingEfeitos.set(false);
    this.drawerVisible.set(true);
    this.descarte.guardar();
    if (item?.id) {
      this.carregarEfeitos(item.id);
    }
  }

  private marcarQuemPode(vantagem: VantagemConfig | null): void {
    const prs = vantagem?.preRequisitos ?? [];
    this.quemRacas.set(prs.filter((p) => p.tipo === 'RACA').map((p) => p.racaId!));
    this.quemClasses.set(prs.filter((p) => p.tipo === 'CLASSE').map((p) => p.classeId!));
  }

  closeDrawer(): void {
    this.sessao++;
    this.drawerVisible.set(false);
    this.selectedVantagem.set(null);
    this.efeitos.set([]);
    this.mostrarFormAdicionarEfeito.set(false);
    this.resetFormPreRequisito();
    this.closeDialog();
  }

  private readonly descarte = new Descarte(this.confirmationService, () => [
    this.form.getRawValue(),
    this.tipo(),
    this.formulaCusto(),
    [...this.quemRacas()].sort(),
    [...this.quemClasses()].sort(),
  ]);

  /** Fechar pelo botão, pelo X ou pelo Esc: o que não foi adicionado não some calado */
  protected pedirFechar(): boolean {
    if (this.temItemNaoAdicionado()) return false;
    if (!this.loading() && this.descarte.mudou()) {
      this.descarte.perguntar(() => this.closeDrawer());
      return false;
    }
    this.closeDrawer();
    return true;
  }

  protected onDrawerVisibleChange(visible: boolean): void {
    if (visible || this.pedirFechar()) return;
    // o p-dialog já se escondeu sozinho: mostra de novo
    const dialogo = this.dialogo();
    if (dialogo) dialogo.visible = true;
  }

  override openDialog(item?: VantagemConfig): void {
    super.openDialog(item);
    const nomeControl = this.form.get('nome');
    if (nomeControl) {
      const currentId = item?.id ?? null;
      nomeControl.setValidators([
        Validators.required,
        Validators.maxLength(100),
        uniqueNameValidator(this.items(), currentId),
      ]);
      nomeControl.updateValueAndValidity();
    }
  }

  override save(criarOutro = false): void {
    if (this.loading()) return;
    const sigla = this.form.get('sigla')!;
    if (this.form.invalid) {
      if (sigla.invalid) this.opcoesFechado.set(false);
      super.save();
      return;
    }
    if (this.motivoSalvar() || this.temItemNaoAdicionado()) return;

    const bruto = this.form.getRawValue();
    const data = {
      ...bruto,
      // título é um nível só; o campo fica escondido
      nivelMaximo: this.tipo() === 'TITULO' ? 1 : bruto.nivelMaximo,
      // o back valida 2 a 5 letras: sigla vazia tem de ir como ausente
      sigla: bruto.sigla?.trim() || null,
      // o back exige fórmula até para quem não tem custo
      formulaCusto: this.tipo() === 'VANTAGEM' ? bruto.formulaCusto.trim() : '0',
      tipoVantagem: this.tipo(),
      pontosDevolvidos: bruto.pontosDevolvidos ?? 0,
      // escondido em Insólitus e Título: a marca não vai junto
      soDeItem: (this.tipo() === 'VANTAGEM' || this.tipo() === 'DESVANTAGEM') && !!bruto.soDeItem,
    };
    const criando = !this.editMode();
    const operation$ = criando
      ? this.service.createItem(data)
      : this.service.updateItem(this.currentEditId()!, data);
    const racas = this.quemRacas();
    const classes = this.quemClasses();
    const atuais = this.selectedVantagem()?.preRequisitos ?? [];
    const vale = this.guardaDoDialogo();
    let quemFalhou = false;

    this.loading.set(true);
    this.errosApi.set([]);
    operation$
      .pipe(
        // a partir daqui ela existe: repetir o "Salvar" não pode criar outra
        tap((v) => {
          if (!criando || !vale()) return;
          this.editMode.set(true);
          this.currentEditId.set(v.id);
          this.selectedVantagem.set({ ...v, preRequisitos: v.preRequisitos ?? [] });
        }),
        concatMap((v) =>
          this.gravarQuemPode(v.id, atuais, racas, classes, vale).pipe(
            map(() => v),
            catchError((e) => {
              quemFalhou = true;
              return throwError(() => e);
            }),
          ),
        ),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (v) => {
          this.toastService.success(`Vantagem ${criando ? 'criada' : 'atualizada'} com sucesso`, 'Sucesso');
          this.loadData();
          if (!vale()) return;
          // Gravado: criada, ela fica aberta para os efeitos e fechar não pergunta
          this.descarte.guardar();
          if (criando && criarOutro) {
            this.recomecar(bruto.categoriaVantagemId);
          } else if (criando) {
            this.refreshSelectedVantagem(v.id);
            this.carregarEfeitos(v.id);
            this.efeitosFechado.set(false);
          } else {
            this.closeDrawer();
          }
        },
        // o toast vem do interceptor; aqui só os erros de cada campo e o que ficou salvo
        error: (e: { error?: { errors?: Record<string, string> } }) => {
          // Outra pessoa mudou: nada foi gravado, e o digitado fica
          if (e instanceof EdicaoAtrasada) return;
          if (!vale()) {
            this.loadData();
            return;
          }
          const campos = Object.values(e?.error?.errors ?? {});
          this.errosApi.set(
            quemFalhou
              ? ['Quem pode ter não foi gravado por completo: toque em Salvar de novo.', ...campos]
              : campos,
          );
          const id = this.selectedVantagem()?.id;
          if (id) {
            this.loadData();
            // a marcação do Mestre fica: só o que está salvo é relido
            this.refreshSelectedVantagem(id);
          }
        },
      });
  }

  /** Efeito ou pré-requisito começado e não adicionado se perderia atrás de um "sucesso" */
  private temItemNaoAdicionado(): boolean {
    const requisito = this.mostrarFormAdicionarPreRequisito() && !!this.novoPreRequisitoTipo();
    const efeito = this.mostrarFormAdicionarEfeito() && !!this.formEfeito()?.tipoSelecionado();
    if (!requisito && !efeito) return false;
    (requisito ? this.requisitosFechado : this.efeitosFechado).set(false);
    const oQue = requisito ? 'pré-requisito' : 'efeito';
    this.errosApi.set([`O ${oQue} ainda não foi adicionado. Toque em ${requisito ? 'Adicionar' : 'Salvar efeito'} ou Cancelar antes de salvar ou fechar.`]);
    return true;
  }

  private recomecar(categoriaId: number | null): void {
    this.openDrawer();
    this.form.patchValue({ categoriaVantagemId: categoriaId });
    this.descarte.guardar();
    setTimeout(() => document.getElementById('nome')?.focus());
  }

  /** Um pedido de cada vez, incluindo antes de remover: a vantagem nunca fica liberada no meio */
  private gravarQuemPode(
    vantagemId: number,
    atuais: VantagemPreRequisito[],
    racas: number[],
    classes: number[],
    vale: () => boolean,
  ): Observable<unknown> {
    const { adicionar, remover } = mudancasQuemPode(atuais, racas, classes);
    // cada um que dá certo fica anotado: "Salvar de novo" não repete
    const anotar = (mudar: (salvos: VantagemPreRequisito[]) => VantagemPreRequisito[]) => {
      if (!vale()) return;
      this.selectedVantagem.update((v) => v && { ...v, preRequisitos: mudar(v.preRequisitos ?? []) });
    };
    const pedidos: Observable<unknown>[] = [
      ...adicionar.map((dto) =>
        this.configApi
          .addVantagemPreRequisito(vantagemId, dto)
          .pipe(tap((salvo) => anotar((lista) => [...lista, { ...dto, ...salvo }]))),
      ),
      ...remover.map((id) =>
        this.configApi
          .removeVantagemPreRequisito(vantagemId, id)
          .pipe(tap(() => anotar((lista) => lista.filter((p) => p.id !== id)))),
      ),
    ];
    return pedidos.length ? from(pedidos).pipe(concatMap((p) => p), toArray()) : of([]);
  }

  // ============================================================
  // Pré-requisitos polimórficos
  // ============================================================

  /** Retorna label legível para exibição no chip. */
  labelPreRequisito(pr: VantagemPreRequisito): string {
    return textoDoPreRequisito(pr);
  }

  onTipoPreRequisitoChange(): void {
    this.novoPreRequisitoVantagemId.set(null);
    this.novoPreRequisitoNivelMinimo.set(1);
    this.novoPreRequisitoAtributoId.set(null);
    this.novoPreRequisitoAptidaoId.set(null);
    this.novoPreRequisitoBonusId.set(null);
    this.novoPreRequisitoValorMinimo.set(this.contaVidas() ? 1 : null);
  }

  addPreRequisito(): void {
    const vantagemId = this.selectedVantagem()?.id;
    const tipo = this.novoPreRequisitoTipo();
    if (!vantagemId || !tipo || this.adicionandoRequisito()) return;

    const dto: AddPreRequisitoDto = { tipo };

    switch (tipo) {
      case 'VANTAGEM':
        dto.requisitoId = this.novoPreRequisitoVantagemId()!;
        dto.nivelMinimo    = this.novoPreRequisitoNivelMinimo();
        break;
      case 'ATRIBUTO':
        dto.atributoId   = this.novoPreRequisitoAtributoId()!;
        dto.valorMinimo  = this.novoPreRequisitoValorMinimo()!;
        break;
      case 'BONUS':
        dto.bonusId     = this.novoPreRequisitoBonusId()!;
        dto.valorMinimo = this.novoPreRequisitoValorMinimo()!;
        break;
      case 'NIVEL':
      case 'RENASCIMENTO':
      case 'ASCENSAO':
        dto.valorMinimo = this.novoPreRequisitoValorMinimo()!;
        break;
      case 'APTIDAO':
        dto.aptidaoId   = this.novoPreRequisitoAptidaoId()!;
        dto.valorMinimo = this.novoPreRequisitoValorMinimo()!;
        break;
    }

    const vale = this.guardaDoDialogo();
    this.adicionandoRequisito.set(true);
    this.configApi.addVantagemPreRequisito(vantagemId, dto)
      .pipe(
        finalize(() => vale() && this.adicionandoRequisito.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toastService.success('Pré-requisito adicionado', 'Sucesso');
          this.loadData();
          if (!vale()) return;
          this.resetFormPreRequisito();
          this.errosApi.set([]);
          this.refreshSelectedVantagem(vantagemId);
        },
        // o aviso vem do interceptor; o formulário continua preenchido
        error: () => undefined,
      });
  }

  removePreRequisito(prId: number): void {
    const vantagemId = this.selectedVantagem()?.id;
    if (!vantagemId) return;
    this.configApi.removeVantagemPreRequisito(vantagemId, prId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.refreshSelectedVantagem(vantagemId);
          this.toastService.success('Pré-requisito removido', 'Sucesso');
          this.loadData();
        },
      });
  }

  protected confirmarRemocaoPreRequisito(pr: VantagemPreRequisito): void {
    this.confirmar(`Remover o pré-requisito "${this.labelPreRequisito(pr)}"?`, 'Sim, remover', () =>
      this.removePreRequisito(pr.id),
    );
  }

  private confirmar(message: string, acceptLabel: string, accept: () => void): void {
    this.confirmationService.confirm({
      message,
      header: 'Confirmar',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel,
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept,
    });
  }

  cancelarAdicionarPreRequisito(): void {
    this.resetFormPreRequisito();
    this.errosApi.set([]);
  }

  protected cancelarEfeito(): void {
    this.mostrarFormAdicionarEfeito.set(false);
    this.errosApi.set([]);
  }

  private resetFormPreRequisito(): void {
    this.mostrarFormAdicionarPreRequisito.set(false);
    this.novoPreRequisitoTipo.set(null);
    this.novoPreRequisitoVantagemId.set(null);
    this.novoPreRequisitoNivelMinimo.set(1);
    this.novoPreRequisitoAtributoId.set(null);
    this.novoPreRequisitoAptidaoId.set(null);
    this.novoPreRequisitoBonusId.set(null);
    this.novoPreRequisitoValorMinimo.set(null);
  }

  private refreshSelectedVantagem(vantagemId: number): void {
    const vale = this.guardaDoDialogo();
    this.configApi.getVantagem(vantagemId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (v) => {
          // o diálogo pode já estar em outra vantagem
          if (!vale() || this.selectedVantagem()?.id !== vantagemId) return;
          this.selectedVantagem.set(v);
        },
      });
  }

  // ============================================================
  // Efeitos Mecânicos
  // ============================================================

  private carregarEfeitos(vantagemId: number): void {
    const jogoId = this.currentGameId();
    if (!jogoId) return;
    const vale = this.guardaDoDialogo();
    this.loadingEfeitos.set(true);
    this.configApi.listVantagemEfeitos(jogoId, vantagemId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          if (!vale()) return;
          this.efeitos.set(lista);
          this.loadingEfeitos.set(false);
        },
        error: () => vale() && this.loadingEfeitos.set(false),
      });
  }

  onEfeitoSalvo(dto: CriarVantagemEfeitoDto): void {
    const vantagemId = this.selectedVantagem()?.id;
    const jogoId     = this.currentGameId();
    if (!vantagemId || !jogoId || this.salvandoEfeito()) return;

    const vale = this.guardaDoDialogo();
    this.salvandoEfeito.set(true);
    this.configApi.criarVantagemEfeito(jogoId, vantagemId, dto)
      .pipe(
        finalize(() => vale() && this.salvandoEfeito.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toastService.success('Efeito adicionado com sucesso', 'Sucesso');
          if (!vale()) return;
          this.cancelarEfeito();
          this.carregarEfeitos(vantagemId);
        },
        error: () => undefined,
      });
  }

  protected tituloEfeito(efeito: VantagemEfeito): string {
    const tipo = rotuloTipoEfeito(efeito.tipoEfeito);
    const pedeAlvo = ['BONUS_ATRIBUTO', 'BONUS_APTIDAO', 'BONUS_DERIVADO', 'BONUS_VIDA_MEMBRO'];
    const alvo = efeito.atributoAlvoNome ?? efeito.aptidaoAlvoNome ?? efeito.bonusAlvoNome ?? efeito.membroAlvoNome;
    if (alvo) return `${tipo}: ${alvo}`;
    return pedeAlvo.includes(efeito.tipoEfeito) ? `${tipo}: (excluído)` : tipo;
  }

  /** Efeito gravado continua na lista; a nota diz por que não vale agora */
  private avisoSemEfeito(tipo: VantagemEfeito['tipoEfeito']): string {
    const [parte, desligada] = ({
      BONUS_APTIDAO: ['APTIDOES', 'aptidões desligadas'],
      BONUS_ESSENCIA: ['ESSENCIA', 'essência desligada'],
      BONUS_VIDA_MEMBRO: ['DANO_MEMBRO', 'dano por membro desligado'],
    } as const)[tipo as 'BONUS_APTIDAO'] ?? [];
    return parte && !this.partes.ligada(parte, this.currentGameId()) ? `sem efeito: ${desligada}` : '';
  }

  protected soDescricao(efeito: VantagemEfeito): boolean {
    return efeito.tipoEfeito === 'FORMULA_CUSTOMIZADA' && !efeito.atributoAlvoNome && !efeito.bonusAlvoNome;
  }

  protected detalheEfeito(efeito: VantagemEfeito): string {
    return [
      efeito.valorFixo != null ? `fixo ${menos(efeito.valorFixo)}` : '',
      efeito.valorPorNivel != null ? `${menos(efeito.valorPorNivel)} por nível` : '',
      efeito.formula ?? '',
      efeito.descricaoEfeito ?? '',
      this.avisoSemEfeito(efeito.tipoEfeito),
    ].filter(Boolean).join(' · ');
  }

  confirmarDelecaoEfeito(efeito: VantagemEfeito): void {
    this.confirmationService.confirm({
      message: `Tem certeza que deseja remover o efeito "${this.tituloEfeito(efeito)}"? Esta ação não pode ser desfeita.`,
      header: 'Confirmar Remoção',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, remover',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.deletarEfeito(efeito),
    });
  }

  private deletarEfeito(efeito: VantagemEfeito): void {
    const vantagemId = this.selectedVantagem()?.id;
    const jogoId     = this.currentGameId();
    if (!vantagemId || !jogoId) return;

    const vale = this.guardaDoDialogo();
    this.configApi.deletarVantagemEfeito(jogoId, vantagemId, efeito.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (vale()) this.carregarEfeitos(vantagemId);
          this.toastService.success('Efeito removido com sucesso', 'Sucesso');
        },
      });
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: `Excluir a vantagem "${this.items().find((v) => v.id === id)?.nome ?? ''}"? Esta ação não pode ser desfeita.`,
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.delete(id),
    });
  }

  protected handleReorder(payload: { itemId: number; novaOrdem: number }[]): void {
    const jogoId = this.currentGameId();
    if (!jogoId || payload.length === 0) return;
    this.configApi.reordenarVantagens(jogoId, { itens: payload.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem })) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.toastService.success('Ordem salva com sucesso.', 'Reordenação'),
        // recusa: o interceptor avisa e a base relê a lista
        error: () => undefined,
      });
  }
}
