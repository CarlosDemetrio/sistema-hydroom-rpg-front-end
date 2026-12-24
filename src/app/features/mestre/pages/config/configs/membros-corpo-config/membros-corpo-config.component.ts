import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { FieldsetModule } from 'primeng/fieldset';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { MembroCorpoConfig } from '@core/models';
import { MembroCorpoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { uniqueNameValidator } from '@shared/validators/config-validators';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  erroDoCampo,
  focar,
} from '@shared/components/config-dialogo/formulario-config';

/** Formata porcentagem como "75%" */
function formatPorcentagem(v: number | null): string {
  if (v == null) return '—';
  return `${Math.round(v * 100)}% da vida`;
}

@Component({
  selector: 'app-membros-corpo-config',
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
    BaseConfigTableComponent,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `
    <p-card class="card-rpg card-rpg--accented">

      @if (hasGame()) {
        <div class="flex align-items-center gap-2 mb-3 p-2 border-round surface-100">
          <i class="pi pi-book text-primary text-sm"></i>
          <span class="text-sm font-semibold text-primary">Configurando: {{ currentGameName() }}</span>
        </div>
      }

      @if (!hasGame()) {
        <div class="flex align-items-center gap-3 p-4 border-round surface-100 mb-4">
          <i class="pi pi-exclamation-triangle text-2xl" style="color: var(--rpg-amber-400)"></i>
          <div>
            <p class="font-semibold m-0 mb-1">Nenhum jogo selecionado</p>
            <p class="text-sm text-color-secondary m-0">Selecione um jogo para gerenciar Membros do Corpo.</p>
          </div>
        </div>
      }

      <app-base-config-table
        [titulo]="'Membros do Corpo'"
        [subtitulo]="'Partes do corpo para anotar dano. Cada uma aguenta uma parte da vida total.'"
        [labelNovo]="'Novo Membro'"
        ajuda="config.membro.tela"
        [items]="filteredItemsFormatted()"
        [loading]="loading()"
        [columns]="columns"
        [canReorder]="true"
        [rowsPerPage]="10"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawerByFormatted($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onReorder)="handleReorder($event)"
        (onSearch)="searchQuery.set($event)"
      />

    </p-card>

    <p-dialog
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Membro' : 'Novo Membro do Corpo'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-4">

          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input
              pInputText id="nome" formControlName="nome" placeholder="Ex: Cabeça"
              [class.ng-invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Porcentagem de Vida -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="porcentagemVida" class="font-semibold">
                Porcentagem de vida <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.membro.porcentagem" />
            </div>
            <p-input-number
              inputId="porcentagemVida"
              formControlName="porcentagemVida"
              [showButtons]="true"
              [min]="1"
              [max]="100"
              suffix="%"
            />
            <small class="text-color-secondary">
              Quanto da vida total este membro aguenta. Ex.: 25% de 40 de vida são 10.
            </small>
            @if (erro('porcentagemVida', 'a porcentagem'); as mensagem) {
              <small id="porcentagemVida-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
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
export class MembrosCorpoConfigComponent extends BaseConfigComponent<MembroCorpoConfig, MembroCorpoConfigService> {
  protected service = inject(MembroCorpoConfigService);
  private confirmationService = inject(ConfirmationService);
  private configApi = inject(ConfigApiService);

  protected drawerVisible = signal(false);
  protected loading = signal(false);
  protected searchQuery = signal('');
  protected salvando = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome',                 header: 'Nome' },
    { field: 'porcentagemFormatada', header: 'Vida', width: '10rem' },
  ];

  /** Items com porcentagem formatada para exibição na tabela */
  protected filteredItemsFormatted = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const mapped = this.items().map((m) => ({
      ...m,
      porcentagemFormatada: formatPorcentagem(m.porcentagemVida),
    }));
    if (!q) return mapped;
    return mapped.filter((m) => m.nome?.toLowerCase().includes(q));
  });

  protected getEntityName(): string { return 'Membro do Corpo'; }
  protected getEntityNamePlural(): string { return 'Membros do Corpo'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:              ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      porcentagemVida:   [75, [Validators.required, Validators.min(1), Validators.max(100)]],
      ordemExibicao:     [null, [Validators.min(1)]],
    });
  }

  openDrawer(item?: MembroCorpoConfig): void {
    if (item) {
      // Converte 0-1 para 0-100 ao abrir para edição
      const pct = item.porcentagemVida != null ? Math.round(item.porcentagemVida * 100) : 75;
      this.openDialog({ ...item, porcentagemVida: pct } as any);
    } else {
      this.openDialog();
    }
    this.drawerVisible.set(true);
  }

  /** Chamado quando o item vem da tabela formatada (tem porcentagemFormatada extra) */
  openDrawerByFormatted(item: any): void {
    const original = this.items().find((m) => m.id === item.id);
    // A linha traz a ordem que está na tela; o item carregado pode estar atrasado
    if (original) this.openDrawer({ ...original, ordemExibicao: item.ordemExibicao });
  }

  closeDrawer(): void {
    this.drawerVisible.set(false);
    this.closeDialog();
  }

  protected onDrawerVisibleChange(visible: boolean): void {
    if (!visible) this.closeDrawer();
  }

  override openDialog(item?: any): void {
    super.openDialog(item);
    const ctrl = this.form.get('nome');
    if (ctrl) {
      const originalItem = item?.id ? this.items().find((m) => m.id === item.id) : undefined;
      ctrl.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(50), uniqueNameValidator(this.items(), originalItem?.id ?? null)]);
      ctrl.updateValueAndValidity();
    }
  }

  override save(criarOutro = false): void {
    if (this.form.invalid) {
      super.save();
      return;
    }
    // Converte 0-100 de volta para 0-1 antes de enviar
    const raw = this.form.value;
    const data = { ...raw, porcentagemVida: raw.porcentagemVida / 100 };
    const operation$ = this.editMode()
      ? this.service.updateItem(this.currentEditId()!, data)
      : this.service.createItem(data);

    this.salvando.set(true);
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.salvando.set(false);
        this.toastService.success(`Membro ${this.editMode() ? 'atualizado' : 'criado'} com sucesso`, 'Sucesso');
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
      message: 'Tem certeza que deseja excluir este Membro do Corpo?',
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
    this.configApi.reordenarMembrosCorpo(jogoId, { itens: payload.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem })) })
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
