import {
  ChangeDetectionStrategy, Component, DestroyRef, InjectionToken, ViewChild, computed, effect, inject, signal, untracked,
} from '@angular/core';

import { MesaDeDadosComponent } from '@shared/components/dado/mesa-de-dados.component';
import { destaques } from './destaques';
import { MesaStore } from './mesa.store';

/** Quanto esperar o dado antes de mostrar o resultado sem ele */
const PRAZO_MS = 4000;
/** Quanto o resultado fica na mesa depois de o dado parar */
const NA_TELA_MS = 2500;

/** O desenho em 3D é grande: trocado nos testes */
export const BAIXAR_DESENHO = new InjectionToken<() => Promise<unknown>>('BaixarDesenho', {
  providedIn: 'root',
  factory: () => () => import('@shared/components/dado/desenho-dados'),
});

/**
 * O dado que cai para todos: por cima da tela, sem travar o resto. Quem mostra a mesa fornece o
 * `MesaStore` e põe uma destas peças.
 */
@Component({
  selector: 'app-dado-da-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MesaDeDadosComponent],
  styles: `
    :host {
      position: fixed;
      inset: auto 0 0 0;
      /* acima das barras da tela e do rodapé de uma gaveta: o botão principal fica livre */
      margin-bottom: max(88px, calc(var(--barra-abas-altura, 0px) + var(--barra-acoes-altura, 0px) + 8px));
      z-index: 10000;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }

    .cartao {
      pointer-events: auto;
      cursor: pointer;
      width: min(360px, calc(100vw - 16px));
    }

    /* no computador a mesa de dados tem 400 px e cobriria o meio da tela: aqui, a altura do celular */
    :host ::ng-deep app-mesa-de-dados .palco { height: 232px; }

    button { min-width: 44px; min-height: 44px; }
  `,
  template: `
    <span class="p-hidden-accessible" role="status">{{ anuncio() }}</span>
    @if (store.atual(); as jogada) {
      <div class="cartao surface-card border-1 surface-border border-round shadow-4 p-2 text-center" (click)="tocar()">
        <div class="flex align-items-center gap-2">
          <span class="flex-1 font-semibold" style="overflow-wrap: anywhere">
            {{ jogada.quem }}@if (titulo(); as t) { · {{ t }} }
          </span>
          <button type="button" class="border-none bg-transparent cursor-pointer text-color-secondary"
            [attr.aria-label]="store.pousou() ? 'Fechar' : 'Pular'"><i class="pi pi-times" aria-hidden="true"></i></button>
        </div>
        @defer (on immediate) {
          <app-mesa-de-dados #mesa />
        } @error {
          <span #semDesenho></span>
        }
        <div class="text-3xl font-semibold">{{ store.pousou() ? jogada.total : '…' }}</div>
        @if (destaque(); as texto) {
          <div class="font-semibold" aria-hidden="true">{{ texto }}</div>
        }
      </div>
    }
  `,
})
export class DadoDaMesaComponent {
  protected readonly store = inject(MesaStore);
  private readonly baixar = inject(BAIXAR_DESENHO);

  private readonly id = computed(() => this.store.atual()?.id ?? null);
  private readonly aberta = computed(() => !!this.store.estado()?.aberta);
  protected readonly titulo = computed(() => {
    const j = this.store.atual();
    return j && !j.soTotal ? j.titulo : null;
  });
  /** Só com o dado parado: antes, entregaria o que saiu */
  protected readonly destaque = computed(() => {
    const j = this.store.atual();
    return j && !j.soTotal && this.store.pousou() ? destaques(j).join(' · ') : '';
  });
  protected readonly anuncio = computed(() => {
    const j = this.store.atual();
    if (!j) return '';
    if (!this.store.pousou()) return `${j.quem} está rolando…`;
    const extra = this.destaque();
    return `${j.quem} rolou ${this.titulo() ?? ''}: ${j.total}${extra ? `. ${extra}` : ''}`;
  });

  private readonly mesa = signal<MesaDeDadosComponent | undefined>(undefined);
  @ViewChild('mesa') set aMesa(mesa: MesaDeDadosComponent | undefined) {
    this.mesa.set(mesa);
  }
  /** O pedaço do @defer não veio: o resultado sai na hora */
  @ViewChild('semDesenho') set aFalha(marca: unknown) {
    const id = untracked(this.id);
    if (marca && id) queueMicrotask(() => this.store.pousar(id));
  }

  private prazo?: ReturnType<typeof setTimeout>;
  private saida?: ReturnType<typeof setTimeout>;

  constructor() {
    // Ao entrar já baixa, para a primeira jogada não atrasar
    effect(() => {
      if (this.aberta()) untracked(() => void this.baixar().catch(() => undefined));
    });
    effect(() => {
      const id = this.id();
      clearTimeout(this.prazo);
      clearTimeout(this.saida);
      if (id) this.prazo = setTimeout(() => this.store.pousar(id), PRAZO_MS);
    });
    effect(() => {
      const id = this.id();
      const mesa = this.mesa();
      if (id && mesa) untracked(() => this.lancar(id, mesa));
    });
    effect(() => {
      const id = this.id();
      if (!id || !this.store.pousou()) return;
      clearTimeout(this.prazo);
      this.saida = setTimeout(() => this.store.concluir(id), NA_TELA_MS);
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.prazo);
      clearTimeout(this.saida);
      // Sem a peça, ninguém pousaria o dado
      this.store.esvaziar();
    });
  }

  protected tocar(): void {
    const id = this.id();
    if (!id) return;
    if (this.store.pousou()) return this.store.concluir(id);
    this.mesa()?.pular();
    this.store.pousar(id);
  }

  private lancar(id: string, mesa: MesaDeDadosComponent): void {
    const jogada = this.store.atual();
    if (!jogada || jogada.soTotal) return;
    void mesa.rolar(jogada.dados.map((d) => ({ faces: d.faces, valor: d.valor, fora: false })))
      .then(() => this.store.pousar(id));
    // Pulado antes de o desenho chegar: o dado aparece parado
    if (this.store.pousou()) mesa.pular();
  }
}
