import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { tap } from 'rxjs';
import { HttpContext } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { FieldsetModule } from 'primeng/fieldset';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { FormulaEditorComponent } from '@shared/components/formula-editor/formula-editor.component';
import { compilarFormula } from '@shared/components/formula-editor/formula-parser';
import { AtributoConfig, BonusConfig } from '@core/models';
import { BonusConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import {
  uniqueNameValidator,
  uppercaseValidator,
} from '@shared/validators/config-validators';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  erroDoCampo,
  focar,
  emMaiusculas,
} from '@shared/components/config-dialogo/formulario-config';

/**
 * BUG-008 FIX: o save() usa SKIP_ERROR_INTERCEPTOR + error handler manual.
 *
 * Contexto: sem esse fix, se o usuário clica "Salvar" e navega imediatamente para
 * outra rota antes da resposta HTTP chegar, o ErrorInterceptor exibe o toast de erro
 * na tela destino (ex: /racas), criando a ilusão de que o PUT de bônus foi disparado
 * pela navegação para raças.
 *
 * Com SKIP_ERROR_INTERCEPTOR, o toast de erro só é exibido pelo handler do subscribe().
 * Com takeUntilDestroyed, se o componente for destruído antes da resposta, o handler
 * error nunca é chamado — o erro é silenciado corretamente.
 */
@Component({
  selector: 'app-bonus-config',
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
    MessageModule,
    RouterLink,
    TagModule,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `
    <p-card class="card-rpg card-rpg--accented">

      @if (hasGame()) {
        <div class="flex align-items-center gap-2 mb-3 p-2 border-round surface-100">
          <i class="pi pi-book text-primary text-sm"></i>
          <span class="text-sm font-semibold text-primary">
            Configurando: {{ currentGameName() }}
          </span>
        </div>
      }

      @if (!hasGame()) {
        <div class="flex align-items-center gap-3 p-4 border-round surface-100 mb-4">
          <i class="pi pi-exclamation-triangle text-2xl" style="color: var(--rpg-amber-400)"></i>
          <div>
            <p class="font-semibold m-0 mb-1">Nenhum jogo selecionado</p>
            <p class="text-sm text-color-secondary m-0">
              Selecione um jogo no cabeçalho para gerenciar Bônus.
            </p>
          </div>
        </div>
      }

      @if (atributosCarregados() && atributos().length === 0) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          <span>
            A fórmula do bônus usa os atributos do jogo, e ainda não há nenhum.
            <a routerLink="/mestre/config/atributos" class="text-primary font-semibold">Cadastrar atributos</a>
          </span>
        </p-message>
      }

      <app-base-config-table
        [titulo]="'Bônus'"
        [subtitulo]="'Valores que o sistema calcula sozinho a partir dos atributos.'"
        [labelNovo]="'Novo Bônus'"
        ajuda="config.bonus.tela"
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
      >
        <ng-template #customCell let-item let-col="col">
          @if (col.field === 'formulaBase') {
            @if (problemaDaFormula(item); as problema) {
              <p-tag severity="warn" [value]="problema" />
            }
          }
        </ng-template>
      </app-base-config-table>

    </p-card>

    <!-- DIALOG -->
    <p-dialog
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Bônus' : 'Novo Bônus'"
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
              placeholder="Ex: Bônus Base de Ataque"
              [class.ng-invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Sigla -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="sigla" class="font-semibold">
                Sigla <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.sigla" />
            </div>
            <input
              pInputText
              id="sigla"
              formControlName="sigla"
              placeholder="Ex: BBA"
              class="campo-sigla"
              autocapitalize="characters"
              (input)="maiusculas($event, 'sigla')"
              [class.ng-invalid]="form.get('sigla')?.invalid && form.get('sigla')?.touched"
            />
            <small class="text-color-secondary">2 a 5 letras, única no jogo.</small>
            @if (erro('sigla', 'a sigla'); as mensagem) {
              <small id="sigla-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Fórmula Base -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <span class="font-semibold">Fórmula base</span>
              <app-ajuda chave="config.bonus.formulaBase" />
            </div>
            <app-formula-editor
              [formula]="form.get('formulaBase')!.value ?? ''"
              (formulaChange)="form.get('formulaBase')!.setValue($event)"
              [variaveisDinamicas]="variaveis()"
              placeholder="Escolha um atributo abaixo"
              label="Fórmula"
              fraseResultado="o bônus é"
              textoVazio="Sem fórmula, este bônus vale 0."
            />
          </div>

          <!-- Descrição -->
          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea
              pTextarea
              id="descricao"
              formControlName="descricao"
              [rows]="3"
              placeholder="Descreva o bônus e como ele é aplicado..."
              [autoResize]="true"
            ></textarea>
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
      </form>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          @if (erroFormula()) {
            <small class="erro-campo">Corrija a fórmula para salvar.</small>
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
export class BonusConfigComponent extends BaseConfigComponent<
  BonusConfig,
  BonusConfigService
> {
  protected service = inject(BonusConfigService);
  private confirmationService = inject(ConfirmationService);
  private configApi = inject(ConfigApiService);

  protected drawerVisible = signal(false);
  protected loading = signal(false);
  protected searchQuery = signal('');
  protected salvando = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  protected atributos = signal<AtributoConfig[]>([]);
  protected atributosCarregados = signal(false);

  protected variaveis = computed(() =>
    this.atributos().map((a) => ({ sigla: a.abreviacao, label: a.nome })),
  );

  protected override dadosDeApoio(jogoId: number) {
    return this.configApi.listAtributos(jogoId).pipe(
      tap((atributos) => {
        this.atributos.set(atributos);
        this.atributosCarregados.set(true);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.atributos.set([]);
    this.atributosCarregados.set(false);
  }

  /** Sem as siglas do jogo não há como conferir: o back confere ao salvar. */
  private erroDe(formula: string | null | undefined): string | null {
    if (!formula?.trim() || !this.atributosCarregados()) return null;
    return compilarFormula(formula, this.variaveis().map((v) => v.sigla)).erro ?? null;
  }

  protected erroFormula(): string | null {
    return this.erroDe(this.form.get('formulaBase')?.value);
  }

  protected problemaDaFormula(bonus: BonusConfig): string | null {
    if (!bonus.formulaBase?.trim()) return 'Sem fórmula';
    return this.erroDe(bonus.formulaBase) ? 'Revisar fórmula' : null;
  }

  protected maiusculas(evento: Event, campo: string): void {
    emMaiusculas(evento, this.form.get(campo)!);
  }

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome',          header: 'Nome' },
    { field: 'sigla',         header: 'Sigla', width: '6rem' },
    { field: 'formulaBase',   header: 'Fórmula' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items();
    return this.items().filter(
      (b) =>
        b.nome?.toLowerCase().includes(q) ||
        (b.sigla ?? '').toLowerCase().includes(q) ||
        (b.descricao ?? '').toLowerCase().includes(q),
    );
  });

  protected getEntityName(): string { return 'Bônus'; }
  protected getEntityNamePlural(): string { return 'Bônus'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:          ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50)]],
      sigla:         ['', [Validators.required, Validators.minLength(2), Validators.maxLength(5), uppercaseValidator()]],
      formulaBase:   ['', [Validators.maxLength(200)]],
      descricao:     ['', [Validators.maxLength(500)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  openDrawer(item?: BonusConfig): void {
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

  override openDialog(item?: BonusConfig): void {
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

  override save(criarOutro = false): void {
    if (this.erroFormula()) return;
    if (this.form.invalid) {
      super.save();
      return;
    }

    // BUG-008: o erro é tratado aqui, não pelo interceptor global. Com
    // takeUntilDestroyed, sair da tela antes da resposta não mostra toast nenhum.
    const ctx = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
    const data = this.form.value;
    const jogoId = this.currentGameId()!;

    const operation$ = this.editMode()
      ? this.configApi.updateBonus(this.currentEditId()!, data, ctx)
      : this.configApi.createBonus({ ...data, jogoId }, ctx);

    this.salvando.set(true);
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.salvando.set(false);
        this.toastService.success(`Bônus ${this.editMode() ? 'atualizado' : 'criado'} com sucesso`, 'Sucesso');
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
      error: (err) => {
        this.salvando.set(false);
        const msg = err?.error?.message
          ?? err?.error?.error
          ?? `Erro ${err?.status ?? ''}: não foi possível salvar o bônus`;
        this.toastService.error(msg, 'Erro ao salvar');
      },
    });
  }

  protected erro(campo: string, nome: string): string | null {
    return erroDoCampo(this.form.get(campo), nome);
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: 'Tem certeza que deseja excluir este Bônus? Esta ação não pode ser desfeita.',
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.delete(id),
    });
  }

  protected handleReorder(payload: { itemId: number; novaOrdem: number }[]): void {
    const jogoId = this.currentGameId();
    if (!jogoId || payload.length === 0) return;
    this.configApi.reordenarBonus(jogoId, { itens: payload.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem })) })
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
