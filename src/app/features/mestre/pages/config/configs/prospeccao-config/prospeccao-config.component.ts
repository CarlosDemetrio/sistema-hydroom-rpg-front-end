import { Component, computed, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService } from 'primeng/api';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { DadoProspeccaoConfig, ReordenarRequest } from '@core/models';
import { ProspeccaoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';

/** Dados de mesa mais usados: um toque preenche as faces */
const DADOS_COMUNS = [4, 6, 8, 10, 12, 20, 100];

@Component({
  selector: 'app-prospeccao-config',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    AjudaComponent,
    ButtonModule,
    CardModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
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
          Selecione um jogo no cabeçalho para gerenciar Dados de Prospecção.
        </p-message>
      }

      <app-base-config-table
        [titulo]="'Dados de Prospecção'"
        ajuda="config.prospeccao.tela"
        [subtitulo]="'Dados extras e raros que o Mestre entrega ao jogador para uma jogada importante.'"
        [labelNovo]="'Novo Dado de Prospecção'"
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
      [header]="editMode() ? 'Editar Dado de Prospecção' : 'Novo Dado de Prospecção'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-4">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="text-red-500">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Prospecção d6"
              maxlength="20" autocomplete="off" />
            @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
              <small class="text-red-500">
                @if (form.get('nome')?.errors?.['required']) { Informe o nome. }
                @if (form.get('nome')?.errors?.['minlength']) { Use pelo menos 2 letras. }
                @if (form.get('nome')?.errors?.['uniqueName']) { Este nome já está em uso. }
              </small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="numeroFaces" class="font-semibold">Número de faces <span class="text-red-500">*</span></label>
              <app-ajuda chave="config.prospeccao.faces" />
            </div>
            <div class="flex flex-wrap gap-2" role="group" aria-label="Dados comuns">
              @for (faces of dadosComuns; track faces) {
                <p-button [label]="'d' + faces" severity="secondary" [outlined]="form.get('numeroFaces')?.value !== faces"
                  [style]="{ minWidth: '2.75rem', minHeight: '2.75rem' }" (onClick)="escolherFaces(faces)" />
              }
            </div>
            <p-input-number inputId="numeroFaces" formControlName="numeroFaces" [min]="1" [max]="100" inputmode="numeric"
              placeholder="De 1 a 100" />
            @if (form.get('numeroFaces')?.invalid && form.get('numeroFaces')?.touched) {
              <small class="text-red-500">Informe um número de 1 a 100.</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="3" [autoResize]="true"
              maxlength="200" placeholder="Quando e como usar este dado"></textarea>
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
export class ProspeccaoConfigComponent extends ConfigSimplesBase<DadoProspeccaoConfig, ProspeccaoConfigService> {
  protected service = inject(ProspeccaoConfigService);
  private configApi = inject(ConfigApiService);
  readonly dadosComuns = DADOS_COMUNS;

  readonly columns: ConfigTableColumn[] = [
    { field: 'ordemExibicao', header: 'Ordem', width: '5rem' },
    { field: 'nome', header: 'Nome' },
    { field: 'dado', header: 'Dado', width: '6rem' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items();
    return this.items().filter(
      (i) => i.nome?.toLowerCase().includes(q) || (i.descricao ?? '').toLowerCase().includes(q) || `d${i.numeroFaces}`.includes(q),
    );
  });

  protected linhas = computed(() => this.filteredItems().map((i) => ({ ...i, dado: `d${i.numeroFaces}` })));

  protected escolherFaces(faces: number): void {
    this.form.patchValue({ numeroFaces: faces });
  }

  protected getEntityName(): string { return 'Dado de Prospecção'; }
  protected getEntityNamePlural(): string { return 'Dados de Prospecção'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      numeroFaces: [null, [Validators.required, Validators.min(1), Validators.max(100)]],
      descricao: ['', [Validators.maxLength(200)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override validadoresDoNome(item: DadoProspeccaoConfig | undefined): ValidatorFn[] {
    return [Validators.minLength(2), Validators.maxLength(20), this.nomeUnico(item)];
  }

  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarDadosProspeccao(jogoId, pedido);
  }
}
