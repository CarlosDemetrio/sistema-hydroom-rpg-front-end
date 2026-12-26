import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { tap } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { AptidaoConfig, TipoAptidao, ReordenarRequest } from '@core/models';
import { AptidaoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
} from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

@Component({
  selector: 'app-aptidoes-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    ReactiveFormsModule,
    RouterLink,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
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
          Selecione um jogo no cabeçalho para gerenciar Aptidões.
        </p-message>
      }

      @if (semTipos()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          <span>
            Toda aptidão pertence a um tipo, e ainda não há nenhum.
            <a routerLink="/mestre/config/tipos-aptidao" class="text-primary font-semibold">Cadastrar tipos de aptidão</a>
          </span>
        </p-message>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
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

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="aptidao"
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
              #primeiroCampo
              pInputText
              id="nome"
              formControlName="nome"
              placeholder="Ex: Furtividade"
              [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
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
              formControlName="tipoAptidaoId" [invalid]="!!form.get('tipoAptidaoId')?.invalid && !!form.get('tipoAptidaoId')?.touched"
              [options]="opcoesDeTipo()"
              optionLabel="nome"
              optionValue="id"
              placeholder="Selecione o tipo..."
              emptyMessage="Nenhum tipo cadastrado"
              appendTo="body"
            />
            @if (tipoExcluido()) {
              <small id="tipoAptidaoId-excluido" class="erro-campo" role="alert">
                O tipo desta aptidão foi excluído. Escolha outro.
              </small>
            }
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
              formControlName="descricao" maxlength="500"
              [rows]="3"
              placeholder="Descreva a aptidão e seu papel no sistema..."
              [autoResize]="true"
            ></textarea>
            @if (erro('descricao', 'a descrição'); as mensagem) {
              <small id="descricao-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />

        </div>
      </form>

      <ng-template #footer>
        <app-rodape-dialogo item="aptidão" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="closeDrawer()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class AptidoesConfigComponent extends ConfigSimplesBase<
  AptidaoConfig,
  AptidaoConfigService
> {
  protected service = inject(AptidaoConfigService);
  private configApi = inject(ConfigApiService);

  protected loading = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;
  tiposAptidao = signal<TipoAptidao[]>([]);
  private tiposCarregados = signal(false);
  /** Tipo com que a aptidão foi aberta */
  private tipoDoItem = signal<number | null>(null);

  /** O tipo excluído continua no select, para se ver o que está gravado */
  protected opcoesDeTipo = computed(() => {
    const tipos = this.tiposAptidao();
    const id = this.tipoDoItem();
    return this.faltaNaLista(id) ? [...tipos, { id: id!, nome: '(excluído)' }] : tipos;
  });

  private faltaNaLista(id: number | null): boolean {
    return id != null && this.tiposCarregados() && !this.tiposAptidao().some((t) => t.id === id);
  }

  protected tipoExcluido(): boolean {
    return this.faltaNaLista(this.form.get('tipoAptidaoId')?.value ?? null);
  }

  override openDialog(item?: AptidaoConfig): void {
    super.openDialog(item);
    this.tipoDoItem.set(item?.tipoAptidaoId ?? null);
  }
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
      nome:          ['', [Validators.required, Validators.maxLength(50)]],
      tipoAptidaoId: [null, [Validators.required]],
      descricao:     ['', [Validators.maxLength(500)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override readonly feminino = true;

  protected override motivoDoBloqueio(): string | null {
    if (this.semTipos()) return 'Cadastre um tipo de aptidão para salvar.';
    return this.tipoExcluido() ? 'Escolha outro tipo de aptidão para salvar.' : null;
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

  protected override validadoresDoNome(item: AptidaoConfig | undefined): ValidatorFn[] {
    return [Validators.maxLength(50), this.nomeUnico(item)];
  }


  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarAptidoes(jogoId, pedido);
  }
}
