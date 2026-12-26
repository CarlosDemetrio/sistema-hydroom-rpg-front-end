import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { ItemDoPadrao, ItensDoPadraoResultado } from '@core/models/item-config.model';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { precoEmMoedas } from '@shared/preco/preco-em-moedas';
import { PrecoComponent } from '@shared/preco/preco.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Passado isto sem resposta, a janela deixa de prender */
const ESPERA_ANTES_DE_LIBERAR_MS = 20_000;

const semAviso = () => new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
const doServidor = (erro: unknown, sem: string) => (erro as HttpErrorResponse)?.error?.message ?? sem;
const quantos = (n: number) => `${n} ${n === 1 ? 'item' : 'itens'}`;
/** O aviso do servidor traz o preço cru, na moeda dos preços; com ou sem "Nome: " na frente */
const PRECO_ARREDONDADO = /Preço arredondado para (\d+) .*\.$/;

/** O Mestre escolhe itens do catálogo padrão que faltam no jogo. Nada vem marcado. */
@Component({
  selector: 'app-trazer-itens-padrao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    FormsModule,
    ButtonDirective,
    ButtonIcon,
    ButtonLabel,
    CheckboxModule,
    DialogModule,
    InputTextModule,
    MessageModule,
    SkeletonModule,
    IconeItemComponent,
    PrecoComponent,
  ],
  styles: `
    button[pButton] { min-height: 44px; }
    .linha { min-height: 64px; cursor: pointer; overflow-wrap: anywhere; }
  `,
  template: `
    <p-dialog
      header="Trazer itens do padrão"
      [visible]="visivel()"
      (visibleChange)="visivel.set($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closable]="!preso()"
      [closeOnEscape]="!preso()"
      [style]="{ width: '38rem', maxWidth: '95vw' }"
    >
      <div class="flex flex-column gap-3">
        @if (resultado(); as r) {
          <p class="m-0 text-xl font-semibold" role="status">{{ frase(r) }}</p>
          @if (avisos().outros.length) {
            <ul class="m-0 pl-3">
              @for (aviso of avisos().outros; track $index) {
                <li>{{ legivel(aviso) }}</li>
              }
            </ul>
          }
          @if (avisos().precos.length; as n) {
            <p class="m-0">{{ n === 1 ? '1 preço arredondado para cima' : n + ' preços arredondados para cima' }}</p>
            <button pButton type="button" class="align-self-start" [text]="true"
              [attr.aria-expanded]="verPrecos()" (click)="verPrecos.set(!verPrecos())">
              <i pButtonIcon [class]="verPrecos() ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true"></i>
              <span pButtonLabel>{{ verPrecos() ? 'Esconder os preços' : 'Ver os preços' }}</span>
            </button>
            @if (verPrecos()) {
              <ul class="m-0 pl-3">
                @for (aviso of avisos().precos; track $index) {
                  <li>{{ legivel(aviso) }}</li>
                }
              </ul>
            }
          }
        } @else if (carregando()) {
          @for (_ of [1, 2, 3]; track $index) {
            <p-skeleton height="4rem" />
          }
        } @else if (falha(); as motivo) {
          <p class="m-0" role="alert">{{ motivo }}</p>
          <button pButton type="button" class="align-self-start" [outlined]="true" (click)="carregar()">
            <i pButtonIcon class="pi pi-refresh" aria-hidden="true"></i>
            <span pButtonLabel>Tentar de novo</span>
          </button>
        } @else {
          @if (jaExistem(); as n) {
            @if (faltando().length) {
              <p class="m-0 text-sm text-color-secondary">
                {{ n === 1 ? '1 item com o mesmo nome já está no jogo e não muda.' : n + ' itens com o mesmo nome já estão no jogo e não mudam.' }}
              </p>
            }
          }
          @if (!faltando().length) {
            <p class="m-0">Seu jogo já tem todos os itens do padrão.</p>
          } @else {
            <input pInputText type="search" class="w-full" placeholder="Buscar pelo nome"
              aria-label="Buscar item do padrão pelo nome" [ngModel]="busca()" (ngModelChange)="busca.set($event)" />
            <button pButton type="button" class="align-self-start" severity="secondary" [outlined]="true"
              (click)="marcarNovos()">
              <span pButtonLabel>Marcar todos os novos</span>
            </button>
            @for (grupo of grupos(); track grupo.tipo) {
              <section>
                <h3 class="text-xl font-semibold m-0">{{ grupo.tipo }}</h3>
                <ul class="list-none p-0 m-0">
                  @for (item of grupo.itens; track item.nome; let i = $index) {
                    <li class="border-bottom-1 surface-border">
                      <label class="linha flex align-items-center gap-3 py-2" [for]="'padrao-' + grupo.tipo + i">
                        <p-checkbox [binary]="true" [inputId]="'padrao-' + grupo.tipo + i"
                          [ngModel]="marcados().has(item.nome)" (ngModelChange)="marcar(item.nome, $event)" />
                        <app-icone-item [icone]="item.icone" />
                        <span class="flex flex-column flex-1 min-w-0">
                          <span class="font-semibold">{{ item.nome }}</span>
                          <span class="text-sm text-color-secondary">{{ apoio(item) }}</span>
                          @if (item.preco !== null) {
                            <app-preco class="text-sm" [valor]="item.preco" [moedas]="moedas()" />
                          }
                          @if (item.situacao === 'APAGADO') {
                            <span class="text-sm">Você apagou este. Marcar traz de volta como estava.</span>
                          }
                          @for (aviso of item.avisos; track $index) {
                            <span class="text-sm"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ legivel(aviso) }}</span>
                          }
                        </span>
                      </label>
                    </li>
                  }
                </ul>
              </section>
            } @empty {
              <p class="m-0">Nenhum item com “{{ busca() }}”.</p>
            }
          }
        }
      </div>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          @if (erroAoTrazer(); as motivo) {
            <p-message severity="error" icon="pi pi-exclamation-circle">{{ motivo }}</p-message>
          }
          @if (enviando() && demorou()) {
            <p-message severity="warn" icon="pi pi-clock" role="status">
              O servidor está demorando. Você pode fechar e conferir o catálogo depois.
            </p-message>
          }
          <div class="flex flex-wrap justify-content-end gap-2">
            <button pButton type="button" severity="secondary" [text]="true" [disabled]="preso()" (click)="visivel.set(false)">
              <span pButtonLabel>{{ resultado() || !faltando().length || (enviando() && demorou()) ? 'Fechar' : 'Cancelar' }}</span>
            </button>
            @if (!resultado() && faltando().length) {
              <button pButton type="button" [disabled]="!marcados().size || enviando()" (click)="trazer()">
                <i pButtonIcon [class]="enviando() ? 'pi pi-spin pi-spinner' : 'pi pi-download'" aria-hidden="true"></i>
                <span pButtonLabel>{{ rotulo() }}</span>
              </button>
            }
          </div>
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class TrazerItensPadraoComponent implements OnInit {
  visivel = model.required<boolean>();
  jogoId = input.required<number>();
  moedas = input<MoedaConfig[]>([]);
  /** Entrou ou voltou alguma coisa: a tela relê */
  trazidos = output<void>();

  private readonly api = inject(ConfigApiService);
  private destruida = false;
  private relogio?: ReturnType<typeof setTimeout>;

  protected readonly itens = signal<ItemDoPadrao[]>([]);
  protected readonly carregando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly busca = signal('');
  /** Por nome: a busca esconde, não desmarca */
  protected readonly marcados = signal<ReadonlySet<string>>(new Set());
  protected readonly enviando = signal(false);
  protected readonly demorou = signal(false);
  /** Enviando, não fecha: a lista não seria relida e os avisos se perderiam */
  protected readonly preso = computed(() => this.enviando() && !this.demorou());
  protected readonly erroAoTrazer = signal<string | null>(null);
  protected readonly resultado = signal<ItensDoPadraoResultado | null>(null);

  protected readonly verPrecos = signal(false);
  /** Os de preço são dezenas e iguais: vão contados, à parte dos demais */
  protected readonly avisos = computed(() => {
    const todos = this.resultado()?.avisos ?? [];
    return {
      precos: todos.filter((a) => PRECO_ARREDONDADO.test(a)),
      outros: todos.filter((a) => !PRECO_ARREDONDADO.test(a)),
    };
  });

  protected readonly faltando = computed(() => this.itens().filter((i) => i.situacao !== 'JA_EXISTE'));
  protected readonly jaExistem = computed(() => this.itens().length - this.faltando().length);

  private readonly visiveis = computed(() => {
    const busca = this.busca().toLowerCase().trim();
    return this.faltando().filter((i) => !busca || i.nome.toLowerCase().includes(busca));
  });

  protected readonly grupos = computed(() => {
    const porTipo = new Map<string, ItemDoPadrao[]>();
    for (const item of this.visiveis()) porTipo.set(item.tipo, [...(porTipo.get(item.tipo) ?? []), item]);
    return [...porTipo].map(([tipo, itens]) => ({ tipo, itens }));
  });

  protected readonly rotulo = computed(() => {
    const n = this.marcados().size;
    return n ? `Trazer ${quantos(n)}` : 'Trazer itens';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruida = true;
      clearTimeout(this.relogio);
    });
  }

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.falha.set(null);
    this.api.listItensPadrao(this.jogoId(), semAviso()).subscribe({
      next: (itens) => {
        this.itens.set(itens);
        this.carregando.set(false);
      },
      error: (erro) => {
        this.falha.set(doServidor(erro, 'Não foi possível carregar os itens do padrão. Confira a conexão.'));
        this.carregando.set(false);
      },
    });
  }

  protected apoio(item: ItemDoPadrao): string {
    return [item.tipo, item.raridade].filter(Boolean).join(' · ');
  }

  protected legivel(aviso: string): string {
    // Sem a moeda dos preços sobraria o número sem nome: fica a frase do servidor
    if (!this.moedas().some((m) => m.precoCatalogo)) return aviso;
    return aviso.replace(
      PRECO_ARREDONDADO,
      (_, valor) => `Preço arredondado para ${precoEmMoedas(Number(valor), this.moedas())}.`,
    );
  }

  protected marcar(nome: string, sim: boolean): void {
    this.marcados.update((antes) => {
      const depois = new Set(antes);
      if (sim) depois.add(nome);
      else depois.delete(nome);
      return depois;
    });
  }

  /** Só os novos que a busca mostra: o que o Mestre apagou só volta marcado um a um */
  protected marcarNovos(): void {
    const novos = this.visiveis().filter((i) => i.situacao === 'NOVO').map((i) => i.nome);
    this.marcados.update((antes) => new Set([...antes, ...novos]));
  }

  /** Os ignorados já estavam no jogo: repetição, ou outro Mestre trouxe antes */
  protected frase({ criados, restaurados, ignorados }: ItensDoPadraoResultado): string {
    const n = criados + restaurados;
    const trazidos = n || !ignorados ? `${quantos(n)} ${n === 1 ? 'trazido' : 'trazidos'}.` : '';
    const jaEstavam = ignorados ? `${quantos(ignorados)} já ${ignorados === 1 ? 'estava' : 'estavam'} no jogo.` : '';
    return [trazidos, jaEstavam].filter(Boolean).join(' ');
  }

  protected trazer(): void {
    if (this.enviando() || !this.marcados().size) return;
    this.enviando.set(true);
    this.erroAoTrazer.set(null);
    this.demorou.set(false);
    this.relogio = setTimeout(() => this.demorou.set(true), ESPERA_ANTES_DE_LIBERAR_MS);
    this.api.trazerItensPadrao(this.jogoId(), [...this.marcados()], semAviso()).subscribe({
      next: (resultado) => {
        // Fechada pela demora: não há mais quem avisar
        if (this.destruida) return;
        clearTimeout(this.relogio);
        this.enviando.set(false);
        this.resultado.set(resultado);
        this.trazidos.emit();
      },
      error: (erro) => {
        clearTimeout(this.relogio);
        this.enviando.set(false);
        this.erroAoTrazer.set(doServidor(erro, 'Não foi possível trazer os itens. Confira a conexão e tente de novo.'));
      },
    });
  }
}
