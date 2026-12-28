import {
  ChangeDetectionStrategy, Component, EventEmitter, Input, Output, Signal, computed, linkedSignal, signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { SelectButton } from 'primeng/selectbutton';

import type { FichaResumo } from '@core/models/ficha.model';
import type { DadosLivres, TipoJogada } from '@core/models/mesa.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { comSinal } from '@shared/components/parcelas/parcelas.component';

const FACES = [4, 6, 8, 10, 12, 20, 100, 1000];
const MAXIMO_DE_DADOS = 30;
const SOMA_MAXIMA = 999;

/** O que vai ser rolado */
export interface Alvo {
  tipo: TipoJogada;
  configId?: number;
  livre?: DadosLivres;
  titulo?: string;
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * O estado da escolha do teste. Fica com a janela, não com a peça: voltar do passo seguinte
 * reencontra os dados juntados.
 */
export class EscolhaDoTeste {
  constructor(
    resumo: Signal<FichaResumo | null>,
    jogoId: Signal<number>,
    partes: PartesJogoService,
  ) {
    const comTestes = computed(() => partes.dadoDosTestes(jogoId()) !== null);
    this.aptidoes = computed(() => (comTestes() && partes.ligada('APTIDOES', jogoId())
      ? (resumo()?.origens?.aptidoes ?? []).filter((n) => n.configId !== null) : []));
    this.bonus = computed(() => (comTestes()
      ? (resumo()?.origens?.bonus ?? []).filter((n) => n.configId !== null) : []));
  }

  private readonly aptidoes;
  private readonly bonus;

  readonly opcoes = computed(() => [
    ...(this.aptidoes().length ? [{ rotulo: 'Aptidão', valor: 'APTIDAO' as TipoJogada }] : []),
    ...(this.bonus().length ? [{ rotulo: 'Bônus', valor: 'BONUS' as TipoJogada }] : []),
    { rotulo: 'Dados', valor: 'LIVRE' as TipoJogada },
  ]);
  private readonly quais = computed(() => this.opcoes().map((o) => o.valor).join());
  readonly tipo = linkedSignal<string, TipoJogada>({ source: this.quais, computation: () => this.opcoes()[0].valor });
  readonly busca = linkedSignal({ source: this.tipo, computation: () => '' });
  readonly buscaRotulo = computed(() => (this.tipo() === 'BONUS' ? 'Buscar bônus' : 'Buscar aptidão'));
  readonly achados = computed(() => {
    const termo = semAcento(this.busca().trim());
    return (this.tipo() === 'BONUS' ? this.bonus() : this.aptidoes()).filter((n) => semAcento(n.nome).includes(termo));
  });

  readonly grupos = signal<DadosLivres['grupos']>([]);
  readonly soma = signal('');
  readonly paraQue = signal('');
  readonly livrePronto = computed(() => {
    const soma = Number(this.soma() || 0);
    return this.grupos().length > 0 && Number.isInteger(soma) && Math.abs(soma) <= SOMA_MAXIMA;
  });

  juntar(faces: number): void {
    const grupos = this.grupos();
    if (grupos.reduce((s, g) => s + g.quantos, 0) >= MAXIMO_DE_DADOS) return;
    const quantos = (grupos.find((g) => g.faces === faces)?.quantos ?? 0) + 1;
    this.grupos.set([...grupos.filter((g) => g.faces !== faces), { faces, quantos }].sort((a, b) => a.faces - b.faces));
  }

  tirar(faces: number): void {
    this.grupos.update((grupos) => grupos
      .map((g) => (g.faces === faces ? { faces, quantos: g.quantos - 1 } : g))
      .filter((g) => g.quantos > 0));
  }

  /** Os dados juntados, como o servidor os recebe */
  livre(): Alvo {
    return {
      tipo: 'LIVRE',
      livre: { grupos: this.grupos(), soma: Number(this.soma() || 0) },
      titulo: this.paraQue().trim() || undefined,
    };
  }
}

/** Aptidão, Bônus ou Dados: o mesmo para quem rola e para o Mestre que chama. */
@Component({
  selector: 'app-escolher-teste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonDirective, InputText, SelectButton],
  styles: `
    :host { display: block; }
    button, input { min-height: 44px; }
    input { font-size: 16px; }
    .dados { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
    .lista { max-height: 40dvh; overflow-y: auto; }
  `,
  template: `
    <div class="flex flex-column gap-3">
      @if (escolha.opcoes().length > 1) {
        <p-selectbutton [fluid]="true" aria-label="O que rolar" [options]="escolha.opcoes()" optionLabel="rotulo" optionValue="valor"
          [allowEmpty]="false" [disabled]="travado" [ngModel]="escolha.tipo()" (ngModelChange)="escolha.tipo.set($event)" />
      }
      @if (escolha.tipo() === 'LIVRE') {
        <div class="dados">
          @for (faces of todasAsFaces; track faces) {
            <button pButton type="button" severity="secondary" [outlined]="true" [attr.aria-label]="'Juntar um d' + faces"
              [disabled]="travado" (click)="escolha.juntar(faces)">d{{ faces }}</button>
          }
        </div>
        @if (escolha.grupos().length) {
          <div class="flex flex-wrap gap-2">
            @for (g of escolha.grupos(); track g.faces) {
              <button pButton type="button" severity="secondary" class="gap-2" [disabled]="travado"
                [attr.aria-label]="'Tirar um d' + g.faces + ', tem ' + g.quantos" (click)="escolha.tirar(g.faces)">
                <span>{{ g.quantos }}d{{ g.faces }}</span><i class="pi pi-minus" aria-hidden="true"></i>
              </button>
            }
          </div>
        }
        <label class="flex flex-column gap-2">
          <span class="font-semibold">Somar ao total</span>
          <input pInputText type="number" class="w-full" aria-label="Somar ao total" [readOnly]="travado" [value]="escolha.soma()"
            (input)="escolha.soma.set($any($event.target).value)" />
        </label>
        <label class="flex flex-column gap-2">
          <span class="font-semibold">Para quê?</span>
          <input pInputText type="text" class="w-full" aria-label="Para quê?" maxlength="40" placeholder="dano" [readOnly]="travado"
            [value]="escolha.paraQue()" (input)="escolha.paraQue.set($any($event.target).value)" />
        </label>
      } @else {
        <input pInputText type="search" inputmode="search" class="w-full"
          [placeholder]="escolha.buscaRotulo()" [attr.aria-label]="escolha.buscaRotulo()"
          [value]="escolha.busca()" (input)="escolha.busca.set($any($event.target).value)" />
        <div class="lista flex flex-column gap-2">
          @for (n of escolha.achados(); track n.configId) {
            <button pButton type="button" severity="secondary" [outlined]="true" class="flex-shrink-0 justify-content-between gap-2"
              [attr.aria-label]="n.nome + ' ' + sinal(n.total)" [disabled]="travado"
              [attr.aria-pressed]="escolhido === null ? null : escolhido === n.configId" (click)="escolher.emit(n.configId!)">
              <span class="text-left">
                @if (escolhido === n.configId) {
                  <i class="pi pi-check mr-2" aria-hidden="true"></i>
                }{{ n.nome }}</span><b>{{ sinal(n.total) }}</b>
            </button>
          } @empty {
            <p class="m-0 text-color-secondary">Nada com "{{ escolha.busca() }}"</p>
          }
        </div>
      }
    </div>
  `,
})
export class EscolherTesteComponent {
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) escolha!: EscolhaDoTeste;
  @Input() travado = false;
  /** O teste marcado, para quem fica na mesma tela depois de escolher. Nulo: a escolha segue adiante */
  @Input() escolhido: number | null = null;
  @Output() readonly escolher = new EventEmitter<number>();

  protected readonly sinal = comSinal;
  protected readonly todasAsFaces = FACES;
}
