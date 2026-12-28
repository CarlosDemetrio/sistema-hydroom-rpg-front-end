import { Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { MessageModule } from 'primeng/message';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { FormulaEditorComponent } from '@shared/components/formula-editor/formula-editor.component';
import { compilarFormula } from '@shared/components/formula-editor/formula-parser';
import { AtributoConfig, ReordenarRequest } from '@core/models';
import { AtributoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import {
  uppercaseValidator,
} from '@shared/validators/config-validators';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  emMaiusculas,
} from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** O mínimo não pode passar do máximo; vazio de um lado não limita. */
function faixaValida(grupo: AbstractControl): ValidationErrors | null {
  const { valorMinimo, valorMaximo } = grupo.value;
  return valorMinimo != null && valorMaximo != null && valorMinimo > valorMaximo
    ? { faixa: true }
    : null;
}

function resumoDoAtributo(a: AtributoConfig): string {
  const { valorMinimo: min, valorMaximo: max, formulaImpeto } = a;
  const faixa = min != null && max != null ? `De ${min} a ${max} · ` : '';
  return faixa + (formulaImpeto ? `ímpeto ${formulaImpeto}` : 'sem ímpeto');
}

/**
 * AtributosConfigComponent — modelo para todas as 13 páginas de config do Mestre.
 *
 * Usa BaseConfigTableComponent como UI genérica (tabela, busca, drag-and-drop).
 * Usa BaseConfigComponent (abstract Directive) para lógica CRUD, estado e formulário.
 *
 * Padrão para replicar nos outros 12 configs:
 *   1. Estender BaseConfigComponent com o tipo correto
 *   2. Implementar buildForm(), getEntityName(), getEntityNamePlural()
 *   3. Sobrescrever confirmDelete() para usar ConfirmationService
 *   4. Incluir <app-base-config-table> no template com bindings
 *   5. Incluir <p-dialog> para o formulário modal
 */
@Component({
  selector: 'app-atributos-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AjudaComponent,
    ReactiveFormsModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    TextareaModule,
    TooltipModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
    RodapeDialogoComponent,
    CampoOrdemComponent,
    FormulaEditorComponent,
  ],
  providers: [ConfirmationService],
  // Os botões são o jeito de chegar a um negativo no teclado numérico do iPhone
  styles: [ESTILOS_FORMULARIO, `
    :host ::ng-deep .faixa-numero .p-inputnumber-button {
      min-width: 44px;
      min-height: 44px;
    }
  `],
  template: `


      <!-- Aviso sem jogo -->
      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Atributos.
        </p-message>
      }

      <!-- Tabela genérica -->
      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Atributos'"
        [subtitulo]="'Características base dos personagens. Os bônus e outros cálculos partem deles.'"
        [labelNovo]="'Novo Atributo'"
        ajuda="config.atributo.tela"
        [items]="filteredItems()"
        [loading]="loading()"
        [columns]="columns"
        [canReorder]="true"
        [rowsPerPage]="10"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onReorder)="handleReorder($event)"
        (onSearch)="searchQuery.set($event)"
      />

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="atributo"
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


    <!-- ============================================================
         DRAWER LATERAL — Formulário criar/editar
    ============================================================ -->
    <p-dialog
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Atributo' : 'Novo Atributo'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-4">

          <!-- Nome -->
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">
              Nome <span class="obrigatorio">*</span>
            </label>
            <input
              #primeiroCampo
              pInputText
              id="nome"
              formControlName="nome"
              placeholder="Ex: Força"
              [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Abreviação -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="abreviacao" class="font-semibold">
                Sigla <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.sigla" />
            </div>
            <input
              pInputText
              id="abreviacao"
              formControlName="abreviacao"
              placeholder="Ex: FOR"
              class="campo-sigla"
              autocapitalize="characters"
              (input)="maiusculas($event, 'abreviacao')"
              [invalid]="form.get('abreviacao')?.invalid && form.get('abreviacao')?.touched"
            />
            <small class="text-color-secondary">2 a 5 letras, única no jogo.</small>
            @if (erro('abreviacao', 'a sigla'); as mensagem) {
              <small id="abreviacao-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Descrição -->
          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea
              pTextarea
              id="descricao"
              formControlName="descricao" maxlength="500"
              [rows]="3"
              placeholder="Descreva o atributo e seu papel no sistema..."
              [autoResize]="true"
            ></textarea>
            @if (erro('descricao', 'a descrição'); as mensagem) {
              <small id="descricao-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Divider: campos avançados -->
          <div class="text-xl font-semibold">Fórmula e limites</div>

          <!-- Fórmula Ímpeto -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <span class="font-semibold">Fórmula de ímpeto</span>
              <app-ajuda chave="config.atributo.formulaImpeto" />
            </div>
            <app-formula-editor
              [formula]="form.get('formulaImpeto')!.value ?? ''"
              (formulaChange)="form.get('formulaImpeto')!.setValue($event)"
              [variaveisFixas]="['total']"
              placeholder="Ex: total / 10"
              label="Fórmula"
              fraseResultado="o ímpeto é"
              textoVazio="Sem fórmula, o ímpeto vale 0."
            />
            @if (formulaLonga(); as mensagem) {
              <small id="formulaImpeto-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Descrição Ímpeto -->
          <div class="flex flex-column gap-2">
            <label for="descricaoImpeto" class="font-semibold">Descrição do Ímpeto</label>
            <textarea
              pTextarea
              id="descricaoImpeto"
              formControlName="descricaoImpeto" maxlength="200"
              [rows]="2"
              placeholder="Explica como o ímpeto é calculado..."
              [autoResize]="true"
            ></textarea>
            @if (erro('descricaoImpeto', 'a descrição do ímpeto'); as mensagem) {
              <small id="descricaoImpeto-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Valor Mínimo / Máximo -->
          <div class="flex flex-column gap-1">
            <div class="flex align-items-center gap-1">
              <span class="font-semibold">Faixa de valores</span>
              <app-ajuda chave="config.atributo.faixa" />
            </div>
            <div class="grid">
              <div class="col-12 md:col-6 flex flex-column gap-2">
                <label for="valorMinimo">Valor mínimo</label>
                <p-input-number inputId="valorMinimo" formControlName="valorMinimo" [showButtons]="true"
                  buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                  styleClass="faixa-numero w-full" [inputStyle]="{ width: '100%', minWidth: '0' }" />
              </div>
              <div class="col-12 md:col-6 flex flex-column gap-2">
                <label for="valorMaximo">Valor máximo</label>
                <p-input-number inputId="valorMaximo" formControlName="valorMaximo" [showButtons]="true"
                  buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                  styleClass="faixa-numero w-full" [inputStyle]="{ width: '100%', minWidth: '0' }" />
              </div>
            </div>
            @if (form.errors?.['faixa']) {
              <small class="erro-campo" role="alert">O máximo não pode ser menor que o mínimo.</small>
            }
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />

        </div>

        <!-- Rodapé -->
      </form>

      <ng-template #footer>
        <app-rodape-dialogo item="atributo" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class AtributosConfigComponent extends ConfigSimplesBase<
  AtributoConfig,
  AtributoConfigService
> {
  protected service = inject(AtributoConfigService);
  private configApi = inject(ConfigApiService);

  // ---- Estado ----
  protected loading = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  protected override motivoDoBloqueio(): string | null {
    const longa = this.formulaLonga();
    if (longa) return longa;
    return this.erroFormula() ? 'Corrija a fórmula do ímpeto para salvar.' : null;
  }

  protected formulaLonga(): string | null {
    return this.form.get('formulaImpeto')?.errors?.['maxlength']
      ? 'A fórmula do ímpeto passa de 100 caracteres.'
      : null;
  }

  protected erroFormula(): string | null {
    const formula: string = this.form.get('formulaImpeto')?.value ?? '';
    return formula.trim() ? (compilarFormula(formula, ['total']).erro ?? null) : null;
  }

  protected maiusculas(evento: Event, campo: string): void {
    emMaiusculas(evento, this.form.get(campo)!);
  }

  // ---- Colunas da tabela ----
  readonly columns: ConfigTableColumn[] = [
    { field: 'nome',       header: 'Nome' },
    { field: 'abreviacao', header: 'Sigla', width: '6rem' },
    { field: 'resumo',     header: 'Resumo' },
  ];

  // ---- Itens filtrados por busca ----
  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const linhas = this.items().map((a) => ({ ...a, resumo: resumoDoAtributo(a) }));
    if (!q) return linhas;
    return linhas.filter(
      (a) =>
        a.nome?.toLowerCase().includes(q) ||
        a.abreviacao?.toLowerCase().includes(q) ||
        (a.descricao ?? '').toLowerCase().includes(q),
    );
  });

  // ---- Métodos obrigatórios da base ----

  protected getEntityName(): string {
    return 'Atributo';
  }

  protected getEntityNamePlural(): string {
    return 'Atributos';
  }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [
        '',
        [Validators.required, Validators.maxLength(50)],
      ],
      abreviacao: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(5),
          uppercaseValidator(),
        ],
      ],
      descricao:       ['', [Validators.maxLength(500)]],
      formulaImpeto:   ['', [Validators.maxLength(100)]],
      descricaoImpeto: ['', [Validators.maxLength(200)]],
      valorMinimo:     [null],
      valorMaximo:     [null],
      ordemExibicao:   [null, [Validators.min(1)]],
    }, { validators: faixaValida });
  }

  protected override validadoresDoNome(item: AtributoConfig | undefined): ValidatorFn[] {
    return [Validators.maxLength(50), this.nomeUnico(item)];
  }

  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarAtributos(jogoId, pedido);
  }
}
