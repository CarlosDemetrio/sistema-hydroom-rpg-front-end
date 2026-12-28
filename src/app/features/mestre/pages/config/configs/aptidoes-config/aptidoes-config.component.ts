import { Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, tap } from 'rxjs';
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
import { AptidaoRequisito } from '@core/models/aptidao-config.model';
import { EditorRequisitosComponent } from '@shared/requisitos/editor-requisitos.component';
import { AlvosDoJogo, alvoExcluido, fraseCurta, paraEnvio } from '@shared/requisitos/requisitos';
import { AptidaoConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import {
  DIALOGO_SIMPLES,
  ESTILOS_FORMULARIO,
} from '@shared/components/config-dialogo/formulario-config';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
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
    EditorRequisitosComponent,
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
      #dialogo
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

          @for (abertura of [aberturaDoEditor()]; track abertura) {
          <app-editor-requisitos [comRenascimento]="comRenascimento()"
            [(requisitos)]="requisitos"
            [atributos]="alvos().atributos"
            [aptidoes]="outrasAptidoes()"
            [vantagens]="alvos().vantagens"
            [racas]="alvos().racas"
            [classes]="alvos().classes"
            [nivelMaximo]="alvos().nivelMaximo"
            [carregado]="alvosCarregados()"
            [falhou]="alvosFalharam()"
            (pendente)="exigenciaComecada.set($event)"
            (tentarNovamente)="carregarAlvos(currentGameId()!)"
          />
          }

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />

        </div>
      </form>

      <ng-template #footer>
        <app-rodape-dialogo item="aptidão" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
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
  private readonly partes = inject(PartesJogoService);
  protected readonly comRenascimento = computed(() => this.partes.ligada('RENASCIMENTO', this.currentGameId()));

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

  protected readonly requisitos = signal<AptidaoRequisito[]>([]);
  /** Como a aptidão foi aberta: só o que mudou vai no envio */
  private requisitosAoAbrir = '[]';
  protected readonly exigenciaComecada = signal(false);
  protected readonly aberturaDoEditor = signal(0);

  private readonly listasDeAlvo = signal<Partial<AlvosDoJogo & { nivelMaximo: number }>>({});
  protected readonly alvosFalharam = signal(false);
  private pedidosDeAlvos: Subscription[] = [];
  protected readonly alvos = computed(() => ({
    atributos: [], vantagens: [], racas: [], classes: [], nivelMaximo: 999, ...this.listasDeAlvo(),
  }) as AlvosDoJogo & { nivelMaximo: number });
  protected readonly alvosCarregados = computed(
    () => ['atributos', 'vantagens', 'racas', 'classes', 'nivelMaximo'].every((c) => c in this.listasDeAlvo()),
  );
  protected readonly outrasAptidoes = computed(() => this.items().filter((a) => a.id !== this.currentEditId()));

  /** Um pedido por lista: a falha deles não trava o cadastro da aptidão */
  protected carregarAlvos(jogoId: number): void {
    this.pedidosDeAlvos.forEach((p) => p.unsubscribe());
    this.alvosFalharam.set(false);
    const pedir = <T>(pedido: Observable<T>, guardar: (valor: T) => object) =>
      pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (valor) => this.listasDeAlvo.update((l) => ({ ...l, ...guardar(valor) })),
        error: () => this.alvosFalharam.set(true),
      });
    this.pedidosDeAlvos = [
      pedir(this.configApi.listAtributos(jogoId), (atributos) => ({ atributos })),
      pedir(this.configApi.listVantagens(jogoId), (vantagens) => ({ vantagens })),
      pedir(this.configApi.listRacas(jogoId), (racas) => ({ racas })),
      pedir(this.configApi.listClasses(jogoId), (classes) => ({ classes })),
      pedir(this.configApi.listNiveis(jogoId), (niveis) => ({
        nivelMaximo: Math.max(1, ...niveis.map((n) => n.nivel)),
      })),
    ];
  }

  /** As exigências mudaram em relação ao gravado */
  private mudouExigencia(): boolean {
    return JSON.stringify(paraEnvio(this.requisitos())) !== this.requisitosAoAbrir;
  }

  protected override montarDados(): Record<string, unknown> {
    const dados = super.montarDados();
    return this.mudouExigencia() ? { ...dados, requisitos: paraEnvio(this.requisitos()) } : dados;
  }

  protected override foraDoFormulario(): unknown {
    return [this.requisitos(), this.exigenciaComecada()];
  }

  override openDialog(item?: AptidaoConfig): void {
    super.openDialog(item);
    this.requisitos.set([...(item?.requisitos ?? [])]);
    this.requisitosAoAbrir = JSON.stringify(paraEnvio(this.requisitos()));
    this.exigenciaComecada.set(false);
    this.aberturaDoEditor.update((n) => n + 1);
    this.tipoDoItem.set(item?.tipoAptidaoId ?? null);
  }
  protected semTipos = computed(() => this.tiposCarregados() && this.tiposAptidao().length === 0);

  private readonly semExigencia: ConfigTableColumn[] = [
    { field: 'nome',             header: 'Nome' },
    { field: 'tipoAptidaoNome',  header: 'Tipo', width: '12rem' },
  ];
  private readonly comExigencia: ConfigTableColumn[] = [...this.semExigencia, { field: 'exige', header: 'Exige' }];

  /** A coluna só existe quando alguma aptidão exige algo. Mesma lista: a tabela é OnPush */
  get columns(): ConfigTableColumn[] {
    return this.items().some((a) => a.requisitos?.length) ? this.comExigencia : this.semExigencia;
  }

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    // Sem nome de tipo, o tipo foi excluído depois de a aptidão ser criada
    const linhas = this.items().map((a) => ({
      ...a,
      tipoAptidaoNome: a.tipoAptidaoNome ?? '(excluído)',
      exige: fraseCurta(a.requisitos) || null,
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
    if (this.exigenciaComecada()) return 'Adicione ou cancele a exigência que você começou.';
    const alvos = this.alvosCarregados() ? { ...this.alvos(), aptidoes: this.outrasAptidoes() } : null;
    if (this.requisitos().some((r) => alvoExcluido(r, alvos))) return 'Remova a exigência excluída para salvar.';
    return this.tipoExcluido() ? 'Escolha outro tipo de aptidão para salvar.' : null;
  }

  protected override dadosDeApoio(jogoId: number) {
    this.carregarAlvos(jogoId);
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
    this.pedidosDeAlvos.forEach((p) => p.unsubscribe());
    this.listasDeAlvo.set({});
    this.alvosFalharam.set(false);
  }

  protected override validadoresDoNome(item: AptidaoConfig | undefined): ValidatorFn[] {
    return [Validators.maxLength(50), this.nomeUnico(item)];
  }


  protected override pedidoDeOrdem(jogoId: number, pedido: ReordenarRequest) {
    return this.configApi.reordenarAptidoes(jogoId, pedido);
  }
}
