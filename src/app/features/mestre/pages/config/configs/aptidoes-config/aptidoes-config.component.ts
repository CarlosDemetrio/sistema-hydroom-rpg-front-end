import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { FieldsetModule } from 'primeng/fieldset';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { BaseConfigComponent } from '@shared/components/base-config/base-config.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { AptidaoConfig, TipoAptidao } from '@core/models';
import { AptidaoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { uniqueNameValidator } from '@shared/validators/config-validators';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  erroDoCampo,
  focar,
} from '@shared/components/config-dialogo/formulario-config';

@Component({
  selector: 'app-aptidoes-config',
  standalone: true,
  imports: [
    AjudaComponent,
    FieldsetModule,
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    CardModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    TextareaModule,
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
              Selecione um jogo no cabeçalho para gerenciar Aptidões.
            </p>
          </div>
        </div>
      }

      @if (semTipos()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          <span>
            Toda aptidão pertence a um tipo, e ainda não há nenhum.
            <a routerLink="/mestre/config/tipos-aptidao" class="text-primary font-semibold">Cadastrar tipos de aptidão</a>
          </span>
        </p-message>
      }

      <app-base-config-table
        [titulo]="'Aptidões'"
        [subtitulo]="'Perícias usadas em testes, como escalar ou mentir.'"
        [labelNovo]="'Nova Aptidão'"
        ajuda="config.aptidao.tela"
        [items]="filteredItems()"
        [loading]="loading()"
        [columns]="columns"
        [canReorder]="true"
        [rowsPerPage]="15"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onReorder)="handleReorder($event)"
        (onSearch)="searchQuery.set($event)"
      />

    </p-card>

    <!-- DIALOG -->
    <p-dialog
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Aptidão' : 'Nova Aptidão'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-4">

          <!-- Nome -->
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">
              Nome <span class="obrigatorio">*</span>
            </label>
            <input
              pInputText
              id="nome"
              formControlName="nome"
              placeholder="Ex: Furtividade"
              [class.ng-invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Tipo de Aptidão -->
          <div class="flex flex-column gap-2">
            <label for="tipoAptidaoId" class="font-semibold">
              Tipo de aptidão <span class="obrigatorio">*</span>
            </label>
            <p-select
              inputId="tipoAptidaoId"
              formControlName="tipoAptidaoId"
              [options]="tiposAptidao()"
              optionLabel="nome"
              optionValue="id"
              placeholder="Selecione o tipo..."
              emptyMessage="Nenhum tipo cadastrado"
              appendTo="body"
            />
            @if (erro('tipoAptidaoId', 'o tipo'); as mensagem) {
              <small id="tipoAptidaoId-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
            @if (semTipos()) {
              <a routerLink="/mestre/config/tipos-aptidao" class="text-primary font-semibold">Cadastrar tipos de aptidão</a>
            }
          </div>

          <!-- Descrição -->
          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea
              pTextarea
              id="descricao"
              formControlName="descricao"
              [rows]="3"
              placeholder="Descreva a aptidão e seu papel no sistema..."
              [autoResize]="true"
            ></textarea>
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
          @if (semTipos()) {
            <small class="erro-campo">Cadastre um tipo de aptidão para salvar.</small>
          }
          <div class="flex flex-column-reverse sm:flex-row justify-content-end gap-2">
          <p-button label="Cancelar" severity="secondary" [outlined]="true" type="button" (onClick)="closeDrawer()" />
          @if (!editMode()) {
            <p-button
              label="Salvar e criar outro"
              severity="secondary"
              type="button"
              [loading]="salvando()"
            [disabled]="semTipos()"
              (onClick)="save(true)"
            />
          }
          <p-button
            label="Salvar"
            icon="pi pi-check"
            type="button"
            [loading]="salvando()"
            [disabled]="semTipos()"
            (onClick)="save()"
          />
          </div>
        </div>
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class AptidoesConfigComponent extends BaseConfigComponent<
  AptidaoConfig,
  AptidaoConfigService
> {
  protected service = inject(AptidaoConfigService);
  private confirmationService = inject(ConfirmationService);
  private configApi = inject(ConfigApiService);

  protected drawerVisible = signal(false);
  protected loading = signal(false);
  protected searchQuery = signal('');
  protected salvando = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;
  tiposAptidao = signal<TipoAptidao[]>([]);
  private tiposCarregados = signal(false);
  protected semTipos = computed(() => this.tiposCarregados() && this.tiposAptidao().length === 0);

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome',             header: 'Nome' },
    { field: 'tipoAptidaoNome',  header: 'Tipo', width: '12rem' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    // Sem nome de tipo, o tipo foi excluído depois de a aptidão ser criada
    const linhas = this.items().map((a) => ({
      ...a,
      tipoAptidaoNome: a.tipoAptidaoNome ?? '(excluído)',
    }));
    if (!q) return linhas;
    return linhas.filter(
      (a) => a.nome?.toLowerCase().includes(q) || (a.descricao ?? '').toLowerCase().includes(q),
    );
  });

  protected getEntityName(): string { return 'Aptidão'; }
  protected getEntityNamePlural(): string { return 'Aptidões'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:          ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50)]],
      tipoAptidaoId: [null, [Validators.required]],
      descricao:     ['', [Validators.maxLength(500)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override dadosDeApoio(jogoId: number) {
    return this.configApi.listTiposAptidao(jogoId).pipe(
      tap((tipos) => {
        this.tiposAptidao.set(tipos);
        this.tiposCarregados.set(true);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.tiposAptidao.set([]);
    this.tiposCarregados.set(false);
  }

  openDrawer(item?: AptidaoConfig): void {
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

  override openDialog(item?: AptidaoConfig): void {
    super.openDialog(item);
    const nomeControl = this.form.get('nome');
    if (nomeControl) {
      const currentId = item?.id ?? null;
      nomeControl.setValidators([
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(50),
        uniqueNameValidator(this.items(), currentId),
      ]);
      nomeControl.updateValueAndValidity();
    }
  }

  override save(criarOutro = false): void {
    if (this.semTipos()) return;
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
        this.toastService.success(`Aptidão ${this.editMode() ? 'atualizada' : 'criada'} com sucesso`, 'Sucesso');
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
      message: 'Tem certeza que deseja excluir esta Aptidão? Esta ação não pode ser desfeita.',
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
    this.configApi.reordenarAptidoes(jogoId, { itens: payload.map((p) => ({ id: p.itemId, ordemExibicao: p.novaOrdem })) })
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
