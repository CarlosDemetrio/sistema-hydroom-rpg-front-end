import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Observable, catchError, debounceTime, filter, forkJoin, of, tap } from 'rxjs';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { FOCOS } from '@shared/components/detalhe/detalhe-npc-dificuldade';

import { AtributoConfig } from '@core/models';
import {
  CreateNpcDificuldadeDto,
  NpcDificuldadeConfig,
  textoDoPercentual,
} from '@core/models/npc-dificuldade-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { TabelaNpc } from '@core/services/api/npc-tabela-api.service';
import { NpcDificuldadeConfigService } from '@core/services/business/config';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { LOGIN_NO_401, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AvisoMudouForaComponent } from '@shared/components/aviso-mudou-fora/aviso-mudou-fora.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { DIALOGO_SIMPLES, ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { TabelaNpcComponent } from './tabela-npc.component';

const PERCENTUAL_INICIAL = 100;

/** O que muda na tela quando outra pessoa mexe: itens e atributos, sem depender da ordem */
function assinatura(itens: NpcDificuldadeConfig[], atributos: AtributoConfig[]): string {
  return [
    ...itens.map((i) => `d${i.id}:${i.dataUltimaAtualizacao}`),
    ...atributos.map((a) => `a${a.id}:${a.nome}:${a.abreviacao}`),
  ].sort().join('|');
}

/** Modelos de atributos que preenchem um NPC novo */
@Component({
  selector: 'app-npc-dificuldades-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AjudaComponent,
    AvisoMudouForaComponent,
    ReactiveFormsModule,
    RouterLink,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    TextareaModule,
    ToggleSwitchModule,
    TabelaNpcComponent,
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
        Selecione um jogo no cabeçalho para gerenciar Dificuldades de NPC.
      </p-message>
    }

    @if (atributosCarregados() && atributos().length === 0) {
      <p-message severity="warn" icon="pi pi-exclamation-triangle" styleClass="mb-3 w-full">
        <span>
          Os atributos vêm antes: a dificuldade é um valor para cada um deles.
          <a routerLink="/mestre/config/atributos" class="font-semibold">Cadastrar atributos</a>
        </span>
      </p-message>
    }

    <div class="flex align-items-start">
    <app-base-config-table
      [comDetalhe]="true"
      [abertoId]="detalheId()"
      (onDetalhe)="abrirDetalhe($event)"
      titulo="Dificuldades de NPC"
      ajuda="config.npcDificuldade.tela"
      subtitulo="Dificuldades preenchem os atributos de um NPC novo com um clique."
      labelNovo="Nova dificuldade"
      [items]="linhas()"
      [columns]="columns"
      [canReorder]="false"
      [rowsPerPage]="10"
      (onCreate)="openDrawer()"
      (onEdit)="openDrawer($event)"
      (onDelete)="confirmDelete($event.id!)"
      (onSearch)="searchQuery.set($event)"
    />

    <app-detalhe-gaveta
      [editando]="drawerVisible()"
      tipo="npcDificuldade"
      [jogoId]="currentGameId()"
      [linhas]="detalheAberto()?.linhas ?? []"
      [itens]="items()"
      [daTela]="{ atributos: atributosEmOrdem(), tabelaNpc: tabelaNpc() }"
      [indice]="detalheAberto()?.indice ?? null"
      [podeEditar]="true"
      (indiceMudou)="irNoDetalhe($event)"
      (editar)="openDrawer($event)"
      (fechou)="fecharDetalhe()"
    />
    </div>

    <!-- Recriada a cada jogo -->
    @for (jogo of jogoDaTabela(); track jogo) {
      <app-tabela-npc class="block mt-4" (mudou)="tabelaNpc.set($event)" />
    }

    <p-dialog
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar dificuldade' : 'Nova dificuldade'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <app-aviso-mudou-fora [visivel]="mudouFora()" (atualizar)="atualizarDeFora()" />

      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-3">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Elite"
              maxlength="100" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small class="erro-campo" role="alert">{{ mensagem }}</small>
            }
            @if (erroSalvar(); as mensagem) {
              <small class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <div class="flex align-items-center gap-1">
              <label for="foco" class="font-semibold">Foco</label>
              <app-ajuda chave="config.npcDificuldade.foco" />
            </div>
            <p-select inputId="foco" formControlName="foco" [options]="focos" optionLabel="rotulo"
              optionValue="valor" appendTo="body" [fluid]="true" />
          </div>

          <div class="flex align-items-center gap-2">
            <p-toggleswitch inputId="segue-tabela" formControlName="segueTabela" />
            <label for="segue-tabela" class="flex align-items-center" style="min-height: 44px">
              Segue a tabela por nível
            </label>
          </div>
          @if (form.value.segueTabela) {
            <div class="flex flex-column gap-2">
              <label for="percentual" class="font-semibold">Porcentagem da tabela</label>
              <p-inputnumber inputId="percentual" formControlName="percentual" inputmode="numeric" [min]="10"
                [max]="1000" suffix="%" [useGrouping]="false" [fluid]="true" (onInput)="aoDigitarPercentual($event.value)" />
            </div>
          }

          <fieldset class="border-none p-0 m-0" formGroupName="valores">
            <legend class="font-semibold p-0 mb-2">Atributos</legend>
            <p class="m-0 mb-2 text-sm text-color-secondary">
              {{ form.value.segueTabela
                ? 'Os números dizem como os pontos se dividem e são o mínimo do NPC.'
                : 'O NPC recebe estes valores em qualquer nível.' }}
            </p>
            <div class="grid">
              @for (atributo of atributosDoFormulario(); track atributo.id) {
                <div class="col-6 md:col-4 flex flex-column justify-content-end gap-2">
                  <label [for]="'valor-' + atributo.id" style="overflow-wrap: anywhere">
                    {{ atributo.nome }} ({{ atributo.abreviacao }})
                  </label>
                  <p-inputnumber [inputId]="'valor-' + atributo.id" [formControlName]="'' + atributo.id"
                    inputmode="numeric" [min]="0" [useGrouping]="false" [fluid]="true"
                    (onInput)="aoDigitar(atributo.id, $event.value)" />
                </div>
              }
              @for (antigo of excluidos(); track antigo.atributoId) {
                <div class="col-6 md:col-4 flex flex-column justify-content-end gap-2">
                  <label [for]="'valor-' + antigo.atributoId" style="overflow-wrap: anywhere">
                    {{ antigo.atributoNome }} (excluído)
                  </label>
                  <input pInputText [id]="'valor-' + antigo.atributoId" [value]="antigo.valorBase" readonly
                    class="w-full" />
                  <small class="text-color-secondary">será retirado ao salvar</small>
                </div>
              }
            </div>
          </fieldset>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="2" [autoResize]="true"
              maxlength="500" placeholder="Opcional"></textarea>
          </div>

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />
        </div>
      </form>

      <ng-template #footer>
        <app-rodape-dialogo item="dificuldade" [editando]="editMode()" [salvando]="saving()"
          [bloqueio]="motivoDoBloqueio()" (salvar)="save()" (criarOutro)="salvarECriarOutro()"
          (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class NpcDificuldadesConfigComponent extends ConfigSimplesBase<
  NpcDificuldadeConfig,
  NpcDificuldadeConfigService
> {
  protected service = inject(NpcDificuldadeConfigService);
  private readonly configApi = inject(ConfigApiService);

  protected override readonly feminino = true;
  protected override readonly ordemObrigatoria = true;
  protected readonly estiloDialogo = DIALOGO_SIMPLES;
  protected readonly focos = FOCOS;

  protected readonly atributos = signal<AtributoConfig[]>([]);
  protected readonly atributosCarregados = signal(false);
  /** Os atributos que o diálogo aberto tem como campo */
  protected readonly atributosDoFormulario = signal<AtributoConfig[]>([]);
  private readonly emEdicao = signal<NpcDificuldadeConfig | null>(null);
  protected readonly erroSalvar = signal<string | null>(null);
  protected readonly mudouFora = signal(false);
  private deFora: { itens: NpcDificuldadeConfig[]; atributos: AtributoConfig[] } | null = null;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome', header: 'Nome' },
    { field: 'focoNome', header: 'Foco' },
    { field: 'tabela', header: 'Pontos' },
    { field: 'atributos', header: 'Atributos' },
  ];

  protected readonly linhas = computed(() => {
    const busca = this.searchQuery().toLowerCase().trim();
    const posicao = new Map(this.atributos().map((a, i) => [a.id, i]));
    return this.items()
      .filter((d) => !busca || d.nome.toLowerCase().includes(busca))
      .map((d) => ({
        ...d,
        focoNome: FOCOS.find((f) => f.valor === d.foco)?.rotulo,
        tabela: textoDoPercentual(d),
        atributos: [...d.valoresAtributo]
          .sort((a, b) => (posicao.get(a.atributoId) ?? 999) - (posicao.get(b.atributoId) ?? 999))
          .map((v) => `${v.atributoAbreviacao} ${v.valorBase}`)
          .join(', '),
      }));
  });

  /** Para o detalhe: os atributos na ordem do jogo */
  protected readonly atributosEmOrdem = computed(() =>
    [...this.atributos()].sort((a, b) => a.ordemExibicao - b.ordemExibicao),
  );

  protected readonly tabelaNpc = signal<TabelaNpc | null>(null);
  protected readonly jogoDaTabela = computed(() => {
    const jogo = this.currentGameId();
    return jogo ? [jogo] : [];
  });

  protected readonly excluidos = computed(() => {
    if (!this.atributosCarregados()) return [];
    const existentes = new Set(this.atributosDoFormulario().map((a) => a.id));
    return this.emEdicao()?.valoresAtributo.filter((v) => !existentes.has(v.atributoId)) ?? [];
  });

  constructor() {
    super();
    inject(TempoRealService)
      .versoesDasRegras()
      .pipe(
        filter((e) => e === 'tudo' || e.jogoId === this.currentGameId()),
        debounceTime(300),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.relerDeFora());
  }

  protected override dadosDeApoio(jogoId: number) {
    return this.configApi.listAtributos(jogoId).pipe(
      tap((atributos) => {
        this.atributos.set(atributos);
        this.atributosCarregados.set(true);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.tabelaNpc.set(null);
    this.atributos.set([]);
    this.atributosCarregados.set(false);
    this.deFora = null;
    this.mudouFora.set(false);
  }

  /**
   * Alguém gravou uma regra do jogo. Com o formulário aberto, nada muda debaixo do dedo:
   * aparece o aviso. A própria gravação chega igual ao que já está na tela e não avisa.
   */
  private relerDeFora(): void {
    const jogoId = this.currentGameId();
    if (!jogoId || this.saving()) return;
    if (!this.drawerVisible()) {
      this.loadData();
      this.dadosDeApoio(jogoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => null });
      return;
    }
    forkJoin({ itens: this.service.loadItems(), atributos: this.configApi.listAtributos(jogoId) })
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((novo) => {
        if (!novo || jogoId !== this.currentGameId()) return;
        if (assinatura(novo.itens, novo.atributos) === assinatura(this.items(), this.atributos())) return;
        this.deFora = novo;
        this.mudouFora.set(true);
      });
  }

  private aplicarDeFora(): void {
    const novo = this.deFora;
    this.deFora = null;
    this.mudouFora.set(false);
    if (!novo) return;
    this.items.set(novo.itens);
    this.atributos.set(novo.atributos);
  }

  /** Editando, o formulário volta com o que está gravado; num registro novo, o digitado fica */
  protected atualizarDeFora(): void {
    const id = this.currentEditId();
    const digitado = this.form.getRawValue();
    this.aplicarDeFora();
    if (id === null) {
      this.montarValores(null);
      this.form.patchValue(digitado);
      return;
    }
    const atual = this.items().find((i) => i.id === id);
    if (atual) this.openDrawer(atual);
    else this.closeDrawer();
  }

  override openDrawer(item?: NpcDificuldadeConfig): void {
    if (!this.atributosCarregados()) {
      this.toastService.warning('Os atributos do jogo ainda não carregaram.', 'Aguarde');
      return;
    }
    // Sem atributos o aviso com o link já está na tela
    if (this.atributos().length === 0) return;
    super.openDrawer(item);
  }

  protected override readonly recarregaComMudancaDeFora = false;

  override openDialog(item?: NpcDificuldadeConfig): void {
    this.aplicarDeFora();
    super.openDialog(item);
    this.erroSalvar.set(null);
    this.emEdicao.set(item ?? null);
    this.montarValores(item ?? null);
    this.form.patchValue({
      segueTabela: !!item?.percentual,
      percentual: item?.percentual || PERCENTUAL_INICIAL,
    });
  }

  /** Fechado o diálogo, o que chegou de fora já pode entrar na lista */
  override closeDialog(): void {
    super.closeDialog();
    this.aplicarDeFora();
  }

  private montarValores(item: NpcDificuldadeConfig | null): void {
    const atributos = [...this.atributos()].sort((a, b) => a.ordemExibicao - b.ordemExibicao);
    const valores = new FormGroup<Record<string, FormControl<number | null>>>({});
    for (const atributo of atributos) {
      const gravado = item?.valoresAtributo.find((v) => v.atributoId === atributo.id)?.valorBase;
      valores.addControl(String(atributo.id), new FormControl(gravado ?? 0));
    }
    this.form.setControl('valores', valores);
    this.atributosDoFormulario.set(atributos);
  }

  /** O p-inputnumber só entrega o valor ao sair do campo; Enter salva antes disso */
  protected aoDigitar(atributoId: number, valor: string | number | null | undefined): void {
    this.form
      .get(['valores', String(atributoId)])
      ?.setValue(typeof valor === 'number' ? valor : null, { emitModelToViewChange: false });
    this.form.markAsDirty();
  }

  protected aoDigitarPercentual(valor: string | number | null | undefined): void {
    this.form.get('percentual')?.setValue(typeof valor === 'number' ? valor : null, { emitModelToViewChange: false });
    this.form.markAsDirty();
  }

  protected getEntityName(): string { return 'Dificuldade'; }
  protected getEntityNamePlural(): string { return 'Dificuldades de NPC'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      foco: ['FISICO', [Validators.required]],
      descricao: ['', [Validators.maxLength(500)]],
      ordemExibicao: [null],
      segueTabela: [false],
      percentual: [PERCENTUAL_INICIAL],
      valores: this.fb.group({}),
    });
  }

  protected override validadoresDoNome(): ValidatorFn[] {
    return [Validators.maxLength(100)];
  }

  protected override montarDados(): Record<string, unknown> {
    const { nome, foco, descricao, valores, segueTabela, percentual } = this.form.value;
    return {
      nome: nome.trim(),
      descricao: descricao?.trim() ?? '',
      foco,
      ordemExibicao: super.montarDados()['ordemExibicao'],
      // Enter salva antes de o campo se corrigir
      percentual: segueTabela ? Math.min(Math.max(percentual ?? PERCENTUAL_INICIAL, 10), 1000) : 0,
      valoresAtributo: this.atributosDoFormulario().map((a) => ({
        atributoId: a.id,
        valorBase: valores[a.id] ?? 0,
      })),
    };
  }

  /** O erro aparece no diálogo, embaixo do nome, e não em toast */
  protected override enviar(dados: Record<string, unknown>): Observable<NpcDificuldadeConfig> {
    this.erroSalvar.set(null);
    const contexto = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true);
    const dto = dados as unknown as CreateNpcDificuldadeDto;
    return this.editMode()
      ? this.configApi.updateNpcDificuldade(this.currentEditId()!, dto, contexto)
      : this.configApi.createNpcDificuldade({ ...dto, jogoId: this.currentGameId()! }, contexto);
  }

  protected override aoFalhar(erro: unknown, noDialogo: boolean): void {
    const mensagem = (erro as HttpErrorResponse)?.error?.message
      ?? 'Não foi possível salvar a dificuldade. Tente de novo.';
    if (noDialogo) this.erroSalvar.set(mensagem);
    else this.toastService.error(mensagem, 'Erro ao salvar');
  }

  protected override mensagemDeExclusao(item: NpcDificuldadeConfig | undefined): string {
    return `Tem certeza que deseja excluir a dificuldade ${item?.nome ?? ''}? Os NPCs já criados não mudam.`;
  }
}
