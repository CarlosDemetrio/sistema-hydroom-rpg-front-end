import { Component, computed, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService } from 'primeng/api';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { PresencaConfig, ReordenarRequest } from '@core/models';
import { PresencaConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';

@Component({
  selector: 'app-presencas-config',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    AjudaComponent,
    ButtonModule,
    CardModule,
    ConfirmDialogModule,
    DialogModule,
    InputTextModule,
    MessageModule,
    TextareaModule,
    BaseConfigTableComponent,
    CampoOrdemComponent,
    RodapeDialogoComponent,
  ],
  providers: [ConfirmationService],
  template: `
    <p-card class="card-rpg card-rpg--accented">
      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Presenças.
        </p-message>
      }

      <app-base-config-table
        [titulo]="'Presenças'"
        ajuda="config.presenca.tela"
        [subtitulo]="'O alinhamento do personagem, escolhido na criação da ficha.'"
        [labelNovo]="'Nova Presença'"
        [items]="linhas()"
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

    <p-dialog
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Presença' : 'Nova Presença'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-4">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="text-red-500">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Leal"
              maxlength="50" autocomplete="off" />
            @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
              <small class="text-red-500">
                @if (form.get('nome')?.errors?.['required']) { Informe o nome. }
                @if (form.get('nome')?.errors?.['minlength']) { Use pelo menos 2 letras. }
                @if (form.get('nome')?.errors?.['uniqueName']) { Este nome já está em uso. }
              </small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="3" [autoResize]="true"
              maxlength="200" placeholder="Como este alinhamento age na história"></textarea>
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" />
          <!-- Enter salva: os botões ficam no rodapé, fora do formulário -->
          <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
        </div>
      </form>
      <ng-template #footer>
        <app-rodape-dialogo [editando]="editMode()" [salvando]="saving()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="closeDrawer()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class PresencasConfigComponent extends ConfigSimplesBase<PresencaConfig, PresencaConfigService> {
  protected service = inject(PresencaConfigService);
  private configApi = inject(ConfigApiService);
  protected override readonly feminino = true;

  readonly columns: ConfigTableColumn[] = [
    { field: 'ordemExibicao', header: 'Ordem', width: '5rem' },
    { field: 'nome', header: 'Nome' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items();
    return this.items().filter(
      (i) => i.nome?.toLowerCase().includes(q) || (i.descricao ?? '').toLowerCase().includes(q),
    );
  });

  protected linhas = computed(() => this.filteredItems());

  protected getEntityName(): string { return 'Presença'; }
  protected getEntityNamePlural(): string { return 'Presenças'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      descricao: ['', [Validators.maxLength(200)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override validadoresDoNome(item: PresencaConfig | undefined): ValidatorFn[] {
    return [Validators.minLength(2), Validators.maxLength(50), this.nomeUnico(item)];
  }

  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarPresencas(jogoId, pedido);
  }
}
