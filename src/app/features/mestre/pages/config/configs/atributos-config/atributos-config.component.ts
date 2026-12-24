import { Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { FieldsetModule } from 'primeng/fieldset';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { FormulaEditorComponent } from '@shared/components/formula-editor/formula-editor.component';
import { compilarFormula } from '@shared/components/formula-editor/formula-parser';
import { AtributoConfig } from '@core/models';
import { AtributoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import {
  uppercaseValidator,
  uniqueNameValidator,
} from '@shared/validators/config-validators';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  erroDoCampo,
  focar,
  emMaiusculas,
} from '@shared/components/config-dialogo/formulario-config';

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
    AjudaComponent,
    FieldsetModule,
    ReactiveFormsModule,
    ButtonModule,
    CardModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    TextareaModule,
    TooltipModule,
    BaseConfigTableComponent,
    FormulaEditorComponent,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `
    <p-card class="card-rpg card-rpg--accented">

      <!-- Indicador de jogo -->
      @if (hasGame()) {
        <div class="flex align-items-center gap-2 mb-3 p-2 border-round surface-100">
          <i class="pi pi-book text-primary text-sm"></i>
          <span class="text-sm font-semibold text-primary">
            Configurando: {{ currentGameName() }}
          </span>
        </div>
      }

      <!-- Aviso sem jogo -->
      @if (!hasGame()) {
        <div class="flex align-items-center gap-3 p-4 border-round surface-100 mb-4">
          <i class="pi pi-exclamation-triangle text-2xl" style="color: var(--rpg-amber-400)"></i>
          <div>
            <p class="font-semibold m-0 mb-1">Nenhum jogo selecionado</p>
            <p class="text-sm text-color-secondary m-0">
              Selecione um jogo no cabeçalho para gerenciar Atributos.
            </p>
          </div>
        </div>
      }

      <!-- Tabela genérica -->
      <app-base-config-table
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

    </p-card>

    <!-- ============================================================
         DRAWER LATERAL — Formulário criar/editar
    ============================================================ -->
    <p-dialog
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
              pInputText
              id="nome"
              formControlName="nome"
              placeholder="Ex: Força"
              [class.ng-invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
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
              [class.ng-invalid]="form.get('abreviacao')?.invalid && form.get('abreviacao')?.touched"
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
              formControlName="descricao"
              [rows]="3"
              placeholder="Descreva o atributo e seu papel no sistema..."
              [autoResize]="true"
            ></textarea>
          </div>

          <!-- Divider: campos avançados -->
          <div class="rpg-section-title">Fórmula e limites</div>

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
          </div>

          <!-- Descrição Ímpeto -->
          <div class="flex flex-column gap-2">
            <label for="descricaoImpeto" class="font-semibold">Descrição do Ímpeto</label>
            <textarea
              pTextarea
              id="descricaoImpeto"
              formControlName="descricaoImpeto"
              [rows]="2"
              placeholder="Explica como o ímpeto é calculado..."
              [autoResize]="true"
            ></textarea>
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
                <p-input-number inputId="valorMinimo" formControlName="valorMinimo" [showButtons]="true" />
              </div>
              <div class="col-12 md:col-6 flex flex-column gap-2">
                <label for="valorMaximo">Valor máximo</label>
                <p-input-number inputId="valorMaximo" formControlName="valorMaximo" [showButtons]="true" />
              </div>
            </div>
            @if (form.errors?.['faixa']) {
              <small class="erro-campo" role="alert">O máximo não pode ser menor que o mínimo.</small>
            }
          </div>

          <p-fieldset legend="Mais opções" [toggleable]="true" [collapsed]="true">
            <div class="flex flex-column gap-2">
              <div class="flex align-items-center gap-1">
                <label for="ordemExibicao" class="font-semibold">Ordem de exibição</label>
                <app-ajuda chave="config.ordemExibicao" />
              </div>
              <p-input-number inputId="ordemExibicao" formControlName="ordemExibicao" [showButtons]="true" [min]="1" />
            </div>
          </p-fieldset>

        </div>

        <!-- Rodapé -->
      </form>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          @if (erroFormula()) {
            <small class="erro-campo">Corrija a fórmula do ímpeto para salvar.</small>
          }
          <div class="flex flex-column-reverse sm:flex-row justify-content-end gap-2">
          <p-button label="Cancelar" severity="secondary" [outlined]="true" type="button" (onClick)="closeDrawer()" />
          @if (!editMode()) {
            <p-button
              label="Salvar e criar outro"
              severity="secondary"
              type="button"
              [loading]="salvando()"
            [disabled]="!!erroFormula()"
              (onClick)="save(true)"
            />
          }
          <p-button
            label="Salvar"
            icon="pi pi-check"
            type="button"
            [loading]="salvando()"
            [disabled]="!!erroFormula()"
            (onClick)="save()"
          />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class AtributosConfigComponent extends BaseConfigComponent<
  AtributoConfig,
  AtributoConfigService
> {
  protected service = inject(AtributoConfigService);
  private confirmationService = inject(ConfirmationService);
  private configApi = inject(ConfigApiService);

  // ---- Estado ----
  protected drawerVisible = signal(false);
  protected loading = signal(false);
  protected searchQuery = signal('');
  protected salvando = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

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
        [Validators.required, Validators.minLength(3), Validators.maxLength(50)],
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

  // ---- Drawer ----

  openDrawer(item?: AtributoConfig): void {
    this.openDialog(item);
    this.drawerVisible.set(true);
  }

  closeDrawer(): void {
    this.drawerVisible.set(false);
    this.closeDialog();
  }

  protected onDrawerVisibleChange(visible: boolean): void {
    if (!visible) this.closeDrawer();
  }

  // ---- Sobrescreve openDialog para injetar uniqueNameValidator ----

  override openDialog(item?: AtributoConfig): void {
    super.openDialog(item);

    const nomeControl = this.form.get('nome');
    if (nomeControl) {
      const currentId = item?.id ?? null;
      nomeControl.setValidators([
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(50),
        uniqueNameValidator(this.items(), currentId),
      ]);
      nomeControl.updateValueAndValidity();
    }
  }

  // ---- Salvar ----

  override save(criarOutro = false): void {
    if (this.erroFormula()) return;
    if (this.form.invalid) {
      super.save();
      return;
    }
    const data = this.form.value;
    const operation$ = this.editMode()
      ? this.service.updateItem(this.currentEditId()!, data)
      : this.service.createItem(data);

    this.salvando.set(true);
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.salvando.set(false);
        this.toastService.success(`Atributo ${this.editMode() ? 'atualizado' : 'criado'} com sucesso`, 'Sucesso');
        if (criarOutro) {
          const ordem = data.ordemExibicao;
          this.openDrawer();
          this.form.patchValue({ ordemExibicao: ordem ? ordem + 1 : null });
          focar('nome');
        } else {
          this.closeDrawer();
        }
        this.loadData();
      },
      error: () => this.salvando.set(false),
    });
  }

  protected erro(campo: string, nome: string): string | null {
    return erroDoCampo(this.form.get(campo), nome);
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: 'Tem certeza que deseja excluir este Atributo? Esta ação não pode ser desfeita.',
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.delete(id),
    });
  }

  // ---- Reordenação em batch ----
  // Nota: o endpoint de reordenação PATCH /atributos/reordenar será implementado
  // quando o ConfigApiService expor o método. Por ora, exibe toast informativo.

  protected handleReorder(payload: { itemId: number; novaOrdem: number }[]): void {
    const jogoId = this.currentGameId();
    if (!jogoId || payload.length === 0) return;
    this.configApi.reordenarAtributos(jogoId, { itens: payload.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem })) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toastService.success('Ordem salva com sucesso.', 'Reordenação');
          this.loadData();
        },
        // O título "Reordenação" é o sinal para a tabela voltar à ordem anterior
        error: () => {
          this.toastService.error('Erro ao salvar a ordem.', 'Reordenação');
          this.loadData();
        },
      });
  }
}
