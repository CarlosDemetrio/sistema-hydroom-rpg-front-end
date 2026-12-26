import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { HttpContext } from '@angular/common/http';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService } from 'primeng/api';
import { Observable, forkJoin, tap } from 'rxjs';

import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { HabilidadeConfigService } from '@core/services/business/config/habilidade-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { comparavel } from '@core/calculo/aparencia';
import { AuthService } from '@services/auth.service';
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
const SEM_CUSTO_COM_TAGS = [...SEM_CUSTO, COLUNA_TAGS];
const COM_CUSTO_COM_TAGS = [...COM_CUSTO, COLUNA_TAGS];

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
        [filtrado]="tagsAtivas().length > 0"
        [grupos]="grupos()"
        (alternarGrupo)="agrupamento.alternar($event)"
        [rowsPerPage]="10"
        (onCreate)="openDrawer()"
        (onEdit)="openDrawer($event)"
        (onDelete)="confirmDelete($event.id!)"
        [recorte]="tagsEscolhidas()"
        (onSearch)="searchQuery.set($event)"
      >
        <app-filtro-tags filtros [opcoes]="tagsDoJogo()" [selecionadas]="tagsAtivas()"
          (mudou)="tagsEscolhidas.set($event)" [agrupado]="agrupado()" [total]="linhas().length"
          (agrupar)="agrupamento.ligar($event)" />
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

  protected override dadosDeApoio(jogoId: number) {
    const atributos = this.configApi
      .listAtributos(jogoId)
      .pipe(tap((atributos) => this.siglaDeExemplo.set(atributos[0]?.abreviacao ?? null)));
    if (!this.partes.ligada('BADALARES', jogoId)) return atributos;
    return forkJoin([atributos, this.configApi.listBadalares(jogoId).pipe(tap((lista) => this.badalares.set(lista)))]);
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

  protected override limparDadosDeApoio(): void {
    this.tagsEscolhidas.set([]);
    this.siglaDeExemplo.set(null);
    this.badalares.set([]);
  }

  /** Sempre a mesma lista para a mesma situação: a tabela é OnPush */
  get columns(): ConfigTableColumn[] {
    if (this.tagsDoJogo().length) return this.comEssencia() ? COM_CUSTO_COM_TAGS : SEM_CUSTO_COM_TAGS;
    return this.comEssencia() ? COM_CUSTO : SEM_CUSTO;
  }

  protected filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const comAsTags = this.items().filter((h) => temTodas(h, this.tagsAtivas()));
    if (!q) return comAsTags;
    return comAsTags.filter(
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
    super.openDialog(item);
    this.guardados = item?.badalares ?? [];
    if (item) {
      this.form.patchValue({
        danoEfeito: item.danoEfeito ?? '',
        descricao: item.descricao ?? '',
        custoEssencia: item.custoEssencia ?? null,
        tags: item.tags ?? [],
        badalares: item.badalares ?? [],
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

  protected override montarDados(): Record<string, unknown> {
    const dados = super.montarDados();
    const { nome, danoEfeito, descricao, custoEssencia, tags } = this.form.value;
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
