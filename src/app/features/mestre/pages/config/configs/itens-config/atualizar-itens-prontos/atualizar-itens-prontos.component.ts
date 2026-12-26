import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { AtualizacaoDeItens, ItemAAtualizar, ItensAtualizadosResultado } from '@core/models/item-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { separarEfeitoEspecial } from '@shared/components/efeito-especial/efeito-especial';
import { IconeItemComponent } from '@shared/components/icone-item/icone-item.component';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

/** Passado isto sem resposta, a janela deixa de prender */
const ESPERA_ANTES_DE_LIBERAR_MS = 20_000;

const semAviso = () => new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true);
const doServidor = (erro: unknown, sem: string) => (erro as HttpErrorResponse)?.error?.message ?? sem;
const quantos = (n: number) => `${n} ${n === 1 ? 'item' : 'itens'}`;

/** O Mestre atualiza os itens prontos que não alterou, vendo antes o que muda. Tudo vem marcado. */
@Component({
  selector: 'app-atualizar-itens-prontos',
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
    MessageModule,
    SkeletonModule,
    IconeItemComponent,
  ],
  styles: `
    button[pButton] { min-height: 44px; }
    .linha { min-height: 64px; cursor: pointer; overflow-wrap: anywhere; }
  `,
  template: `
    <p-dialog
      header="Atualizar itens prontos"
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
          @if (r.avisos.length) {
            <ul class="m-0 pl-3">
              @for (aviso of r.avisos; track $index) {
                <li>{{ aviso }}</li>
              }
            </ul>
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
          @if (atualizaveis().length) {
            <p class="m-0">Nada muda até você confirmar. Preços e itens que você criou ou alterou ficam como estão. As fichas com estes itens são recalculadas.</p>
            @for (grupo of grupos(); track grupo.raridade) {
              <section>
                <h3 class="text-xl font-semibold m-0">{{ grupo.raridade }}</h3>
                <ul class="list-none p-0 m-0">
                  @for (linha of grupo.linhas; track linha.item.id) {
                    <li class="border-bottom-1 surface-border">
                      <label class="linha flex align-items-center gap-3 py-2" [for]="'atualizar-' + linha.item.id">
                        <p-checkbox [binary]="true" [inputId]="'atualizar-' + linha.item.id"
                          [ngModel]="marcados().has(linha.item.nome)" (ngModelChange)="marcar(linha.item.nome, $event)" />
                        <app-icone-item [icone]="linha.item.icone" />
                        <span class="flex flex-column flex-1 min-w-0">
                          <span class="font-semibold">{{ linha.item.nome }}</span>
                          <span class="text-sm text-color-secondary">{{ linha.item.tipo }}</span>
                          @if (linha.item.entra.length) {
                            <span class="text-sm">Entra: {{ linha.item.entra.join(' · ') }}</span>
                          }
                          @if (linha.item.sai.length) {
                            <span class="text-sm">Sai: {{ linha.item.sai.join(' · ') }}</span>
                          }
                          @if (linha.especial; as e) {
                            <span class="text-sm"><i class="pi pi-star-fill" aria-hidden="true"></i> {{ e.nome }}: {{ e.frase }}</span>
                          }
                          @for (aviso of linha.item.avisos; track $index) {
                            <span class="text-sm"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ aviso }}</span>
                          }
                        </span>
                      </label>
                    </li>
                  }
                </ul>
              </section>
            }
          } @else {
            <p class="m-0">Seus itens prontos já estão atualizados.</p>
          }
          @if (alterados().length; as n) {
            <button pButton type="button" class="align-self-start" [text]="true"
              [attr.aria-expanded]="verAlterados()" (click)="verAlterados.set(!verAlterados())">
              <i pButtonIcon [class]="verAlterados() ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true"></i>
              <span pButtonLabel>{{ n === 1 ? '1 item diferente do original não muda' : n + ' itens diferentes do original não mudam' }}</span>
            </button>
            @if (verAlterados()) {
              <ul class="m-0 pl-3">
                @for (item of alterados(); track item.id) {
                  <li>{{ item.nome }}</li>
                }
              </ul>
            }
          }
          @if (novos(); as n) {
            <p class="m-0">{{ n === 1 ? 'Há 1 item novo no padrão.' : 'Há ' + n + ' itens novos no padrão.' }}</p>
            <button pButton type="button" class="align-self-start" severity="secondary" [outlined]="true"
              [disabled]="enviando()" (click)="irParaTrazer()">
              <span pButtonLabel>Trazer itens do padrão</span>
            </button>
          }
        }
      </div>

      <ng-template #footer>
        <div class="flex flex-column gap-2 w-full">
          @if (erroAoAtualizar(); as motivo) {
            <p-message severity="error" icon="pi pi-exclamation-circle">{{ motivo }}</p-message>
          }
          @if (enviando() && demorou()) {
            <p-message severity="warn" icon="pi pi-clock" role="status">
              O servidor está demorando. Você pode fechar e conferir o catálogo depois.
            </p-message>
          }
          <div class="flex flex-wrap justify-content-end gap-2">
            <button pButton type="button" severity="secondary" [text]="true" [disabled]="preso()" (click)="visivel.set(false)">
              <span pButtonLabel>{{ resultado() || !atualizaveis().length || (enviando() && demorou()) ? 'Fechar' : 'Cancelar' }}</span>
            </button>
            @if (!resultado() && atualizaveis().length) {
              <button pButton type="button" [disabled]="!marcados().size || enviando()" (click)="atualizarItens()">
                <i pButtonIcon [class]="enviando() ? 'pi pi-spin pi-spinner' : 'pi pi-refresh'" aria-hidden="true"></i>
                <span pButtonLabel>{{ rotulo() }}</span>
              </button>
            }
          </div>
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class AtualizarItensProntosComponent implements OnInit {
  visivel = model.required<boolean>();
  jogoId = input.required<number>();
  /** Algum item mudou: a tela relê */
  atualizados = output<void>();
  /** O Mestre quer os itens que o jogo ainda não tem */
  trazerNovos = output<void>();

  private readonly api = inject(ConfigApiService);
  private destruida = false;
  private relogio?: ReturnType<typeof setTimeout>;

  private readonly previa = signal<AtualizacaoDeItens>({ itens: [], novos: 0 });
  protected readonly carregando = signal(false);
  protected readonly falha = signal<string | null>(null);
  /** Por nome, que é o que o servidor recebe */
  protected readonly marcados = signal<ReadonlySet<string>>(new Set());
  protected readonly verAlterados = signal(false);
  protected readonly enviando = signal(false);
  protected readonly demorou = signal(false);
  protected readonly preso = computed(() => this.enviando() && !this.demorou());
  protected readonly erroAoAtualizar = signal<string | null>(null);
  protected readonly resultado = signal<ItensAtualizadosResultado | null>(null);

  protected readonly atualizaveis = computed(() => this.previa().itens.filter((i) => i.situacao === 'ATUALIZA'));
  protected readonly alterados = computed(() => this.previa().itens.filter((i) => i.situacao === 'ALTERADO'));
  protected readonly novos = computed(() => this.previa().novos);

  /** Na ordem em que o servidor manda */
  protected readonly grupos = computed(() => {
    const porRaridade = new Map<string, { item: ItemAAtualizar; especial: ReturnType<typeof separarEfeitoEspecial>['especial'] }[]>();
    for (const item of this.atualizaveis()) {
      const linha = { item, especial: separarEfeitoEspecial(item.descricao).especial };
      porRaridade.set(item.raridade, [...(porRaridade.get(item.raridade) ?? []), linha]);
    }
    return [...porRaridade].map(([raridade, linhas]) => ({ raridade, linhas }));
  });

  protected readonly rotulo = computed(() => {
    const n = this.marcados().size;
    return n ? `Atualizar ${quantos(n)}` : 'Atualizar itens';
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
    this.api.previaAtualizacaoItens(this.jogoId(), semAviso()).subscribe({
      next: (previa) => {
        this.previa.set(previa);
        this.marcados.set(new Set(this.atualizaveis().map((i) => i.nome)));
        this.carregando.set(false);
      },
      error: (erro) => {
        this.falha.set(doServidor(erro, 'Não foi possível carregar os itens prontos. Confira a conexão.'));
        this.carregando.set(false);
      },
    });
  }

  protected marcar(nome: string, sim: boolean): void {
    this.marcados.update((antes) => {
      const depois = new Set(antes);
      if (sim) depois.add(nome);
      else depois.delete(nome);
      return depois;
    });
  }

  protected irParaTrazer(): void {
    this.visivel.set(false);
    this.trazerNovos.emit();
  }

  protected frase({ atualizados, ignorados }: ItensAtualizadosResultado): string {
    const feitos = `${quantos(atualizados)} ${atualizados === 1 ? 'atualizado' : 'atualizados'}.`;
    return ignorados ? `${feitos} ${ignorados} não ${ignorados === 1 ? 'mudou' : 'mudaram'}.` : feitos;
  }

  protected atualizarItens(): void {
    if (this.enviando() || !this.marcados().size) return;
    this.enviando.set(true);
    this.erroAoAtualizar.set(null);
    this.demorou.set(false);
    this.relogio = setTimeout(() => this.demorou.set(true), ESPERA_ANTES_DE_LIBERAR_MS);
    this.api.atualizarItensProntos(this.jogoId(), [...this.marcados()], semAviso()).subscribe({
      next: (resultado) => {
        // Fechada pela demora: não há mais quem avisar
        if (this.destruida) return;
        clearTimeout(this.relogio);
        this.enviando.set(false);
        this.resultado.set(resultado);
        this.atualizados.emit();
      },
      error: (erro) => {
        clearTimeout(this.relogio);
        this.enviando.set(false);
        this.erroAoAtualizar.set(doServidor(erro, 'Não foi possível atualizar os itens. Confira a conexão e tente de novo.'));
      },
    });
  }
}
