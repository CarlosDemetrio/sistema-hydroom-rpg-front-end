import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';

import { BadalarConfig, TIPOS_BADALAR } from '@core/models/badalar-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { BadalarConfigService } from '@core/services/business/config/badalar-config.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { BaseConfigTableComponent, ConfigTableColumn } from '@shared/components/base-config/base-config-table.component';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Textos opcionais do formulário: campo, rótulo, limite do servidor */
const TEXTOS = [
  { campo: 'descricao', rotulo: 'Descrição', max: 1000 },
  { campo: 'bonusUsados', rotulo: 'Bônus usados', max: 200 },
  { campo: 'bonusConcedido', rotulo: 'Bônus concedido', max: 500 },
  { campo: 'efeitoEscala', rotulo: 'Efeito que escala', max: 500 },
  { campo: 'contramedida', rotulo: 'Contramedida', max: 300 },
  { campo: 'treino', rotulo: 'Treino', max: 1000 },
] as const;
const CUSTOS = [
  { campo: 'custoAtivacao', rotulo: 'Essência para ativar' },
  { campo: 'custoTurno', rotulo: 'Essência por turno' },
] as const;

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Cadastro dos Badalares do jogo (Mestre). */
@Component({
  selector: 'app-badalares-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DialogModule, InputNumberModule,
    InputTextModule, MessageModule, SelectModule, TextareaModule, BaseConfigTableComponent, DetalheGavetaComponent,
    CampoOrdemComponent, RodapeDialogoComponent,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `
    @if (!hasGame()) {
      <p-message severity="warn" styleClass="mb-3 w-full">
        Selecione um jogo no cabeçalho para gerenciar Badalares.
      </p-message>
    }

    <div class="flex align-items-start">
    <app-base-config-table
      [comDetalhe]="true"
      [abertoId]="detalheId()"
      (onDetalhe)="abrirDetalhe($event)"
      [titulo]="'Badalares'"
      ajuda="config.badalar.tela"
      [subtitulo]="'Fundamentos para montar habilidades. Não são habilidades prontas.'"
      [labelNovo]="'Novo Badalar'"
      [items]="linhas()"
      [columns]="columns"
      [canReorder]="false"
      [rowsPerPage]="20"
      (onCreate)="openDrawer()"
      (onEdit)="openDrawer($event)"
      (onDelete)="confirmDelete($event.id!)"
      (onSearch)="searchQuery.set($event)"
    >
      <div filtros>
        @if (hasGame() && listaCarregada()) {
          <p-button label="Trazer os Badalares prontos" severity="secondary" [outlined]="true" styleClass="mb-3"
            [style]="{ minHeight: '44px' }" [loading]="trazendo()" (onClick)="trazer()" />
        }
      </div>
    </app-base-config-table>

    <app-detalhe-gaveta
      [editando]="drawerVisible()"
      tipo="badalar"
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
      [header]="editMode() ? 'Editar Badalar' : 'Novo Badalar'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closable]="!saving()"
      [closeOnEscape]="!saving()"
      [style]="{ width: '38rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-3">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" maxlength="100" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="tipo" class="font-semibold">Tipo</label>
            <p-select inputId="tipo" formControlName="tipo" [options]="tipos" optionLabel="rotulo" optionValue="valor"
              appendTo="body" [fluid]="true" />
          </div>

          @if (comEssencia()) {
            <div class="grid">
              @for (c of custos; track c.campo) {
                <div class="col-12 md:col-6 flex flex-column gap-2">
                  <label [for]="c.campo" class="font-semibold">{{ c.rotulo }}</label>
                  <p-inputnumber [inputId]="c.campo" [formControlName]="c.campo" inputmode="numeric" [min]="0" [max]="999"
                    [useGrouping]="false" [fluid]="true" (onInput)="aoDigitar(c.campo, $event.value)" />
                </div>
              }
            </div>
          }

          @for (t of textos; track t.campo) {
            <div class="flex flex-column gap-2">
              <label [for]="t.campo" class="font-semibold">{{ t.rotulo }}</label>
              <textarea pTextarea [id]="t.campo" [formControlName]="t.campo" [rows]="2" [autoResize]="true"
                [attr.maxlength]="t.max" placeholder="Opcional"></textarea>
            </div>
          }

          <app-campo-ordem [controle]="controleDaOrdem" [editando]="editMode()" />
          <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
        </div>
      </form>
      <ng-template #footer>
        <app-rodape-dialogo item="Badalar" [editando]="editMode()" [salvando]="saving()"
          [bloqueio]="motivoDoBloqueio()" (salvar)="save()" (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class BadalaresConfigComponent extends ConfigSimplesBase<BadalarConfig, BadalarConfigService> {
  protected override service = inject(BadalarConfigService);
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly dialogo = viewChild<Dialog>('dialogo');

  protected readonly tipos = TIPOS_BADALAR;
  protected readonly textos = TEXTOS;
  protected readonly custos = CUSTOS;
  protected readonly trazendo = signal(false);
  protected readonly comEssencia = computed(() => this.partes.ligada('ESSENCIA', this.currentGameId()));

  protected readonly columns: ConfigTableColumn[] = [
    { field: 'nome', header: 'Nome' },
    { field: 'tipoTexto', header: 'Tipo' },
    { field: 'bonusConcedido', header: 'Concede' },
  ];

  protected readonly linhas = computed(() => {
    const busca = semAcento(this.searchQuery().trim());
    return this.items()
      .filter((b) => !busca || semAcento(b.nome).includes(busca))
      .map((b) => ({ ...b, tipoTexto: TIPOS_BADALAR.find((t) => t.valor === b.tipo)?.rotulo ?? null }));
  });

  protected getEntityName(): string { return 'Badalar'; }
  protected getEntityNamePlural(): string { return 'Badalares'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      tipo: ['FUNDAMENTAL', [Validators.required]],
      custoAtivacao: [null],
      custoTurno: [null],
      ...Object.fromEntries(TEXTOS.map((t) => [t.campo, ['', [Validators.maxLength(t.max)]]])),
      ordemExibicao: [null],
    });
  }

  protected override validadoresDoNome(): ValidatorFn[] {
    return [Validators.maxLength(100)];
  }

  override openDialog(item?: BadalarConfig): void {
    super.openDialog(item);
    if (item) this.form.patchValue(Object.fromEntries(TEXTOS.map((t) => [t.campo, item[t.campo] ?? ''])));
  }

  protected override montarDados(): Record<string, unknown> {
    const dados = super.montarDados();
    const valor = this.form.value;
    return {
      ...dados,
      nome: valor.nome.trim(),
      // Na edição o nulo seria ignorado pelo servidor: texto vazio e 0 limpam
      ...Object.fromEntries(TEXTOS.map((t) => [t.campo, valor[t.campo]?.trim() ?? ''])),
      ...Object.fromEntries(CUSTOS.map((c) => [c.campo, valor[c.campo] ?? (this.editMode() ? 0 : null)])),
    };
  }

  /** O p-inputnumber só entrega o valor ao sair do campo; Enter salva antes disso */
  protected aoDigitar(campo: string, valor: string | number | null | undefined): void {
    const numero = valor === null || valor === undefined || valor === '' ? null : Math.min(999, Number(valor));
    this.form.get(campo)!.setValue(numero, { emitModelToViewChange: false });
    this.form.markAsDirty();
  }

  protected trazer(): void {
    const jogoId = this.currentGameId();
    if (!jogoId || this.trazendo()) return;
    this.trazendo.set(true);
    this.configApi.criarBadalaresPadrao(jogoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (criados) => {
        this.trazendo.set(false);
        if (criados.length) this.toastService.success(`${criados.length} Badalares trazidos`, 'Sucesso');
        else this.toastService.info('Os prontos já estão todos neste jogo.', 'Nada a trazer');
        this.loadData();
      },
      // O toast do erro vem do interceptor
      error: () => this.trazendo.set(false),
    });
  }

  /** Fechar por Cancelar, X, Esc ou voltar: pergunta antes de perder o que foi preenchido */
  protected cancelar(): void {
    if (this.saving()) return;
    if (!this.form.dirty) return this.closeDrawer();
    this.confirmationService.confirm({
      header: 'Descartar as alterações?',
      message: 'O que você preencheu ainda não foi salvo.',
      acceptButtonProps: { label: 'Descartar' },
      rejectButtonProps: { label: 'Continuar editando', severity: 'secondary', outlined: true },
      accept: () => this.closeDrawer(),
    });
  }

  override onDrawerVisibleChange(visivel: boolean): void {
    if (visivel || !this.drawerVisible()) return;
    this.cancelar();
    // o p-dialog já se escondeu sozinho: mostra de novo enquanto pergunta
    const dialogo = this.dialogo();
    if (this.drawerVisible() && dialogo) dialogo.visible = true;
  }
}
