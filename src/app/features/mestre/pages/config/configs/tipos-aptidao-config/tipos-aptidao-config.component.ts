import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';

import { CampoOrdemComponent } from '@shared/components/config-dialogo/dialogo.components';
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
  erroDoCampo,
} from '@shared/components/config-dialogo/formulario-config';

@Component({
  selector: 'app-tipos-aptidao-config',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    CardModule,
    CheckboxModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    TextareaModule,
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
            <p class="text-sm text-color-secondary m-0">Selecione um jogo para gerenciar Tipos de Aptidão.</p>
          </div>
        </div>
      }

      <app-base-config-table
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

    </p-card>

    <p-dialog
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
              [class.ng-invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="3" [autoResize]="true"
              placeholder="Descreva o tipo de aptidão e quais aptidões ele engloba..."></textarea>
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
      nome:          ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      descricao:     ['', [Validators.maxLength(500)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override validadoresDoNome(item: TipoAptidao | undefined): ValidatorFn[] {
    return [Validators.minLength(2), Validators.maxLength(50), this.nomeUnico(item)];
  }

  protected erro(campo: string, nome: string): string | null {
    return erroDoCampo(this.form.get(campo), nome);
  }

  private avisoDeExclusao(id: number): string {
    const total = this.porTipo()?.get(id);
    const uso = total ? ` Ele agrupa ${this.quantidade(id)}.` : '';
    return `Excluir este Tipo de Aptidão?${uso} Só é possível excluir um tipo sem aptidões ligadas a ele.`;
  }

  override confirmDelete(id: number): void {
    this.confirmationService.confirm({
      message: this.avisoDeExclusao(id),
      header: 'Confirmar Exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, excluir',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.delete(id),
    });
  }

  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarTiposAptidao(jogoId, pedido);
  }
}
