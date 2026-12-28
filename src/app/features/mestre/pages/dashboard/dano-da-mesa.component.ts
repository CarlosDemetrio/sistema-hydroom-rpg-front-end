import {
  ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { timeout } from 'rxjs';

import type { FichaEstadoCombate } from '@core/models/ficha.model';
import type { DanoRequest, JogadaAVista } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { novoId } from '@features/jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';
import { CorpoComponent } from '@shared/components/corpo/corpo.component';
import { bloqueioDoGolpe, previaDoGolpe } from '@shared/components/corpo/golpe';
import { PRAZO_DO_ENVIO_MS, motivoDaRecusa, podeTerGravado } from '@shared/components/mesa/envio';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { PainelLeituraService } from './painel-leitura.service';

/** Acima disso o servidor recusa */
const MAXIMO = 100_000;
const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Dano dado pela mesa: escolher em quem e quanto. Um toque aplica, porque há desfazer. */
@Component({
  selector: 'app-dano-da-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, InputText, CorpoComponent, JanelaDaCarteiraComponent],
  styles: `
    button, input { min-height: 44px; }
    input { font-size: 16px; }
    .lista { max-height: 30dvh; overflow-y: auto; }
  `,
  template: `
    <app-janela-da-carteira titulo="Aplicar dano" [travada]="envio() === 'enviando'" (fechar)="fechar.emit()">
      <div class="flex flex-column gap-3">
        <div class="flex flex-column gap-2">
          <span class="font-semibold">Em quem</span>
          <input pInputText type="search" inputmode="search" class="w-full" placeholder="Buscar quem leva"
            aria-label="Buscar quem leva" [value]="busca()" (input)="busca.set($any($event.target).value)" />
          <div class="lista flex flex-column gap-2">
            @for (a of achados(); track a.id) {
              <button pButton type="button" severity="secondary" [outlined]="a.id !== fichaId()"
                class="flex-shrink-0 justify-content-start gap-2" [disabled]="travado()"
                [attr.aria-pressed]="a.id === fichaId()" (click)="escolher(a.id)">
                @if (a.id === fichaId()) {
                  <i class="pi pi-check" aria-hidden="true"></i>
                }
                <span class="text-left" style="overflow-wrap: anywhere">{{ a.nome }}</span>
              </button>
            } @empty {
              <p class="m-0 text-color-secondary">Ninguém com "{{ busca() }}"</p>
            }
          </div>
        </div>

        <label class="flex flex-column gap-2">
          <span class="font-semibold">Quanto</span>
          <input pInputText type="text" inputmode="numeric" autocomplete="off" class="w-full text-center text-2xl"
            aria-label="Quanto" [readOnly]="travado()" [value]="texto()" (input)="texto.set($any($event.target).value)" />
          @if (texto() && !quantia()) {
            <small class="text-color-secondary">Um número inteiro, a partir de 1.</small>
          }
        </label>

        @if (membros().length) {
          <app-corpo [membros]="membros()" [escolhido]="membroId()" [travado]="travado()" (escolher)="membroId.set($event)" />
          <p class="m-0" aria-live="polite">{{ previa() }}</p>
          @if (bloqueio(); as motivo) {
            <p class="m-0">{{ motivo }}</p>
            <button pButton type="button" severity="secondary" [outlined]="true" [disabled]="travado()"
              (click)="membroId.set(null)">Usar Corpo todo</button>
          }
        }

        @if (envio() === 'semResposta') {
          <p class="m-0" role="alert">Sem resposta do servidor. Tentar de novo não conta duas vezes.</p>
        } @else if (recusa(); as texto) {
          <p class="m-0" role="alert">{{ texto }}</p>
        }
      </div>

      <div rodape class="flex justify-content-end flex-wrap gap-2">
        @if (envio() === 'semResposta') {
          <button pButton type="button" data-principal (click)="enviar()">Tentar de novo</button>
        } @else {
          <button pButton type="button" severity="danger" data-principal [loading]="envio() === 'enviando'"
            [disabled]="!pronto()" (click)="aplicar()">{{ rotulo() }}</button>
        }
      </div>
    </app-janela-da-carteira>
  `,
})
export class DanoDaMesaComponent implements OnInit {
  readonly jogoId = input.required<number>();
  /** Personagens e NPCs em jogo */
  readonly alvos = input.required<{ id: number; nome: string }[]>();
  /** Nula quando o dano é sem jogada */
  readonly jogada = input<JogadaAVista | null>(null);
  /** Quem já vem escolhido */
  readonly alvo = input<number | null>(null);
  readonly danoGravado = output<number>();
  readonly fechar = output<void>();

  private readonly api = inject(MesaApiService);
  private readonly leitura = inject(PainelLeituraService);
  private readonly partes = inject(PartesJogoService);
  private readonly store = inject(MesaStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly busca = signal('');
  protected readonly achados = computed(() => {
    const termo = semAcento(this.busca().trim());
    // A lista é curta: quem já veio escolhido abre a fila, senão pode nem aparecer
    return this.alvos().filter((a) => semAcento(a.nome).includes(termo))
      .sort((a, b) => Number(b.id === this.alvo()) - Number(a.id === this.alvo()));
  });
  protected readonly fichaId = signal<number | null>(null);
  protected readonly texto = signal('');
  protected readonly quantia = computed(() => {
    const texto = this.texto().trim();
    const valor = /^\d+$/.test(texto) ? Number(texto) : 0;
    return valor <= MAXIMO ? valor : 0;
  });

  private readonly estado = signal<FichaEstadoCombate | null>(null);
  protected readonly membroId = signal<number | null>(null);
  protected readonly membros = computed(() => this.estado()?.membros ?? []);
  /** O que passa do membro continua na vida: só com o dano no membro tirando dela */
  private continua(): boolean {
    return this.partes.danoExcedenteContinua(this.jogoId()) && this.partes.danoMembroAfetaVidaTotal(this.jogoId());
  }
  private readonly membro = computed(() =>
    this.membros().find((m) => m.membroCorpoConfigId === this.membroId()) ?? null);
  protected readonly bloqueio = computed(() => {
    const membro = this.membro();
    return membro ? bloqueioDoGolpe(membro, this.continua()) : null;
  });
  protected readonly previa = computed(() => {
    const membro = this.membro();
    const quanto = this.quantia();
    return membro && quanto ? previaDoGolpe(membro, quanto, this.continua()) : null;
  });

  protected readonly envio = signal<'parado' | 'enviando' | 'semResposta'>('parado');
  protected readonly travado = computed(() => this.envio() !== 'parado');
  protected readonly recusa = signal<string | null>(null);
  protected readonly pronto = computed(() =>
    this.envio() === 'parado' && this.fichaId() !== null && this.quantia() > 0 && !this.bloqueio());
  protected readonly rotulo = computed(() => {
    const alvo = this.alvos().find((a) => a.id === this.fichaId());
    return alvo && this.quantia() ? `Aplicar ${this.quantia()} em ${alvo.nome}` : 'Aplicar dano';
  });
  private pedido: DanoRequest | null = null;

  ngOnInit(): void {
    const jogada = this.jogada();
    // o total de um teste é o do ataque, não o dano
    if (jogada?.tipo === 'LIVRE' && jogada.total > 0) this.texto.set(String(jogada.total));
    const alvo = this.alvo();
    if (alvo !== null) this.escolher(alvo);
  }

  protected escolher(fichaId: number): void {
    this.fichaId.set(fichaId);
    this.recusa.set(null);
    this.membroId.set(null);
    this.estado.set(null);
    if (!this.partes.ligada('DANO_MEMBRO', this.jogoId())) return;
    this.leitura.getEstadoCombate(fichaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (estado) => fichaId === this.fichaId() && this.estado.set(estado),
      // sem o corpo, o dano ainda vai na vida total
      error: () => undefined,
    });
  }

  /** Um id por toque */
  protected aplicar(): void {
    this.pedido = {
      acaoId: novoId(),
      fichaId: this.fichaId()!,
      valor: this.quantia(),
      ...(this.membroId() === null ? {} : { membroId: this.membroId()! }),
      ...(this.jogada() ? { jogadaId: this.jogada()!.id } : {}),
    };
    this.enviar();
  }

  protected enviar(): void {
    const pedido = this.pedido!;
    this.envio.set('enviando');
    this.recusa.set(null);
    this.api.aplicarDano(this.jogoId(), pedido)
      .pipe(timeout(PRAZO_DO_ENVIO_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dano) => {
          this.envio.set('parado');
          this.store.reler();
          this.danoGravado.emit(pedido.fichaId);
          if (dano.motivo) this.recusa.set(dano.motivo);
          else this.fechar.emit();
        },
        error: (erro: unknown) => {
          if (podeTerGravado(erro)) return this.envio.set('semResposta');
          this.envio.set('parado');
          this.recusa.set(motivoDaRecusa(erro));
        },
      });
  }
}
