import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { HttpContext } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService } from 'primeng/api';
import { Observable } from 'rxjs';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { HabilidadeConfigService } from '@core/services/business/config/habilidade-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';

/**
 * Catálogo de habilidades do jogo (tela do Mestre).
 *
 * Grava direto pela API, sem o interceptor de erro, para mostrar o conflito
 * de nome dentro do formulário.
 */
@Component({
  selector: 'app-habilidades-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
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
          Selecione um jogo no cabeçalho para gerenciar Habilidades.
        </p-message>
      }

      <app-base-config-table
        [titulo]="'Habilidades'"
        ajuda="config.habilidade.tela"
        [subtitulo]="'Ataques, técnicas e manobras do jogo, para consultar na mesa.'"
        [labelNovo]="'Nova Habilidade'"
        [items]="linhas()"
        [columns]="columns"
        [canReorder]="false"
        [rowsPerPage]="10"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        (onSearch)="searchQuery.set($event)"
      />
    </p-card>

    <p-dialog
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Habilidade' : 'Nova Habilidade'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-4">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="text-red-500">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Golpe Brutal"
              maxlength="100" autocomplete="off" />
            @if (form.get('nome')?.invalid && form.get('nome')?.touched) {
              <small class="text-red-500">Informe o nome.</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="danoEfeito" class="font-semibold">Dano ou efeito</label>
            <input pInputText id="danoEfeito" formControlName="danoEfeito"
              placeholder="Ex: 2D6+FOR de dano físico" maxlength="500" autocomplete="off" />
            <small class="text-color-secondary">Só texto: o sistema não calcula. Vazio, a lista mostra um traço.</small>
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="3" [autoResize]="true"
              maxlength="1000" placeholder="Opcional"></textarea>
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" />
          <!-- Enter salva: os botões ficam no rodapé, fora do formulário -->
          <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
        </div>

        @if (erroConflito()) {
          <p-message severity="error" styleClass="mt-3 w-full">{{ mensagemConflito() }}</p-message>
        }
      </form>
      <ng-template #footer>
        <app-rodape-dialogo [editando]="editMode()" [salvando]="saving()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="closeDrawer()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class HabilidadesConfigComponent extends ConfigSimplesBase<
  HabilidadeConfig,
  HabilidadeConfigService
> {
  protected override service = inject(HabilidadeConfigService);
  private readonly configApi = inject(ConfigApiService);

  protected override readonly feminino = true;
  protected override readonly ordemMinima = 0;
  protected readonly mensagemConflito = signal('');
  protected readonly erroConflito = computed(() => !!this.mensagemConflito());

  readonly columns: ConfigTableColumn[] = [
    { field: 'ordemExibicao', header: 'Ordem', width: '5rem' },
    { field: 'nome', header: 'Nome' },
    { field: 'efeito', header: 'Dano ou efeito' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items();
    return this.items().filter(
      (h) =>
        h.nome?.toLowerCase().includes(q) ||
        (h.danoEfeito ?? '').toLowerCase().includes(q) ||
        (h.descricao ?? '').toLowerCase().includes(q),
    );
  });

  protected linhas = computed(() =>
    this.filteredItems().map((h) => ({ ...h, efeito: this.truncar(h.danoEfeito ?? '', 60) || null })),
  );

  protected getEntityName(): string { return 'Habilidade'; }
  protected getEntityNamePlural(): string { return 'Habilidades'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      danoEfeito: ['', [Validators.maxLength(500)]],
      descricao: ['', [Validators.maxLength(1000)]],
      ordemExibicao: [null, [Validators.min(0)]],
    });
  }

  /** Nome repetido é respondido pelo servidor, dentro do formulário */
  protected override validadoresDoNome(): ValidatorFn[] {
    return [Validators.maxLength(100)];
  }

  override openDialog(item?: HabilidadeConfig): void {
    this.mensagemConflito.set('');
    super.openDialog(item);
    if (item) {
      this.form.patchValue({ danoEfeito: item.danoEfeito ?? '', descricao: item.descricao ?? '' });
    }
  }

  override closeDialog(): void {
    this.mensagemConflito.set('');
    super.closeDialog();
  }

  protected override montarDados(): Record<string, unknown> {
    const dados = super.montarDados();
    const { nome, danoEfeito, descricao } = this.form.value;
    return {
      ...dados,
      nome: nome.trim(),
      // Texto vazio apaga; nulo o servidor ignora
      danoEfeito: danoEfeito?.trim() ?? '',
      descricao: descricao?.trim() ?? '',
    };
  }

  protected override enviar(dados: Record<string, unknown>): Observable<HabilidadeConfig> {
    this.mensagemConflito.set('');
    const jogoId = this.currentGameId()!;
    const dto = dados as unknown as Parameters<ConfigApiService['createHabilidade']>[1];
    const semInterceptor = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
    return this.editMode()
      ? this.configApi.updateHabilidade(jogoId, this.currentEditId()!, dto, semInterceptor)
      : this.configApi.createHabilidade(jogoId, dto, semInterceptor);
  }

  protected override aoFalhar(erro: unknown, noDialogo: boolean): void {
    const { status, error } = (erro ?? {}) as { status?: number; error?: { message?: string } };
    if (status === 409 && noDialogo) {
      this.mensagemConflito.set(error?.message ?? 'Já existe uma habilidade com este nome neste jogo.');
      return;
    }
    this.toastService.error(error?.message ?? 'Erro ao salvar habilidade', 'Erro');
  }

  protected override mensagemDeExclusao(): string {
    return 'Tem certeza que deseja excluir esta Habilidade? Esta ação não pode ser desfeita.';
  }

  protected truncar(texto: string, limite: number): string {
    if (!texto || texto.length <= limite) return texto;
    return texto.substring(0, limite) + '...';
  }
}
