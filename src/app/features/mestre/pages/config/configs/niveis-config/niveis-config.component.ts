import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { NivelConfig } from '@core/models';
import { NivelConfigService } from '@core/services/business/config';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  erroDoCampo,
  focar,
} from '@shared/components/config-dialogo/formulario-config';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

@Component({
  selector: 'app-niveis-config',
  standalone: true,
  imports: [
    AjudaComponent,
    ReactiveFormsModule,
    ButtonModule,
    CardModule,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    MessageModule,
    TagModule,
    BaseConfigTableComponent,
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
              Selecione um jogo no cabeçalho para gerenciar Níveis.
            </p>
          </div>
        </div>
      }

      @if (lacunasNaSequencia().length > 0) {
        <p-message
          severity="warn"
          [text]="'Faltam os níveis: ' + lacunasNaSequencia().join(', ') + '. Personagens com XP suficiente pulam diretamente.'"
          styleClass="mb-3 w-full"
        />
      }

      <app-base-config-table
        [titulo]="'Níveis'"
        [subtitulo]="'XP de cada nível e o que o personagem ganha ao chegar nele.'"
        [labelNovo]="'Novo Nível'"
        ajuda="config.nivel.tela"
        [items]="filteredItems()"
        [loading]="loading()"
        [columns]="columns"
        [canReorder]="false"
        [rowsPerPage]="15"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onSearch)="searchQuery.set($event)"
      >
        <ng-template #customCell let-item let-col="col">
          @if (col.field === 'xp' && niveisComXpInvalida().has(item.nivel)) {
            <p-tag severity="warn" [value]="item.xp + ': menor que o nível anterior'" />
          }
        </ng-template>
      </app-base-config-table>

    </p-card>

    <!-- DIALOG -->
    <p-dialog
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Nível' : 'Novo Nível'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-4">

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="nivel" class="font-semibold">
                Nível <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.numero" />
            </div>
            <p-input-number inputId="nivel" formControlName="nivel" [showButtons]="true" [min]="0" />
            @if (erro('nivel', 'o nível'); as mensagem) {
              <small id="nivel-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="xpNecessaria" class="font-semibold">
                XP necessária <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.xp" />
            </div>
            <p-input-number inputId="xpNecessaria" formControlName="xpNecessaria" [showButtons]="true" [min]="0" [useGrouping]="true" />
            <small class="text-color-secondary">XP acumulada para chegar a este nível.</small>
            @if (erro('xpNecessaria', 'o XP'); as mensagem) {
              <small id="xpNecessaria-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="rpg-section-title">O que se ganha ao subir</div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="pontosAtributo" class="font-semibold">
                Pontos de atributo <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.pontosAtributo" />
            </div>
            <p-input-number inputId="pontosAtributo" formControlName="pontosAtributo" [showButtons]="true" [min]="0" />
            @if (erro('pontosAtributo', 'os pontos de atributo'); as mensagem) {
              <small id="pontosAtributo-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="pontosAptidao" class="font-semibold">
                Pontos de aptidão <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.pontosAptidao" />
            </div>
            <p-input-number inputId="pontosAptidao" formControlName="pontosAptidao" [showButtons]="true" [min]="0" />
            @if (erro('pontosAptidao', 'os pontos de aptidão'); as mensagem) {
              <small id="pontosAptidao-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="limitadorAtributo" class="font-semibold">
                Limite por atributo <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.nivel.limitador" />
            </div>
            <p-input-number inputId="limitadorAtributo" formControlName="limitadorAtributo" [showButtons]="true" [min]="0" />
            <small class="text-color-secondary">Valor máximo de um atributo neste nível.</small>
            @if (erro('limitadorAtributo', 'o limite'); as mensagem) {
              <small id="limitadorAtributo-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Permite Renascimento -->
          <div class="flex flex-column gap-1">
            <div class="flex align-items-center gap-2">
              <p-checkbox inputId="permitirRenascimento" formControlName="permitirRenascimento" [binary]="true" />
              <label for="permitirRenascimento" class="font-semibold cursor-pointer">
                Permite renascimento
              </label>
              <app-ajuda chave="config.nivel.renascimento" />
            </div>
            <small class="text-color-secondary">
              Disponível para personagens a partir deste nível.
            </small>
          </div>

        </div>
      </form>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          <div class="flex flex-column-reverse sm:flex-row justify-content-end gap-2">
          <p-button label="Cancelar" severity="secondary" [outlined]="true" type="button" (onClick)="closeDrawer()" />
          @if (!editMode()) {
            <p-button
              label="Salvar e criar outro"
              severity="secondary"
              type="button"
              [loading]="salvando()"
              (onClick)="save(true)"
            />
          }
          <p-button
            label="Salvar"
            icon="pi pi-check"
            type="button"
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
export class NiveisConfigComponent extends BaseConfigComponent<
  NivelConfig,
  NivelConfigService
> {
  protected service = inject(NivelConfigService);
  private confirmationService = inject(ConfirmationService);

  protected drawerVisible = signal(false);
  protected loading = signal(false);
  protected searchQuery = signal('');
  protected salvando = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nivel',                header: 'Nível',      width: '6rem' },
    { field: 'xp',                   header: 'XP',         width: '10rem' },
    { field: 'ganhos',               header: 'Ao subir' },
    { field: 'permitirRenascimento', header: 'Renascer',   width: '8rem' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    return this.items()
      .filter((n) => !q || String(n.nivel).includes(q))
      .sort((a, b) => a.nivel - b.nivel)
      .map((n) => ({
        ...n,
        xp: n.xpNecessaria.toLocaleString('pt-BR'),
        ganhos: [
          plural(n.pontosAtributo, 'atributo', 'atributos'),
          plural(n.pontosAptidao, 'aptidão', 'aptidões'),
          `teto ${n.limitadorAtributo}`,
        ].join(' · '),
      }));
  });

  /** Níveis com XP menor que o nível anterior (inconsistência de progressão) */
  protected niveisComXpInvalida = computed(() => {
    const sorted = [...this.items()].sort((a, b) => a.nivel - b.nivel);
    const invalidos = new Set<number>();
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].xpNecessaria < sorted[i - 1].xpNecessaria) {
        invalidos.add(sorted[i].nivel);
      }
    }
    return invalidos;
  });

  /** Lacunas na sequência de níveis (ex: tem 1, 3, 5 — faltam 2 e 4) */
  protected lacunasNaSequencia = computed(() => {
    const niveis = new Set(this.items().map(n => n.nivel));
    if (niveis.size < 2) return [];
    const lacunas: number[] = [];
    const min = Math.min(...niveis);
    const max = Math.max(...niveis);
    for (let i = min + 1; i < max; i++) {
      if (!niveis.has(i)) lacunas.push(i);
    }
    return lacunas;
  });

  protected getEntityName(): string { return 'Nível'; }
  protected getEntityNamePlural(): string { return 'Níveis'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nivel:                [1,    [Validators.required, Validators.min(0)]],
      xpNecessaria:         [0,    [Validators.required, Validators.min(0)]],
      pontosAtributo:       [3,    [Validators.required, Validators.min(0)]],
      pontosAptidao:        [3,    [Validators.required, Validators.min(0)]],
      limitadorAtributo:    [10,   [Validators.required, Validators.min(0)]],
      permitirRenascimento: [false],
    });
  }

  openDrawer(item?: NivelConfig): void {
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

  override save(criarOutro = false): void {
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
        this.toastService.success(`Nível ${this.editMode() ? 'atualizado' : 'criado'} com sucesso`, 'Sucesso');
        if (criarOutro) {
          this.openDrawer();
          this.form.patchValue({ nivel: data.nivel + 1 });
          focar('nivel');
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
      message: 'Tem certeza que deseja excluir este Nível? Esta ação não pode ser desfeita.',
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.delete(id),
    });
  }
}
