import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { Menu, MenuModule } from 'primeng/menu';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';

import { FichaHabilidade, HabilidadePropriaDto, ProgressaoHabilidades } from '@core/models/ficha-habilidade.model';
import { classesDe, escadaDe } from '@core/calculo/escada-habilidade';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaHabilidadeService } from '@core/services/api/ficha-habilidade.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { EscadaHabilidadeComponent } from '@shared/components/progressao/escada-habilidade.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { pelosItens, soDoItem } from '@shared/utils/pelos-itens';

type Modo = 'lista' | 'criar';
import { EditarNoCadastroComponent } from '@shared/components/editar-no-cadastro/editar-no-cadastro.component';

/** O que o personagem sabe fazer: do cadastro do jogo ou só dele. Usar é na aba Sessão. */
@Component({
  selector: 'app-ficha-habilidades',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EditarNoCadastroComponent,
    NgTemplateOutlet,
    VOLTAR_FECHA,
    FormsModule, AjudaComponent, ButtonModule, ConfirmDialogModule, DialogModule, EmptyStateComponent,
    InputNumberModule, InputTextModule, MenuModule, MessageModule, SelectModule, SelectButtonModule,
    SkeletonModule, TextareaModule, EscadaHabilidadeComponent,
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
          @if (novas().length) {
            <section class="flex flex-column gap-2" aria-label="Habilidade nova disponível">
              <h4 class="text-xl font-semibold m-0">Habilidade nova disponível</h4>
              <ul class="list-none m-0 p-0">
                @for (n of novas(); track n.habilidade.id) {
                  <li class="flex flex-column gap-2 py-2 border-bottom-1 surface-border quebra">
                    <div>
                      <span class="block text-xl font-semibold">{{ n.habilidade.nome }}</span>
                      @if (n.habilidade.danoEfeito || custoDo(n.habilidade)) {
                        <span class="block">
                          {{ n.habilidade.danoEfeito }}@if (n.habilidade.danoEfeito && custoDo(n.habilidade)) { · }@if (custoDo(n.habilidade)) {
                            <i class="pi pi-bolt custo" aria-hidden="true"></i> {{ custoDo(n.habilidade) }} de essência
                          }
                        </span>
                      }
                      @if (n.habilidade.descricao) {
                        <ng-container [ngTemplateOutlet]="texto" [ngTemplateOutletContext]="{
                          $implicit: n.habilidade.descricao, chave: 'nova' + n.habilidade.id, nome: n.habilidade.nome }" />
                      }
                      @if (n.habilidade.nivelMinimo) {
                        <span class="block text-sm text-color-secondary">Chegou no nível {{ n.habilidade.nivelMinimo }}</span>
                      }
                      @if (n.substitui) {
                        <span class="block">Entra no lugar de {{ n.substitui }}.</span>
                      }
                    </div>
                    @if (podeEditar() && progressao()!.podeAdicionar && todas()) {
                      <p-button class="align-self-start" [label]="n.substitui ? 'Evoluir' : 'Pôr na ficha'"
                        [ariaLabel]="(n.substitui ? 'Evoluir para ' : 'Pôr na ficha ') + n.habilidade.nome"
                        [loading]="pondo() === n.habilidade.id" [disabled]="pondo() !== null"
                        (onClick)="por(n.habilidade, n.substitui)" />
                    }
                  </li>
                }
              </ul>
              @if (podeEditar() && !progressao()!.podeAdicionar) {
                <p class="m-0 text-sm text-color-secondary">O Mestre entrega as habilidades neste jogo.</p>
              }
              @if (erroDasTodas()) {
                <div role="alert" class="flex flex-column align-items-start gap-2">
                  <span>Não foi possível carregar as habilidades do jogo.</span>
                  <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="lerTodas()" />
                </div>
              }
              @if (erroAoPor()) {
                <p-message severity="error" icon="pi pi-exclamation-circle">{{ erroAoPor() }}</p-message>
              }
            </section>
          }
          @if (foraDaClasse(); as aviso) {
            <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ aviso }}</p-message>
          }
          @if (habilidades()!.length) {
            <ul class="list-none m-0 p-0">
              @for (h of habilidades(); track h.id) {
                <li class="flex align-items-center gap-3 py-2 border-bottom-1 surface-border linha">
                  <div class="flex-1 min-w-0 quebra">
                    @if (h.habilidadeConfigId !== null) {
                      <button type="button" class="nome text-xl font-semibold" [attr.aria-label]="'Detalhes de ' + h.nome"
                        (click)="detalhar(h.habilidadeConfigId!)">{{ h.nome }}</button>
                    } @else {
                      <span class="block text-xl font-semibold">{{ h.nome }}</span>
                    }
                    @if (h.anteriores?.length) {
                      <span class="block text-sm text-color-secondary">Antes: {{ h.anteriores!.join(', ') }}</span>
                    }
                    @if (h.danoEfeito || custoDe(h)) {
                      <span class="block">
                        {{ h.danoEfeito }}@if (h.danoEfeito && custoDe(h)) { · }@if (custoDe(h)) {
                          <i class="pi pi-bolt custo" aria-hidden="true"></i> {{ custoDe(h) }} de essência
                        }
                      </span>
                    }
                    @if (h.descricao) {
                      <ng-container [ngTemplateOutlet]="texto" [ngTemplateOutletContext]="{
                        $implicit: h.descricao, chave: 'ficha' + h.id, nome: h.nome }" />
                    }
                    @if (h.propria && !soDoItem(h.id)) {
                      <span class="block text-sm text-color-secondary">Só deste personagem</span>
                    }
                    @if (pelosItens(h.pelosItens); as de) {
                      <span class="block text-sm text-color-secondary">{{ de }}</span>
                    }
                  </div>
                  @if (podeEditar() && !soDoItem(h.id)) {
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
          @if (proximas().length) {
            <section class="flex flex-column gap-2" aria-label="Próximas habilidades">
              <h4 class="text-xl font-semibold m-0">Próximas</h4>
              <ul class="list-none m-0 p-0">
                @for (p of proximasAVista(); track p.id) {
                  <li class="py-2 border-bottom-1 surface-border quebra">
                    <button type="button" class="nome" [attr.aria-label]="'Detalhes de ' + p.nome" (click)="detalhar(p.id)">
                      Nível {{ p.nivelMinimo }} · {{ p.nome }}
                    </button>
                    @if (p.danoEfeito) {
                      <span class="block text-sm text-color-secondary">{{ p.danoEfeito }}</span>
                    }
                  </li>
                }
              </ul>
              @if (proximas().length > 3) {
                <p-button class="align-self-start" severity="secondary" [text]="true"
                  [label]="verTodas() ? 'Ver menos' : 'Ver todas (' + proximas().length + ')'"
                  (onClick)="verTodas.set(!verTodas())" />
              }
            </section>
          }
          @if (podeEditar()) {
            <p-button class="align-self-start" label="Adicionar habilidade" icon="pi pi-plus" severity="secondary"
              [outlined]="true" (onClick)="abrir()" />
          }
        }
      </section>
    }

    <!-- A descrição começa fechada; uma aberta por vez, como na Sessão -->
    <ng-template #texto let-descricao let-chave="chave" let-nome="nome">
      <button type="button" class="abre text-sm text-color-secondary" [attr.aria-expanded]="lida() === chave"
        [attr.aria-label]="'Descrição de ' + nome" (click)="lida.set(lida() === chave ? null : chave)">
        <i [class]="lida() === chave ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true"></i>
        Descrição
      </button>
      @if (lida() === chave) {
        <span class="block text-sm text-color-secondary descricao">{{ descricao }}</span>
      }
    </ng-template>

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
                  [loading]="catalogo() === null" [emptyMessage]="semDisponiveis()"
                  [ngModel]="escolhidoId()" (ngModelChange)="escolhidoId.set($event)">
                  <ng-template let-o pTemplate="item">
                    <div class="quebra">
                      <span class="block">{{ o.nome }}</span>
                      @if (isMestre() && deQuem(o); as apoio) {
                        <span class="block text-sm text-color-secondary">{{ apoio }}</span>
                      }
                    </div>
                  </ng-template>
                </p-select>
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

    <p-dialog header="Detalhes" [visible]="detalheId() !== null" (visibleChange)="$event || detalheId.set(null)"
      [modal]="true" [draggable]="false" [resizable]="false" [style]="{ width: '30rem', maxWidth: '95vw' }" appendTo="body">
      @if (detalheId() !== null) {
        @if (erroDasTodas()) {
          <div role="alert" class="flex flex-column align-items-start gap-2">
            <span>Não foi possível carregar as habilidades do jogo.</span>
            <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="lerTodas()" />
          </div>
        } @else if (todas() === null) {
          <p-skeleton height="6rem" />
        } @else if (degraus().length) {
          <app-escada-habilidade [degraus]="degraus()" [atualId]="degrauAtual()" [comEssencia]="comEssencia()" />
          <app-editar-no-cadastro [jogoId]="jogoId()" tela="habilidades" [nome]="nomeDetalhado()" />
        } @else {
          <p class="m-0">Esta habilidade saiu da lista do jogo.</p>
        }
      }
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
    .nome { display: block; min-height: 44px; padding: 0; border: 0; background: none; color: inherit;
      font-family: inherit; text-align: left; cursor: pointer; overflow-wrap: anywhere; }
    button.nome:not(.text-xl) { font-size: 1rem; }
    .abre { display: flex; align-items: center; gap: 7px; min-height: 44px; padding: 0; border: 0;
      background: none; font-family: inherit; cursor: pointer; }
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
  protected readonly soDoItem = soDoItem;
  protected readonly pelosItens = pelosItens;

  fichaId = input.required<number>();
  jogoId = input.required<number>();
  /** Nome do personagem, para dizer de quem são */
  nome = input('');
  /** Dono ou Mestre, com a ficha em jogo */
  podeEditar = input(false);
  /** Muda quando outra pessoa mexe na ficha */
  recarregar = input(0);
  /** A ficha lê e entrega; nulo (servidor antigo ou falha) deixa a aba sem os blocos de progressão */
  progressao = input<ProgressaoHabilidades | null>(null);
  classe = input('');
  classeId = input<number | null>(null);
  nivel = input(0);
  isMestre = input(false);
  /** A lista mudou por aqui: a progressão precisa ser relida */
  mudou = output<void>();

  protected readonly ligada = computed(() => this.partes.ligada('HABILIDADES', this.jogoId()));
  protected readonly comEssencia = computed(() => this.partes.ligada('ESSENCIA', this.jogoId()));

  protected readonly modos = [
    { id: 'lista', rotulo: 'Da lista' },
    { id: 'criar', rotulo: 'Criar a minha' },
  ];

  protected readonly habilidades = signal<FichaHabilidade[] | null>(null);
  protected readonly falhou = signal(false);
  protected readonly tirando = signal<number | null>(null);
  /** Qual descrição está aberta */
  protected readonly lida = signal<string | null>(null);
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

  /** Todas as do jogo, para a escada: só lidas quando a tela precisa delas */
  protected readonly todas = signal<HabilidadeConfig[] | null>(null);
  protected readonly erroDasTodas = signal(false);
  protected readonly detalheId = signal<number | null>(null);
  protected readonly pondo = signal<number | null>(null);
  protected readonly erroAoPor = signal('');
  protected readonly verTodas = signal(false);
  private readonly classes = signal<ReadonlyMap<number, string>>(new Map());
  private lendoTodas = false;

  /** As do personagem: a que só um item empresta não conta, e ainda dá para pôr na ficha */
  private readonly naFicha = computed(() =>
    new Map((this.habilidades() ?? []).filter((h) => h.habilidadeConfigId !== null && !soDoItem(h.id))
      .map((h) => [h.habilidadeConfigId!, h.nome])));

  protected readonly novas = computed(() => {
    const tem = this.naFicha();
    const porId = new Map((this.todas() ?? []).map((h) => [h.id, h]));
    return (this.progressao()?.disponiveis ?? []).filter((h) => !tem.has(h.id)).map((habilidade) => {
      const nomes: string[] = [];
      const vistos = new Set([habilidade.id]);
      for (let id = habilidade.evoluiDeId; id && !vistos.has(id); id = porId.get(id)?.evoluiDeId) {
        vistos.add(id);
        const nome = tem.get(id);
        if (nome) nomes.push(nome);
      }
      return { habilidade, substitui: nomes.join(' e ') };
    });
  });

  protected readonly proximas = computed(() =>
    (this.progressao()?.proximas ?? []).filter((h) => !this.naFicha().has(h.id)));
  protected readonly proximasAVista = computed(() =>
    this.verTodas() ? this.proximas() : this.proximas().slice(0, 3));

  protected readonly degraus = computed(() => escadaDe(this.detalheId() ?? 0, this.todas() ?? []));
  protected readonly degrauAtual = computed(() => {
    const vale = new Set((this.habilidades() ?? []).map((h) => h.habilidadeConfigId));
    return this.degraus().filter((d) => vale.has(d.id)).at(-1)?.id ?? null;
  });

  protected readonly foraDaClasse = computed(() => {
    const nomes = (this.habilidades() ?? []).filter((h) => h.daClasse === false && !soDoItem(h.id)).map((h) => h.nome);
    if (!nomes.length) return '';
    const classe = this.classe() || 'do personagem';
    const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0];
    return nomes.length > 1
      ? `Não são da classe ${classe}: ${lista}. Continuam na ficha até alguém tirar.`
      : `Não é da classe ${classe}: ${lista}. Continua na ficha até alguém tirar.`;
  });

  /** As do jogo que o personagem ainda não tem; quem não é Mestre só vê a que pode pôr */
  protected readonly disponiveis = computed(() => {
    const tem = this.naFicha();
    const catalogo = this.catalogo() ?? [];
    const livres = catalogo.filter((c) => !tem.has(c.id));
    if (this.isMestre()) return livres;
    const porId = new Map(catalogo.map((c) => [c.id, c]));
    // Quem já tem um degrau adiante não volta aos de trás
    const passadas = new Set<number>();
    for (const id of tem.keys()) {
      for (let h = porId.get(porId.get(id)?.evoluiDeId ?? 0); h && !passadas.has(h.id); h = porId.get(h.evoluiDeId ?? 0)) {
        passadas.add(h.id);
      }
    }
    const podeDeNivel = this.progressao()?.podeAdicionar !== false;
    return livres.filter((c) =>
      !passadas.has(c.id)
      && (!c.classeIds?.length || c.classeIds.includes(this.classeId()!))
      && (!c.nivelMinimo || (podeDeNivel && c.nivelMinimo <= this.nivel())));
  });
  /** "Já tem todas" só quando é verdade: o resto ainda não chegou ao nível ou é de outra classe */
  protected readonly semDisponiveis = computed(() => {
    const tem = this.naFicha();
    const catalogo = this.catalogo() ?? [];
    return catalogo.length && catalogo.every((c) => tem.has(c.id))
      ? 'Este personagem já tem todas as do jogo'
      : 'Nenhuma disponível agora. As próximas chegam com o nível.';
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
          this.lida.set(null);
          this.pondo.set(null);
          this.erroAoPor.set('');
          this.detalheId.set(null);
          this.verTodas.set(false);
          this.todas.set(null);
          this.lendoTodas = false;
          this.descartar();
        }
        this.carregar();
      });
    });
    effect(() => {
      const precisa = !!this.progressao()?.disponiveis.length;
      untracked(() => {
        if (precisa && this.todas() === null) this.lerTodas();
      });
    });
  }

  protected lerTodas(): void {
    if (this.lendoTodas) return;
    this.lendoTodas = true;
    this.erroDasTodas.set(false);
    const fichaId = this.fichaId();
    this.configApi.listHabilidades(this.jogoId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        if (fichaId !== this.fichaId()) return;
        this.lendoTodas = false;
        this.todas.set(lista);
      },
      error: () => {
        if (fichaId !== this.fichaId()) return;
        this.lendoTodas = false;
        this.erroDasTodas.set(true);
      },
    });
  }

  protected readonly nomeDetalhado = computed(
    () => this.todas()?.find((h) => h.id === this.detalheId())?.nome ?? null);

  protected detalhar(id: number): void {
    this.detalheId.set(id);
    // Relê: o Mestre pode ter mexido desde a última vez
    this.lerTodas();
  }

  protected por(h: HabilidadeConfig, substitui: string): void {
    if (this.pondo() !== null) return;
    const fichaId = this.fichaId();
    const enviar = () => {
      if (fichaId !== this.fichaId()) return;
      this.pondo.set(h.id);
      this.erroAoPor.set('');
      this.api.criar(fichaId, { habilidadeConfigId: h.id }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          if (fichaId !== this.fichaId()) return;
          this.pondo.set(null);
          this.aoMudarLista();
        },
        error: (erro: { error?: { message?: string } }) => {
          if (fichaId !== this.fichaId()) return;
          this.pondo.set(null);
          this.erroAoPor.set(erro.error?.message ?? 'Não foi possível salvar. Confira a conexão e tente de novo.');
        },
      });
    };
    if (!substitui) return enviar();
    this.confirmacao.confirm({
      key: 'habilidades',
      header: 'Evoluir habilidade',
      message: `${substitui} sai e ${h.nome} entra.`,
      acceptButtonProps: { label: 'Evoluir' },
      rejectButtonProps: { label: 'Manter a atual', severity: 'secondary', outlined: true },
      accept: enviar,
    });
  }

  private aoMudarLista(): void {
    this.carregar();
    this.mudou.emit();
  }

  protected deQuem(h: HabilidadeConfig): string {
    return [classesDe(h.classeIds, this.classes()), h.nivelMinimo && `nível ${h.nivelMinimo}`].filter(Boolean).join(' · ');
  }

  protected custoDo(h: HabilidadeConfig): number {
    return this.comEssencia() ? (h.custoEssencia ?? 0) : 0;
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
    if (this.isMestre()) {
      this.configApi.listClasses(this.jogoId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (classes) => this.classes.set(new Map(classes.map((c) => [c.id!, c.nome]))),
        // Sem os nomes, a lista continua valendo
        error: () => {},
      });
    }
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
        this.aoMudarLista();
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
      rejectButtonProps: { label: enviando ? 'Esperar' : 'Continuar editando', severity: 'secondary', outlined: true },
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
        if (fichaId === this.fichaId()) this.aoMudarLista();
      },
      error: fim,
    });
  }
}
