import { Component, computed, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService } from 'primeng/api';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { DadoProspeccaoConfig, ReordenarRequest } from '@core/models';
import { ProspeccaoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Dados de mesa mais usados: um toque preenche as faces */
const DADOS_COMUNS = [4, 6, 8, 10, 12, 20, 100];

@Component({
  selector: 'app-prospeccao-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    ReactiveFormsModule,
    AjudaComponent,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    TextareaModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
    CampoOrdemComponent,
    RodapeDialogoComponent,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `
      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Dados de Prospecção.
        </p-message>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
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

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="prospeccao"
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

    <p-dialog
      #dialogo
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
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Prospecção d6"
              maxlength="20" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="numeroFaces" class="font-semibold">Número de faces <span class="obrigatorio">*</span></label>
              <app-ajuda chave="config.prospeccao.faces" />
            </div>
            <div class="flex flex-wrap gap-2" role="group" aria-label="Dados comuns">
              @for (faces of dadosComuns; track faces) {
                <p-button [label]="'d' + faces" severity="secondary" [outlined]="form.get('numeroFaces')?.value !== faces"
                  [style]="{ minWidth: '44px', minHeight: '44px' }" (onClick)="escolherFaces(faces)" />
              }
            </div>
            <p-input-number inputId="numeroFaces" formControlName="numeroFaces" [invalid]="!!form.get('numeroFaces')?.invalid && !!form.get('numeroFaces')?.touched" [min]="1" [max]="100" inputmode="numeric"
              placeholder="De 1 a 100" />
            @if (erro('numeroFaces', 'o número de faces'); as mensagem) {
              <small id="numeroFaces-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="3" [autoResize]="true"
              maxlength="200" placeholder="Quando e como usar este dado"></textarea>
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />
          <!-- Enter salva: os botões ficam no rodapé, fora do formulário -->
          <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
        </div>
      </form>
      <ng-template #footer>
        <app-rodape-dialogo item="dado" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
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
    return [Validators.maxLength(20), this.nomeUnico(item)];
  }

  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarDadosProspeccao(jogoId, pedido);
  }
}
