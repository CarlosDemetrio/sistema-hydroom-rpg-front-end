import {
  ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, output, signal, untracked,
} from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { Observable } from 'rxjs';

import type { FichaResumo } from '@core/models/ficha.model';
import type { Chamada } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { DadoDaMesaComponent } from '@shared/components/mesa/dado-da-mesa.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { RolarNaMesaComponent } from '@shared/components/mesa/rolar-na-mesa.component';
import { TelaDaMesaComponent } from './tela-da-mesa.component';

/** A faixa da mesa online na ficha do jogador, sempre à vista. Ela fornece a mesa a tudo o que abre. */
@Component({
  selector: 'app-mesa-na-ficha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MesaStore],
  imports: [ButtonDirective, DadoDaMesaComponent, RolarNaMesaComponent, TelaDaMesaComponent],
  styles: `
    :host { display: contents; }
    button { min-height: 44px; }
    .linha {
      position: sticky; top: 0; z-index: 10;
      display: flex; align-items: center; gap: 7px;
      height: 56px; padding: 0 12px;
      background: var(--app-cartao);
      border-bottom: 1px solid var(--app-linha);
    }
    .linha.embaixo {
      position: fixed; inset: auto 0 0 0; z-index: 900;
      box-sizing: content-box;
      padding-bottom: env(safe-area-inset-bottom);
      border-bottom: 0;
      /* sombra, e não borda: a faixa mede os 56 px que a ficha reserva */
      box-shadow: inset 0 1px var(--app-linha);
    }
    /* as abas já guardam a área segura */
    .linha.sobre-abas { bottom: calc(56px + env(safe-area-inset-bottom)); padding-bottom: 0; }
    .troca {
      flex: 1; min-width: 0; min-height: 44px; padding: 0;
      display: flex; align-items: center; gap: 10px;
      border: 0; background: none; color: inherit; font: inherit; text-align: left;
    }
    button.troca { cursor: pointer; }
    .troca i { color: var(--app-acao); }
    .troca > span { min-width: 0; }
    .troca small, .troca strong {
      display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; line-height: 1.3;
    }
    .troca small { font-size: 14px; color: var(--app-apagado); }
    .troca strong { font-weight: 600; }
    .corta { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .botoes { display: flex; flex: none; gap: 7px; }
    /* a recusa não muda a altura da faixa */
    .recusa { position: absolute; left: 0; right: 0; top: 100%; background: var(--app-cartao); }
    .embaixo .recusa { top: auto; bottom: 100%; }
  `,
  template: `
    @if (visivel()) {
      <div class="linha" [class.embaixo]="telaCelular.celular()"
        [class.sobre-abas]="telaCelular.celular() && !telaCelular.deitado()">
        <!-- sempre na tela, para o leitor ouvir quando a chamada chega sem perder o foco -->
        <span role="status" class="p-hidden-accessible">@if (chamada(); as c) {O Mestre chamou: {{ c.titulo }}@if (outras()) {, mais {{ outras() }}}}</span>
        @if (chamada(); as c) {
          @if (store.estado()?.entrei === false) {
            <div class="troca">
              <i class="pi pi-comments" aria-hidden="true"></i>
              <span><small>O Mestre chamou{{ outras() ? ' · mais ' + outras() : '' }}</small>&ngsp;<strong>{{ c.titulo }}</strong></span>
            </div>
          } @else {
            <button type="button" class="troca" (click)="tela.set(true)">
              <i class="pi pi-comments" aria-hidden="true"></i>
              <span><small>O Mestre chamou{{ outras() ? ' · mais ' + outras() : '' }}</small>&ngsp;<strong>{{ c.titulo }}</strong></span>
            </button>
          }
          <div class="botoes">
            <button pButton type="button" severity="secondary" [text]="true" (click)="agoraNao(c)">Agora não</button>
            <button pButton type="button" (click)="rolar(c)">Rolar</button>
          </div>
        } @else if (!store.estado()) {
          <span class="corta">Não foi possível ler a mesa</span>
          <button pButton type="button" severity="secondary" [outlined]="true" (click)="store.reler()">Tentar de novo</button>
        } @else if (store.estado()!.entrei === false) {
          <span class="corta">O Mestre abriu a mesa online</span>
          <button pButton type="button" (click)="entrar()">Entrar</button>
        } @else {
          <button type="button" class="troca" (click)="tela.set(true)">
            <i class="pi pi-comments" aria-hidden="true"></i>
            <span><small>Mesa online</small>&ngsp;<strong>{{ resumoDaMesa() }}</strong></span>
          </button>
        }
        @if (recusa(); as texto) {
          <p class="recusa m-0 px-3 py-1 text-sm" role="alert">{{ texto }}</p>
        }
      </div>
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
  /** A faixa está na tela: a ficha reserva o espaço dela */
  readonly faixa = output<boolean>();

  protected readonly store = inject(MesaStore);
  protected readonly telaCelular = inject(TelaCelular);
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
    if (!j) return 'Nenhuma jogada ainda';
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
    effect(() => {
      const ha = this.visivel();
      untracked(() => this.faixa.emit(ha));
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
