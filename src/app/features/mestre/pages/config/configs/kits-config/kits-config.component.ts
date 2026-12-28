import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, ReactiveFormsModule, ValidatorFn, Validators, FormGroup } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Observable, catchError, forkJoin, of, tap } from 'rxjs';

import { comparavel } from '@core/calculo/aparencia';
import { AtributoConfig } from '@core/models';
import { ItemConfigResumo } from '@core/models/item-config.model';
import { CreateKitDto, KitConfig, PecaDoKitDto } from '@core/models/kit-config.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { RaridadeItemConfig } from '@core/models/raridade-item-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ItemConfigService } from '@core/services/business/config/item-config.service';
import { EdicaoAtrasada } from '@core/services/business/config/edicao-atrasada';
import { KitConfigService } from '@core/services/business/config/kit-config.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { LOGIN_NO_401, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { DetalheGavetaComponent } from '@shared/components/detalhe/detalhe-gaveta.component';
import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from '@shared/components/base-config/base-config-table.component';
import { ConfigSimplesBase } from '@shared/components/config-dialogo/config-simples.base';
import { CampoOrdemComponent, RodapeDialogoComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ESTILOS_FORMULARIO } from '@shared/components/config-dialogo/formulario-config';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { fraseDeForca } from '@shared/kits/forca-que-carrega';
import { PrecoComponent } from '@shared/preco/preco.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

const PESO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
/** O mesmo teto do servidor */
const MAXIMO_DE_PECAS = 40;

/** Kits de aventureiro: conjuntos de itens que se entregam de uma vez */
@Component({
  selector: 'app-kits-config',
  standalone: true,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    TextareaModule,
    AjudaComponent,
    BaseConfigTableComponent,
    DetalheGavetaComponent,
    CampoOrdemComponent,
    RodapeDialogoComponent,
    IconeItemComponent,
    PrecoComponent,
  ],
  providers: [ConfirmationService],
  styles: [ESTILOS_FORMULARIO, `
    .nome-do-kit { vertical-align: middle; }
    /* Sobra lugar para a seta: nome de duas linhas não a joga para baixo */
    @media (max-width: 767px) {
      .nome-do-kit { max-width: calc(100% - 24px); }
    }
  `],
  template: `
    @if (!hasGame()) {
      <p-message severity="warn" styleClass="mb-3 w-full">
        Selecione um jogo no cabeçalho para gerenciar Kits de aventureiro.
      </p-message>
    }

    <div class="flex align-items-start">
    <app-base-config-table
      [comDetalhe]="true"
      [abertoId]="detalheId()"
      (onDetalhe)="abrirDetalhe($event)"
      titulo="Kits de aventureiro"
      ajuda="config.kit.tela"
      subtitulo="Conjuntos de itens que o personagem recebe de uma vez."
      labelNovo="Criar kit"
      mensagemVazio="Nenhum kit ainda"
      apoioVazio="Junte itens do catálogo para entregar tudo de uma vez."
      [items]="linhas()"
      [columns]="columns()"
      [canReorder]="false"
      [rowsPerPage]="10"
      (onCreate)="openDrawer()"
      (onEdit)="openDrawer($event)"
      (onDelete)="confirmDelete($event.id!)"
      (onSearch)="searchQuery.set($event)"
    >
      <ng-template #customCell let-item let-col="col">
        @if (col.field === 'nome') {
          <span class="nome-do-kit inline-flex align-items-center gap-2">
            <app-icone-item [icone]="item.icone" />
            <span style="overflow-wrap: anywhere">{{ item.nome }}</span>
          </span>
        } @else if (col.field === 'preco' && item.valorTotal !== null) {
          <app-preco [valor]="item.valorTotal" [moedas]="moedas()" />
        }
      </ng-template>
    </app-base-config-table>

    <app-detalhe-gaveta
      [editando]="drawerVisible()"
      tipo="kit"
      [jogoId]="currentGameId()"
      [linhas]="detalheAberto()?.linhas ?? []"
      [itens]="items()"
      [daTela]="{ atributoCarga: atributoCarga() }"
      [indice]="detalheAberto()?.indice ?? null"
      [podeEditar]="true"
      [moedas]="moedas()"
      (indiceMudou)="irNoDetalhe($event)"
      (editar)="openDrawer($event)"
      (fechou)="fecharDetalhe()"
    />
    </div>

    <p-dialog
      #dialogo
      [visible]="drawerVisible()"
      (visibleChange)="onDrawerVisibleChange($event)"
      [header]="editMode() ? 'Editar kit' : 'Novo kit'"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: '38rem', maxWidth: '95vw' }"
    >
      <form [formGroup]="form" (ngSubmit)="save()">
        <button type="submit" hidden aria-hidden="true"></button>
        <div class="flex flex-column gap-3">
          <div class="flex flex-column gap-2">
            <label for="nome" class="font-semibold">Nome <span class="obrigatorio">*</span></label>
            <input #primeiroCampo pInputText id="nome" formControlName="nome" placeholder="Ex: Kit do viajante"
              maxlength="100" autocomplete="off" />
            @if (erro('nome', 'o nome'); as mensagem) {
              <small class="erro-campo" role="alert">{{ mensagem }}</small>
            }
            @if (erroSalvar(); as mensagem) {
              <small class="erro-campo" role="alert">{{ mensagem }}</small>
            }
          </div>

          <div class="flex flex-column gap-2">
            <label for="descricao" class="font-semibold">Descrição</label>
            <textarea pTextarea id="descricao" formControlName="descricao" [rows]="2" [autoResize]="true"
              maxlength="500" placeholder="Opcional"></textarea>
          </div>

          <section class="flex flex-column gap-2">
            <h3 class="text-xl font-semibold m-0">Peças</h3>
            <p-select
              inputId="kit-item"
              ariaLabel="Adicionar item ao kit"
              placeholder="Buscar item para adicionar"
              styleClass="w-full"
              appendTo="body"
              [options]="itens()"
              optionLabel="nome"
              optionValue="id"
              [filter]="true"
              filterBy="nome"
              [virtualScroll]="itens().length > 50"
              [virtualScrollItemSize]="44"
              [ngModel]="escolhido()"
              [ngModelOptions]="{ standalone: true }"
              (onChange)="adicionar($event.value)"
              emptyMessage="Nenhum item cadastrado"
              emptyFilterMessage="Nenhum item com esse nome"
            />
            <ul class="list-none p-0 m-0">
              @for (linha of pecasNaTela(); track linha.itemConfigId; let primeiro = $first, ultimo = $last) {
                <li class="py-2 border-bottom-1 surface-border" [id]="'peca-' + linha.itemConfigId" tabindex="-1">
                  <div class="flex align-items-center gap-2">
                    <app-icone-item [imagem]="linha.imagem" [icone]="linha.icone" [categoria]="linha.categoria" />
                    <span class="flex-1 min-w-0 font-semibold" style="overflow-wrap: anywhere">{{ linha.nome }}</span>
                    <p-button icon="pi pi-arrow-up" severity="secondary" [text]="true" type="button"
                      [style]="{ minWidth: '44px', minHeight: '44px' }" [ariaLabel]="'Subir ' + linha.nome"
                      [disabled]="primeiro" (onClick)="mover(linha.itemConfigId, -1)" />
                    <p-button icon="pi pi-arrow-down" severity="secondary" [text]="true" type="button"
                      [style]="{ minWidth: '44px', minHeight: '44px' }" [ariaLabel]="'Descer ' + linha.nome"
                      [disabled]="ultimo" (onClick)="mover(linha.itemConfigId, 1)" />
                  </div>
                  <div class="flex align-items-center gap-3">
                    <p-inputnumber
                      [inputId]="'qtd-' + linha.itemConfigId"
                      [ariaLabel]="'Quantidade de ' + linha.nome"
                      [ngModel]="linha.quantidade"
                      [ngModelOptions]="{ standalone: true }"
                      (onInput)="definirQuantidade(linha.itemConfigId, $event.value)"
                      (ngModelChange)="definirQuantidade(linha.itemConfigId, $event)"
                      [min]="1"
                      [max]="99"
                      [showButtons]="true"
                      buttonLayout="horizontal"
                      incrementButtonIcon="pi pi-plus"
                      decrementButtonIcon="pi pi-minus"
                      inputmode="numeric"
                      [inputStyle]="{ width: '4rem', 'text-align': 'center', 'min-height': '44px' }"
                    />
                    <p-button label="Remover" severity="secondary" [text]="true" type="button" class="ml-auto"
                      [style]="{ minHeight: '44px' }" [ariaLabel]="'Remover ' + linha.nome"
                      (onClick)="remover(linha.itemConfigId)" />
                  </div>
                </li>
              }
            </ul>
          </section>

          <div class="flex flex-column gap-1" aria-live="polite">
            @if (comPeso()) {
              <span>Peso: {{ pesoTexto(pesoTotal()) }} kg</span>
            }
            @if (semPreco(); as peca) {
              <span>Preço: falta o valor de {{ peca.nome }}</span>
            } @else {
              <span>Preço: <app-preco [valor]="precoTotal()" [moedas]="moedas()" /></span>
            }
            @if (fraseDeForca(); as frase) {
              <span class="flex align-items-center gap-1">
                {{ frase }}
                <app-ajuda chave="config.kit.forca" />
              </span>
            }
          </div>

          @if (soMestre(); as frase) {
            <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ frase }}</p-message>
          }

          <app-campo-ordem [controle]="controleDaOrdem" [minimo]="ordemMinima" [editando]="editMode()" />
        </div>
      </form>

      <ng-template #footer>
        <app-rodape-dialogo item="kit" [editando]="editMode()" [salvando]="saving()"
          [bloqueio]="motivoDoBloqueio()" (salvar)="save()" (criarOutro)="salvarECriarOutro()"
          (cancelar)="cancelar()" />
      </ng-template>
    </p-dialog>

    <p-confirmDialog />
  `,
})
export class KitsConfigComponent extends ConfigSimplesBase<KitConfig, KitConfigService> {
  protected service = inject(KitConfigService);
  private readonly configApi = inject(ConfigApiService);
  private readonly itemService = inject(ItemConfigService);
  private readonly partes = inject(PartesJogoService);

  protected readonly itens = signal<ItemConfigResumo[]>([]);
  private readonly raridades = signal<RaridadeItemConfig[]>([]);
  protected readonly moedas = signal<MoedaConfig[]>([]);
  protected readonly atributoCarga = signal<AtributoConfig | null>(null);
  protected readonly pecas = signal<PecaDoKitDto[]>([]);
  private readonly emEdicao = signal<KitConfig | null>(null);
  protected readonly erroSalvar = signal<string | null>(null);
  /** Sempre volta a vazio: a busca serve para adicionar */
  protected readonly escolhido = signal<number | null>(null);

  protected readonly comPeso = computed(() => this.partes.ligada('PESO_CARGA', this.currentGameId()));

  protected readonly columns = computed<ConfigTableColumn[]>(() => [
    { field: 'nome', header: 'Nome' },
    { field: 'quantas', header: 'Peças' },
    ...(this.comPeso() ? [{ field: 'peso', header: 'Peso' }] : []),
    { field: 'preco', header: 'Preço' },
  ]);

  protected readonly linhas = computed(() => {
    const busca = comparavel(this.searchQuery());
    return this.items()
      .filter((k) => !busca || comparavel(k.nome).includes(busca))
      .map((k) => ({
        ...k,
        quantas: k.pecas.reduce((soma, p) => soma + p.quantidade, 0),
        peso: `${PESO.format(k.pesoTotal)}\u00a0kg`,
        // Com total, a célula mostra o preço por moeda
        preco: k.pecas.some((p) => p.valor != null) ? 'Incompleto' : '—',
      }));
  });

  /** Cada peça com o item do catálogo; fora dele, o que o kit gravado disse */
  protected readonly pecasNaTela = computed(() => {
    const porId = new Map(this.itens().map((i) => [i.id, i]));
    const gravadas = new Map(this.emEdicao()?.pecas.map((p) => [p.itemConfigId, p]));
    return this.pecas().map(({ itemConfigId, quantidade }) => {
      const item = porId.get(itemConfigId);
      const antes = gravadas.get(itemConfigId);
      return {
        itemConfigId,
        quantidade,
        nome: item?.nome ?? antes?.nome ?? '(excluído)',
        icone: item?.icone ?? antes?.icone,
        imagem: item?.imagem ?? antes?.imagem,
        categoria: item?.categoria,
        peso: item?.peso ?? antes?.peso ?? 0,
        valor: item ? (item.valor ?? null) : (antes?.valor ?? null),
        raridadeId: item?.raridadeId,
        raridadeNome: item?.raridadeNome,
      };
    });
  });

  protected readonly pesoTotal = computed(() =>
    this.pecasNaTela().reduce((soma, p) => soma + p.peso * p.quantidade, 0),
  );

  protected readonly semPreco = computed(() => this.pecasNaTela().find((p) => p.valor === null));

  protected readonly precoTotal = computed(() =>
    this.pecasNaTela().reduce((soma, p) => soma + (p.valor ?? 0) * p.quantidade, 0),
  );

  protected readonly fraseDeForca = computed(() =>
    this.comPeso() ? fraseDeForca(this.atributoCarga(), this.pesoTotal()) : '',
  );

  protected readonly soMestre = computed(() => {
    const fechadas = new Set(this.raridades().filter((r) => !r.podeJogadorAdicionar).map((r) => r.id));
    const peca = this.pecasNaTela().find((p) => p.raridadeId !== undefined && fechadas.has(p.raridadeId));
    return peca ? `Só o Mestre pode entregar este kit: ${peca.nome} é ${peca.raridadeNome}.` : '';
  });

  protected pesoTexto(peso: number): string {
    return PESO.format(peso);
  }

  protected override dadosDeApoio(jogoId: number) {
    return forkJoin({
      itens: this.itemService.loadItems(),
      raridades: this.configApi.listRaridadesItem(jogoId),
      moedas: this.configApi.listMoedas(jogoId),
      atributos: this.configApi.listAtributos(jogoId),
      // Sem as regras só a frase da força some
      regras: this.partes.ler(jogoId).pipe(catchError(() => of(null))),
    }).pipe(
      tap((r) => {
        this.itens.set(r.itens);
        this.raridades.set(r.raridades);
        this.moedas.set(r.moedas);
        this.atributoCarga.set(r.atributos.find((a) => a.id === r.regras?.atributoCargaId) ?? null);
      }),
    );
  }

  protected override limparDadosDeApoio(): void {
    this.itens.set([]);
    this.raridades.set([]);
    this.moedas.set([]);
    this.atributoCarga.set(null);
  }

  protected adicionar(itemId: number | null): void {
    if (itemId === null) return;
    this.escolhido.set(itemId);
    queueMicrotask(() => this.escolhido.set(null));
    if (this.pecas().some((p) => p.itemConfigId === itemId)) {
      const linha = document.getElementById(`peca-${itemId}`);
      linha?.scrollIntoView?.({ block: 'nearest' });
      // O select devolve o foco a si mesmo ao fechar
      setTimeout(() => linha?.focus());
      return;
    }
    this.pecas.update((p) => [...p, { itemConfigId: itemId, quantidade: 1 }]);
    this.form.markAsDirty();
  }

  /** Fora de 1 a 99 (ou campo vazio) fica a quantidade de antes */
  protected definirQuantidade(itemId: number, valor: string | number | null | undefined): void {
    if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < 1 || valor > 99) return;
    this.pecas.update((pecas) => pecas.map((p) => (p.itemConfigId === itemId ? { ...p, quantidade: valor } : p)));
  }

  protected remover(itemId: number): void {
    this.pecas.update((p) => p.filter((x) => x.itemConfigId !== itemId));
    this.form.markAsDirty();
  }

  protected mover(itemId: number, passo: -1 | 1): void {
    this.pecas.update((pecas) => {
      const de = pecas.findIndex((p) => p.itemConfigId === itemId);
      const para = de + passo;
      if (de < 0 || para < 0 || para >= pecas.length) return pecas;
      const nova = [...pecas];
      [nova[de], nova[para]] = [nova[para], nova[de]];
      return nova;
    });
    this.form.markAsDirty();
  }

  protected override foraDoFormulario(): unknown {
    return this.pecas();
  }

  override openDialog(item?: KitConfig): void {
    super.openDialog(item);
    this.erroSalvar.set(null);
    this.emEdicao.set(item ?? null);
    this.pecas.set(item?.pecas.map(({ itemConfigId, quantidade }) => ({ itemConfigId, quantidade })) ?? []);
  }

  protected getEntityName(): string { return 'Kit'; }
  protected getEntityNamePlural(): string { return 'Kits de aventureiro'; }

  protected buildForm(): FormGroup {
    return this.fb.group({
      nome: [''],
      descricao: ['', [Validators.maxLength(500)]],
      ordemExibicao: [null],
    });
  }

  protected override validadoresDoNome(): ValidatorFn[] {
    return [Validators.maxLength(100)];
  }

  protected override motivoDoBloqueio(): string | null {
    if (this.pecas().length === 0) return 'Adicione ao menos uma peça.';
    return this.pecas().length > MAXIMO_DE_PECAS ? `O kit leva no máximo ${MAXIMO_DE_PECAS} peças.` : null;
  }

  protected override montarDados(): Record<string, unknown> {
    const { nome, descricao } = this.form.value;
    const icone = this.emEdicao()?.icone;
    return {
      nome: nome.trim(),
      descricao: descricao?.trim() ?? '',
      ...(icone ? { icone } : {}),
      ordemExibicao: super.montarDados()['ordemExibicao'],
      pecas: this.pecas(),
    };
  }

  /** O erro aparece no diálogo, embaixo do nome, e não em toast */
  protected override enviar(dados: Record<string, unknown>): Observable<KitConfig> {
    this.erroSalvar.set(null);
    const contexto = new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true).set(LOGIN_NO_401, true);
    const dto = dados as unknown as CreateKitDto;
    if (!this.editMode()) return this.configApi.createKit({ ...dto, jogoId: this.currentGameId()! }, contexto);
    const id = this.currentEditId()!;
    return this.service.conferindo(id, dados, () => this.configApi.updateKit(id, dto, contexto));
  }

  protected override aoFalhar(erro: unknown, noDialogo: boolean): void {
    // Quem conferiu já avisou
    if (erro instanceof EdicaoAtrasada) return;
    const mensagem = (erro as HttpErrorResponse)?.error?.message ?? 'Não foi possível salvar o kit. Tente de novo.';
    if (noDialogo) this.erroSalvar.set(mensagem);
    else this.toastService.error(mensagem, 'Erro ao salvar');
  }

  protected override mensagemDeExclusao(item: KitConfig | undefined): string {
    return `Tem certeza que deseja excluir o kit ${item?.nome ?? ''}? O que já está nas mochilas fica.`;
  }
}
