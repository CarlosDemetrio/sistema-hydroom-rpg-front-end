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
import { TextareaModule } from 'primeng/textarea';
import { Observable, catchError, debounceTime, filter, forkJoin, of, tap } from 'rxjs';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';

import { AtributoConfig } from '@core/models';
import {
  CompanheiroModeloConfig,
  CreateCompanheiroModeloDto,
} from '@core/models/companheiro-modelo-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CompanheiroModeloConfigService } from '@core/services/business/config';
import { EdicaoAtrasada } from '@core/services/business/config/edicao-atrasada';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { LOGIN_NO_401, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { AvisoMudouForaComponent } from '@shared/components/aviso-mudou-fora/aviso-mudou-fora.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { DIALOGO_SIMPLES, ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** O que muda na tela quando outra pessoa mexe: itens e atributos, sem depender da ordem */
function assinatura(itens: CompanheiroModeloConfig[], atributos: AtributoConfig[]): string {
  return [
    ...itens.map((i) => `d${i.id}:${i.dataUltimaAtualizacao}`),
    ...atributos.map((a) => `a${a.id}:${a.nome}:${a.abreviacao}`),
  ].sort().join('|');
}

/** O atributo mais alto e o maior crescimento que o servidor aceita */
const VALOR_MAXIMO = 9999;
const POR_NIVEL_MAXIMO = 20;
const NIVEL_DE_EXEMPLO = 5;

type ValorDoModelo = FormGroup<{ valorBase: FormControl<number | null>; porNivel: FormControl<number | null> }>;

/** Animais e capangas cadastrados uma vez para criar companheiros */
@Component({
  selector: 'app-companheiro-modelos-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    AvisoMudouForaComponent,
    ReactiveFormsModule,
    RouterLink,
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
        Selecione um jogo no cabeçalho para gerenciar Modelos de companheiro.
      </p-message>
    }

    @if (atributosCarregados() && atributos().length === 0) {
      <p-message severity="warn" icon="pi pi-exclamation-triangle" styleClass="mb-3 w-full">
        <span>
          Os atributos vêm antes: o modelo é um valor para cada um deles.
          <a routerLink="/mestre/config/atributos" class="font-semibold">Cadastrar atributos</a>
        </span>
      </p-message>
    }

    <div class="flex align-items-start">
    <app-base-config-table
      [comDetalhe]="true"
      [abertoId]="detalheId()"
      (onDetalhe)="abrirDetalhe($event)"
      titulo="Modelos de companheiro"
      ajuda="config.companheiroModelo.tela"
      subtitulo="Modelos preenchem o tipo e os atributos de um companheiro novo."
      labelNovo="Novo modelo"
      mensagemVazio="Nenhum modelo ainda"
      apoioVazio="Cadastre um animal ou capanga uma vez e use em qualquer personagem."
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
      tipo="companheiroModelo"
      [jogoId]="currentGameId()"
      [linhas]="detalheAberto()?.linhas ?? []"
      [itens]="items()"
      [daTela]="{ atributos: atributosEmOrdem() }"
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
      [header]="editMode() ? 'Editar modelo' : 'Novo modelo'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="estiloDialogo"
    >
      <app-aviso-mudou-fora [visivel]="mudouFora()" (atualizar)="atualizarDeFora()" />

      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-3">
          @if (editMode()) {
            <p class="m-0 text-color-secondary">Muda os próximos. Quem já está em jogo fica como está.</p>
          }
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Lobo"
              maxlength="40" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small class="erro-campo" role="alert">{{ mensagem }}</small>
            }
            @if (erroSalvar(); as mensagem) {
              <small class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <fieldset class="border-none p-0 m-0" formGroupName="valores">
            <legend class="font-semibold p-0 mb-2">Atributos</legend>
            <div class="grid">
              @for (atributo of atributosDoFormulario(); track atributo.id) {
                <div class="col-12 md:col-6" [formGroupName]="'' + atributo.id">
                  <span class="block mb-1 font-semibold" style="overflow-wrap: anywhere">
                    {{ atributo.nome }} ({{ atributo.abreviacao }})
                  </span>
                  <div class="flex gap-2">
                    <div class="flex flex-column flex-1 min-w-0 gap-1">
                      <label [for]="'valor-' + atributo.id" class="text-sm text-color-secondary">Valor</label>
                      <p-inputnumber [inputId]="'valor-' + atributo.id" formControlName="valorBase"
                        [ariaLabel]="'Valor de ' + atributo.nome" inputmode="numeric" [min]="0" [max]="valorMaximo"
                        [useGrouping]="false" [fluid]="true"
                        (onInput)="aoDigitar(atributo.id, 'valorBase', $event.value)" />
                    </div>
                    <div class="flex flex-column flex-1 min-w-0 gap-1">
                      <label [for]="'por-nivel-' + atributo.id" class="text-sm text-color-secondary">+ por nível</label>
                      <p-inputnumber [inputId]="'por-nivel-' + atributo.id" formControlName="porNivel"
                        [ariaLabel]="atributo.nome + ' por nível'" inputmode="numeric" [min]="0" [max]="porNivelMaximo"
                        [useGrouping]="false" [fluid]="true"
                        (onInput)="aoDigitar(atributo.id, 'porNivel', $event.value)" />
                    </div>
                  </div>
                </div>
              }
              @for (antigo of excluidos(); track antigo.atributoId) {
                <div class="col-12 md:col-6 flex flex-column justify-content-end gap-2">
                  <label [for]="'valor-' + antigo.atributoId" style="overflow-wrap: anywhere">
                    {{ antigo.atributoNome }} (excluído)
                  </label>
                  <input pInputText [id]="'valor-' + antigo.atributoId" [value]="antigo.valorBase" readonly
                    class="w-full" />
                  <small class="text-color-secondary">será retirado ao salvar</small>
                </div>
              }
            </div>
            @if (exemplo(); as frase) {
              <p class="m-0 mt-2" aria-live="polite">{{ frase }}</p>
            }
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
        <app-rodape-dialogo item="modelo" [editando]="editMode()" [salvando]="saving()"
          [bloqueio]="motivoDoBloqueio()" (salvar)="save()" (criarOutro)="salvarECriarOutro()"
          (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class CompanheiroModelosConfigComponent extends ConfigSimplesBase<
  CompanheiroModeloConfig,
  CompanheiroModeloConfigService
> {
  protected service = inject(CompanheiroModeloConfigService);
  private readonly configApi = inject(ConfigApiService);

  protected override readonly ordemObrigatoria = true;
  protected readonly estiloDialogo = DIALOGO_SIMPLES;
  protected readonly valorMaximo = VALOR_MAXIMO;
  protected readonly porNivelMaximo = POR_NIVEL_MAXIMO;

  protected readonly atributos = signal<AtributoConfig[]>([]);
  protected readonly atributosCarregados = signal(false);
  /** Os atributos que o diálogo aberto tem como campo */
  protected readonly atributosDoFormulario = signal<AtributoConfig[]>([]);
  private readonly emEdicao = signal<CompanheiroModeloConfig | null>(null);
  protected readonly erroSalvar = signal<string | null>(null);
  protected readonly mudouFora = signal(false);
  private deFora: { itens: CompanheiroModeloConfig[]; atributos: AtributoConfig[] } | null = null;

  readonly columns: ConfigTableColumn[] = [
    { field: 'nome', header: 'Nome' },
    { field: 'atributos', header: 'Atributos' },
  ];

  protected readonly linhas = computed(() => {
    const busca = this.searchQuery().toLowerCase().trim();
    const posicao = new Map(this.atributos().map((a, i) => [a.id, i]));
    return this.items()
      .filter((d) => !busca || d.nome.toLowerCase().includes(busca))
      .map((d) => ({
        ...d,
        atributos: d.valoresAtributo
          .filter((v) => v.valorBase || v.porNivel)
          .sort((a, b) => (posicao.get(a.atributoId) ?? 999) - (posicao.get(b.atributoId) ?? 999))
          .map((v) => `${v.atributoAbreviacao} ${v.valorBase}${v.porNivel ? ` (+${v.porNivel})` : ''}`)
          .join(', ') || 'Sem atributos',
      }));
  });

  /** Para o detalhe: os atributos na ordem do jogo */
  protected readonly atributosEmOrdem = computed(() =>
    [...this.atributos()].sort((a, b) => a.ordemExibicao - b.ordemExibicao),
  );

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

  override openDrawer(item?: CompanheiroModeloConfig): void {
    if (!this.atributosCarregados()) {
      this.toastService.warning('Os atributos do jogo ainda não carregaram.', 'Aguarde');
      return;
    }
    // Sem atributos o aviso com o link já está na tela
    if (this.atributos().length === 0) return;
    super.openDrawer(item);
  }

  override openDialog(item?: CompanheiroModeloConfig): void {
    this.aplicarDeFora();
    super.openDialog(item);
    this.erroSalvar.set(null);
    this.emEdicao.set(item ?? null);
    this.montarValores(item ?? null);
  }

  /** Fechado o diálogo, o que chegou de fora já pode entrar na lista */
  override closeDialog(): void {
    super.closeDialog();
    this.aplicarDeFora();
  }

  private montarValores(item: CompanheiroModeloConfig | null): void {
    const atributos = [...this.atributos()].sort((a, b) => a.ordemExibicao - b.ordemExibicao);
    const valores = new FormGroup<Record<string, ValorDoModelo>>({});
    for (const atributo of atributos) {
      const gravado = item?.valoresAtributo.find((v) => v.atributoId === atributo.id);
      valores.addControl(String(atributo.id), new FormGroup({
        valorBase: new FormControl<number | null>(gravado?.valorBase ?? 0),
        porNivel: new FormControl<number | null>(gravado?.porNivel ?? 0),
      }));
    }
    this.form.setControl('valores', valores);
    this.atributosDoFormulario.set(atributos);
  }

  /** O p-inputnumber só entrega o valor ao sair do campo; Enter salva antes disso */
  protected aoDigitar(atributoId: number, campo: 'valorBase' | 'porNivel', valor: string | number | null | undefined): void {
    this.form
      .get(['valores', String(atributoId), campo])
      ?.setValue(typeof valor === 'number' ? valor : null, { emitModelToViewChange: false });
    this.form.markAsDirty();
  }

  /** "No nível 5: Força 14, Vigor 9." Só os que valem alguma coisa */
  protected exemplo(): string {
    const valores = this.form.getRawValue().valores ?? {};
    const partes = this.atributosDoFormulario().flatMap((a) => {
      const v = valores[a.id];
      const total = (v?.valorBase ?? 0) + (v?.porNivel ?? 0) * (NIVEL_DE_EXEMPLO - 1);
      return total > 0 ? [`${a.nome} ${total}`] : [];
    });
    return partes.length ? `No nível ${NIVEL_DE_EXEMPLO}: ${partes.join(', ')}.` : '';
  }

  protected getEntityName(): string { return 'Modelo'; }
  protected getEntityNamePlural(): string { return 'Modelos de companheiro'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      descricao: ['', [Validators.maxLength(500)]],
      ordemExibicao: [null],
      valores: this.fb.group({}),
    });
  }

  protected override validadoresDoNome(): ValidatorFn[] {
    return [Validators.maxLength(40)];
  }

  protected override montarDados(): Record<string, unknown> {
    const { nome, descricao, valores } = this.form.value;
    return {
      nome: nome.trim(),
      descricao: descricao?.trim() ?? '',
      ordemExibicao: super.montarDados()['ordemExibicao'],
      valoresAtributo: this.atributosDoFormulario().map((a) => ({
        atributoId: a.id,
        valorBase: valores[a.id]?.valorBase ?? 0,
        porNivel: valores[a.id]?.porNivel ?? 0,
      })),
    };
  }

  /** O erro aparece no diálogo, embaixo do nome, e não em toast */
  protected override enviar(dados: Record<string, unknown>): Observable<CompanheiroModeloConfig> {
    this.erroSalvar.set(null);
    const contexto = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true);
    const dto = dados as unknown as CreateCompanheiroModeloDto;
    if (!this.editMode()) {
      return this.configApi.createCompanheiroModelo({ ...dto, jogoId: this.currentGameId()! }, contexto);
    }
    const id = this.currentEditId()!;
    return this.service.conferindo(id, dados, () => this.configApi.updateCompanheiroModelo(id, dto, contexto));
  }

  protected override aoFalhar(erro: unknown, noDialogo: boolean): void {
    // Quem conferiu já avisou
    if (erro instanceof EdicaoAtrasada) return;
    const mensagem = (erro as HttpErrorResponse)?.error?.message
      ?? 'Não foi possível salvar o modelo. Tente de novo.';
    if (noDialogo) this.erroSalvar.set(mensagem);
    else this.toastService.error(mensagem, 'Erro ao salvar');
  }

  protected override mensagemDeExclusao(item: CompanheiroModeloConfig | undefined): string {
    return `Tem certeza que deseja excluir o modelo ${item?.nome ?? ''}? Quem já está em jogo fica como está.`;
  }
}
