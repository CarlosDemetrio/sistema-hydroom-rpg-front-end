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
  host: { '[class.ao-lado]': 'naColuna()' },
  imports: [ButtonDirective, DadoDaMesaComponent, RolarNaMesaComponent, TelaDaMesaComponent],
  styles: `
    :host { display: contents; }
    :host(.ao-lado) { display: block; min-width: 0; }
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
    .troca > span { flex: 1; min-width: 0; }
    .troca small, .troca strong {
      display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; line-height: 1.3;
    }
    .troca small { font-size: 14px; color: var(--app-apagado); }
    .troca strong { font-weight: 600; }
    /* quem corta é o nome: o total e o teste vêm inteiros */
    .troca strong.resumo-da-mesa { display: flex; gap: .25em; }
    .quem { min-width: 3ch; overflow: hidden; text-overflow: ellipsis; }
    .resto { flex: none; overflow: hidden; text-overflow: ellipsis; }
    .quem ~ .resto { max-width: calc(100% - 4ch); }
    .corta { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .botoes { display: flex; flex: none; gap: 7px; }
    /* a recusa não muda a altura da faixa */
    .recusa { position: absolute; left: 0; right: 0; top: 100%; background: var(--app-cartao); }
    .embaixo .recusa { top: auto; bottom: 100%; }
  `,
  template: `
    <!-- ao lado não há faixa: a chamada está no rodapé da coluna, sempre à vista -->
    @if (visivel() && !naColuna()) {
      <div class="linha" [class.embaixo]="telaCelular.celular()"
        [class.sobre-abas]="telaCelular.celular() && !telaCelular.deitado()">
        <!-- sempre na tela, para o leitor ouvir quando a chamada chega sem perder o foco -->
        <span role="status" class="p-hidden-accessible">@if (chamada(); as c) {O Mestre chamou: {{ c.titulo }}@if (outras()) {, mais {{ outras() }}}}</span>
        @if (cobreAFicha()) {
          <button type="button" class="troca" (click)="escolha.set(false)">
            <i class="pi pi-arrow-left" aria-hidden="true"></i>
            <span><small>Voltar à ficha</small>&ngsp;<strong>{{ aba() }}</strong></span>
          </button>
        } @else if (chamada(); as c) {
          @if (store.estado()?.entrei === false) {
            <div class="troca">
              <i class="pi pi-comments" aria-hidden="true"></i>
              <span><small>O Mestre chamou{{ outras() ? ' · mais ' + outras() : '' }}</small>&ngsp;<strong>{{ c.titulo }}</strong></span>
            </div>
          } @else {
            <button type="button" class="troca" (click)="escolha.set(true)">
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
          <button type="button" class="troca" (click)="escolha.set(true)">
            <i class="pi pi-comments" aria-hidden="true"></i>
            <span><small>Mesa online</small>&ngsp;<strong class="resumo-da-mesa">@if (resumoDaMesa().quem; as quem) {<span class="quem">{{ quem }}</span>&ngsp;}<span class="resto">{{ resumoDaMesa().resto }}</span></strong></span>
          </button>
        }
        @if (recusa(); as texto) {
          <p class="recusa m-0 px-3 py-1 text-sm" role="alert">{{ texto }}</p>
        }
      </div>
    }

    @if (tela()) {
      <app-tela-da-mesa [jogoId]="jogoId()" [fichaId]="fichaId()" [adiadas]="adiadas()" (rolar)="rolar($event)"
        [coberta]="janela() !== null && !guardada()"
        (adiou)="adiar($event)" [emColuna]="naColuna() && !grande()" (ampliar)="grande.set(true)"
        (fechar)="grande() ? grande.set(false) : escolha.set(false)" />
    }
    <!-- pela identidade: outra chamada é outra janela, sem herdar o que se digitou na primeira -->
    @for (j of janela() ? [janela()!] : []; track j) {
      <app-rolar-na-mesa [jogoId]="jogoId()" [fichaId]="fichaId()" [resumo]="resumo()" [chamada]="j.chamada"
        [escondida]="guardada()" (guardar)="guardada.set(true)" (verFicha)="verFicha()"
        (rolou)="store.reler()" (fechar)="janela.set(null)" />
    }
    <app-dado-da-mesa />
  `,
})
export class MesaNaFichaComponent {
  readonly jogoId = input.required<number>();
  readonly fichaId = input.required<number>();
  readonly resumo = input.required<FichaResumo>();
  /** A aba aberta na ficha, dita na volta */
  readonly aba = input('');
  /** Há tela ou janela aberta: a ficha não tira a mesa debaixo da pessoa */
  readonly emUso = output<boolean>();
  /** A faixa está na tela: a ficha reserva o espaço dela */
  readonly faixa = output<boolean>();
  /** A mesa está numa coluna ao lado: a ficha abre lugar para ela */
  readonly aoLado = output<boolean>();

  protected readonly store = inject(MesaStore);
  protected readonly telaCelular = inject(TelaCelular);
  private readonly api = inject(MesaApiService);

  /** Nulo: a pessoa ainda não escolheu. No computador largo, quem entrou já vê a mesa ao lado */
  protected readonly escolha = linkedSignal<number, boolean | null>({ source: this.fichaId, computation: () => null });
  protected readonly cabeAoLado = computed(() => !this.telaCelular.celular() && this.telaCelular.duasListas());
  /** A mesa grande, na gaveta, a pedido de quem está com a coluna */
  protected readonly grande = linkedSignal({ source: this.fichaId, computation: () => false });
  protected readonly tela = computed(() => {
    const e = this.store.estado();
    return this.grande() || (this.escolha() ?? (this.cabeAoLado() && !!e?.aberta && e.entrei !== false));
  });
  protected readonly naColuna = computed(() => this.tela() && this.cabeAoLado());
  protected readonly janela = linkedSignal<number, { chamada: Chamada | null } | null>(
    { source: this.fichaId, computation: () => null });
  /** A janela da chamada, fora da vista e com o que foi digitado */
  protected readonly guardada = linkedSignal({ source: this.fichaId, computation: () => false });
  protected readonly cobreAFicha = computed(() => this.telaCelular.celular() && this.tela());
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
    if (!j) return { quem: '', resto: 'Nenhuma jogada ainda' };
    if (this.store.rolando().has(j.id)) return { quem: j.quem, resto: 'está rolando…' };
    return { quem: j.quem, resto: j.soTotal ? `tirou ${j.total}` : `tirou ${j.total} em ${j.titulo}` };
  });

  constructor() {
    effect(() => {
      const jogoId = this.jogoId();
      untracked(() => this.store.ligar(jogoId));
    });
    effect(() => {
      // A coluna que abriu sozinha some com a mesa encerrada; a que a pessoa abriu fica para ler
      const emUso = this.escolha() === true || this.grande() || (this.janela() !== null && !this.guardada());
      untracked(() => this.emUso.emit(emUso));
    });
    // Guardada, a janela some se o Mestre cancelou a chamada ou encerrou a mesa; "Agora não" não a apaga
    effect(() => {
      const id = this.janela()?.chamada?.id;
      const estado = this.store.estado();
      if (!id || !this.guardada() || !estado || estado.chamadas?.some((c) => c.id === id)) return;
      untracked(() => this.janela.set(null));
    });
    effect(() => {
      const ha = this.visivel() && !this.naColuna();
      untracked(() => this.faixa.emit(ha));
    });
    effect(() => {
      const aoLado = this.naColuna();
      untracked(() => this.aoLado.emit(aoLado));
    });
  }

  /** Fecha a mesa que cobre a ficha; falso se não havia o que fechar */
  voltarAFicha(): boolean {
    if (!this.cobreAFicha()) return false;
    this.escolha.set(false);
    return true;
  }

  protected rolar(chamada: Chamada | null): void {
    this.guardada.set(false);
    if (chamada && this.janela()?.chamada?.id === chamada.id) return;
    this.janela.set({ chamada });
  }

  protected verFicha(): void {
    this.guardada.set(true);
    this.grande.set(false);
    // A coluna não cobre nada: fica
    if (!this.naColuna()) this.escolha.set(false);
  }

  protected adiar(id: string): void {
    this.adiadas.update((antes) => new Set(antes).add(id));
  }

  protected entrar(): void {
    this.pedir(this.api.entrar(this.jogoId(), this.fichaId()), () => this.store.reler());
  }

  protected agoraNao(chamada: Chamada): void {
    this.pedir(this.api.agoraNao(this.jogoId(), chamada.id, this.fichaId()),
      () => this.adiar(chamada.id));
  }

  private pedir(pedido: Observable<unknown>, deuCerto: () => void): void {
    this.recusa.set(null);
    pedido.subscribe({
      next: deuCerto,
      error: (erro) => this.recusa.set(erro?.error?.message ?? 'Sem resposta do servidor.'),
    });
  }
}
