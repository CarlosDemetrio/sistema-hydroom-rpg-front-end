import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Dialog, DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';

import { FichaResumo, RenascerDto, RenascimentoPrevia, TipoRenascimento } from '@core/models/ficha.model';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { menos } from '@shared/sinal-de-menos';
import { VOLTAR_FECHA } from '@shared/voltar-fecha/voltar-fecha';

const ESPERA = 400;
/** A recusa do servidor por Glória que falta */
const RECUSA_DE_GLORIA = / de Glória\.$/;
const SEM_REDE = 'Sem conexão. Tente de novo.';
const SEM_RESPOSTA = 'Sem resposta. Confira a ficha antes de tentar de novo.';

/** `alvo` é "a:id" (atributo) ou "b:id" (bônus) */
interface LinhaDeOutros {
  chave: number;
  alvo: string | null;
  valor: number | null;
}

/** O Mestre vê o que muda, ajusta a base, digita os dados rolados na mesa e confirma */
@Component({
  selector: 'app-renascer-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    VOLTAR_FECHA, FormsModule, ButtonModule, CheckboxModule, ConfirmDialogModule, DialogModule, InputNumberModule,
    MessageModule, SelectModule, SkeletonModule, TextareaModule,
  ],
  providers: [ConfirmationService],
  template: `
    <p-confirmdialog key="renascer" [style]="{ width: 'min(28rem, 92vw)' }" />

    <p-dialog #dialogo [header]="titulo()" [visible]="aberto()" (visibleChange)="aoMudarVisibilidade($event, dialogo)"
      [modal]="true" [draggable]="false" [resizable]="false" [focusOnShow]="false" [closable]="!gravando()"
      [style]="tela.celular() ? { width: '100vw', height: '100dvh', maxHeight: '100dvh', margin: '0' } : { width: '38rem' }">
      @if (previa(); as p) {
        <div class="flex flex-column gap-4">
          <section class="flex flex-column gap-2" aria-label="O que muda">
            <p class="m-0 text-xl font-semibold">Nível {{ p.antes.nivel }} → {{ p.depois.nivel }}</p>
            <p class="m-0">Vida {{ numero(p.antes.vidaTotal) }} → {{ numero(p.depois.vidaTotal) }}{{ p.encheu ? ', cheia' : '' }}</p>
            @if (p.antes.essenciaTotal !== null) {
              <p class="m-0">Essência {{ numero(p.antes.essenciaTotal) }} → {{ numero(p.depois.essenciaTotal ?? 0) }}{{ p.encheu ? ', cheia' : '' }}</p>
            }
            @if (p.antes.ameacaTotal !== null) {
              <p class="m-0">Ameaça {{ numero(p.antes.ameacaTotal) }} → {{ numero(p.depois.ameacaTotal ?? 0) }}</p>
            }
            @if (p.dado && (p.tipo === 'ASCENSAO' || p.prospeccoes)) {
              <p class="m-0">{{ p.tipo === 'ASCENSAO' ? '1 ' + p.dado.nome + ' junto do d20 em toda jogada.'
                : 'Até ' + p.prospeccoes + ' prospecções de ' + p.dado.nome + ' por sessão.' }}</p>
            }
            @if (p.pontosVantagemGanhos) {
              <p class="m-0">Ganha {{ p.pontosVantagemGanhos }} pontos de vantagem.</p>
            }
            @if (!isNpc()) {
              <p class="m-0">Para distribuir: {{ p.depois.pontosAtributo }} de atributo, {{ p.depois.pontosAptidao }} de aptidão e
                {{ p.depois.pontosVantagem }} de vantagem.</p>
            }
          </section>

          <section class="flex flex-column gap-2" aria-labelledby="renascer-base">
            <h3 id="renascer-base" class="text-xl font-semibold m-0">Base que fica</h3>
            <p class="m-0 text-sm text-color-secondary">Baixe se parte da base veio de pontos de nível.</p>
            @for (a of p.atributos; track a.atributoConfigId) {
              <div class="flex align-items-center gap-2">
                <label [for]="'base-' + a.atributoConfigId" class="flex-1 min-w-0">
                  <span class="block font-semibold">{{ a.nome }}</span>
                  <span class="block text-sm text-color-secondary">total {{ a.totalAntes }} → {{ a.totalDepois }}</span>
                </label>
                <p-inputnumber [inputId]="'base-' + a.atributoConfigId" styleClass="numero" [showButtons]="true"
                  buttonLayout="horizontal" incrementButtonIcon="pi pi-plus" decrementButtonIcon="pi pi-minus"
                  [min]="0" [max]="a.baseAntes + a.nivelAntes" [useGrouping]="false" inputmode="numeric" [disabled]="gravando()"
                  [ngModel]="bases().get(a.atributoConfigId) ?? a.baseAntes"
                  (ngModelChange)="mudarBase(a.atributoConfigId, a.baseAntes, $event)" />
              </div>
            }
          </section>

          @if (p.dadoBase) {
            <section class="flex flex-column gap-2" aria-labelledby="renascer-dados">
              <h3 id="renascer-dados" class="text-xl font-semibold m-0">Role 1d{{ p.dadoBase }} para cada atributo e anote</h3>
              @for (a of p.atributos; track a.atributoConfigId) {
                <div class="flex align-items-center gap-2">
                  <label [for]="'dado-' + a.atributoConfigId" class="flex-1 min-w-0">{{ a.nome }}</label>
                  <p-inputnumber [inputId]="'dado-' + a.atributoConfigId" styleClass="curto" [min]="0" [max]="p.dadoBase"
                    [useGrouping]="false" inputmode="numeric" [disabled]="gravando()"
                    [ngModel]="ganhos().get(a.atributoConfigId) ?? null" (onInput)="anotarDado(a.atributoConfigId, $event.value)"
                    (ngModelChange)="anotarDado(a.atributoConfigId, $event)" />
                </div>
              }
              @if (dadosQueFaltam()) {
                <p class="m-0 text-sm text-color-secondary" role="status">Sem anotar: {{ dadosQueFaltam() }}. Vazio conta como 0.</p>
              }
            </section>
          }

          @if (p.pontosOutros) {
            <section class="flex flex-column gap-2" aria-labelledby="renascer-outros">
              <h3 id="renascer-outros" class="text-xl font-semibold m-0">{{ p.pontosOutros }} pontos para Outros</h3>
              @for (linha of outros(); track linha.chave; let i = $index) {
                <div class="flex flex-wrap align-items-center justify-content-end gap-2">
                  <p-select class="w-full md:w-auto md:flex-1 min-w-0" styleClass="w-full" appendTo="body" [options]="alvos()" [group]="true"
                    placeholder="Atributo ou bônus" [ariaLabel]="'Onde entram os pontos, linha ' + (i + 1)" [disabled]="gravando()"
                    [ngModel]="linha.alvo" (ngModelChange)="mudarOutros(linha.chave, { alvo: $event })" />
                  <p-inputnumber styleClass="curto" [min]="1" [max]="p.pontosOutros" [useGrouping]="false" inputmode="numeric"
                    [ariaLabel]="'Pontos, linha ' + (i + 1)" [disabled]="gravando()" [ngModel]="linha.valor"
                    (onInput)="mudarOutros(linha.chave, { valor: paraNumero($event.value) })"
                    (ngModelChange)="mudarOutros(linha.chave, { valor: $event })" />
                  <p-button icon="pi pi-times" severity="secondary" [text]="true" [ariaLabel]="'Tirar linha ' + (i + 1)"
                    [disabled]="gravando()" (onClick)="tirarOutros(linha.chave)" />
                </div>
              }
              <p-button class="align-self-start" label="Escolher onde" icon="pi pi-plus" severity="secondary" [outlined]="true"
                [disabled]="gravando() || usados() >= p.pontosOutros" (onClick)="novaLinha()" />
              <p class="m-0" role="status">Usados {{ usados() }} de {{ p.pontosOutros }}.</p>
              @if (semAlvo()) {
                <p-message severity="warn" icon="pi pi-exclamation-triangle">Escolha onde entram os pontos, ou tire a linha.</p-message>
              }
              @if (usados() > p.pontosOutros) {
                <p-message severity="warn" icon="pi pi-exclamation-triangle">Passou do limite. Baixe algum valor.</p-message>
              }
            </section>
          }

          <p class="m-0 text-sm text-color-secondary">
            Ficam a base, Outros, vantagens, itens, dinheiro e Glória. Os níveis dos atributos recomeçam.
          </p>
          @if (p.companheiros.length) {
            <p class="m-0">Acompanham: {{ p.companheiros.join(', ') }}.</p>
          }
          @for (aviso of p.avisos; track aviso) {
            <p-message severity="warn" icon="pi pi-exclamation-triangle">{{ aviso }}</p-message>
          }

          <div class="flex flex-column gap-2">
            <label for="renascer-motivo" class="font-semibold">Motivo</label>
            <textarea id="renascer-motivo" pTextarea class="w-full" rows="3" maxlength="500" [disabled]="gravando()"
              [ngModel]="motivo()" (ngModelChange)="motivo.set($event)"></textarea>
          </div>
        </div>
      } @else if (!erro()) {
        <div class="flex flex-column gap-3" aria-busy="true">
          @for (i of [1, 2, 3]; track i) {
            <p-skeleton height="4rem" />
          }
        </div>
      }
      @if (pedeCaixa()) {
        <div class="flex align-items-center gap-2 mt-3 marcar">
          <p-checkbox inputId="renascer-sem-gloria" [binary]="true" [disabled]="gravando()" [ngModel]="passarPorCima()"
            (ngModelChange)="aoPassarPorCima($event)" />
          <label for="renascer-sem-gloria">Ascender mesmo sem a Glória</label>
        </div>
      }
      @if (erro(); as mensagem) {
        <div role="alert" class="flex flex-column align-items-start gap-2 mt-3">
          <p-message severity="error" icon="pi pi-exclamation-circle">{{ mensagem }}</p-message>
          <p-button label="Tentar novamente" severity="secondary" [outlined]="true" (onClick)="simular()" />
        </div>
      }
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [text]="true" [disabled]="gravando()" (onClick)="tentarFechar()" />
        <p-button [label]="rotulo()" [loading]="gravando()" [disabled]="!podeConfirmar()" (onClick)="confirmar()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .marcar { min-height: 44px; }
    :host ::ng-deep .p-button, :host ::ng-deep .p-select { min-height: 44px; }
    :host ::ng-deep .p-select { align-items: center; }
    :host ::ng-deep .numero { width: 9rem; flex: none; }
    :host ::ng-deep .curto { width: 5rem; flex: none; }
    :host ::ng-deep .numero input, :host ::ng-deep .curto input {
      width: 100%; min-width: 0; min-height: 44px; font-size: 16px; text-align: center;
    }
    :host ::ng-deep .numero .p-inputnumber-button { min-width: 44px; }
  `,
})
export class RenascerDialogComponent implements OnDestroy {
  readonly fichaId = input.required<number>();
  readonly nome = input.required<string>();
  readonly resumo = input.required<FichaResumo>();
  readonly isNpc = input(false);

  readonly fechado = output<void>();
  readonly feito = output<TipoRenascimento>();
  /** O servidor disse que a ficha mudou: quem abriu relê o resumo */
  readonly fichaMudou = output<void>();

  private readonly api = inject(FichasApiService);
  private readonly config = inject(ConfigStore);
  private readonly confirmacao = inject(ConfirmationService);
  protected readonly tela = inject(TelaCelular);

  protected readonly tipo = computed<TipoRenascimento>(() => this.resumo().renascimento?.proximo ?? 'RENASCIMENTO');
  private readonly numeroDoAto = computed(() => {
    const etapa = this.resumo().renascimento;
    return 1 + ((this.tipo() === 'ASCENSAO' ? etapa?.ascensoes : etapa?.renascimentos) ?? 0);
  });

  protected readonly aberto = signal(true);
  protected readonly previa = signal<RenascimentoPrevia | null>(null);
  protected readonly simulando = signal(false);
  protected readonly gravando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly bases = signal(new Map<number, number>());
  protected readonly ganhos = signal(new Map<number, number>());
  protected readonly outros = signal<LinhaDeOutros[]>([]);
  protected readonly motivo = signal('');
  protected readonly passarPorCima = signal(false);
  private readonly recusadaPelaGloria = signal(false);
  /** A falta de Glória vem nos avisos da prévia, e o servidor recusa sem a escolha */
  protected readonly pedeCaixa = computed(() => this.recusadaPelaGloria() || this.passarPorCima()
    || !!this.previa()?.avisos.some((a) => RECUSA_DE_GLORIA.test(a)));
  private chave = 0;
  private pedido = 0;
  private espera: ReturnType<typeof setTimeout> | null = null;

  protected readonly titulo = computed(() => {
    const p = this.previa();
    const numero = p?.numero ?? this.numeroDoAto();
    const ato = this.tipo() === 'ASCENSAO' ? 'ª ascensão' : 'º renascimento';
    return `${this.nome()}, ${numero}${ato}${p ? ` de ${p.limite}` : ''}`;
  });
  protected readonly rotulo = computed(() => {
    if (this.simulando()) return 'Conferindo...';
    return this.tipo() === 'ASCENSAO' ? `Fazer ${this.nome()} ascender` : `Renascer ${this.nome()}`;
  });
  /** Só o que vai no pedido: linha sem alvo não usa ponto */
  protected readonly usados = computed(() => this.outros().reduce((s, l) => s + (l.alvo ? (l.valor ?? 0) : 0), 0));
  protected readonly semAlvo = computed(() => this.outros().some((l) => !l.alvo && !!l.valor));
  /** A última conferência falhou: o que está na tela não é o que foi digitado */
  private readonly desatualizada = signal(false);
  protected readonly dadosQueFaltam = computed(() =>
    (this.previa()?.atributos ?? []).filter((a) => !this.ganhos().has(a.atributoConfigId)).map((a) => a.nome).join(', '));
  private readonly passouDoLimite = computed(() => this.usados() > (this.previa()?.pontosOutros ?? 0));
  protected readonly podeConfirmar = computed(() =>
    !!this.previa() && !this.simulando() && !this.gravando() && !this.passouDoLimite()
      && (!this.pedeCaixa() || this.passarPorCima()) && !this.semAlvo() && !this.desatualizada());
  private readonly mudou = computed(() =>
    !!(this.bases().size || this.ganhos().size || this.outros().length || this.motivo().trim()));

  protected readonly alvos = computed(() => [
    {
      label: 'Atributos',
      items: (this.previa()?.atributos ?? []).map((a) => ({ label: a.nome, value: `a:${a.atributoConfigId}` })),
    },
    { label: 'Bônus', items: this.config.bonus().map((b) => ({ label: b.nome, value: `b:${b.id}` })) },
  ]);

  constructor() {
    effect(() => {
      this.fichaId();
      this.tipo();
      this.numeroDoAto();
      untracked(() => {
        if (!this.gravando()) this.simular();
      });
    });
  }

  ngOnDestroy(): void {
    this.pararEspera();
  }

  protected numero(n: number): string {
    return menos(n.toLocaleString('pt-BR'));
  }

  protected paraNumero(valor: string | number | null | undefined): number | null {
    return typeof valor === 'number' ? valor : null;
  }

  protected mudarBase(id: number, hoje: number, valor: number | null): void {
    if (valor === null || valor === (this.bases().get(id) ?? hoje)) return;
    this.bases.update((m) => {
      const novo = new Map(m);
      if (valor === hoje) novo.delete(id);
      else novo.set(id, valor);
      return novo;
    });
    this.agendar();
  }

  protected anotarDado(id: number, valor: string | number | null | undefined): void {
    const dado = this.previa()?.dadoBase ?? 0;
    const n = typeof valor === 'number' ? Math.min(Math.max(valor, 0), dado) : null;
    if (n === (this.ganhos().get(id) ?? null)) return;
    this.ganhos.update((m) => {
      const novo = new Map(m);
      if (n === null) novo.delete(id);
      else novo.set(id, n);
      return novo;
    });
    this.agendar();
  }

  protected novaLinha(): void {
    const resta = (this.previa()?.pontosOutros ?? 0) - this.usados();
    this.outros.update((l) => [...l, { chave: ++this.chave, alvo: null, valor: resta > 0 ? resta : null }]);
  }

  protected tirarOutros(chave: number): void {
    this.outros.update((l) => l.filter((x) => x.chave !== chave));
    this.agendar();
  }

  protected mudarOutros(chave: number, parte: Partial<LinhaDeOutros>): void {
    const atual = this.outros().find((l) => l.chave === chave);
    if (!atual || Object.entries(parte).every(([k, v]) => atual[k as keyof LinhaDeOutros] === v)) return;
    this.outros.update((l) => l.map((x) => (x.chave === chave ? { ...x, ...parte } : x)));
    this.agendar();
  }

  private agendar(): void {
    this.pararEspera();
    // Passado do limite o servidor recusaria: espera o Mestre acertar
    if (this.passouDoLimite()) return;
    this.simulando.set(true);
    // Só a última resposta vale: a que está no ar já não serve
    this.pedido++;
    this.espera = setTimeout(() => this.simular(), ESPERA);
  }

  private pararEspera(): void {
    if (this.espera) clearTimeout(this.espera);
    this.espera = null;
    this.simulando.set(false);
  }

  private corpo(): RenascerDto {
    const motivo = this.motivo().trim();
    const bases = [...this.bases()].map(([atributoConfigId, base]) => ({ atributoConfigId, base }));
    const ganhosBase = [...this.ganhos()].map(([atributoConfigId, valor]) => ({ atributoConfigId, valor }));
    const outros = this.outros()
      .filter((l) => l.alvo && l.valor)
      .map((l) => {
        const [tipo, id] = l.alvo!.split(':');
        return { [tipo === 'a' ? 'atributoConfigId' : 'bonusConfigId']: Number(id), valor: l.valor! };
      });
    return {
      tipo: this.tipo(),
      numero: this.numeroDoAto(),
      ...(motivo && { motivo }),
      ...(bases.length && { bases }),
      ...(ganhosBase.length && { ganhosBase }),
      ...(outros.length && { outros }),
      ...(this.passarPorCima() && { passarPorCima: true }),
    };
  }

  protected aoPassarPorCima(marcado: boolean): void {
    this.passarPorCima.set(marcado);
    this.simular();
  }

  protected simular(): void {
    this.pararEspera();
    const pedido = ++this.pedido;
    this.simulando.set(true);
    this.erro.set(null);
    this.api.renascer(this.fichaId(), { ...this.corpo(), simular: true }).subscribe({
      next: (previa) => {
        if (pedido !== this.pedido) return;
        this.simulando.set(false);
        this.desatualizada.set(false);
        this.previa.set(previa);
      },
      error: (falha: HttpErrorResponse) => {
        if (pedido !== this.pedido) return;
        this.simulando.set(false);
        // A prévia anterior fica: é nela que se corrige o que o servidor recusou
        this.desatualizada.set(true);
        this.erro.set(this.mensagem(falha));
        this.recusadaPelaGloria.set(RECUSA_DE_GLORIA.test(falha.error?.message ?? ''));
        if (falha.status === 409) this.fichaMudou.emit();
      },
    });
  }

  protected confirmar(): void {
    if (!this.podeConfirmar()) return;
    this.gravando.set(true);
    this.erro.set(null);
    this.api.renascer(this.fichaId(), this.corpo()).subscribe({
      next: () => this.feito.emit(this.tipo()),
      error: (falha: HttpErrorResponse) => {
        this.gravando.set(false);
        if (RECUSA_DE_GLORIA.test(falha.error?.message ?? '')) this.recusadaPelaGloria.set(true);
        if (falha.status !== 409) {
          // Sem resposta, o servidor pode ter gravado
          this.erro.set(falha.status === 0 ? SEM_RESPOSTA : this.mensagem(falha));
          return;
        }
        this.fichaMudou.emit();
        this.simular();
        this.erro.set('A ficha mudou enquanto você olhava.');
      },
    });
  }

  private mensagem(falha: HttpErrorResponse): string {
    if (falha.status === 0) return SEM_REDE;
    return falha.error?.message ?? 'Não foi possível conferir. Tente de novo.';
  }

  protected tentarFechar(): void {
    if (!this.mudou()) {
      this.fechado.emit();
      return;
    }
    this.confirmacao.confirm({
      key: 'renascer',
      header: 'Descartar as mudanças?',
      message: 'O que você digitou e não confirmou será perdido.',
      acceptLabel: 'Descartar',
      rejectLabel: 'Continuar editando',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.fechado.emit(),
      reject: () => this.aberto.set(true),
    });
  }

  protected aoMudarVisibilidade(visivel: boolean, dialogo: Dialog): void {
    if (visivel) return;
    // O p-dialog liga o Esc só ao abrir: enviando, desfaz o fechamento
    if (this.gravando()) {
      dialogo.visible = true;
      return;
    }
    this.aberto.set(false);
    this.tentarFechar();
  }
}
