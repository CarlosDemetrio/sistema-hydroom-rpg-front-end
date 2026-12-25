import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MenuItem } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { Dialog, DialogModule } from '@openng/optimus-ui/dialog';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { Menu, MenuModule } from '@openng/optimus-ui/menu';
import { MessageModule } from '@openng/optimus-ui/message';
import { SelectModule } from '@openng/optimus-ui/select';
import { SelectButtonModule } from '@openng/optimus-ui/selectbutton';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TextareaModule } from '@openng/optimus-ui/textarea';

import { FichaHabilidade, HabilidadePropriaDto } from '@core/models/ficha-habilidade.model';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaHabilidadeService } from '@core/services/api/ficha-habilidade.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

type Modo = 'lista' | 'criar';

/** O que o personagem sabe fazer: do cadastro do jogo ou só dele. Usar é na aba Sessão. */
@Component({
  selector: 'app-ficha-habilidades',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule, AjudaComponent, ButtonModule, ConfirmDialogModule, DialogModule, EmptyStateComponent,
    InputNumberModule, InputTextModule, MenuModule, MessageModule, SelectModule, SelectButtonModule,
    SkeletonModule, TextareaModule,
  ],
  providers: [ConfirmationService],
  template: `
    @if (ligada()) {
      <section class="p-3 flex flex-column gap-2" aria-label="Habilidades">
        <div class="flex align-items-center gap-1">
          <h3 class="text-xl font-semibold m-0">Habilidades</h3>
          <app-ajuda chave="ficha.habilidades" />
        </div>
        <p class="m-0 text-sm text-color-secondary">
          O que {{ nome() || 'este personagem' }} faz na vez. Para usar em jogo, abra a aba Sessão.
        </p>

        @if (falhou()) {
          <div role="alert" class="flex flex-column align-items-start gap-2">
            <span>Não foi possível carregar as habilidades.</span>
            <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
          </div>
        } @else if (habilidades() === null) {
          <div aria-busy="true"><p-skeleton height="4rem" /></div>
        } @else {
          @if (habilidades()!.length) {
            <ul class="list-none m-0 p-0">
              @for (h of habilidades(); track h.id) {
                <li class="flex align-items-center gap-3 py-2 border-bottom-1 surface-border linha">
                  <div class="flex-1 min-w-0 quebra">
                    <span class="block text-xl font-semibold">{{ h.nome }}</span>
                    @if (h.danoEfeito || custoDe(h)) {
                      <span class="block">
                        {{ h.danoEfeito }}@if (h.danoEfeito && custoDe(h)) { · }@if (custoDe(h)) {
                          <i class="pi pi-bolt custo" aria-hidden="true"></i> {{ custoDe(h) }} de essência
                        }
                      </span>
                    }
                    @if (h.descricao) {
                      <span class="block text-sm text-color-secondary descricao">{{ h.descricao }}</span>
                    }
                    @if (h.propria) {
                      <span class="block text-sm text-color-secondary">Só deste personagem</span>
                    }
                  </div>
                  @if (podeEditar()) {
                    <p-button label="Ações" icon="pi pi-ellipsis-v" severity="secondary" [text]="true"
                      [ariaLabel]="'Ações de ' + h.nome" [loading]="tirando() === h.id"
                      (onClick)="abrirAcoes($event, h, menu)" />
                  }
                </li>
              }
            </ul>
          } @else {
            <app-empty-state icon="pi pi-bolt" message="Nenhuma habilidade"
              description="Ataques, técnicas e manobras do personagem aparecem aqui." />
          }
          @if (podeEditar()) {
            <p-button class="align-self-start" label="Adicionar habilidade" icon="pi pi-plus" severity="secondary"
              [outlined]="true" (onClick)="abrir()" />
          }
        }
      </section>
    }

    <p-menu #menu [popup]="true" appendTo="body" [model]="acoes()" />

    <p-dialog [header]="editando() === null ? 'Adicionar habilidade' : 'Editar habilidade'" [visible]="aberto()"
      (visibleChange)="aoMudarVisivel($event)" [modal]="true" [draggable]="false" [resizable]="false"
      [style]="{ width: '30rem', maxWidth: '95vw' }" appendTo="body">
      @if (aberto()) {
        <div class="flex flex-column gap-3">
          @if (editando() === null) {
            <p-selectbutton ariaLabel="De onde vem a habilidade" [options]="modos" optionLabel="rotulo"
              optionValue="id" [allowEmpty]="false" [fluid]="true" [ngModel]="modo()"
              (ngModelChange)="modo.set($event)" />
          }

          @if (modo() === 'lista') {
            @if (erroCatalogo()) {
              <div role="alert" class="flex flex-column align-items-start gap-2">
                <span>Não foi possível carregar as habilidades do jogo.</span>
                <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="lerCatalogo()" />
              </div>
            } @else {
              <div class="flex flex-column gap-2">
                <label for="habilidade-do-jogo" class="font-semibold">Habilidade</label>
                <p-select inputId="habilidade-do-jogo" class="w-full" [options]="disponiveis()" optionLabel="nome"
                  optionValue="id" placeholder="Escolha" appendTo="body" [filter]="true" filterBy="nome"
                  [loading]="catalogo() === null" emptyMessage="Este personagem já tem todas as do jogo"
                  [ngModel]="escolhidoId()" (ngModelChange)="escolhidoId.set($event)" />
              </div>
              @if (escolhida(); as h) {
                <div class="flex flex-wrap gap-3">
                  @if (h.danoEfeito) {
                    <div class="quebra">
                      <span class="block text-3xl font-bold">{{ h.danoEfeito }}</span>
                      <span class="block text-sm text-color-secondary">dano ou efeito</span>
                    </div>
                  }
                  @if (comEssencia() && h.custoEssencia) {
                    <div>
                      <span class="block text-3xl font-bold custo">{{ h.custoEssencia }}</span>
                      <span class="block text-sm text-color-secondary">de essência</span>
                    </div>
                  }
                </div>
                @if (h.descricao) {
                  <p class="m-0 descricao">{{ h.descricao }}</p>
                }
              }
            }
          } @else {
            @if (catalogo()?.length === 0 && editando() === null) {
              <p class="m-0 text-sm text-color-secondary">
                O jogo ainda não tem habilidades cadastradas. Crie a deste personagem.
              </p>
            }
            <div class="flex flex-column gap-2">
              <label for="habilidade-nome" class="font-semibold">Nome *</label>
              <input id="habilidade-nome" pInputText class="w-full" maxlength="100" autocomplete="off"
                placeholder="Ex: Golpe giratório" [ngModel]="nomeNovo()" (ngModelChange)="nomeNovo.set($event)" />
            </div>
            <div class="flex flex-column gap-2">
              <label for="habilidade-dano" class="font-semibold">Dano ou efeito</label>
              <input id="habilidade-dano" pInputText class="w-full" maxlength="500" autocomplete="off"
                [ngModel]="dano()" (ngModelChange)="dano.set($event)" />
              <small class="text-color-secondary">Dado, conta ou texto.</small>
            </div>
            @if (comEssencia()) {
              <div class="flex flex-column gap-2">
                <label for="habilidade-custo" class="font-semibold">Custo de essência</label>
                <p-inputnumber inputId="habilidade-custo" inputmode="numeric" [min]="0" [max]="999"
                  [useGrouping]="false" [fluid]="true" [ngModel]="custo()" (ngModelChange)="custo.set($event)"
                  (onInput)="aoDigitarCusto($event.value)" />
                <small class="text-color-secondary">Vazio, não gasta.</small>
              </div>
            }
            <div class="flex flex-column gap-2">
              <label for="habilidade-descricao" class="font-semibold">Descrição</label>
              <textarea id="habilidade-descricao" pTextarea class="w-full" rows="3" maxlength="1000"
                [ngModel]="descricao()" (ngModelChange)="descricao.set($event)"></textarea>
            </div>
          }

          @if (falta()) {
            <small class="text-color-secondary">{{ falta() }}</small>
          }
          @if (erroServidor()) {
            <p-message severity="error" icon="pi pi-exclamation-circle">{{ erroServidor() }}</p-message>
          }
        </div>
      }
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="fechar()" />
        <p-button [label]="rotuloDeSalvar()" [loading]="salvando()" [disabled]="!!falta() || salvando()"
          (onClick)="salvar()" />
      </ng-template>
    </p-dialog>

    <p-confirmdialog key="habilidades" [style]="{ width: 'min(28rem, 92vw)', overflowWrap: 'anywhere' }"
      [position]="tela.celular() ? 'bottom' : 'center'" />
  `,
  styles: `
    :host { display: block; max-width: 720px; }
    .quebra { overflow-wrap: anywhere; }
    .descricao { white-space: pre-line; overflow-wrap: anywhere; }
    .linha { min-height: 64px; }
    .custo { color: var(--app-essencia); }
    :host ::ng-deep .p-button { min-height: 44px; }
  `,
})
export class FichaHabilidadesComponent {
  private readonly api = inject(FichaHabilidadeService);
  private readonly configApi = inject(ConfigApiService);
  private readonly partes = inject(PartesJogoService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  fichaId = input.required<number>();
  jogoId = input.required<number>();
  /** Nome do personagem, para dizer de quem são */
  nome = input('');
  /** Dono ou Mestre, com a ficha em jogo */
  podeEditar = input(false);
  /** Muda quando outra pessoa mexe na ficha */
  recarregar = input(0);

  protected readonly ligada = computed(() => this.partes.ligada('HABILIDADES', this.jogoId()));
  protected readonly comEssencia = computed(() => this.partes.ligada('ESSENCIA', this.jogoId()));

  protected readonly modos = [
    { id: 'lista', rotulo: 'Da lista' },
    { id: 'criar', rotulo: 'Criar a minha' },
  ];

  protected readonly habilidades = signal<FichaHabilidade[] | null>(null);
  protected readonly falhou = signal(false);
  protected readonly tirando = signal<number | null>(null);
  protected readonly acoes = signal<MenuItem[]>([]);

  protected readonly aberto = signal(false);
  protected readonly editando = signal<number | null>(null);
  protected readonly modo = signal<Modo>('lista');
  protected readonly catalogo = signal<HabilidadeConfig[] | null>(null);
  protected readonly erroCatalogo = signal(false);
  protected readonly escolhidoId = signal<number | null>(null);
  protected readonly nomeNovo = signal('');
  protected readonly dano = signal('');
  protected readonly descricao = signal('');
  protected readonly custo = signal<number | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erroServidor = signal('');
  private readonly dialogo = viewChild(Dialog);

  /** As do jogo que o personagem ainda não tem */
  protected readonly disponiveis = computed(() => {
    const tem = new Set((this.habilidades() ?? []).map((h) => h.habilidadeConfigId));
    return (this.catalogo() ?? []).filter((c) => !tem.has(c.id));
  });
  protected readonly escolhida = computed(() =>
    this.disponiveis().find((c) => c.id === this.escolhidoId()) ?? null);

  protected readonly falta = computed(() => {
    if (this.modo() === 'criar') return this.nomeNovo().trim() ? '' : 'Escreva o nome da habilidade.';
    if (this.erroCatalogo()) return 'Tente de novo ou crie a sua.';
    if (this.catalogo() === null) return 'Carregando as habilidades do jogo.';
    return this.escolhida() ? '' : 'Escolha a habilidade.';
  });

  protected readonly rotuloDeSalvar = computed(() => {
    if (this.editando() !== null) return 'Salvar habilidade';
    return this.modo() === 'criar' ? 'Criar e pôr na ficha' : 'Pôr na ficha';
  });

  /** O formulário como estava ao abrir, para saber se há o que perder */
  private inicial = '';
  private pedido = 0;
  /** Muda ao abrir, ao fechar e ao trocar de ficha */
  private sessao = 0;
  private fichaCarregada: number | null = null;

  constructor() {
    effect(() => {
      const id = this.fichaId();
      this.recarregar();
      this.ligada();
      untracked(() => {
        if (id !== this.fichaCarregada) {
          this.fichaCarregada = id;
          this.habilidades.set(null);
          this.tirando.set(null);
          this.descartar();
        }
        this.carregar();
      });
    });
  }

  protected carregar(): void {
    const pedido = ++this.pedido;
    const calada = this.habilidades() !== null;
    this.falhou.set(false);
    this.api.listar(this.fichaId()).pipe(emSilencio(calada), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        if (pedido === this.pedido) this.habilidades.set(lista);
      },
      error: () => {
        // Numa releitura, o que está na tela continua valendo
        if (pedido === this.pedido && this.habilidades() === null) this.falhou.set(true);
      },
    });
  }

  protected custoDe(h: FichaHabilidade): number {
    return this.comEssencia() ? (h.custoEssencia ?? 0) : 0;
  }

  protected aoDigitarCusto(valor: string | number | null | undefined): void {
    this.custo.set(valor === null || valor === undefined || valor === '' ? null : Math.min(999, Number(valor)));
  }

  protected abrirAcoes(evento: Event, habilidade: FichaHabilidade, menu: Menu): void {
    this.acoes.set(this.acoesDe(habilidade));
    menu.toggle(evento);
  }

  protected acoesDe(h: FichaHabilidade): MenuItem[] {
    return [
      ...(h.propria ? [{ label: 'Editar', icon: 'pi pi-pencil', command: () => this.editar(h) }, { separator: true }] : []),
      { label: 'Tirar da ficha', icon: 'pi pi-times', command: () => this.pedirRetirada(h) },
    ];
  }

  protected abrir(): void {
    this.preparar(null, 'lista', null);
    this.lerCatalogo();
  }

  protected editar(h: FichaHabilidade): void {
    this.preparar(h.id, 'criar', h);
  }

  private preparar(id: number | null, modo: Modo, h: FichaHabilidade | null): void {
    this.sessao++;
    this.editando.set(id);
    this.modo.set(modo);
    this.escolhidoId.set(null);
    this.nomeNovo.set(h?.nome ?? '');
    this.dano.set(h?.danoEfeito ?? '');
    this.descricao.set(h?.descricao ?? '');
    this.custo.set(h?.custoEssencia ?? null);
    this.inicial = JSON.stringify(this.campos());
    this.salvando.set(false);
    this.erroServidor.set('');
    this.aberto.set(true);
  }

  protected lerCatalogo(): void {
    const sessao = this.sessao;
    this.catalogo.set(null);
    this.erroCatalogo.set(false);
    this.configApi.listHabilidades(this.jogoId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        if (sessao !== this.sessao) return;
        this.catalogo.set(lista);
        if (!lista.length) this.modo.set('criar');
      },
      error: () => {
        if (sessao === this.sessao) this.erroCatalogo.set(true);
      },
    });
  }

  private campos(): HabilidadePropriaDto {
    return {
      nome: this.nomeNovo().trim(),
      danoEfeito: this.dano().trim() || null,
      descricao: this.descricao().trim() || null,
      custoEssencia: this.custo(),
    };
  }

  protected salvar(): void {
    if (this.falta() || this.salvando()) return;
    const fichaId = this.fichaId();
    const id = this.editando();
    const escolhida = this.escolhida();
    let pedido;
    if (id !== null) pedido = this.api.atualizar(fichaId, id, this.campos());
    else if (this.modo() === 'criar') pedido = this.api.criar(fichaId, this.campos());
    else pedido = this.api.criar(fichaId, { habilidadeConfigId: escolhida!.id });

    const sessao = this.sessao;
    this.salvando.set(true);
    this.erroServidor.set('');
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (fichaId !== this.fichaId()) return;
        if (sessao === this.sessao) this.descartar();
        this.carregar();
      },
      error: (erro: { error?: { message?: string } }) => {
        if (sessao !== this.sessao) return;
        this.salvando.set(false);
        this.erroServidor.set(erro.error?.message ?? 'Não foi possível salvar. Confira a conexão e tente de novo.');
      },
    });
  }

  private descartar(): void {
    this.sessao++;
    this.aberto.set(false);
  }

  /** O que foi escrito não some calado */
  protected fechar(): void {
    if (JSON.stringify(this.campos()) === this.inicial) return this.descartar();
    // Enviando, "Descartar" enganaria: ela seria salva do mesmo jeito
    const enviando = this.salvando();
    this.confirmacao.confirm({
      key: 'habilidades',
      header: enviando ? 'Ainda salvando' : 'Descartar a habilidade?',
      message: enviando
        ? 'A habilidade ainda pode ser salva. Se sair e o envio falhar, o texto se perde.'
        : 'O que você escreveu ainda não foi salvo.',
      acceptButtonProps: { label: enviando ? 'Sair' : 'Descartar' },
      rejectButtonProps: { label: enviando ? 'Esperar' : 'Continuar escrevendo', severity: 'secondary', outlined: true },
      accept: () => this.descartar(),
    });
  }

  protected aoMudarVisivel(visivel: boolean): void {
    if (visivel || !this.aberto()) return;
    this.fechar();
    // o p-dialog já se escondeu sozinho: mostra de novo enquanto pergunta
    const dialogo = this.dialogo();
    if (this.aberto() && dialogo) dialogo.visible = true;
  }

  protected pedirRetirada(h: FichaHabilidade): void {
    const fichaId = this.fichaId();
    this.confirmacao.confirm({
      key: 'habilidades',
      header: 'Tirar da ficha',
      message: h.propria
        ? `Tirar "${h.nome}" deste personagem? Ela é só dele e será apagada.`
        : `Tirar "${h.nome}" deste personagem? Ela continua na lista do jogo.`,
      acceptButtonProps: { label: 'Tirar da ficha', severity: 'danger' },
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      accept: () => this.tirar(fichaId, h.id),
    });
  }

  private tirar(fichaId: number, id: number): void {
    if (fichaId !== this.fichaId()) return;
    this.tirando.set(id);
    const fim = () => {
      if (fichaId === this.fichaId()) this.tirando.set(null);
    };
    this.api.remover(fichaId, id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        fim();
        if (fichaId === this.fichaId()) this.carregar();
      },
      error: fim,
    });
  }
}
