import {
  ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, output, signal, untracked,
} from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { Observable } from 'rxjs';

import type { FichaResumo } from '@core/models/ficha.model';
import type { Chamada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { DadoDaMesaComponent } from '@shared/components/mesa/dado-da-mesa.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { RolarNaMesaComponent } from '@shared/components/mesa/rolar-na-mesa.component';
import { TelaDaMesaComponent } from './tela-da-mesa.component';

/** A linha da mesa online no topo da ficha do jogador. Ela fornece a mesa a tudo o que abre. */
@Component({
  selector: 'app-mesa-na-ficha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MesaStore],
  imports: [ButtonDirective, DadoDaMesaComponent, RolarNaMesaComponent, TelaDaMesaComponent],
  styles: `
    button { min-height: 44px; }
    .corta { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  `,
  template: `
    @if (visivel()) {
      <div class="linha flex align-items-center flex-wrap gap-2 px-2 py-1 border-bottom-1 surface-border">
        <!-- sempre na tela, para o leitor ouvir quando a chamada chega sem perder o foco -->
        <!-- numa linha só; sem espaço ao lado, os botões descem e o nome do teste fica inteiro -->
        <span role="status" class="flex" [class.px-2]="!!chamada()" [class.p-hidden-accessible]="!chamada()"
          [style.flex]="chamada() ? '1 1 18rem' : null" style="min-width: 0">
          @if (chamada(); as c) {
            <strong class="corta">O Mestre chamou: {{ c.titulo }}</strong>
            @if (outras()) {
              <span class="flex-none ml-1 text-color-secondary">&ngsp;mais {{ outras() }}</span>
            }
          }
        </span>
        @if (chamada(); as c) {
          <div class="flex gap-2 ml-auto">
            <button pButton type="button" severity="secondary" [text]="true" (click)="agoraNao(c)">Agora não</button>
            <button pButton type="button" (click)="rolar(c)">Rolar</button>
          </div>
        } @else if (!store.estado()) {
          <span class="flex-1 px-2 corta">Não foi possível ler a mesa</span>
          <button pButton type="button" severity="secondary" [outlined]="true" (click)="store.reler()">Tentar de novo</button>
        } @else if (store.estado()!.entrei === false) {
          <span class="flex-1 px-2 corta">O Mestre abriu a mesa online</span>
          <button pButton type="button" (click)="entrar()">Entrar</button>
        } @else {
          <button pButton type="button" severity="secondary" [text]="true" class="flex-1 justify-content-between gap-2 px-2"
            style="min-width: 0" (click)="tela.set(true)">
            <span class="corta">{{ resumoDaMesa() }}</span> <span aria-hidden="true">›</span>
          </button>
        }
      </div>
      @if (recusa(); as texto) {
        <p class="m-0 px-3 py-1 text-sm" role="alert">{{ texto }}</p>
      }
    }

    @if (tela()) {
      <app-tela-da-mesa [jogoId]="jogoId()" [fichaId]="fichaId()" [adiadas]="adiadas()" (rolar)="rolar($event)"
        [coberta]="janela() !== null"
        (fechar)="tela.set(false)" />
    }
    @if (janela(); as j) {
      <app-rolar-na-mesa [jogoId]="jogoId()" [fichaId]="fichaId()" [resumo]="resumo()" [chamada]="j.chamada"
        (rolou)="store.reler()" (fechar)="janela.set(null)" />
    }
    <app-dado-da-mesa />
  `,
})
export class MesaNaFichaComponent {
  readonly jogoId = input.required<number>();
  readonly fichaId = input.required<number>();
  readonly resumo = input.required<FichaResumo>();
  /** Há tela ou janela aberta: a ficha não tira a mesa debaixo da pessoa */
  readonly emUso = output<boolean>();

  protected readonly store = inject(MesaStore);
  private readonly api = inject(MesaApiService);

  protected readonly tela = linkedSignal({ source: this.fichaId, computation: () => false });
  protected readonly janela = linkedSignal<number, { chamada: Chamada | null } | null>(
    { source: this.fichaId, computation: () => null });
  protected readonly recusa = signal<string | null>(null);
  /** O que o jogador deixou para depois: sai da linha, continua dentro da mesa */
  protected readonly adiadas = signal<ReadonlySet<string>>(new Set());

  protected readonly visivel = computed(() => {
    const estado = this.store.estado();
    return estado ? estado.aberta : !!this.store.erro();
  });
  private readonly chamadas = computed(() => (this.store.estado()?.chamadas ?? [])
    .filter((c) => c.fichaId === this.fichaId() && c.situacao !== 'AGORA_NAO' && !this.adiadas().has(c.id)));
  protected readonly chamada = computed(() => this.chamadas()[0] ?? null);
  protected readonly outras = computed(() => Math.max(0, this.chamadas().length - 1));

  protected readonly resumoDaMesa = computed(() => {
    const j = this.store.jogadas().find((jogada) => !jogada.anulada);
    if (!j) return 'Mesa online aberta';
    if (this.store.rolando().has(j.id)) return `${j.quem} está rolando…`;
    return j.soTotal ? `${j.quem} tirou ${j.total}` : `${j.quem} tirou ${j.total} em ${j.titulo}`;
  });

  constructor() {
    effect(() => {
      const jogoId = this.jogoId();
      untracked(() => this.store.ligar(jogoId));
    });
    effect(() => {
      const emUso = this.tela() || this.janela() !== null;
      untracked(() => this.emUso.emit(emUso));
    });
  }

  protected rolar(chamada: Chamada | null): void {
    this.janela.set({ chamada });
  }

  protected entrar(): void {
    this.pedir(this.api.entrar(this.jogoId(), this.fichaId()), () => this.store.reler());
  }

  protected agoraNao(chamada: Chamada): void {
    this.pedir(this.api.agoraNao(this.jogoId(), chamada.id, this.fichaId()),
      () => this.adiadas.update((antes) => new Set(antes).add(chamada.id)));
  }

  private pedir(pedido: Observable<unknown>, deuCerto: () => void): void {
    this.recusa.set(null);
    pedido.subscribe({
      next: deuCerto,
      error: (erro) => this.recusa.set(erro?.error?.message ?? 'Sem resposta do servidor.'),
    });
  }
}
