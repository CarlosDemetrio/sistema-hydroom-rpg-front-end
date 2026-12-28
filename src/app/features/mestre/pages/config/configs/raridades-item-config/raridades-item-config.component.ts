import { ChangeDetectionStrategy, Component, computed, inject, signal, ViewChild } from '@angular/core';
import { AvisoNaoSalvoComponent } from '@shared/components/aviso-nao-salvo/aviso-nao-salvo.component';
import { FormGroup, ReactiveFormsModule, FormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ColorPickerModule } from 'primeng/colorpicker';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { RaridadeItemConfig } from '@core/models/raridade-item-config.model';
import { RaridadeItemConfigService } from '@core/services/business/config/raridade-item-config.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { menos } from '@shared/sinal-de-menos';
import { Descarte } from '@shared/components/config-dialogo/descarte';

/**
 * RaridadesItemConfigComponent — CRUD de Raridades de Item.
 *
 * Migrado para estender BaseConfigComponent.
 * Mantém tabela customizada (exibe coluna de cor e bônus de atributo/derivado).
 *
 * Endpoint: /api/v1/configuracoes/raridades-item
 */
@Component({
  selector: 'app-raridades-item-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    AvisoNaoSalvoComponent,
    AjudaComponent,
    ReactiveFormsModule,
    FormsModule,
    ButtonModule,
    CheckboxModule,
    ColorPickerModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    TagModule,
    TextareaModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
  ],
  providers: [ConfirmationService],
  template: `


      @if (!hasGame()) {
        <div class="flex align-items-center gap-3 p-4 border-round border-1 surface-border mb-4">
          <i class="pi pi-exclamation-triangle text-2xl text-orange-400"></i>
          <div>
            <p class="font-semibold m-0 mb-1">Nenhum jogo selecionado</p>
            <p class="text-sm text-color-secondary m-0">
              Selecione um jogo no cabeçalho para gerenciar Raridades de Item.
            </p>
          </div>
        </div>
      }

      @if (hasGame()) {
        <div class="flex align-items-start">
        <app-base-config-table
          [comDetalhe]="true"
          [abertoId]="detalheId()"
          (onDetalhe)="abrirDetalhe($event)"
          [titulo]="'Raridades de Item'"
          [ajuda]="'config.raridade.tela'"
          [subtitulo]="'Dizem quão comum é cada item e se o jogador pode pegá-lo. Todo item precisa de uma.'"
          [labelNovo]="'Nova Raridade'"
          [items]="filteredItems()"
          [columns]="columns"
          (onCreate)="openDialog()"
          (onEdit)="openDialog($event)"
          (onDelete)="confirmDelete($event.id!)"
          (onSearch)="searchQuery.set($event)"
        >
          <ng-template #customCell let-item let-col="col">
            @switch (col.field) {
              @case ('cor') {
                <span class="inline-flex align-items-center gap-2">
                  <span
                    class="inline-block border-round w-1rem h-1rem border-1 surface-border"
                    [style.background-color]="item.cor"
                  ></span>
                  <code class="text-xs text-color-secondary">{{ item.cor }}</code>
                </span>
              }
              @case ('podeJogadorAdicionar') {
                <p-tag
                  [value]="item.podeJogadorAdicionar ? 'Sim' : 'Não'"
                  [severity]="item.podeJogadorAdicionar ? 'success' : 'secondary'"
                />
              }
              @case ('bonusAtributoMin') {
                <span>{{ faixa(item.bonusAtributoMin, item.bonusAtributoMax) }}</span>
              }
              @case ('bonusDerivadoMin') {
                <span>{{ faixa(item.bonusDerivadoMin, item.bonusDerivadoMax) }}</span>
              }
            }
          </ng-template>
        </app-base-config-table>

        <app-detalhe-gaveta
          [editando]="dialogVisible()"
          tipo="raridade"
          [jogoId]="currentGameId()"
          [linhas]="detalheAberto()?.linhas ?? []"
          [itens]="items()"
          [indice]="detalheAberto()?.indice ?? null"
          [podeEditar]="true"
          (indiceMudou)="irNoDetalhe($event)"
          (editar)="openDialog($event)"
          (fechou)="fecharDetalhe()"
        />
        </div>
      }


    <!-- Dialog de criação/edição -->
    <p-dialog
      #dialogo
      [visible]="dialogVisible()"
      (visibleChange)="onDialogVisibleChange($event)"
      [header]="editMode() ? 'Editar Raridade' : 'Nova Raridade'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-4 p-2">

          <!-- Nome -->
          <div class="flex flex-column gap-2">
            <label for="raridade-nome" class="font-semibold">
              Nome <span class="text-red-400">*</span>
            </label>
            <input
              pInputText
              id="raridade-nome"
              formControlName="nome"
              placeholder="Ex: Comum, Raro, Épico..."
              [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
              <small class="text-red-400">
                @if (form.get('nome')?.errors?.['required']) { Campo obrigatório }
                @if (form.get('nome')?.errors?.['minlength']) { Mínimo de 2 caracteres }
              </small>
            }
          </div>

          <!-- Cor -->
          <div class="flex flex-column gap-2">
            <label class="font-semibold">
              Cor <span class="text-red-400">*</span>
            </label>

            <div class="flex align-items-center gap-3 flex-wrap">
              <!-- PrimeNG ColorPicker — standalone para evitar conflito com formGroup pai -->
              <p-colorpicker
                [ngModel]="corPickerValue()"
                (ngModelChange)="onColorPickerNgModelChange($event)"
                [ngModelOptions]="{ standalone: true }"
                [inline]="false"
                appendTo="body"
                aria-label="Seletor de cor"
              ></p-colorpicker>

              <!-- Input hex manual — fonte primária do valor -->
              <input
                pInputText
                id="raridade-cor"
                formControlName="cor"
                placeholder="#9d9d9d"
                style="font-family: monospace; flex: 1; min-width: 8rem;"
                [invalid]="form.get('cor')?.invalid && form.get('cor')?.touched"
                aria-label="Valor hexadecimal da cor"
              />

              <!-- Preview em tempo real: quadrado na cor e texto comum, como nas listas -->
              <div class="flex align-items-center gap-2 flex-shrink-0" aria-label="Prévia da cor selecionada">
                <span
                  class="border-round border-1 surface-border"
                  style="width: 12px; height: 12px"
                  [style.background-color]="corPreview()"
                ></span>
                <span class="text-sm">Prévia</span>
              </div>
            </div>

            @if (form.get('cor')?.invalid && form.get('cor')?.touched) {
              <small class="text-red-400">
                @if (form.get('cor')?.errors?.['required']) { Campo obrigatório }
                @if (form.get('cor')?.errors?.['pattern']) { Use formato hexadecimal: #RRGGBB }
              </small>
            }
          </div>

          <!-- Jogador pode adicionar -->
          <div class="flex align-items-center gap-2">
            <p-checkbox inputId="raridade-podeJogadorAdicionar" formControlName="podeJogadorAdicionar" [binary]="true" />
            <label for="raridade-podeJogadorAdicionar" class="font-semibold cursor-pointer py-2">
              Jogador pode adicionar itens desta raridade
            </label>
            <app-ajuda chave="config.raridade.jogadorPode" />
          </div>

          <!-- Ranges de bônus -->
          <div class="flex align-items-center gap-1">
            <div class="text-xl font-semibold">Faixas de bônus (opcionais)</div>
            <app-ajuda chave="config.raridade.faixas" />
          </div>

          <!-- Bônus Atributo -->
          <div class="flex flex-column gap-1">
            <label class="font-semibold text-sm">Bônus de Atributo</label>
            <div class="grid">
              <div class="col-6">
                <div class="flex flex-column gap-1">
                  <label class="text-xs text-color-secondary">Mínimo</label>
                  <p-input-number
                    [fluid]="true"
                    inputId="raridade-bonusAtributoMin"
                    [maxFractionDigits]="0"
                    formControlName="bonusAtributoMin"
                    [min]="0"
                  />
                </div>
              </div>
              <div class="col-6">
                <div class="flex flex-column gap-1">
                  <label class="text-xs text-color-secondary">Máximo</label>
                  <p-input-number
                    [fluid]="true"
                    inputId="raridade-bonusAtributoMax"
                    [maxFractionDigits]="0"
                    formControlName="bonusAtributoMax"
                    [min]="0"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- Bônus Derivado -->
          <div class="flex flex-column gap-1">
            <label class="font-semibold text-sm">Bônus Derivado</label>
            <div class="grid">
              <div class="col-6">
                <div class="flex flex-column gap-1">
                  <label class="text-xs text-color-secondary">Mínimo</label>
                  <p-input-number
                    [fluid]="true"
                    inputId="raridade-bonusDerivadoMin"
                    [maxFractionDigits]="0"
                    formControlName="bonusDerivadoMin"
                    [min]="0"
                  />
                </div>
              </div>
              <div class="col-6">
                <div class="flex flex-column gap-1">
                  <label class="text-xs text-color-secondary">Máximo</label>
                  <p-input-number
                    [fluid]="true"
                    inputId="raridade-bonusDerivadoMax"
                    [maxFractionDigits]="0"
                    formControlName="bonusDerivadoMax"
                    [min]="0"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- Ordem -->
          <div class="flex flex-column gap-2">
            <label for="raridade-ordemExibicao" class="font-semibold">
              Ordem de Exibição
            </label>
            <p-input-number
              inputId="raridade-ordemExibicao"
              [maxFractionDigits]="0"
              formControlName="ordemExibicao"
              [min]="1"
            />
          </div>

          <!-- Descrição -->
          <div class="flex flex-column gap-2">
            <label for="raridade-descricao" class="font-semibold">Descrição</label>
            <textarea
              pTextarea
              id="raridade-descricao"
              formControlName="descricao"
              [rows]="2"
              placeholder="Descrição opcional da raridade..."
              [autoResize]="true"
            ></textarea>
          </div>

        </div>

        <!-- Enter salva: os botões visíveis ficam no rodapé do diálogo -->
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <app-aviso-nao-salvo />
          <div class="flex justify-content-end gap-2">
            <p-button label="Cancelar" severity="secondary" [outlined]="true" (onClick)="pedirFechar()" />
            <p-button
              [label]="editMode() ? 'Salvar Alterações' : 'Criar Raridade'"
              icon="pi pi-check"
              [loading]="salvando()"
              (onClick)="save()"
            />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class RaridadesItemConfigComponent extends BaseConfigComponent<
  RaridadeItemConfig,
  RaridadeItemConfigService
> {
  protected override service = inject(RaridadeItemConfigService);
  private readonly confirmationService = inject(ConfirmationService);

  protected readonly columns: ConfigTableColumn[] = [
    { field: 'cor', header: 'Cor', width: '8rem' },
    { field: 'nome', header: 'Nome' },
    { field: 'podeJogadorAdicionar', header: 'Jogador pode adicionar' },
    { field: 'bonusAtributoMin', header: 'Bônus de atributo' },
    { field: 'bonusDerivadoMin', header: 'Bônus derivado' },
    { field: 'ordemExibicao', header: 'Ordem', width: '6rem' },
  ];

  protected readonly searchQuery = signal('');
  protected readonly filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    return q ? this.items().filter((r) => r.nome.toLowerCase().includes(q)) : this.items();
  });

  /**
   * Valor reativo da cor para disparar recomputação dos computeds de preview.
   * Atualizado manualmente sempre que o form control 'cor' muda.
   */
  protected readonly corFormValue = signal<string>('#9d9d9d');

  /**
   * Cor validada para preview — fallback para cinza padrão se hex inválido.
   */
  protected readonly corPreview = computed(() => {
    const cor = this.corFormValue();
    return /^#[0-9A-Fa-f]{6}$/.test(cor) ? cor : '#9d9d9d';
  });

  /**
   * Valor sem '#' para o p-colorpicker (espera RRGGBB sem o hash).
   */
  protected readonly corPickerValue = computed(() =>
    this.corPreview().replace('#', '')
  );

  // ---- Métodos obrigatórios da base ----

  protected getEntityName(): string {
    return 'Raridade';
  }

  protected getEntityNamePlural(): string {
    return 'Raridades de Item';
  }

  protected buildForm(): FormGroup {
    const form = this.fb.group({
      nome: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      cor: ['#9d9d9d', [Validators.required, Validators.pattern(/^#[0-9A-Fa-f]{6}$/)]],
      ordemExibicao: [null, [Validators.min(1)]],
      podeJogadorAdicionar: [false],
      bonusAtributoMin: [null],
      bonusAtributoMax: [null],
      bonusDerivadoMin: [null],
      bonusDerivadoMax: [null],
      descricao: ['', [Validators.maxLength(500)]],
    });

    // Assina mudanças no control 'cor' para manter corFormValue sincronizado
    form.get('cor')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((valor: string | null) => this.corFormValue.set(valor ?? '#9d9d9d'));

    return form;
  }

  // ---- Dialog ----

  override openDialog(item?: RaridadeItemConfig): void {
    this.service.abrirEdicao?.(item);
    this.form = this.buildForm();
    if (item) {
      this.editMode.set(true);
      this.currentEditId.set(item.id);
      this.form.patchValue({
        nome: item.nome,
        cor: item.cor,
        ordemExibicao: item.ordemExibicao,
        podeJogadorAdicionar: item.podeJogadorAdicionar,
        bonusAtributoMin: item.bonusAtributoMin,
        bonusAtributoMax: item.bonusAtributoMax,
        bonusDerivadoMin: item.bonusDerivadoMin,
        bonusDerivadoMax: item.bonusDerivadoMax,
        descricao: item.descricao,
      });
      this.corFormValue.set(item.cor ?? '#9d9d9d');
    } else {
      this.editMode.set(false);
      this.currentEditId.set(null);
      this.form.reset({ cor: '#9d9d9d', podeJogadorAdicionar: false, ordemExibicao: this.proximaOrdem() });
      this.corFormValue.set('#9d9d9d');
    }
    this.dialogVisible.set(true);
    this.descarte.guardar();
  }

  private proximaOrdem(): number {
    return Math.max(0, ...this.items().map((r) => r.ordemExibicao ?? 0)) + 1;
  }

  protected faixa(min: number | null | undefined, max: number | null | undefined): string {
    return min == null && max == null ? '—' : `${menos(min ?? 0)} – ${menos(max ?? 0)}`;
  }

  private readonly descarte = new Descarte(this.confirmationService, () => this.form.getRawValue());
  @ViewChild('dialogo') private dialogo?: Dialog;

  /** Fechar por Cancelar, X, Esc ou voltar: pergunta antes de perder o que foi preenchido */
  protected pedirFechar(): void {
    this.descarte.fechar(() => this.closeDialog(), this.dialogo);
  }

  protected onDialogVisibleChange(visible: boolean): void {
    if (!visible && this.dialogVisible()) this.pedirFechar();
  }

  /**
   * Callback do p-colorpicker — no formato hex ele já devolve com '#'.
   * Grava em maiúsculas, com um único '#'.
   */
  protected onColorPickerNgModelChange(valor: string): void {
    if (!valor) return;
    const hexComHash = `#${valor.replace('#', '').toUpperCase()}`;
    this.form.get('cor')?.setValue(hexComHash);
    this.form.get('cor')?.markAsTouched();
  }

  protected readonly salvando = signal(false);

  // ---- Sobrescreve save para gerenciar loading local ----

  override save(): void {
    if (this.salvando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toastService.warning('Confira os campos marcados', 'Atenção');
      return;
    }

    const data = { ...this.form.value };
    data.ordemExibicao ??= this.proximaOrdem();

    const operation$ = this.editMode()
      ? this.service.updateItem(this.currentEditId()!, data)
      : this.service.createItem(data);

    this.salvando.set(true);
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.salvando.set(false);
        const action = this.editMode() ? 'atualizada' : 'criada';
        this.toastService.success(`Raridade ${action} com sucesso`, 'Sucesso');
        this.closeDialog();
        this.loadData();
      },
      error: () => this.salvando.set(false),
    });
  }

  // ---- Sobrescreve confirmDelete para usar ConfirmationService ----

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: 'Tem certeza que deseja excluir esta Raridade? Esta ação não pode ser desfeita.',
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.delete(id),
    });
  }
}
