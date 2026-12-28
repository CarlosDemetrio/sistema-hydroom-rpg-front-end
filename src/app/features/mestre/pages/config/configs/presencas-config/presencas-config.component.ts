import { Component, computed, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService } from 'primeng/api';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { PresencaConfig, ReordenarRequest } from '@core/models';
import { PresencaConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

@Component({
  selector: 'app-presencas-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    ReactiveFormsModule,
    ConfirmDialogModule,
    DialogModule,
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
          Selecione um jogo no cabeçalho para gerenciar Presenças.
        </p-message>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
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

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="presenca"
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
      [header]="editMode() ? 'Editar Presença' : 'Nova Presença'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-4">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Leal"
              maxlength="50" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="3" [autoResize]="true"
              maxlength="200" placeholder="Como este alinhamento age na história"></textarea>
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />
          <!-- Enter salva: os botões ficam no rodapé, fora do formulário -->
          <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
        </div>
      </form>
      <ng-template #footer>
        <app-rodape-dialogo item="presença" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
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
    return [Validators.maxLength(50), this.nomeUnico(item)];
  }

  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarPresencas(jogoId, pedido);
  }
}
