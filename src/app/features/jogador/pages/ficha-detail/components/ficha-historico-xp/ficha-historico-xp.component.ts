import { DatePipe } from '@angular/common';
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
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';

import { AtoDeRenascimento, CorrecaoXpDto, CorrecaoXpResposta, HistoricoXp, XpLancamento } from '@core/models/ficha.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { emSilencio } from '@core/services/tempo-real/leitura-calada';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';
import { menos, soSinalDeMenos } from '@shared/sinal-de-menos';

/** Quando, quanto e por que o XP mudou. Fechado não pede nada; o Mestre corrige simulando antes. */
@Component({
  selector: 'app-ficha-historico-xp',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA,
    DatePipe, FormsModule, AjudaComponent, ButtonModule, ConfirmDialogModule, DialogModule, InputNumberModule,
    MessageModule, SkeletonModule, TextareaModule,
  ],
  providers: [ConfirmationService],
  template: `
    <section aria-label="Histórico de XP" class="flex flex-column gap-2">
      <div class="flex align-items-center gap-1">
        <p-button label="Histórico de XP" severity="secondary" [text]="true"
          [icon]="aberto() ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"
          [attr.aria-expanded]="aberto()" (onClick)="alternar()" />
        <app-ajuda chave="ficha.xpHistorico" />
      </div>

      @if (aberto()) {
        @if (falhou()) {
          <div role="alert" class="flex flex-column align-items-start gap-2">
            <span>Não foi possível carregar o histórico de XP.</span>
            <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="carregar()" />
          </div>
        } @else if (historico(); as h) {
          @for (ato of informados(); track ato.id) {
            <div class="py-2 border-bottom-1 surface-border">
              <span class="block text-xl font-semibold">{{ fraseDoInformado(ato) }}</span>
              @if (ato.autorNome) {
                <span class="block text-sm text-color-secondary">por {{ ato.autorNome }} · {{ ato.criadoEm | date: 'dd/MM HH:mm' }}</span>
              }
            </div>
          }
          @if (h.lancamentos.length === 0 && h.xpSemRegistro <= 0) {
            <p class="m-0 text-color-secondary">Nenhum XP registrado ainda.</p>
          } @else {
            <ul class="list-none m-0 p-0">
              @for (l of h.lancamentos; track l.id) {
                <li class="flex align-items-center gap-3 py-2 border-bottom-1 surface-border">
                  <div class="flex-1 min-w-0 quebra">
                    @if (l.tipo === 'RENASCIMENTO') {
                      <span class="block text-xl font-semibold">{{ tituloDoAto(l) }}</span>
                      <span class="block text-sm text-color-secondary">{{ comSinal(l.xp) }} XP</span>
                    } @else {
                      <span class="block text-3xl font-bold" [class.perda]="l.xp < 0">{{ comSinal(l.xp) }} XP</span>
                    }
                    @if (l.tipo === 'CORRECAO') {
                      <span class="block font-semibold">Correção</span>
                    } @else if (l.tipo === 'EDICAO') {
                      <span class="block font-semibold">Mudado na edição da ficha</span>
                    }
                    @if (l.corrigido) {
                      <span class="block font-semibold">Corrigido</span>
                    }
                    @if (l.motivo) {
                      <span class="block">{{ l.motivo }}</span>
                    }
                    <span class="block text-sm text-color-secondary">
                      por {{ l.autorNome }} · {{ l.criadoEm | date: 'dd/MM HH:mm' }}
                    </span>
                    <span class="block text-sm text-color-secondary">
                      total {{ numero(l.totalDepois) }}@if (l.nivelAntes !== l.nivelDepois) {
                        · nível {{ l.nivelAntes }} → {{ l.nivelDepois }}
                      }
                    </span>
                  </div>
                  @if (podeCorrigir() && podeSerCorrigido(l)) {
                    <p-button label="Corrigir" severity="secondary" [text]="true"
                      [ariaLabel]="'Corrigir ' + comSinal(l.xp) + ' XP'" (onClick)="abrir(l)" />
                  }
                </li>
              }
              @if (h.xpSemRegistro > 0) {
                <li class="py-2 text-color-secondary">{{ numero(h.xpSemRegistro) }} XP de antes do histórico</li>
              }
            </ul>
          }
          @if (podeCorrigir()) {
            <p-button class="align-self-start" label="Lançar correção" severity="secondary" [outlined]="true"
              (onClick)="abrir()" />
          }
        } @else {
          <div aria-busy="true"><p-skeleton height="4rem" /></div>
        }
      }
    </section>

    <p-dialog header="Corrigir XP" [visible]="corrigindo()" (visibleChange)="aoMudarVisivel($event)" [modal]="true"
      [draggable]="false" [resizable]="false" [style]="{ width: '30rem', maxWidth: '95vw' }" appendTo="body">
      @if (corrigindo()) {
        <div class="flex flex-column gap-3">
          <div class="flex flex-column gap-2">
            <label for="correcao-xp" class="font-semibold">XP a somar *</label>
            <!-- teclado de texto: o numérico do iPhone não tem o sinal de menos -->
            <p-inputnumber inputId="correcao-xp" inputmode="text" [showButtons]="true" buttonLayout="horizontal"
              incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus" [useGrouping]="false"
              [min]="-999999999999" [max]="999999999999" [fluid]="true" [disabled]="!!enviando()"
              [ngModel]="valor()" (ngModelChange)="aoDigitarValor($event)" (onInput)="aoDigitarValor($event.value)" />
            <small class="text-color-secondary">Negativo tira XP.</small>
          </div>
          <div class="flex flex-column gap-2">
            <label for="correcao-motivo" class="font-semibold">Motivo *</label>
            <textarea id="correcao-motivo" pTextarea class="w-full" rows="3" maxlength="500"
              [disabled]="!!enviando()" [ngModel]="motivo()" (ngModelChange)="motivo.set($event); mudouValor()"></textarea>
            <small class="text-color-secondary">Aparece no histórico do jogador.</small>
          </div>

          @if (previa(); as p) {
            <div role="status" class="flex flex-column gap-2">
              <span class="text-xl font-semibold">
                XP {{ numero(historico()?.xp ?? 0) }} → {{ numero(p.xp) }}@if (p.nivelAntes !== p.nivelDepois) {
                  · nível {{ p.nivelAntes }} → {{ p.nivelDepois }}
                }
              </span>
              @for (aviso of p.avisos; track aviso) {
                <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ aviso }}</p-message>
              }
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
        @if (previa()) {
          <p-button label="Confirmar correção" [loading]="enviando() === 'gravando'" [disabled]="!!enviando()"
            (onClick)="confirmar()" />
        } @else {
          <p-button label="Ver o que muda" [loading]="enviando() === 'simulando'"
            [disabled]="!!falta() || !!enviando()" (onClick)="simular()" />
        }
      </ng-template>
    </p-dialog>

    <p-confirmdialog key="historico-xp" [style]="{ width: 'min(28rem, 92vw)' }"
      [position]="tela.celular() ? 'bottom' : 'center'" />
  `,
  styles: `
    :host { display: block; max-width: 720px; }
    .quebra { overflow-wrap: anywhere; }
    .perda { color: var(--app-perda); }
    :host ::ng-deep .p-button { min-height: 44px; }
  `,
})
export class FichaHistoricoXpComponent {
  private readonly api = inject(FichasApiService);
  private readonly confirmacao = inject(ConfirmationService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tela = inject(TelaCelular);

  readonly fichaId = input(0);
  /** Há renascimento ou ascensão na ficha: o informado não tem linha de XP */
  readonly temEtapas = input(false);
  readonly isMestre = input(false);
  /** Morta ou abandonada: não se corrige */
  readonly encerrada = input(false);
  /** Muda quando outra pessoa mexe na ficha */
  readonly recarregar = input(0);
  readonly xpCorrigido = output<void>();

  protected readonly aberto = signal(false);
  protected readonly historico = signal<HistoricoXp | null>(null);
  protected readonly falhou = signal(false);
  protected readonly podeCorrigir = computed(() => this.isMestre() && !this.encerrada());

  protected readonly corrigindo = signal(false);
  protected readonly valor = signal<number | null>(null);
  protected readonly motivo = signal('');
  protected readonly previa = signal<CorrecaoXpResposta | null>(null);
  protected readonly enviando = signal<'simulando' | 'gravando' | null>(null);
  protected readonly erroServidor = signal('');
  private readonly dialogo = viewChild(Dialog);

  protected readonly falta = computed(() => {
    if (!this.valor()) return 'Diga quanto de XP somar ou tirar.';
    return this.motivo().trim() ? '' : 'Escreva o motivo.';
  });

  private corrigeId: number | undefined;
  /** O formulário como abriu, para saber se há o que perder */
  private inicial = '';
  private pedido = 0;
  /** Muda ao abrir, ao fechar e ao trocar de ficha */
  private sessao = 0;
  private fichaCarregada = 0;

  constructor() {
    effect(() => {
      const id = this.fichaId();
      this.recarregar();
      untracked(() => {
        if (id !== this.fichaCarregada) {
          this.fichaCarregada = id;
          this.pedido++;
          this.aberto.set(false);
          this.historico.set(null);
          this.atos.set([]);
          this.descartar();
        } else if (this.aberto()) {
          this.carregar();
        }
      });
    });
  }

  /** Os atos, do mais novo ao mais velho; vazio se não há ou se a leitura falhou */
  private readonly atos = signal<AtoDeRenascimento[]>([]);

  protected readonly informados = computed(() => this.atos().filter((a) => a.informado && !a.desfeitoEm));

  protected fraseDoInformado(ato: AtoDeRenascimento): string {
    const nascidos = (n: number) => `${n} ${n === 1 ? 'renascimento' : 'renascimentos'}`;
    const ascendidos = (n: number) => `${n} ${n === 1 ? 'ascensão' : 'ascensões'}`;
    const { renascimentos: r, ascensoes: a } = ato;
    if (r && a) return `${nascidos(r)} e ${ascendidos(a)} informados`;
    if (ato.tipo === 'ASCENSAO') return `${ascendidos(ato.numero)} ${ato.numero === 1 ? 'informada' : 'informadas'}`;
    return `${nascidos(ato.numero)} ${ato.numero === 1 ? 'informado' : 'informados'}`;
  }

  /** Nem a linha de um ato, nem o XP até o último ato que ainda se pode desfazer */
  protected podeSerCorrigido(l: XpLancamento): boolean {
    if (l.tipo === 'CORRECAO' || l.tipo === 'RENASCIMENTO' || l.corrigido) return false;
    const ate = this.atos().find((a) => a.podeDesfazer)?.lancamentoXpId;
    return ate == null || l.id > ate;
  }

  protected tituloDoAto(l: XpLancamento): string {
    const ato = this.atos().find((a) => a.lancamentoXpId === l.id || a.lancamentoXpDesfeitoId === l.id);
    if (!ato) return 'Renascimento';
    const ascensao = ato.tipo === 'ASCENSAO';
    if (ato.lancamentoXpDesfeitoId === l.id) return ascensao ? 'Ascensão desfeita' : 'Renascimento desfeito';
    return ascensao ? `${ato.numero}ª ascensão` : `${ato.numero}º renascimento`;
  }

  protected numero(n: number): string {
    return menos(n.toLocaleString('pt-BR'));
  }

  protected comSinal(n: number): string {
    return n > 0 ? `+${this.numero(n)}` : this.numero(n);
  }

  protected alternar(): void {
    this.aberto.update((a) => !a);
    if (this.aberto()) this.carregar();
  }

  protected carregar(): void {
    const pedido = ++this.pedido;
    const calada = this.historico() !== null;
    this.falhou.set(false);
    this.api.historicoXp(this.fichaId()).pipe(emSilencio(calada), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (historico) => {
        if (pedido !== this.pedido) return;
        // XP mudado por fora: o que foi simulado deixou de valer
        const antes = this.historico();
        if (antes && antes.xp !== historico.xp) this.previa.set(null);
        this.historico.set(historico);
        if (this.temEtapas() || historico.lancamentos.some((l) => l.tipo === 'RENASCIMENTO')) this.lerAtos(pedido);
      },
      error: () => {
        // Numa releitura, o que está na tela continua valendo
        if (pedido === this.pedido && this.historico() === null) this.falhou.set(true);
      },
    });
  }

  private lerAtos(pedido: number): void {
    this.api.renascimentos(this.fichaId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (atos) => {
        if (pedido === this.pedido) this.atos.set(atos);
      },
      error: () => {},
    });
  }

  protected abrir(lancamento?: XpLancamento): void {
    this.sessao++;
    this.corrigeId = lancamento?.id;
    this.valor.set(lancamento ? -lancamento.xp : null);
    this.motivo.set('');
    this.inicial = this.campos();
    this.previa.set(null);
    this.enviando.set(null);
    this.erroServidor.set('');
    this.corrigindo.set(true);
  }

  protected aoDigitarValor(valor: string | number | null | undefined): void {
    if (soSinalDeMenos(valor)) return;
    const novo = typeof valor === 'number' ? valor : null;
    if (novo === this.valor()) return;
    this.valor.set(novo);
    this.mudouValor();
  }

  /** O que foi simulado deixou de valer */
  protected mudouValor(): void {
    this.previa.set(null);
    this.erroServidor.set('');
  }

  protected simular(): void {
    this.enviar(true);
  }

  protected confirmar(): void {
    if (this.previa()) this.enviar(false);
  }

  private enviar(simular: boolean): void {
    if (this.falta() || this.enviando()) return;
    const fichaId = this.fichaId();
    const sessao = this.sessao;
    const dto: CorrecaoXpDto = {
      xp: this.valor()!,
      motivo: this.motivo().trim(),
      ...(this.corrigeId !== undefined && { corrigeId: this.corrigeId }),
      simular,
    };
    this.enviando.set(simular ? 'simulando' : 'gravando');
    this.erroServidor.set('');
    this.api.corrigirXp(fichaId, dto).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resposta) => {
        if (fichaId !== this.fichaId()) return;
        if (simular) {
          if (sessao !== this.sessao) return;
          this.enviando.set(null);
          this.previa.set(resposta);
          return;
        }
        if (sessao === this.sessao) this.descartar();
        this.toast.success('XP corrigido.');
        this.xpCorrigido.emit();
        this.carregar();
      },
      error: (erro: { error?: { message?: string; errors?: Record<string, string> } }) => {
        if (sessao !== this.sessao) return;
        this.enviando.set(null);
        this.previa.set(null);
        const campos = Object.values(erro.error?.errors ?? {}).join(' ');
        this.erroServidor.set(
          campos || erro.error?.message || 'Não foi possível corrigir. Confira a conexão e tente de novo.',
        );
      },
    });
  }

  private campos(): string {
    return JSON.stringify([this.valor(), this.motivo().trim()]);
  }

  private descartar(): void {
    this.sessao++;
    this.corrigindo.set(false);
    this.enviando.set(null);
  }

  /** O que foi escrito não some calado */
  protected fechar(): void {
    const gravando = this.enviando() === 'gravando';
    if (!gravando && this.campos() === this.inicial) return this.descartar();
    // Gravando, "Descartar" enganaria: a correção entra do mesmo jeito
    this.confirmacao.confirm({
      key: 'historico-xp',
      header: gravando ? 'Ainda salvando' : 'Descartar a correção?',
      message: gravando
        ? 'A correção ainda pode ser gravada. Se sair e o envio falhar, o texto se perde.'
        : 'O que você escreveu ainda não foi salvo.',
      acceptButtonProps: { label: gravando ? 'Sair' : 'Descartar' },
      rejectButtonProps: { label: gravando ? 'Esperar' : 'Continuar escrevendo', severity: 'secondary', outlined: true },
      accept: () => this.descartar(),
    });
  }

  protected aoMudarVisivel(visivel: boolean): void {
    if (visivel || !this.corrigindo()) return;
    this.fechar();
    // o p-dialog já se escondeu sozinho: mostra de novo enquanto pergunta
    const dialogo = this.dialogo();
    if (this.corrigindo() && dialogo) dialogo.visible = true;
  }
}
