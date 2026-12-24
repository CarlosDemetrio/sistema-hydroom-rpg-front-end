import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';

import { CampoOrdemComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { MembroCorpoConfig, ReordenarRequest } from '@core/models';
import { MembroCorpoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  erroDoCampo,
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
    ReactiveFormsModule,
    ButtonModule,
    CardModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    BaseConfigTableComponent,
    CampoOrdemComponent,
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
              #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Cabeça"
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

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" />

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
              [loading]="saving()"
              (onClick)="salvarECriarOutro()"
            />
          }
          <p-button
            label="Salvar"
            icon="pi pi-check"
            type="button"
            [loading]="saving()"
            (onClick)="save()"
          />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class MembrosCorpoConfigComponent extends ConfigSimplesBase<MembroCorpoConfig, MembroCorpoConfigService> {
  protected service = inject(MembroCorpoConfigService);
  private configApi = inject(ConfigApiService);

  protected loading = signal(false);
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

  override openDrawer(item?: MembroCorpoConfig): void {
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

  protected override validadoresDoNome(item: MembroCorpoConfig | undefined): ValidatorFn[] {
    return [Validators.minLength(2), Validators.maxLength(50), this.nomeUnico(item)];
  }

  /** O campo é de 0 a 100; o servidor guarda de 0 a 1 */
  protected override montarDados(): Record<string, unknown> {
    const dados = super.montarDados();
    return { ...dados, porcentagemVida: (dados['porcentagemVida'] as number) / 100 };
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

  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarMembrosCorpo(jogoId, pedido);
  }
}
