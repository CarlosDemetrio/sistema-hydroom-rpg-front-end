import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormsModule, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { HttpContext } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService } from 'primeng/api';
import { Observable, forkJoin, tap } from 'rxjs';

import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { classesDe } from '@core/calculo/escada-habilidade';
import { HabilidadeConfig, HabilidadesProntas } from '@core/models/habilidade-config.model';
import { HabilidadeConfigService } from '@core/services/business/config/habilidade-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { comparavel } from '@core/calculo/aparencia';
import { AuthService } from '@services/auth.service';
import { ConfigLoadState } from '@shared/components/base-config/config-load-state.service';
import { Agrupamento } from '@shared/tags/agrupar';
import { CampoTagsComponent } from '@shared/tags/campo-tags.component';
import { FiltroTagsComponent } from '@shared/tags/filtro-tags.component';
import { achaPorTag, tagsUsadas, temTodas, textoDasTags } from '@shared/tags/tags';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

const SEM_CUSTO: ConfigTableColumn[] = [
  { field: 'nome', header: 'Nome' },
  { field: 'efeito', header: 'Dano ou efeito' },
];
const COM_CUSTO: ConfigTableColumn[] = [...SEM_CUSTO, { field: 'custo', header: 'Essência' }];
const COLUNA_TAGS: ConfigTableColumn = { field: 'tagsTexto', header: 'Tags' };
const DA_CLASSE: ConfigTableColumn[] = [{ field: 'classeTexto', header: 'Classe' }, { field: 'nivel', header: 'Nível' }];

/**
 * Catálogo de habilidades do jogo (tela do Mestre).
 *
 * Grava direto pela API, sem o interceptor de erro, para mostrar o conflito
 * de nome dentro do formulário.
 */
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import { EdicaoAtrasada } from '@core/services/business/config/edicao-atrasada';
import { BadalarConfig } from '@core/models/badalar-config.model';
import { Montagem, montagem, MontarBadalaresComponent } from './montar-badalares.component';

@Component({
  selector: 'app-habilidades-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ButtonModule,
    CheckboxModule,
    MultiSelectModule,
    SelectModule,
    SkeletonModule,
    DetalheGavetaComponent,
    ReactiveFormsModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    TextareaModule,
    BaseConfigTableComponent,
    CampoOrdemComponent,
    RodapeDialogoComponent,
    CampoTagsComponent,
    FiltroTagsComponent,
    MontarBadalaresComponent,
  ],
  providers: [ConfirmationService],
  styles: ESTILOS_FORMULARIO,
  template: `
      @if (!hasGame()) {
        <p-message severity="warn" styleClass="mb-3 w-full">
          Selecione um jogo no cabeçalho para gerenciar Habilidades.
        </p-message>
      }

      @if (!novaNaClasse()) {
      <div class="flex align-items-start">
      <app-base-config-table
        [comDetalhe]="true"
        [abertoId]="detalheId()"
        (onDetalhe)="abrirDetalhe($event)"
        [titulo]="'Habilidades'"
        ajuda="config.habilidade.tela"
        [subtitulo]="'Ataques, técnicas e manobras do jogo. Cada personagem põe as suas na ficha.'"
        [labelNovo]="'Nova Habilidade'"
        [items]="linhas()"
        [columns]="columns"
        [canReorder]="false"
        [filtrado]="temFiltro()"
        [grupos]="grupos()"
        (alternarGrupo)="agrupamento.alternar($event)"
        [rowsPerPage]="10"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        [recorte]="recorte()"
        (onSearch)="searchQuery.set($event)"
      >
        <div filtros class="flex flex-column gap-2">
          <app-filtro-tags [opcoes]="tagsDoJogo()" [selecionadas]="tagsAtivas()"
            (mudou)="tagsEscolhidas.set($event)" [agrupado]="agrupado()" [total]="linhas().length"
            (agrupar)="agrupamento.ligar($event)" />
          @if (usaProgressao()) {
            <div class="flex flex-wrap gap-2">
              <p-select ariaLabel="Filtrar por classe" [options]="classesComHabilidade()" optionLabel="nome"
                optionValue="id" placeholder="Todas as classes" [showClear]="true" appendTo="body"
                [ngModel]="filtroClasse()" (ngModelChange)="filtroClasse.set($event)" />
              <p-select ariaLabel="Filtrar por nível" [options]="niveisUsados()" optionLabel="nome"
                optionValue="id" placeholder="Até o nível…" [showClear]="true" appendTo="body"
                [ngModel]="filtroNivel()" (ngModelChange)="filtroNivel.set($event)" />
            </div>
          }
          @if (temFiltro() && !linhas().length) {
            <p-button class="align-self-start" label="Limpar filtros" severity="secondary" [outlined]="true"
              [style]="{ minHeight: '44px' }" (onClick)="limparFiltros()" />
          }
          @if (hasGame() && listaCarregada()) {
            <p-button class="align-self-start" label="Trazer habilidades prontas" severity="secondary"
              [outlined]="true" styleClass="mb-3" [style]="{ minHeight: '44px' }" (onClick)="abrirProntas()" />
          }
        </div>
      </app-base-config-table>

      <app-detalhe-gaveta
        [editando]="drawerVisible()"
        tipo="habilidade"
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
      }

    <p-dialog
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar Habilidade' : 'Nova Habilidade'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [appendTo]="novaNaClasse() ? 'body' : 'self'"
      [style]="{ width: '32rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="flex flex-column gap-4">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Golpe Brutal"
              maxlength="100" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small id="nome-erro" class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          @if (comBadalares()) {
            <app-montar-badalares [badalares]="badalares()" [usados]="form.value.badalares ?? []"
              [comEssencia]="comEssencia()" (usar)="usarMontagem($event)" />
          }

          <div class="flex flex-column gap-2">
            <label for="danoEfeito" class="font-semibold">Dano ou efeito</label>
            <input pInputText id="danoEfeito" formControlName="danoEfeito"
              [placeholder]="exemploDeEfeito()" maxlength="500" autocomplete="off" />
            <small class="text-color-secondary">Só texto: o sistema não calcula. Vazio, a lista mostra um traço.</small>
          </div>

          @if (comEssencia()) {
            <div class="flex flex-column gap-2">
              <label for="custoEssencia" class="font-semibold">Custo de essência</label>
              <p-inputnumber inputId="custoEssencia" formControlName="custoEssencia" inputmode="numeric"
                [min]="0" [max]="999" [useGrouping]="false" [fluid]="true" (onInput)="aoDigitarCusto($event.value)" />
              <small class="text-color-secondary">Vazio, não gasta.</small>
            </div>
          }

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="3" [autoResize]="true"
              maxlength="1000" placeholder="Opcional"></textarea>
          </div>

          <div class="flex flex-column gap-2">
            <label for="classeIds" class="font-semibold">Classes</label>
            <p-multiselect inputId="classeIds" formControlName="classeIds" [options]="opcoesDeClasse()"
              optionLabel="nome" optionValue="id" [filter]="true" filterBy="nome" display="chip" appendTo="body"
              [fluid]="true" placeholder="Qualquer classe" />
            <small class="text-color-secondary">Vazio: qualquer classe.</small>
          </div>

          <div class="flex flex-column gap-2">
            <label for="nivelMinimo" class="font-semibold">Nível em que chega</label>
            <p-inputnumber inputId="nivelMinimo" formControlName="nivelMinimo" inputmode="numeric" [min]="1" [max]="100"
              [useGrouping]="false" [fluid]="true" (onInput)="aoDigitarNivel($event.value)" />
            <small class="text-color-secondary">Vazio: fica fora da progressão.</small>
          </div>

          <div class="flex flex-column gap-2">
            <label for="evoluiDeId" class="font-semibold">Evolui de</label>
            <p-select inputId="evoluiDeId" formControlName="evoluiDeId" [options]="anterioresPossiveis()"
              optionLabel="nome" optionValue="id" [filter]="true" filterBy="nome" [showClear]="true" appendTo="body"
              [fluid]="true" placeholder="Nenhuma" />
          </div>

          <app-campo-tags inputId="tags" formControlName="tags" [sugestoes]="tagsDoJogo()"
            exemplos="Clã do Norte, Família Dorn, Ritual antigo."
            ajudaTexto="Os jogadores também veem. Não escreva segredos." />

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />
          <!-- Enter salva: os botões ficam no rodapé, fora do formulário -->
          <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
        </div>

        @if (erroConflito()) {
          <p-message severity="error" styleClass="mt-3 w-full">{{ mensagemConflito() }}</p-message>
        }
      </form>
      <ng-template #footer>
        <app-rodape-dialogo item="habilidade" [editando]="editMode()" [salvando]="saving()" [bloqueio]="motivoDoBloqueio()" (salvar)="save()"
          (criarOutro)="salvarECriarOutro()" (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-dialog header="Trazer habilidades prontas" [visible]="prontasAbertas()"
      (visibleChange)="$event || fecharProntas()" [modal]="true" [draggable]="false" [resizable]="false"
      [closable]="!trazendo()" [closeOnEscape]="!trazendo()" [style]="{ width: '30rem', maxWidth: '95vw' }">
      @if (prontasAbertas()) {
        <div class="flex flex-column gap-3">
          @if (erroProntas()) {
            <div role="alert" class="flex flex-column align-items-start gap-2">
              <span>Não foi possível carregar as habilidades prontas.</span>
              <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="lerProntas()" />
            </div>
          } @else if (prontas() === null) {
            <p-skeleton height="8rem" />
          } @else if (!prontas()!.length) {
            <p class="m-0">Este jogo não tem nenhuma das classes das habilidades prontas.</p>
          } @else {
            <p class="m-0 text-sm text-color-secondary">As que você já tem, com o mesmo nome, ficam como estão.</p>
            @if (comFalta().length > 1) {
              <div class="flex align-items-center gap-2" style="min-height: 44px">
                <p-checkbox inputId="prontas-todas" [binary]="true" [ngModel]="todasMarcadas()"
                  (ngModelChange)="marcarTodas($event)" />
                <label for="prontas-todas" class="flex-1 font-semibold">Marcar todas</label>
              </div>
            }
            @for (p of prontas(); track p.classeId) {
              <div class="flex align-items-center gap-2" style="min-height: 44px">
                <p-checkbox [inputId]="'prontas-' + p.classeId" [binary]="true" [disabled]="!p.faltam"
                  [ngModel]="marcadas().has(p.classeId)" (ngModelChange)="marcar(p.classeId, $event)" />
                <label [for]="'prontas-' + p.classeId" class="flex-1">
                  {{ p.classe }} · {{ p.faltam ? p.faltam + ' para trazer' : 'já tem todas' }}
                </label>
              </div>
            }
            @if (!aTrazer() && comFalta().length) {
              <small class="text-color-secondary">Marque ao menos uma classe.</small>
            }
          }
        </div>
      }
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="trazendo()" (onClick)="fecharProntas()" />
        @if (comFalta().length) {
          <p-button [label]="rotuloDeTrazer()" [loading]="trazendo()" [disabled]="!aTrazer() || trazendo()"
            (onClick)="trazer()" />
        }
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
  /** Só o formulário de habilidade nova, já com a classe e o nível (tela de Classes) */
  readonly novaNaClasse = input<{ classeId: number; nivel: number | null } | null>(null);
  readonly concluiu = output<void>();
  private readonly carga = inject(ConfigLoadState);
  private jaAbriu = false;
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly authService = inject(AuthService);
  protected readonly comEssencia = computed(() => this.partes.ligada('ESSENCIA', this.currentGameId()));

  protected override readonly feminino = true;
  protected override readonly ordemMinima = 0;
  protected override readonly ordemObrigatoria = true;
  protected readonly mensagemConflito = signal('');
  private guardados: string[] = [];
  protected readonly erroConflito = computed(() => !!this.mensagemConflito());

  /** Sigla do primeiro atributo do jogo, para o exemplo de dano */
  private siglaDeExemplo = signal<string | null>(null);
  protected readonly exemploDeEfeito = computed(() => {
    const sigla = this.siglaDeExemplo();
    return sigla ? `Ex: 2D6+${sigla} de dano físico` : '';
  });

  protected readonly comBadalares = computed(() => this.partes.ligada('BADALARES', this.currentGameId()));
  protected readonly badalares = signal<BadalarConfig[]>([]);
  /** O texto que a última montagem escreveu: montar de novo troca só ele */
  private textoMontado = '';

  constructor() {
    super();
    effect(() => {
      if (!this.novaNaClasse() || this.jaAbriu) return;
      // Sem a lista, a ordem sugerida repetiria um número
      const pronta = this.listaCarregada();
      const falhou = this.carga.erroItens();
      if (!pronta && !falhou) return;
      this.jaAbriu = true;
      untracked(() => {
        if (!pronta) return this.concluiu.emit();
        this.openDrawer();
        this.preencherDaClasse();
      });
    });
  }

  private preencherDaClasse(): void {
    const pedido = this.novaNaClasse();
    if (pedido) this.form.patchValue({ classeIds: [pedido.classeId], nivelMinimo: pedido.nivel });
    // Veio da classe, não do Mestre: fechar sem mexer não pergunta
    this.guardarRetrato();
  }

  protected override aoPrepararProximo(): void {
    this.preencherDaClasse();
  }

  override closeDrawer(): void {
    super.closeDrawer();
    if (this.novaNaClasse()) this.concluiu.emit();
  }

  protected override dadosDeApoio(jogoId: number) {
    const atributos = this.configApi
      .listAtributos(jogoId)
      .pipe(tap((atributos) => this.siglaDeExemplo.set(atributos[0]?.abreviacao ?? null)));
    const classes = this.configApi
      .listClasses(jogoId)
      .pipe(tap((lista) => this.classes.set(lista.map((c) => ({ id: c.id!, nome: c.nome })))));
    if (!this.partes.ligada('BADALARES', jogoId)) return forkJoin([atributos, classes]);
    return forkJoin([atributos, classes, this.configApi.listBadalares(jogoId).pipe(tap((lista) => this.badalares.set(lista)))]);
  }

  /** Preenche e deixa editável; o que a pessoa escreveu fica, com a montagem embaixo */
  usarMontagem({ nomes, custo, texto }: Montagem): void {
    const atual: string = this.form.value.descricao ?? '';
    // Habilidade reaberta: o texto da montagem salva sai dos Badalares que ela guarda
    const antes = this.textoMontado || montagem(
      this.badalares().filter((b) => (this.form.value.badalares ?? []).includes(b.nome)), this.comEssencia()).texto;
    const proprio = (antes ? atual.replace(antes, '') : atual).trim();
    const junto = [proprio, texto].filter(Boolean).join('\n\n');
    if (junto.length > 1000) this.toastService.warning('A descrição passou de 1000 letras e foi cortada.', 'Atenção');
    this.textoMontado = texto.slice(0, 1000);
    this.form.patchValue({ badalares: nomes, descricao: junto.slice(0, 1000) });
    if (custo && this.comEssencia()) this.form.patchValue({ custoEssencia: Math.min(999, custo) });
    this.form.markAsDirty();
  }

  protected readonly tagsEscolhidas = signal<string[]>([]);
  protected readonly tagsDoJogo = computed(() => tagsUsadas(this.items()));
  /** A tag tirada da última habilidade sai das opções, e não pode seguir filtrando */
  protected readonly tagsAtivas = computed(() => {
    const doJogo = new Set(this.tagsDoJogo().map(comparavel));
    return this.tagsEscolhidas().filter((t) => doJogo.has(comparavel(t)));
  });

  private readonly classes = signal<{ id: number; nome: string }[]>([]);
  private readonly nomesDasClasses = computed(() => new Map(this.classes().map((c) => [c.id, c.nome])));
  /** Classes do registro aberto, para a excluída continuar escolhida */
  private readonly classesGuardadas = signal<number[]>([]);
  private readonly idAberto = signal<number | null>(null);

  protected readonly opcoesDeClasse = computed(() => [
    ...this.classes(),
    ...this.classesGuardadas().filter((id) => !this.nomesDasClasses().has(id))
      .map((id) => ({ id, nome: 'Classe excluída' })),
  ]);

  /** Nem ela mesma nem as que vêm depois dela */
  protected readonly anterioresPossiveis = computed(() => {
    const aberto = this.idAberto();
    if (aberto === null) return this.items();
    const porId = new Map(this.items().map((h) => [h.id, h]));
    return this.items().filter((h) => {
      const vistos = new Set<number>();
      for (let o: HabilidadeConfig | undefined = h; o && !vistos.has(o.id!); o = porId.get(o.evoluiDeId ?? 0)) {
        if (o.id === aberto) return false;
        vistos.add(o.id!);
      }
      return true;
    });
  });

  protected readonly filtroClasse = signal<number | null>(null);
  protected readonly filtroNivel = signal<number | null>(null);
  protected readonly usaProgressao = computed(() =>
    this.items().some((h) => h.classeIds?.length || h.nivelMinimo));
  protected readonly classesComHabilidade = computed(() => {
    const usadas = new Set(this.items().flatMap((h) => h.classeIds ?? []));
    return this.classes().filter((c) => usadas.has(c.id));
  });
  protected readonly niveisUsados = computed(() =>
    [...new Set(this.items().flatMap((h) => h.nivelMinimo ?? []))].sort((a, b) => a - b)
      .map((id) => ({ id, nome: `Até o nível ${id}` })));
  protected readonly temFiltro = computed(() =>
    this.tagsAtivas().length > 0 || this.filtroClasse() !== null || this.filtroNivel() !== null);
  protected readonly recorte = computed(() => [this.tagsEscolhidas(), this.filtroClasse(), this.filtroNivel()]);

  protected limparFiltros(): void {
    this.tagsEscolhidas.set([]);
    this.filtroClasse.set(null);
    this.filtroNivel.set(null);
  }

  protected readonly prontasAbertas = signal(false);
  protected readonly prontas = signal<HabilidadesProntas[] | null>(null);
  protected readonly erroProntas = signal(false);
  protected readonly marcadas = signal<ReadonlySet<number>>(new Set());
  protected readonly trazendo = signal(false);
  protected readonly comFalta = computed(() => (this.prontas() ?? []).filter((p) => p.faltam));
  protected readonly todasMarcadas = computed(() => this.comFalta().every((p) => this.marcadas().has(p.classeId)));
  protected readonly aTrazer = computed(() => this.comFalta()
    .filter((p) => this.marcadas().has(p.classeId)).reduce((soma, p) => soma + p.faltam, 0));
  protected readonly rotuloDeTrazer = computed(() => {
    const n = this.aTrazer();
    return n === 1 ? 'Trazer 1 habilidade' : n ? `Trazer ${n} habilidades` : 'Trazer habilidades';
  });
  /** Muda ao abrir e ao fechar: resposta velha não vale */
  private vezDasProntas = 0;

  protected abrirProntas(): void {
    this.marcadas.set(new Set());
    this.trazendo.set(false);
    this.prontasAbertas.set(true);
    this.lerProntas();
  }

  protected fecharProntas(): void {
    this.vezDasProntas++;
    this.prontasAbertas.set(false);
  }

  protected lerProntas(): void {
    const jogoId = this.currentGameId();
    if (!jogoId) return;
    const vez = ++this.vezDasProntas;
    this.prontas.set(null);
    this.erroProntas.set(false);
    this.configApi.habilidadesPadrao(jogoId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => { if (vez === this.vezDasProntas) this.prontas.set(lista); },
      error: () => { if (vez === this.vezDasProntas) this.erroProntas.set(true); },
    });
  }

  protected marcar(classeId: number, marcada: boolean): void {
    const novas = new Set(this.marcadas());
    if (marcada) novas.add(classeId);
    else novas.delete(classeId);
    this.marcadas.set(novas);
  }

  protected marcarTodas(marcar: boolean): void {
    this.marcadas.set(new Set(marcar ? this.comFalta().map((p) => p.classeId) : []));
  }

  protected trazer(): void {
    const jogoId = this.currentGameId();
    if (!jogoId || !this.aTrazer() || this.trazendo()) return;
    this.trazendo.set(true);
    const escolhidas = this.comFalta().map((p) => p.classeId).filter((id) => this.marcadas().has(id));
    this.configApi.criarHabilidadesPadrao(jogoId, escolhidas).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (criadas) => {
        this.fecharProntas();
        if (criadas.length === 1) this.toastService.success('1 habilidade trazida', 'Sucesso');
        else this.toastService.success(`${criadas.length} habilidades trazidas`, 'Sucesso');
        this.loadData();
      },
      // O toast do erro vem do interceptor
      error: () => this.trazendo.set(false),
    });
  }

  protected override limparDadosDeApoio(): void {
    this.limparFiltros();
    this.fecharProntas();
    this.classes.set([]);
    this.siglaDeExemplo.set(null);
    this.badalares.set([]);
  }

  /** Sempre a mesma lista para a mesma situação: a tabela é OnPush */
  get columns(): ConfigTableColumn[] {
    return this.colunas();
  }

  private readonly colunas = computed(() => {
    const [nome, ...resto] = this.comEssencia() ? COM_CUSTO : SEM_CUSTO;
    return [nome, ...(this.usaProgressao() ? DA_CLASSE : []), ...resto, ...(this.tagsDoJogo().length ? [COLUNA_TAGS] : [])];
  });

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const classe = this.filtroClasse();
    const nivel = this.filtroNivel();
    const recortadas = this.items().filter((h) =>
      temTodas(h, this.tagsAtivas())
      && (classe === null || !!h.classeIds?.includes(classe))
      && (nivel === null || (!!h.nivelMinimo && h.nivelMinimo <= nivel)));
    if (classe !== null) recortadas.sort((a, b) => (a.nivelMinimo ?? 101) - (b.nivelMinimo ?? 101));
    if (!q) return recortadas;
    return recortadas.filter(
      (h) =>
        achaPorTag(h, q) ||
        h.nome?.toLowerCase().includes(q) ||
        (h.danoEfeito ?? '').toLowerCase().includes(q) ||
        (h.descricao ?? '').toLowerCase().includes(q),
    );
  });

  protected linhas = computed(() =>
    this.filteredItems().map((h) => ({
      ...h,
      efeito: this.truncar(h.danoEfeito ?? '', 60) || null,
      custo: h.custoEssencia ?? null,
      classeTexto: classesDe(h.classeIds, this.nomesDasClasses()) || 'Todas',
      nivel: h.nivelMinimo ?? null,
      tagsTexto: textoDasTags(h.tags) || null,
    })),
  );

  readonly agrupamento = new Agrupamento('habilidades', () => `${this.authService.currentUser()?.id}:${this.currentGameId()}`);
  protected readonly agrupado = computed(() => this.agrupamento.ligado() && this.tagsDoJogo().length > 0);
  /** Nulo desagrupado: a tabela segue com a lista e a paginação de sempre */
  protected readonly grupos = computed(() => (this.agrupado() ? this.agrupamento.linhas(this.linhas()) : null));

  protected getEntityName(): string { return 'Habilidade'; }
  protected getEntityNamePlural(): string { return 'Habilidades'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      danoEfeito: ['', [Validators.maxLength(500)]],
      descricao: ['', [Validators.maxLength(1000)]],
      custoEssencia: [null],
      tags: [[]],
      badalares: [[]],
      classeIds: [[]],
      nivelMinimo: [null],
      evoluiDeId: [null],
      ordemExibicao: [null, [Validators.min(0)]],
    });
  }

  /** Nome repetido é respondido pelo servidor, dentro do formulário */
  protected override validadoresDoNome(): ValidatorFn[] {
    return [Validators.maxLength(100)];
  }

  override openDialog(item?: HabilidadeConfig): void {
    this.mensagemConflito.set('');
    this.textoMontado = '';
    this.classesGuardadas.set(item?.classeIds ?? []);
    this.idAberto.set(item?.id ?? null);
    super.openDialog(item);
    this.guardados = item?.badalares ?? [];
    if (item) {
      this.form.patchValue({
        danoEfeito: item.danoEfeito ?? '',
        descricao: item.descricao ?? '',
        custoEssencia: item.custoEssencia ?? null,
        tags: item.tags ?? [],
        badalares: item.badalares ?? [],
        classeIds: item.classeIds ?? [],
        nivelMinimo: item.nivelMinimo ?? null,
        evoluiDeId: item.evoluiDeId ?? null,
      });
    }
  }

  override closeDialog(): void {
    this.mensagemConflito.set('');
    super.closeDialog();
  }

  /** O p-inputnumber só entrega o valor ao sair do campo; Enter salva antes disso */
  protected aoDigitarCusto(valor: string | number | null | undefined): void {
    const numero = valor === null || valor === undefined || valor === '' ? null : Math.min(999, Number(valor));
    this.form.get('custoEssencia')!.setValue(numero, { emitModelToViewChange: false });
  }

  protected aoDigitarNivel(valor: string | number | null | undefined): void {
    const numero = valor === null || valor === undefined || valor === '' ? null : Math.min(100, Number(valor));
    this.form.get('nivelMinimo')!.setValue(numero, { emitModelToViewChange: false });
  }

  protected override montarDados(): Record<string, unknown> {
    const dados = super.montarDados();
    const { nome, danoEfeito, descricao, custoEssencia, tags, classeIds, nivelMinimo, evoluiDeId } = this.form.value;
    const { badalares, ...resto } = dados as { badalares?: string[] };
    return {
      ...resto,
      // Só vai quando há o que guardar ou limpar
      ...(badalares?.length || this.guardados.length ? { badalares: badalares ?? [] } : {}),
      nome: nome.trim(),
      // Texto vazio apaga; nulo o servidor ignora
      danoEfeito: danoEfeito?.trim() ?? '',
      descricao: descricao?.trim() ?? '',
      // Vai sempre: o servidor apaga o custo quando o campo não vem
      custoEssencia: custoEssencia ?? null,
      // Vai sempre: [] limpa
      tags: tags ?? [],
      // Os três vão sempre: [] e 0 limpam
      classeIds: classeIds ?? [],
      nivelMinimo: nivelMinimo ?? 0,
      evoluiDeId: evoluiDeId ?? 0,
    };
  }

  protected override enviar(dados: Record<string, unknown>): Observable<HabilidadeConfig> {
    this.mensagemConflito.set('');
    const jogoId = this.currentGameId()!;
    const dto = dados as unknown as Parameters<ConfigApiService['createHabilidade']>[1];
    const semInterceptor = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
    if (!this.editMode()) return this.configApi.createHabilidade(jogoId, dto, semInterceptor);
    const id = this.currentEditId()!;
    return this.service.conferindo(id, dados, () => this.configApi.updateHabilidade(jogoId, id, dto, semInterceptor));
  }

  protected override aoFalhar(erro: unknown, noDialogo: boolean): void {
    if (erro instanceof EdicaoAtrasada) return;
    const { status, error } = (erro ?? {}) as { status?: number; error?: { message?: string } };
    if (status === 409 && noDialogo) {
      this.mensagemConflito.set(error?.message ?? 'Já existe uma habilidade com este nome neste jogo.');
      return;
    }
    this.toastService.error(error?.message ?? 'Erro ao salvar habilidade', 'Erro');
  }

  protected truncar(texto: string, limite: number): string {
    if (!texto || texto.length <= limite) return texto;
    return texto.substring(0, limite) + '...';
  }
}
