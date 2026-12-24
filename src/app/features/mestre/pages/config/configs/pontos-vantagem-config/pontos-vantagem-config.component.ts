import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { PontosVantagemConfig } from '@core/models/config.models';
import { PontosVantagemConfigService } from '@core/services/business/config';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  erroDoCampo,
  focar,
} from '@shared/components/config-dialogo/formulario-config';

@Component({
  selector: 'app-pontos-vantagem-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AjudaComponent,
    ReactiveFormsModule,
    ButtonModule,
    CardModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    MessageModule,
    TagModule,
    TooltipModule,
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
              Selecione um jogo no cabeçalho para gerenciar Pontos de Vantagem.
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

      <p-message severity="info" styleClass="mb-3 w-full">
        Só os níveis cadastrados aqui dão pontos de vantagem. Os demais dão 0.
      </p-message>

      <app-base-config-table
        [titulo]="'Pontos de Vantagem por Nível'"
        [subtitulo]="'Configure quantos pontos de vantagem os personagens ganham ao atingir cada nível'"
        [labelNovo]="'Novo Nível'"
        ajuda="config.pontosVantagem.tela"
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
          @if (col.field === 'pontosGanhos') {
            @if (item.pontosGanhos >= 2) {
              <p-tag
                severity="warn"
                [value]="item.pontosGanhos.toString()"
                icon="pi pi-star"
                [pTooltip]="'Marco especial: ' + item.pontosGanhos + ' pontos'"
              />
            } @else {
              <span>{{ item.pontosGanhos }}</span>
            }
          }
          @if (col.field === 'acumulado') {
            <span class="font-semibold text-primary">{{ acumuladoPorNivel().get(item.nivel) ?? 0 }}</span>
          }
        </ng-template>
      </app-base-config-table>

    </p-card>

    <!-- DIALOG -->
    <p-dialog
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Configuração' : 'Novo Nível com Pontos'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-4">

          <!-- Nível -->
          <div class="flex flex-column gap-2">
            <label for="nivel" class="font-semibold">
              Nível <span class="obrigatorio">*</span>
            </label>
            <p-input-number inputId="nivel" formControlName="nivel" [showButtons]="true" [min]="1" />
            <small class="text-color-secondary">Cada nível tem um só registro.</small>
            @if (erro('nivel', 'o nível'); as mensagem) {
              <small id="nivel-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Pontos Ganhos -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="pontosGanhos" class="font-semibold">
                Pontos ganhos <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.pontosVantagem.pontos" />
            </div>
            <p-input-number inputId="pontosGanhos" formControlName="pontosGanhos" [showButtons]="true" [min]="0" />
            @if (erro('pontosGanhos', 'os pontos ganhos'); as mensagem) {
              <small id="pontosGanhos-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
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
export class PontosVantagemConfigComponent extends BaseConfigComponent<
  PontosVantagemConfig,
  PontosVantagemConfigService
> {
  protected service = inject(PontosVantagemConfigService);
  private confirmationService = inject(ConfirmationService);

  protected drawerVisible = signal(false);
  protected loading = signal(false);
  protected searchQuery = signal('');
  protected salvando = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nivel',        header: 'Nível',         width: '8rem' },
    { field: 'pontosGanhos', header: 'Pontos Ganhos',  width: '10rem' },
    { field: 'acumulado',    header: 'Acumulado',      width: '10rem' },
  ];

  /** Filtra e ordena por nível */
  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items().slice().sort((a, b) => a.nivel - b.nivel);
    return this.items()
      .filter((n) => String(n.nivel).includes(q))
      .sort((a, b) => a.nivel - b.nivel);
  });

  /** Mapa nível -> total acumulado de pontos de vantagem */
  protected acumuladoPorNivel = computed(() => {
    const sorted = [...this.items()].sort((a, b) => a.nivel - b.nivel);
    let acumulado = 0;
    const mapa = new Map<number, number>();
    for (const item of sorted) {
      acumulado += item.pontosGanhos;
      mapa.set(item.nivel, acumulado);
    }
    return mapa;
  });

  /** Detecta lacunas na sequência de níveis cadastrados */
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

  protected getEntityName(): string { return 'Configuração de Pontos'; }
  protected getEntityNamePlural(): string { return 'Configurações de Pontos de Vantagem'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nivel:        [1,  [Validators.required, Validators.min(1)]],
      pontosGanhos: [1,  [Validators.required, Validators.min(0)]],
    });
  }

  openDrawer(item?: PontosVantagemConfig): void {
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
        this.toastService.success(`Configuração ${this.editMode() ? 'atualizada' : 'criada'} com sucesso`, 'Sucesso');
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
      message: 'Tem certeza que deseja excluir esta configuração de pontos? Fichas já criadas não são afetadas.',
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.delete(id),
    });
  }
}
