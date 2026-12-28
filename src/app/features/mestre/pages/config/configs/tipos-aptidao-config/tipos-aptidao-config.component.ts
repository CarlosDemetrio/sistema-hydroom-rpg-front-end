import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { MessageModule } from 'primeng/message';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { TipoAptidao, ReordenarRequest } from '@core/models';
import { TipoAptidaoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
} from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

@Component({
  selector: 'app-tipos-aptidao-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    ReactiveFormsModule,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    TextareaModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
    RodapeDialogoComponent,
    CampoOrdemComponent,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `


      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Tipos de Aptidão.
        </p-message>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Tipos de Aptidão'"
        [subtitulo]="'Grupos que organizam as aptidões na ficha. Cadastre os tipos antes das aptidões.'"
        [labelNovo]="'Novo Tipo'"
        ajuda="config.tipoAptidao.tela"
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
      />

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="tipoAptidao"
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
      [header]="editMode() ? 'Editar Tipo de Aptidão' : 'Novo Tipo de Aptidão'"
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
              #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Física"
              [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" maxlength="500" [rows]="3" [autoResize]="true"
              placeholder="Descreva o tipo de aptidão e quais aptidões ele engloba..."></textarea>
            @if (erro('descricao', 'a descrição'); as mensagem) {
              <small id="descricao-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />

        </div>
      </form>

      <ng-template #footer>
        <app-rodape-dialogo item="tipo" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class TiposAptidaoConfigComponent extends ConfigSimplesBase<TipoAptidao, TipoAptidaoConfigService> {
  protected service = inject(TipoAptidaoConfigService);
  private configApi = inject(ConfigApiService);

  protected loading = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome',   header: 'Nome' },
    { field: 'resumo', header: 'Aptidões', width: '12rem' },
  ];

  /** Aptidões por tipo; `null` enquanto não carregou, para não mostrar um zero falso */
  private porTipo = signal<Map<number, number> | null>(null);

  protected override dadosDeApoio(jogoId: number) {
    return this.configApi.listAptidoes(jogoId).pipe(
      tap((aptidoes) => {
        const mapa = new Map<number, number>();
        for (const a of aptidoes) mapa.set(a.tipoAptidaoId, (mapa.get(a.tipoAptidaoId) ?? 0) + 1);
        this.porTipo.set(mapa);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.porTipo.set(null);
  }

  private quantidade(tipoId: number): string | null {
    const total = this.porTipo()?.get(tipoId) ?? (this.porTipo() ? 0 : null);
    if (total === null) return null;
    if (total === 0) return 'Nenhuma aptidão';
    return total === 1 ? '1 aptidão' : `${total} aptidões`;
  }

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const linhas = this.items().map((t) => ({ ...t, resumo: this.quantidade(t.id) }));
    if (!q) return linhas;
    return linhas.filter((t) => t.nome?.toLowerCase().includes(q) || (t.descricao ?? '').toLowerCase().includes(q));
  });

  protected getEntityName(): string { return 'Tipo de Aptidão'; }
  protected getEntityNamePlural(): string { return 'Tipos de Aptidão'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:          ['', [Validators.required, Validators.maxLength(50)]],
      descricao:     ['', [Validators.maxLength(500)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override validadoresDoNome(item: TipoAptidao | undefined): ValidatorFn[] {
    return [Validators.maxLength(50), this.nomeUnico(item)];
  }

  protected override mensagemDeExclusao(item: TipoAptidao | undefined): string {
    const total = item ? this.porTipo()?.get(item.id) : 0;
    const uso = total ? ` Ele agrupa ${this.quantidade(item!.id)}.` : '';
    return `Excluir este Tipo de Aptidão?${uso} Só é possível excluir um tipo sem aptidões ligadas a ele.`;
  }


  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarTiposAptidao(jogoId, pedido);
  }
}
