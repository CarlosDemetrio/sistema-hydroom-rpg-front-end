import {
  ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, input, output, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonDirective } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { InputText } from 'primeng/inputtext';
import { timeout } from 'rxjs';

import type { FichaResumo } from '@core/models/ficha.model';
import type { ChamarRequest } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { novoId } from '@features/jogador/pages/ficha-detail/components/ficha-sessao-tab/fila-sessao.service';
import { PRAZO_DO_ENVIO_MS, motivoDaRecusa, podeTerGravado } from '@shared/components/mesa/envio';
import { Alvo, EscolhaDoTeste, EscolherTesteComponent } from '@shared/components/mesa/escolher-teste.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { comSinal } from '@shared/components/parcelas/parcelas.component';
import { PainelLeituraService } from './painel-leitura.service';

/** Quem pode ser chamado; a ficha do Painel já serve */
export interface PersonagemDaMesa {
  id: number;
  nome: string;
  isNpc?: boolean;
  donoFichaId?: number | null;
  contaBanida?: boolean;
}

const AJUSTE_MAXIMO = 99;
const DIFICULDADE_MAXIMA = 9999;

/** O Mestre chama um ou vários para o mesmo teste. */
@Component({
  selector: 'app-chamar-na-mesa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonDirective, Checkbox, InputText, EscolherTesteComponent, JanelaDaCarteiraComponent],
  styles: `
    button, input[pInputText], label.pessoa { min-height: 44px; }
    input[pInputText] { font-size: 16px; }
  `,
  template: `
    <app-janela-da-carteira titulo="Chamar" [travada]="envio() === 'enviando'" (fechar)="fechar.emit()">
      <div class="flex flex-column gap-3">
        <fieldset class="m-0 p-0 border-none">
          <legend class="font-semibold mb-2">Quem</legend>
          @if (lista().length > 1) {
            <label class="pessoa flex align-items-center gap-3">
              <p-checkbox [binary]="true" [disabled]="travado()" [ngModel]="todos()" (ngModelChange)="marcarTodos($event)" />
              <span>Todos</span>
            </label>
          }
          @for (p of lista(); track p.id) {
            <label class="pessoa flex align-items-center gap-3" data-pessoa>
              <p-checkbox [binary]="true" [disabled]="travado()" [ngModel]="escolhidos().has(p.id)"
                (ngModelChange)="marcar(p.id, $event)" />
              <span style="min-width: 0; overflow-wrap: anywhere">
                {{ p.nome }}
                @if (querRolar().includes(p.id)) {
                  <span class="block text-sm text-color-secondary">quer rolar</span>
                }
              </span>
            </label>
          } @empty {
            <p class="m-0 text-color-secondary">Nenhum personagem em jogo.</p>
          }
        </fieldset>

        <div class="flex flex-column gap-2">
          <span class="font-semibold">O quê</span>
          @if (!primeiro()) {
            <p class="m-0 text-color-secondary">Marque quem vai rolar.</p>
          } @else if (resumo()) {
            <app-escolher-teste [escolha]="escolha" [travado]="travado()" [escolhido]="configId() ?? -1"
              (escolher)="configId.set($event)" />
          } @else if (erroLeitura()) {
            <p class="m-0" role="alert">Não foi possível ler a ficha.</p>
            <button pButton type="button" severity="secondary" [outlined]="true" (click)="ler()">Tentar de novo</button>
          } @else {
            <p class="m-0" role="status">Lendo a ficha…</p>
          }
        </div>

        <div class="flex align-items-center gap-3">
          <span class="flex-1 font-semibold">Ajuste</span>
          <button pButton type="button" severity="secondary" aria-label="Menos um no ajuste" style="min-width: 44px"
            [disabled]="travado()" (click)="ajustar(-1)">−1</button>
          <output class="text-xl font-semibold text-center" style="min-width: 3rem">{{ sinal(ajuste()) }}</output>
          <button pButton type="button" severity="secondary" aria-label="Mais um no ajuste" style="min-width: 44px"
            [disabled]="travado()" (click)="ajustar(1)">+1</button>
        </div>

        <label class="flex flex-column gap-2">
          <span class="font-semibold">Dificuldade</span>
          <input pInputText type="text" inputmode="numeric" autocomplete="off" class="w-full" aria-label="Dificuldade"
            [readOnly]="travado()" [value]="dificuldade()" (input)="dificuldade.set($any($event.target).value)" />
          <small class="text-color-secondary">Só você vê.</small>
        </label>

        @if (envio() === 'semResposta') {
          <p class="m-0" role="alert">Sem resposta do servidor. Tentar de novo não chama duas vezes.</p>
        } @else if (recusa(); as texto) {
          <p class="m-0" role="alert">{{ texto }}</p>
        }
      </div>

      <div rodape class="flex justify-content-end flex-wrap gap-2">
        @if (envio() === 'semResposta') {
          <button pButton type="button" data-principal (click)="enviar()">Tentar de novo</button>
        } @else {
          <button pButton type="button" data-principal [loading]="envio() === 'enviando'" [disabled]="!pronto()"
            (click)="chamar()">{{ rotulo() }}</button>
        }
      </div>
    </app-janela-da-carteira>
  `,
})
export class ChamarNaMesaComponent implements OnInit {
  readonly jogoId = input.required<number>();
  readonly personagens = input.required<PersonagemDaMesa[]>();
  /** Os selecionados no Painel: já vêm marcados */
  readonly marcados = input<readonly number[]>([]);
  readonly querRolar = input<readonly number[]>([]);
  readonly fechar = output<void>();

  private readonly api = inject(MesaApiService);
  private readonly leitura = inject(PainelLeituraService);
  private readonly partes = inject(PartesJogoService);
  private readonly store = inject(MesaStore);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly sinal = comSinal;

  /** De jogador, sem NPC, companheiro nem conta banida (o servidor recusaria a chamada inteira); quem pediu vem primeiro */
  protected readonly lista = computed(() => {
    const pediu = (p: PersonagemDaMesa) => Number(this.querRolar().includes(p.id));
    return this.personagens().filter((p) => !p.isNpc && p.donoFichaId == null && !p.contaBanida).sort((a, b) => pediu(b) - pediu(a));
  });
  protected readonly escolhidos = signal<ReadonlySet<number>>(new Set());
  private readonly naOrdem = computed(() => this.lista().filter((p) => this.escolhidos().has(p.id)));
  protected readonly todos = computed(() => !!this.lista().length && this.naOrdem().length === this.lista().length);
  /** A lista de testes é a da ficha do primeiro marcado */
  protected readonly primeiro = computed(() => this.naOrdem()[0]?.id ?? null);

  protected readonly resumo = signal<FichaResumo | null>(null);
  protected readonly erroLeitura = signal(false);
  protected readonly escolha = new EscolhaDoTeste(this.resumo, this.jogoId, this.partes);
  /** O teste tocado; troca de Aptidão para Bônus ou Dados esquece */
  protected readonly configId = signal<number | null>(null);

  protected readonly ajuste = signal(0);
  protected readonly dificuldade = signal('');
  private readonly dificuldadeValida = computed(() => {
    const texto = this.dificuldade().trim();
    return !texto || (/^\d+$/.test(texto) && Number(texto) >= 1 && Number(texto) <= DIFICULDADE_MAXIMA);
  });

  private readonly alvo = computed<Alvo | null>(() => {
    if (!this.resumo()) return null;
    const tipo = this.escolha.tipo();
    if (tipo === 'LIVRE') return this.escolha.livrePronto() ? this.escolha.livre() : null;
    const configId = this.configId();
    const existe = this.resumo()?.origens?.[tipo === 'BONUS' ? 'bonus' : 'aptidoes']?.some((n) => n.configId === configId);
    return configId !== null && existe ? { tipo, configId } : null;
  });

  protected readonly envio = signal<'parado' | 'enviando' | 'semResposta'>('parado');
  protected readonly travado = computed(() => this.envio() !== 'parado');
  protected readonly recusa = signal<string | null>(null);
  protected readonly pronto = computed(() =>
    this.envio() === 'parado' && !!this.naOrdem().length && !!this.alvo() && this.dificuldadeValida());
  protected readonly rotulo = computed(() => {
    const nomes = this.naOrdem().map((p) => p.nome);
    if (!nomes.length) return 'Chamar';
    return nomes.length > 2 ? `Chamar ${nomes.length}` : `Chamar ${nomes.join(' e ')}`;
  });
  private pedido: ChamarRequest | null = null;

  constructor() {
    effect(() => {
      this.primeiro();
      untracked(() => this.ler());
    });
  }

  ngOnInit(): void {
    this.escolhidos.set(new Set(this.marcados()));
  }

  /** O resumo anterior fica na tela até o novo chegar */
  protected ler(): void {
    const fichaId = this.primeiro();
    this.erroLeitura.set(false);
    if (fichaId === null) return;
    this.leitura.getFichaResumo(fichaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resumo) => fichaId === this.primeiro() && this.resumo.set(resumo),
      error: () => {
        if (fichaId !== this.primeiro()) return;
        this.resumo.set(null);
        this.erroLeitura.set(true);
      },
    });
  }

  protected marcar(id: number, sim: boolean): void {
    this.escolhidos.update((antes) => {
      const depois = new Set(antes);
      if (sim) depois.add(id);
      else depois.delete(id);
      return depois;
    });
  }

  protected marcarTodos(sim: boolean): void {
    this.escolhidos.set(new Set(sim ? this.lista().map((p) => p.id) : []));
  }

  protected ajustar(passo: number): void {
    this.ajuste.update((n) => Math.max(-AJUSTE_MAXIMO, Math.min(AJUSTE_MAXIMO, n + passo)));
  }

  /** Um toque, uma chave */
  protected chamar(): void {
    const dificuldade = this.dificuldade().trim();
    // o que não se usa (undefined) fica fora do pedido
    this.pedido = JSON.parse(JSON.stringify({
      chave: novoId(),
      fichaIds: this.naOrdem().map((p) => p.id),
      ...this.alvo()!,
      ajuste: this.ajuste(),
      dificuldade: dificuldade ? Number(dificuldade) : undefined,
    })) as ChamarRequest;
    this.enviar();
  }

  protected enviar(): void {
    this.envio.set('enviando');
    this.recusa.set(null);
    this.api.chamar(this.jogoId(), this.pedido!)
      .pipe(timeout(PRAZO_DO_ENVIO_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.store.reler();
          this.fechar.emit();
        },
        error: (erro: unknown) => {
          if (podeTerGravado(erro)) return this.envio.set('semResposta');
          this.envio.set('parado');
          this.recusa.set(motivoDaRecusa(erro));
        },
      });
  }
}
