import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, forkJoin } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';

import { DonoDoKit } from '@core/models/classe-equipamento-inicial.model';
import { DinheiroInicial, MoedaConfig } from '@core/models/moeda-config.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';

type Quantias = Partial<Record<number, number>>;

/** O PrimeNG fixa o teclado decimal; aqui só entra número inteiro */
const TECLADO_NUMERICO = { pcInputText: { root: { inputmode: 'numeric' } } };

/** Dinheiro que o personagem recebe ao nascer, nas telas de Classe e de Raça */
@Component({
  selector: 'app-dinheiro-inicial',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ButtonModule, InputNumberModule, MessageModule, SkeletonModule],
  template: `
    <div class="flex flex-column gap-3 p-2">
      @if (erro()) {
        <p-message severity="error">
          <div class="flex flex-wrap align-items-center gap-3">
            <span>Não foi possível carregar o dinheiro inicial.</span>
            <p-button label="Tentar novamente" icon="pi pi-refresh" severity="secondary" [outlined]="true"
              (onClick)="recarregar()" />
          </div>
        </p-message>
      } @else if (carregando()) {
        <p-skeleton height="6rem" />
      } @else if (moedas().length === 0) {
        <p-message severity="warn">
          <span>
            Este jogo ainda não tem moedas.
            <a routerLink="/mestre/config/moedas" class="font-semibold">Cadastrar moedas</a>
          </span>
        </p-message>
      } @else {
        <div class="grid">
          @for (moeda of moedas(); track moeda.id) {
            <div class="col-12 sm:col-6 md:col-3 flex flex-column gap-2">
              <label [for]="'dinheiro-' + dono() + '-' + moeda.id" class="flex align-items-center gap-2 font-semibold">
                <span class="flex-shrink-0 border-1 surface-border" style="width: 12px; height: 12px"
                  [style.background-color]="moeda.cor"></span>
                {{ moeda.nome }}
              </label>
              <p-inputnumber [inputId]="'dinheiro-' + dono() + '-' + moeda.id" [fluid]="true" [pt]="tecladoNumerico"
                locale="pt-BR" [maxFractionDigits]="0" [min]="0" [max]="1000000000000" placeholder="0"
                [ngModel]="valores()[moeda.id] ?? null" (ngModelChange)="mudar(moeda.id, $event)"
                (onInput)="mudar(moeda.id, $event.value)" />
            </div>
          }
        </div>
        <div class="flex flex-wrap align-items-center gap-3">
          <p-button label="Salvar dinheiro inicial" severity="secondary" [loading]="salvando()" (onClick)="salvar()" />
          @if (temPendencia()) {
            <span class="text-sm text-color-secondary" role="status">Ainda não salvo</span>
          }
        </div>
      }
    </div>
  `,
})
export class DinheiroInicialComponent {
  protected readonly tecladoNumerico = TECLADO_NUMERICO;
  readonly dono = input<DonoDoKit>('classe');
  readonly donoId = input.required<number>();
  /** Jogo do dono: são dele as moedas */
  readonly jogoId = input.required<number>();

  /** Quantas moedas o dono entrega, a cada carga ou gravação */
  readonly totalMudou = output<number>();

  private readonly configApi = inject(ConfigApiService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly moedas = signal<MoedaConfig[]>([]);
  protected readonly valores = signal<Quantias>({});
  private readonly salvos = signal<Quantias>({});
  protected readonly carregando = signal(true);
  protected readonly erro = signal(false);
  protected readonly salvando = signal(false);
  private carga?: Subscription;

  private readonly mudou = computed(() =>
    this.moedas().some((m) => (this.valores()[m.id] ?? 0) !== (this.salvos()[m.id] ?? 0)),
  );

  constructor() {
    effect(() => {
      this.dono();
      this.donoId();
      this.jogoId();
      untracked(() => this.recarregar());
    });
  }

  /** Há quantia digitada e não gravada: quem fecha o diálogo pergunta antes */
  temPendencia(): boolean {
    return this.mudou();
  }

  protected recarregar(): void {
    this.carga?.unsubscribe();
    this.carregando.set(true);
    this.erro.set(false);
    this.salvando.set(false);
    this.carga = forkJoin({
      moedas: this.configApi.listMoedas(this.jogoId()),
      itens: this.configApi.getDinheiroInicial(this.dono(), this.donoId()),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ moedas, itens }) => {
          this.moedas.set(moedas);
          this.valores.set(this.guardar(itens));
          this.carregando.set(false);
        },
        error: () => {
          this.erro.set(true);
          this.carregando.set(false);
        },
      });
  }

  private guardar(itens: Pick<DinheiroInicial, 'moedaId' | 'quantidade'>[]): Quantias {
    const quantias: Quantias = Object.fromEntries(itens.map((i) => [i.moedaId, i.quantidade]));
    this.salvos.set(quantias);
    this.totalMudou.emit(itens.length);
    return quantias;
  }

  protected mudar(moedaId: number, valor: number | string | null | undefined): void {
    const quantia = Number(valor) || 0;
    this.valores.update((atuais) => ({ ...atuais, [moedaId]: quantia }));
  }

  protected salvar(): void {
    if (this.salvando()) return;
    const donoId = this.donoId();
    const itens = this.moedas()
      .map((m) => ({ moedaId: m.id, quantidade: this.valores()[m.id] ?? 0 }))
      .filter((i) => i.quantidade > 0);

    this.salvando.set(true);
    this.configApi.salvarDinheiroInicial(this.dono(), donoId, itens)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (gravados) => {
          this.toastService.success('Dinheiro inicial salvo', 'Sucesso');
          // O diálogo já pode ser de outro registro
          if (donoId !== this.donoId()) return;
          this.salvando.set(false);
          this.guardar(gravados);
        },
        error: () => this.salvando.set(false),
      });
  }
}
