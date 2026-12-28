import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { HttpContext } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';

import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigLoadState } from '@shared/components/base-config/config-load-state.service';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { FormulaEditorComponent } from '@shared/components/formula-editor/formula-editor.component';
import { compilarFormula } from '@shared/components/formula-editor/formula-parser';
import { AtributoConfig, BonusConfig, ReordenarRequest } from '@core/models';
import { BonusConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import {
  uppercaseValidator,
} from '@shared/validators/config-validators';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
  emMaiusculas,
} from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { EdicaoAtrasada } from '@core/services/business/config/edicao-atrasada';

/**
 * BUG-008 FIX: o save() usa SKIP_ERROR_INTERCEPTOR + error handler manual.
 *
 * Contexto: sem esse fix, se o usuário clica "Salvar" e navega imediatamente para
 * outra rota antes da resposta HTTP chegar, o ErrorInterceptor exibe o toast de erro
 * na tela destino (ex: /racas), criando a ilusão de que o PUT de bônus foi disparado
 * pela navegação para raças.
 *
 * Com SKIP_ERROR_INTERCEPTOR, o toast de erro só é exibido pelo handler do subscribe().
 * Com takeUntilDestroyed, se o componente for destruído antes da resposta, o handler
 * error nunca é chamado — o erro é silenciado corretamente.
 */
@Component({
  selector: 'app-bonus-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AjudaComponent,
    ReactiveFormsModule,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    TextareaModule,
    TooltipModule,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
    RodapeDialogoComponent,
    CampoOrdemComponent,
    FormulaEditorComponent,
    MessageModule,
    RouterLink,
    TagModule,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `


      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Bônus.
        </p-message>
      }

      @if (atributosCarregados() && atributos().length === 0) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          <span>
            A fórmula do bônus usa os atributos do jogo, e ainda não há nenhum.
            <a routerLink="/mestre/config/atributos" class="text-primary font-semibold">Cadastrar atributos</a>
          </span>
        </p-message>
      }

      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Bônus'"
        [subtitulo]="'Valores que o sistema calcula sozinho a partir dos atributos.'"
        [labelNovo]="'Novo Bônus'"
        ajuda="config.bonus.tela"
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
      >
        <ng-template #customCell let-item let-col="col">
          @if (col.field === 'formulaBase') {
            <span class="mr-2">{{ item.formulaBase?.trim() || '—' }}</span>
            @if (problemaDaFormula(item); as problema) {
              <p-tag severity="warn" [value]="problema" />
            }
          }
        </ng-template>
      </app-base-config-table>

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="bonus"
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
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Bônus' : 'Novo Bônus'"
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
              placeholder="Ex: Bônus Base de Ataque"
              [invalid]="form.get('nome')?.invalid && form.get('nome')?.touched"
            />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Sigla -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="sigla" class="font-semibold">
                Sigla <span class="obrigatorio">*</span>
              </label>
              <app-ajuda chave="config.sigla" />
            </div>
            <input
              pInputText
              id="sigla"
              formControlName="sigla"
              placeholder="Ex: BBA"
              class="campo-sigla"
              autocapitalize="characters"
              (input)="maiusculas($event, 'sigla')"
              [invalid]="form.get('sigla')?.invalid && form.get('sigla')?.touched"
            />
            <small class="text-color-secondary">2 a 5 letras, única no jogo.</small>
            @if (erro('sigla', 'a sigla'); as mensagem) {
              <small id="sigla-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <!-- Fórmula Base -->
          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <span class="font-semibold">Fórmula base</span>
              <app-ajuda chave="config.bonus.formulaBase" />
            </div>
            @if (atributosCarregados()) {
              <app-formula-editor
                [formula]="form.get('formulaBase')!.value ?? ''"
                (formulaChange)="form.get('formulaBase')!.setValue($event)"
                [variaveisFixas]="variaveisDoPersonagem"
                [variaveisDinamicas]="variaveis()"
                placeholder="Escolha um atributo abaixo"
                label="Fórmula"
                fraseResultado="o bônus é"
                textoVazio="Sem fórmula, este bônus vale 0."
              />
            } @else {
              <!-- Sem as siglas do jogo o editor acusaria todas -->
              <input pInputText id="formulaBase" formControlName="formulaBase" maxlength="200" autocomplete="off"
                autocapitalize="off" spellcheck="false" />
              @if (atributosFalharam()) {
                <small class="erro-campo" role="alert">Não deu para carregar os atributos.</small>
                <p-button label="Tentar de novo" icon="pi pi-refresh" severity="secondary" type="button"
                  styleClass="w-full sm:w-auto" (onClick)="recarregarAtributos()" />
              } @else {
                <small class="text-color-secondary">Carregando os atributos do jogo…</small>
              }
            }
            @if (formulaLonga(); as mensagem) {
              <small id="formulaBase-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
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
              placeholder="Descreva o bônus e como ele é aplicado..."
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
        <app-rodape-dialogo item="bônus" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class BonusConfigComponent extends ConfigSimplesBase<
  BonusConfig,
  BonusConfigService
> {
  protected service = inject(BonusConfigService);
  private configApi = inject(ConfigApiService);

  protected loading = signal(false);
  protected readonly estiloDialogo = DIALOGO_SIMPLES;

  protected atributos = signal<AtributoConfig[]>([]);
  protected atributosCarregados = signal(false);
  protected atributosFalharam = signal(false);
  private readonly estadoDaCarga = inject(ConfigLoadState);

  protected recarregarAtributos(): void {
    this.estadoDaCarga.tentarNovamente();
  }

  /** O que a fórmula usa além dos atributos */
  protected readonly variaveisDoPersonagem = ['nivel'];

  protected variaveis = computed(() =>
    this.atributos().map((a) => ({ sigla: a.abreviacao, label: a.nome })),
  );

  protected override dadosDeApoio(jogoId: number) {
    this.atributosFalharam.set(false);
    return this.configApi.listAtributos(jogoId).pipe(
      tap({
        next: (atributos) => {
          this.atributos.set(atributos);
          this.atributosCarregados.set(true);
        },
        error: () => this.atributosFalharam.set(true),
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.atributos.set([]);
    this.atributosCarregados.set(false);
    this.atributosFalharam.set(false);
  }

  /** Sem as siglas do jogo não há como conferir: o back confere ao salvar. */
  private erroDe(formula: string | null | undefined): string | null {
    if (!formula?.trim() || !this.atributosCarregados()) return null;
    const siglas = [...this.variaveisDoPersonagem, ...this.variaveis().map((v) => v.sigla)];
    return compilarFormula(formula, siglas).erro ?? null;
  }

  protected override motivoDoBloqueio(): string | null {
    const longa = this.formulaLonga();
    if (longa) return longa;
    return this.erroFormula() ? 'Corrija a fórmula para salvar.' : null;
  }

  /** BUG-008: o erro é tratado aqui, não pelo interceptor global */
  protected override enviar(dados: Record<string, unknown>): Observable<BonusConfig> {
    const ctx = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
    const bonus = dados as unknown as Parameters<ConfigApiService['createBonus']>[0];
    if (!this.editMode()) return this.configApi.createBonus({ ...bonus, jogoId: this.currentGameId()! }, ctx);
    const id = this.currentEditId()!;
    return this.service.conferindo(id, dados, () => this.configApi.updateBonus(id, bonus, ctx));
  }

  protected override aoFalhar(erro: unknown): void {
    if (erro instanceof EdicaoAtrasada) return;
    const { status, error } = (erro ?? {}) as {
      status?: number;
      error?: { message?: string; error?: string };
    };
    const msg = error?.message ?? error?.error
      ?? `Erro ${status ?? ''}: não foi possível salvar o bônus`;
    this.toastService.error(msg, 'Erro ao salvar');
  }

  protected formulaLonga(): string | null {
    return this.form.get('formulaBase')?.errors?.['maxlength']
      ? 'A fórmula passa de 200 caracteres.'
      : null;
  }

  protected erroFormula(): string | null {
    return this.erroDe(this.form.get('formulaBase')?.value);
  }

  protected problemaDaFormula(bonus: BonusConfig): string | null {
    if (!bonus.formulaBase?.trim()) return 'Sem fórmula';
    return this.erroDe(bonus.formulaBase) ? 'Revisar fórmula' : null;
  }

  protected maiusculas(evento: Event, campo: string): void {
    emMaiusculas(evento, this.form.get(campo)!);
  }

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome',          header: 'Nome' },
    { field: 'sigla',         header: 'Sigla', width: '6rem' },
    { field: 'formulaBase',   header: 'Fórmula' },
  ];

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return this.items();
    return this.items().filter(
      (b) =>
        b.nome?.toLowerCase().includes(q) ||
        (b.sigla ?? '').toLowerCase().includes(q) ||
        (b.descricao ?? '').toLowerCase().includes(q),
    );
  });

  protected getEntityName(): string { return 'Bônus'; }
  protected getEntityNamePlural(): string { return 'Bônus'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome:          ['', [Validators.required, Validators.maxLength(50)]],
      sigla:         ['', [Validators.required, Validators.minLength(2), Validators.maxLength(5), uppercaseValidator()]],
      formulaBase:   ['', [Validators.maxLength(200)]],
      descricao:     ['', [Validators.maxLength(500)]],
      ordemExibicao: [null, [Validators.min(1)]],
    });
  }

  protected override validadoresDoNome(item: BonusConfig | undefined): ValidatorFn[] {
    return [Validators.maxLength(50), this.nomeUnico(item)];
  }


  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarBonus(jogoId, pedido);
  }
}
