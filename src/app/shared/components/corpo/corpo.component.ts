import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RadioButtonModule } from 'primeng/radiobutton';

import { MembroEstado, PosicaoNoCorpo } from '@core/models/ficha.model';
import { restanteDaParte } from './golpe';

const caixa = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const parte = (x: number, y: number, w: number, h: number, r: number) =>
  ({ d: caixa(x, y, w, h, r), cx: x + w / 2, cy: y + h / 2 });

type Desenhada = Exclude<PosicaoNoCorpo, 'FORA'>;

/** De frente: o lado direito do personagem fica à esquerda de quem olha. Nenhum lado tem menos de 44. */
const DESENHO: Record<Desenhada, ReturnType<typeof parte>> = {
  CABECA: parte(66, 2, 52, 52, 26),
  TRONCO: { d: 'M56 60H128Q136 60 136 68L130 148Q129 156 121 156H63Q55 156 54 148L48 68Q48 60 56 60Z', cx: 92, cy: 108 },
  BRACO_DIREITO: parte(0, 60, 44, 96, 20), BRACO_ESQUERDO: parte(140, 60, 44, 96, 20),
  MAO_DIREITA: parte(0, 160, 44, 44, 20), MAO_ESQUERDA: parte(140, 160, 44, 44, 20),
  PERNA_DIREITA: parte(46, 160, 44, 96, 18), PERNA_ESQUERDA: parte(94, 160, 44, 96, 18),
  PE_DIREITO: parte(46, 260, 44, 44, 16), PE_ESQUERDO: parte(94, 260, 44, 44, 16),
};
/** Sem mão ou pé cadastrado daquele lado, o braço ou a perna vai até o fim */
const INTEIRO: Partial<Record<Desenhada, { ponta: Desenhada; forma: ReturnType<typeof parte> }>> = {
  BRACO_DIREITO: { ponta: 'MAO_DIREITA', forma: parte(0, 60, 44, 144, 20) },
  BRACO_ESQUERDO: { ponta: 'MAO_ESQUERDA', forma: parte(140, 60, 44, 144, 20) },
  PERNA_DIREITA: { ponta: 'PE_DIREITO', forma: parte(46, 160, 44, 144, 18) },
  PERNA_ESQUERDA: { ponta: 'PE_ESQUERDO', forma: parte(94, 160, 44, 144, 18) },
};

/** Cada parte com a forma dela no desenho; duas na mesma posição, só a primeira */
export function formasDoCorpo(membros: MembroEstado[]) {
  const porPosicao = new Map<Desenhada, MembroEstado>();
  for (const m of membros) {
    const posicao = m.posicao;
    if (posicao && posicao !== 'FORA' && !porPosicao.has(posicao)) porPosicao.set(posicao, m);
  }
  return [...porPosicao].map(([posicao, membro]) => {
    const inteiro = INTEIRO[posicao];
    return { membro, forma: inteiro && !porPosicao.has(inteiro.ponta) ? inteiro.forma : DESENHO[posicao] };
  });
}

type Gravidade = 'inteira' | 'ferida' | 'grave' | 'perdida' | 'sem-vida';
const PALAVRA: Record<Gravidade, string> = {
  inteira: '', ferida: 'Ferido', grave: 'Grave', perdida: 'Perdido', 'sem-vida': 'Sem vida própria',
};

function gravidadeDe(vida: number, restante: number): Gravidade {
  if (vida <= 0) return 'sem-vida';
  if (restante <= 0) return 'perdida';
  if (restante >= vida) return 'inteira';
  return restante > vida / 2 ? 'ferida' : 'grave';
}

let instancias = 0;

/** O corpo desenhado e a lista das partes. Só escolhe; quem usa decide o que fazer. */
@Component({
  selector: 'app-corpo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RadioButtonModule],
  template: `
    <div class="flex flex-wrap align-items-start gap-3">
      @if (partes.length) {
        <svg viewBox="-3 -1 190 308" width="190" height="308" aria-hidden="true" class="flex-none">
          <defs>
            <pattern [attr.id]="'ferida-' + n" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="10" class="risco" /></pattern>
            <pattern [attr.id]="'grave-' + n" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="5" class="risco" /></pattern>
          </defs>
          @for (p of partes; track p.id) {
            <g [attr.class]="'parte ' + p.gravidade" [class.escolhida]="p.id === escolhido" (click)="tocar(p.id)">
              <path class="forma" [attr.d]="p.d" />
              @if (p.gravidade === 'ferida' || p.gravidade === 'grave') {
                <path class="trama" [attr.d]="p.d" [style.fill]="'url(#' + p.gravidade + '-' + n + ')'" />
              }
              @if (p.gravidade === 'perdida') { <path class="xis" [attr.d]="p.xis" /> }
              <text [attr.x]="p.cx" [attr.y]="p.cy" dy="0.35em" [style.font-size.px]="p.restante > 9999 ? 14 : 16">{{ p.restante }}</text>
            </g>
          }
        </svg>
      }
      <div class="lista flex flex-column flex-1" role="radiogroup" aria-label="Onde">
        @if (comCorpoTodo) {
          <label class="opcao flex align-items-center gap-2">
            <p-radiobutton [name]="'corpo-' + n" [value]="0" [ngModel]="escolhido ?? 0" [disabled]="travado"
              [ngModelOptions]="{ standalone: true }" (onClick)="tocar(null)" />
            <span>
              <span class="block">Corpo todo</span>
              <span class="block text-sm text-color-secondary">Só a vida total</span>
            </span>
          </label>
        }
        @for (m of itens; track m.id) {
          <label class="opcao flex align-items-center gap-2">
            <p-radiobutton [name]="'corpo-' + n" [value]="m.id" [ngModel]="escolhido" [disabled]="travado"
              [ngModelOptions]="{ standalone: true }" (onClick)="tocar(m.id)" />
            <span class="min-w-0">
              <span class="block nome">{{ m.nome }}</span>
              <span class="block text-sm text-color-secondary">{{ m.apoio }}</span>
            </span>
          </label>
        }
      </div>
      @if (semVida) {
        <p class="m-0 w-full text-sm text-color-secondary">Sem vida própria neste nível: {{ semVida }}</p>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .lista { min-width: 9rem; }
    .opcao { min-height: 44px; cursor: pointer; }
    .nome { overflow-wrap: anywhere; }
    .parte { cursor: pointer; }
    .forma { fill: var(--app-apoio); stroke: var(--app-apagado); stroke-width: 1.5; }
    .trama { pointer-events: none; }
    .risco { stroke: var(--app-perda); stroke-width: 2; opacity: .55; }
    .perdida .forma { fill: color-mix(in srgb, var(--app-perda) 30%, var(--app-cartao)); stroke: var(--app-perda); }
    .xis { stroke: var(--app-perda); stroke-width: 3; fill: none; pointer-events: none; }
    .sem-vida { cursor: default; }
    .sem-vida .forma { stroke-dasharray: 4 4; }
    .escolhida .forma { stroke: var(--app-acao); stroke-width: 4; }
    text { fill: var(--app-texto); font-weight: 600; text-anchor: middle; pointer-events: none;
      paint-order: stroke; stroke: var(--app-cartao); stroke-width: 5px; stroke-linejoin: round; }
  `],
})
export class CorpoComponent implements OnChanges {
  // Decorators: o Vitest compila em JIT e não liga input() pelo template
  @Input({ required: true }) membros: MembroEstado[] = [];
  /** Nulo = Corpo todo */
  @Input() escolhido: number | null = null;
  @Input() comCorpoTodo = true;
  @Input() travado = false;
  @Output() escolher = new EventEmitter<number | null>();

  /** Próprio de cada instância: duas telas não dividem o mesmo `pattern` */
  protected readonly n = ++instancias;
  protected partes: {
    id: number; d: string; cx: number; cy: number; xis: string; restante: number; gravidade: Gravidade;
  }[] = [];
  protected itens: { id: number; nome: string; apoio: string }[] = [];
  /** Nomes do que não dá para escolher */
  protected semVida = '';

  ngOnChanges(): void {
    this.partes = formasDoCorpo(this.membros).map(({ membro: m, forma }) => {
      const restante = restanteDaParte(m);
      const { cx, cy } = forma;
      return {
        ...forma, id: m.membroCorpoConfigId, restante, gravidade: gravidadeDe(m.vida, restante),
        xis: `M${cx - 13} ${cy - 26}L${cx + 13} ${cy + 26}M${cx + 13} ${cy - 26}L${cx - 13} ${cy + 26}`,
      };
    });
    this.semVida = this.membros.filter((m) => this.fora(m)).map((m) => m.nome).join(', ');
    this.itens = this.membros.filter((m) => !this.fora(m)).map((m) => {
      const restante = restanteDaParte(m);
      const palavra = PALAVRA[gravidadeDe(m.vida, restante)];
      return {
        id: m.membroCorpoConfigId,
        nome: m.nome,
        apoio: `${restante} de ${m.vida}${palavra ? ` · ${palavra}` : ''}`,
      };
    });
  }

  protected tocar(id: number | null): void {
    const membro = this.membros.find((m) => m.membroCorpoConfigId === id);
    if (!this.travado && !(membro && this.fora(membro))) this.escolher.emit(id);
  }

  /** A já escolhida continua à mão, mesmo sem vida */
  private fora(m: MembroEstado): boolean {
    return m.vida <= 0 && m.membroCorpoConfigId !== this.escolhido;
  }
}
