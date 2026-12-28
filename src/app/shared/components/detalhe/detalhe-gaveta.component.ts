import {
  ChangeDetectionStrategy, Component, DOCUMENT, ElementRef, Injector, afterRenderEffect, computed, effect, inject,
  input, linkedSignal, output, signal, untracked, viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DadosRegras } from '@core/services/regras/regras-jogo.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { ClassePersonagem, Raca } from '@core/models/config.models';
import { AptidaoConfig } from '@core/models/aptidao-config.model';
import { DadoProspeccaoConfig } from '@core/models/config.models';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ItemConfigResponse, ItemConfigResumo } from '@core/models/item-config.model';
import { KitConfig } from '@core/models/kit-config.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { GAVETA } from '@shared/gaveta/gaveta';
import { passosNoVoltar } from '@shared/voltar-fecha/passos-no-voltar';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { VoltarFechaService } from '@shared/voltar-fecha/voltar-fecha.service';
import { AberturaDoDetalhe } from './abertura-automatica';
import { TelaCelular } from '../barra-acoes/tela-celular.service';
import { DetalheConteudoComponent } from './detalhe-conteudo.component';
import { detalheAtributo } from './detalhe-atributo';
import { detalheBadalar } from './detalhe-badalar';
import { detalheTipoAptidao } from './detalhe-tipo-aptidao';
import { detalheBonus } from './detalhe-bonus';
import { detalheNivel } from './detalhe-nivel';
import { detalhePontosVantagem } from './detalhe-pontos-vantagem';
import { detalheCategoria } from './detalhe-categoria';
import { detalheMembro } from './detalhe-membro';
import { detalheCondicao } from './detalhe-condicao';
import { detalheMoeda } from './detalhe-moeda';
import { detalheNpcDificuldade } from './detalhe-npc-dificuldade';
import { detalheCompanheiroModelo } from './detalhe-companheiro-modelo';
import { detalheRaridade } from './detalhe-raridade';
import { detalheTipoItem } from './detalhe-tipo-item';
import { detalheAptidao } from './detalhe-aptidao';
import { detalheSimples } from './detalhe-simples';
import { detalheClasse } from './detalhe-classe';
import { detalheHabilidade } from './detalhe-habilidade';
import { detalheItem } from './detalhe-item';
import { detalheKit } from './detalhe-kit';
import { detalheRaca } from './detalhe-raca';
import { detalheVantagem } from './detalhe-vantagem';
import { ContextoDetalhe, DadosDaTela, Detalhe, Ligacao, TipoDetalhe } from './detalhe.model';
import { FonteDetalheService } from './fonte-detalhe.service';

type Montador = (registro: any, contexto: ContextoDetalhe) => Detalhe;

/** Tipo sem montador não vira ligação */
const MONTADORES: Partial<Record<TipoDetalhe, Montador>> = {
  vantagem: (r: VantagemConfig, c) => detalheVantagem(r, c),
  raca: (r: Raca, c) => detalheRaca(r, c),
  classe: (r: ClassePersonagem, c) => detalheClasse(r, c),
  item: (r: ItemConfigResumo, c) => detalheItem(r, c),
  kit: (r: KitConfig, c) => detalheKit(r, c),
  habilidade: (r: HabilidadeConfig, c) => detalheHabilidade(r, c),
  badalar: (r, c) => detalheBadalar(r, c),
  atributo: (r, c) => detalheAtributo(r, c),
  tipoAptidao: (r, c) => detalheTipoAptidao(r, c),
  bonus: (r, c) => detalheBonus(r, c),
  nivel: (r, c) => detalheNivel(r, c),
  categoria: (r, c) => detalheCategoria(r, c),
  condicao: (r, c) => detalheCondicao(r, c),
  npcDificuldade: (r, c) => detalheNpcDificuldade(r, c),
  companheiroModelo: (r, c) => detalheCompanheiroModelo(r, c),
  pontosVantagem: (r) => detalhePontosVantagem(r),
  membro: (r) => detalheMembro(r),
  moeda: (r) => detalheMoeda(r),
  raridade: (r) => detalheRaridade(r),
  tipoItem: (r) => detalheTipoItem(r),
  aptidao: (r: AptidaoConfig) => detalheAptidao(r),
  prospeccao: (r: DadoProspeccaoConfig) => detalheSimples(r, [`D${r.numeroFaces}`]),
  genero: (r) => detalheSimples(r),
  indole: (r) => detalheSimples(r),
  presenca: (r) => detalheSimples(r),
};

/** A tela de Configurações de cada tipo que é alvo de ligação */
const CADASTRO: Partial<Record<TipoDetalhe, string>> = {
  vantagem: 'vantagens', badalar: 'badalares', raca: 'racas', classe: 'classes', aptidao: 'aptidoes',
  tipoAptidao: 'tipos-aptidao', item: 'itens', habilidade: 'habilidades', condicao: 'condicoes',
};

/** O que o registro não traz e é pedido à parte */
interface Extra { itemCompleto?: ItemConfigResponse | null; comecaCom?: string[]; }

/** Onde o pacote de regras guarda cada tipo, para abrir as ligações */
function registroDe(dados: DadosRegras | null, { tipo, id }: Ligacao): { id: number; nome: string } | undefined {
  // Só estes são alvo de ligação
  const listas: Partial<Record<TipoDetalhe, { id: number; nome: string }[] | undefined>> = {
    vantagem: dados?.vantagens,
    badalar: dados?.badalares as { id: number; nome: string }[] | undefined,
    raca: dados?.racas,
    classe: dados?.classes,
    aptidao: dados?.aptidoes,
    tipoAptidao: dados?.tiposAptidao,
    item: dados?.itens as ItemConfigResumo[] | undefined,
    habilidade: dados?.habilidades as HabilidadeConfig[] | undefined,
    condicao: dados?.condicoes as { id: number; nome: string }[] | undefined,
  };
  const lista = listas[tipo];
  return lista?.find((r) => r.id === id);
}

/**
 * Detalhe só de leitura de um cadastro. Abaixo de 1440 px é uma gaveta; a partir daí,
 * uma coluna ao lado da lista, sem máscara e sem entrada no "voltar".
 */
@Component({
  selector: 'app-detalhe-gaveta',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VOLTAR_FECHA, GAVETA, ButtonModule, NgTemplateOutlet, DetalheConteudoComponent],
  styles: `
    :host { display: contents; }
    /* Ao lado da lista a imagem acompanha o texto; nos outros lugares continua centrada */
    .painel ::ng-deep app-detalhe-cadastro img { margin-inline: 0; }
    /* Cresce só com o que a lista não usa (ela tem prioridade no flex): sem buraco entre as duas */
    .painel {
      flex: 1 0 448px;
      min-width: 0;
      max-width: 720px;
      /* Par do margin-left da lista estreita: os dois juntos, no meio */
      margin-right: auto;
      /* A mesma superfície de cartão da lista ao lado */
      background: var(--app-surface-card);
      position: sticky;
      top: var(--topo-altura, 0px);
      /* O 1rem é o respiro acima da lista: sem ele o rodapé passava do fim da tela */
      height: calc(100dvh - var(--topo-altura, 0px) - 1rem);
    }
    h2 { overflow-wrap: anywhere; }
  `,
  template: `
    @if (!aoLado()) {
      <!-- Encolheu com o que abriu sozinho: fecha sem passar pela gaveta -->
      @if (!abertura.sozinho()) {
      <p-drawer
        [position]="tela.celular() ? 'bottom' : 'right'"
        [style]="tela.celular() ? { height: 'auto', maxHeight: '85dvh' } : { width: '448px' }"
        ariaCloseLabel="Fechar"
        appendTo="body"
        [blockScroll]="true"
        [visible]="aberta()"
        (visibleChange)="$event || fechou.emit()"
      >
        <ng-template #header><ng-container *ngTemplateOutlet="titulo" /></ng-template>
        <ng-container *ngTemplateOutlet="corpo" />
        <ng-template #footer><ng-container *ngTemplateOutlet="rodape" /></ng-template>
      </p-drawer>
      }
    } @else if (aberta()) {
      <aside class="painel flex flex-column ml-3 px-3 border-1 surface-border border-round" aria-label="Detalhe">
        <div class="flex align-items-start gap-2 py-3">
          <ng-container *ngTemplateOutlet="titulo" />
          <!-- No monitor grande ele reabriria sozinho -->
          @if (!tela.muitoLarga()) {
            <p-button
              icon="pi pi-times"
              severity="secondary"
              [text]="true"
              [rounded]="true"
              ariaLabel="Fechar"
              (onClick)="fecharPainel()"
            />
          }
        </div>
        <div class="rolagem-detalhe flex-1 overflow-y-auto pb-3"><ng-container *ngTemplateOutlet="corpo" /></div>
        <div class="py-3 border-top-1 surface-border"><ng-container *ngTemplateOutlet="rodape" /></div>
      </aside>
    }

    <ng-template #titulo>
      <div class="flex-1 min-w-0 flex flex-column align-items-start gap-1">
        @if (nomeAnterior(); as anterior) {
          <p-button [label]="'Voltar para ' + anterior" icon="pi pi-angle-left" [text]="true" (onClick)="voltar()" />
        }
        @if (detalhe(); as d) {
          <h2 #cabeca tabindex="-1" class="text-2xl font-semibold m-0">{{ d.nome }}</h2>
          @if (d.apoio.length || d.cor) {
            <p class="flex align-items-center gap-2 text-sm text-color-secondary m-0">
              @if (d.cor) {
                <span class="border-round border-1 surface-border" aria-hidden="true" style="width: 12px; height: 12px" [style.background]="d.cor"></span>
              }
              {{ d.apoio.join(' · ') }}
            </p>
          }
        }
      </div>
    </ng-template>

    <ng-template #corpo>
      <div #miolo>
        <app-detalhe-conteudo [detalhe]="detalhe()" [comLigacoes]="true" (abrir)="abrir($event)" />
        @if (extra().itemCompleto === null) {
          <div class="flex flex-column align-items-start gap-2 mt-3" role="alert">
            <span>Não foi possível carregar o que o item faz e os requisitos.</span>
            <p-button label="Tentar de novo" icon="pi pi-refresh" severity="secondary" [outlined]="true" (onClick)="tentarDeNovo()" />
          </div>
        }
        @if (falhou()) {
          <div class="flex flex-column align-items-start gap-2 mt-3" role="alert">
            <span>Não foi possível carregar as ligações.</span>
            <p-button label="Tentar de novo" icon="pi pi-refresh" severity="secondary" [outlined]="true" (onClick)="tentarDeNovo()" />
          </div>
        }
      </div>
    </ng-template>

    <ng-template #rodape>
      @if (pilha().length && podeEditar()) {
        <p-button label="Editar" icon="pi pi-pencil" severity="secondary" [outlined]="true" [fluid]="true"
          (onClick)="editarLigacao($event)" />
      } @else if (!pilha().length && aberta()) {
        <div class="flex align-items-center gap-2 w-full">
          <p-button icon="pi pi-angle-left" severity="secondary" [text]="true" [rounded]="true" ariaLabel="Anterior"
            [disabled]="indice() === 0" (onClick)="passo(-1)" />
          <span class="text-sm text-color-secondary">{{ (indice() ?? 0) + 1 }} de {{ linhas().length }}</span>
          <p-button icon="pi pi-angle-right" severity="secondary" [text]="true" [rounded]="true" ariaLabel="Próximo"
            [disabled]="indice() === linhas().length - 1" (onClick)="passo(1)" />
          @if (podeEditar()) {
            <p-button label="Editar" icon="pi pi-pencil" class="ml-auto" severity="secondary" [outlined]="true" (onClick)="pedirEdicao($event)" />
          }
        </div>
      }
    </ng-template>
  `,
})
export class DetalheGavetaComponent {
  jogoId = input<number | null | undefined>(null);
  tipo = input<TipoDetalhe>('vantagem');
  /** A lista como estava na tela ao abrir: dá a ordem de "anterior" e "próximo" */
  linhas = input<any[]>([]);
  /** Os registros de agora, sem enfeite: é deles que o detalhe é montado */
  itens = input<any[]>([]);
  indice = input<number | null>(null);
  podeEditar = input(false);
  /** O diálogo de edição da tela está aberto */
  editando = input(false);
  moedas = input<MoedaConfig[]>([]);
  daTela = input<DadosDaTela>();
  /** Fora de uma lista de cadastro: gaveta em qualquer largura, por cima do que está aberto */
  sobreposta = input(false);
  /** Quem lê é jogador: o que só o Mestre sabe fica sem nome */
  jogador = input(false);

  /** Para a tela com edição aberta perguntar antes de se sair dela */
  antesDeIr = input<(ir: () => void) => void>((ir) => ir());

  indiceMudou = output<number>();
  editar = output<any>();
  fechou = output<void>();

  protected readonly tela = inject(TelaCelular);
  protected readonly aoLado = computed(() => this.tela.larga() && !this.sobreposta());
  protected readonly abertura = inject(AberturaDoDetalhe);
  private readonly document = inject(DOCUMENT);
  private readonly fonte = inject(FonteDetalheService);
  private readonly partes = inject(PartesJogoService);
  private readonly injector = inject(Injector);

  private readonly idDaLinha = computed<number | null>(() => {
    const indice = this.indice();
    return indice === null ? null : (this.linhas()[indice]?.id ?? null);
  });
  private readonly raiz = computed(() => this.itens().find((i) => i.id === this.idDaLinha()));
  protected readonly aberta = computed(() => !!this.raiz());

  /** Ligações seguidas a partir do registro da lista */
  protected readonly pilha = linkedSignal<number | null, Ligacao[]>({
    source: this.idDaLinha,
    computation: () => [],
  });

  private readonly dados = signal<DadosRegras | null>(null);
  protected readonly falhou = signal(false);
  private readonly tentativa = signal(0);

  private readonly contexto = computed<ContextoDetalhe>(() => {
    const jogoId = this.jogoId();
    return {
      dados: this.dados(),
      porNivel: this.partes.modoCusto(jogoId) === 'POR_NIVEL',
      ligada: (parte) => this.partes.ligada(parte, jogoId),
      podeEditar: this.podeEditar(),
      jogador: this.jogador(),
      moedas: this.moedas().length ? this.moedas() : ((this.dados() as { moedas?: MoedaConfig[] } | null)?.moedas ?? []),
      tela: this.daTela(),
      ...this.extra(),
    };
  });

  private readonly tipoAtual = computed(() => this.pilha().at(-1)?.tipo ?? this.tipo());
  protected readonly extra = signal<Extra>({});

  private readonly registro = computed(() => {
    const ligacao = this.pilha().at(-1);
    return ligacao ? registroDe(this.dados(), ligacao) : this.raiz();
  });

  protected readonly detalhe = computed<Detalhe | null>(() => {
    const registro = this.registro();
    const montar = MONTADORES[this.tipoAtual()];
    if (!registro || !montar) return null;
    const detalhe = montar(registro, this.contexto());
    return {
      ...detalhe,
      secoes: detalhe.secoes.map((s) => ({
        ...s,
        linhas: s.linhas?.map((l) =>
          l.ligacao && !this.abre(l.ligacao) ? { texto: l.texto, desenho: l.desenho } : l,
        ),
      })),
    };
  });

  protected readonly nomeAnterior = computed(() => {
    const pilha = this.pilha();
    if (!pilha.length) return '';
    const antes = pilha.at(-2);
    return (antes ? registroDe(this.dados(), antes) : this.raiz())?.nome ?? '';
  });

  private readonly cabeca = viewChild<ElementRef<HTMLElement>>('cabeca');
  private readonly miolo = viewChild<ElementRef<HTMLElement>>('miolo');
  private mostrado = '';
  /** O "Editar" do painel que abriu o diálogo */
  private botaoEditar: HTMLElement | null = null;
  /** Lido no toque: se o botão sumir, já não se chega ao painel por ele */
  private painel: Element | null = null;
  private toqueAtendido = 0;

  constructor() {
    // Ao lado da lista o painel não entra no "voltar"
    passosNoVoltar(() => (this.aberta() && !this.aoLado() ? this.pilha().length : 0), () => this.voltar());

    // Cada abertura relê: o guardado fica velho logo depois de uma edição
    effect((limpar) => {
      const jogoId = this.jogoId();
      const aberta = this.aberta();
      this.tentativa();
      if (!jogoId || !aberta) return;
      const leitura = untracked(() => {
        this.falhou.set(false);
        return this.fonte.regras(jogoId).subscribe({
          next: (dados) => this.dados.set(dados),
          complete: () => this.falhou.set(!this.dados()),
        });
      });
      limpar(() => leitura.unsubscribe());
    });

    // O painel fica aberto durante a edição: ao fechar o diálogo, relê
    let editava = false;
    effect(() => {
      const editando = this.editando();
      if (editava && !editando) {
        untracked(() => this.tentarDeNovo());
        this.devolverFocoDaEdicao();
      }
      editava = editando;
    });

    // Item inteiro e "Começa com" vêm à parte, de novo a cada registro novo
    effect((limpar) => {
      const jogoId = this.jogoId();
      const tipo = this.tipoAtual();
      const id = (this.registro() as { id: number } | undefined)?.id;
      this.tentativa();
      this.extra.set({});
      if (!jogoId || id === undefined) return;
      const pedido = untracked(() => {
        if (tipo === 'item') {
          return this.fonte.item(jogoId, id).subscribe({
            next: (itemCompleto) => this.extra.set({ itemCompleto }),
            error: () => this.extra.set({ itemCompleto: null }),
          });
        }
        if (tipo !== 'raca' && tipo !== 'classe') return null;
        // Falhou: a seção some, sem aviso
        return this.fonte.comecaCom(tipo, id).subscribe({
          next: (comecaCom) => this.extra.set({ comecaCom }),
          error: () => this.extra.set({}),
        });
      });
      limpar(() => pedido?.unsubscribe());
    });

    // Registro apagado em outro aparelho fecha
    effect(() => {
      const apagado =
        (this.indice() !== null && !this.raiz()) ||
        (this.pilha().length > 0 && !this.registro());
      if (apagado) untracked(() => this.fechou.emit());
    });

    // Conteúdo trocado: volta ao topo e o título anuncia a troca
    afterRenderEffect(() => {
      const chave = this.aberta()
        ? [this.idDaLinha(), ...this.pilha().map((l) => `${l.tipo}:${l.id}`)].join('/')
        : '';
      const cabeca = this.cabeca()?.nativeElement;
      const toque = this.abertura.toques();
      const mesmo = chave === this.mostrado;
      if ((mesmo && toque === this.toqueAtendido) || (chave && !cabeca)) return;
      this.mostrado = chave;
      this.toqueAtendido = toque;
      if (!chave) return;
      const rolagem = this.miolo()?.nativeElement.closest('.p-drawer-content, .rolagem-detalhe');
      if (rolagem && !mesmo) rolagem.scrollTop = 0;
      if (this.abertura.semFoco) {
        this.abertura.semFoco = false;
        return;
      }
      cabeca!.focus({ preventScroll: true });
    });
  }

  private abre(ligacao: Ligacao): boolean {
    return !!MONTADORES[ligacao.tipo] && !!registroDe(this.dados(), ligacao);
  }

  /** Quem já está no caminho é uma volta: vantagem → raça → vantagem não cresce */
  protected abrir(ligacao: Ligacao): void {
    const mesma = (l: Ligacao) => l.tipo === ligacao.tipo && l.id === ligacao.id;
    if (mesma({ tipo: this.tipo(), id: this.idDaLinha()! })) {
      this.pilha.set([]);
      return;
    }
    const posicao = this.pilha().findIndex(mesma);
    this.pilha.update((p) => (posicao < 0 ? [...p, ligacao] : p.slice(0, posicao + 1)));
  }

  /** A gaveta devolve o foco sozinha; o painel devolve ao nome da linha aberta */
  protected fecharPainel(): void {
    this.document.querySelector<HTMLElement>('[aria-current="true"] button')?.focus({ preventScroll: true });
    this.fechou.emit();
  }

  protected voltar(): void {
    this.pilha.update((p) => p.slice(0, -1));
  }

  protected passo(passo: -1 | 1): void {
    this.indiceMudou.emit(this.indice()! + passo);
  }

  /** Depois de o diálogo sair; quem já foi para outro lugar fica nele */
  private devolverFocoDaEdicao(): void {
    const botao = this.botaoEditar;
    if (!botao) return;
    this.botaoEditar = null;
    const painel = this.painel;
    setTimeout(() => {
      const ativo = this.document.activeElement;
      if (ativo && ativo !== this.document.body && !ativo.closest('.p-dialog')) return;
      (botao.isConnected ? botao : painel?.querySelector('h2'))?.focus({ preventScroll: true });
    });
  }

  protected tentarDeNovo(): void {
    this.tentativa.update((n) => n + 1);
  }

  /** O da própria lista abre aqui mesmo; o de outro cadastro, na tela dele */
  protected editarLigacao(evento: Event): void {
    const ligado = this.registro() as { id: number; nome: string };
    const tipo = this.tipoAtual();
    const daLista = !this.sobreposta() && tipo === this.tipo() && this.itens().find((i) => i.id === ligado.id);
    if (daLista) {
      this.pedirEdicao(evento, daLista);
      return;
    }
    const voltar = this.injector.get(VoltarFechaService);
    const router = this.injector.get(Router);
    this.antesDeIr()(() => {
      voltar.fecharTudo();
      voltar.depois(() => void router.navigate(['/mestre/config', CADASTRO[tipo]], { queryParams: { busca: ligado.nome } }));
    });
  }

  /** A gaveta fecha antes, para o diálogo não abrir por cima; o painel ao lado fica */
  protected pedirEdicao(evento?: Event, registro = this.raiz()): void {
    if (this.aoLado()) {
      this.botaoEditar = (evento?.target as Element | undefined)?.closest('button') ?? null;
      this.painel = this.botaoEditar?.closest('aside') ?? null;
      this.editar.emit(registro);
      return;
    }
    this.fechou.emit();
    setTimeout(() => this.editar.emit(registro));
  }
}
