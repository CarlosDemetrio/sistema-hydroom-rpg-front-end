import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import type { PessoaDaMesa } from '@core/models/mesa.model';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { BeiraComponent } from '@shared/components/tema/beira.component';
import { Lugar, arrumar, quemRolou } from './lugares';
import { MesaStore } from './mesa.store';

interface Situacao {
  texto: string;
  anel: boolean;
  /** Na cor da ação */
  viva: boolean;
}

/**
 * A mesa vista um pouco de cima, com quem está nela em volta. O miolo (o dado) vem de quem usa e
 * fica no pano. A `.figura` de cada lugar é a caixa do bonequinho.
 */
@Component({
  selector: 'app-mesa-desenhada',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, FotoUsuarioComponent, BeiraComponent],
  template: `
    <div class="lugares" [class.sem-lados]="fileiras() === 0" [style.grid-template-rows]="linhas()">
      <ul role="list" aria-label="Quem está na mesa" class="contents list-none m-0 p-0">
        @for (l of lugares(); track $index) {
          <li
            [class]="'lugar ' + l.onde"
            [class.com-anel]="l.situacao.anel"
            [class.fora]="l.pessoa.fora"
            [style.grid-row]="linhaDaGrade(l)"
          >
            @if (tocavel() && l.pessoa.fichaId) {
              <button type="button" class="pessoa" aria-haspopup="menu" (click)="tocar.emit({ evento: $event, pessoa: l.pessoa })">
                <ng-container *ngTemplateOutlet="miolo; context: { $implicit: l }" />
              </button>
            } @else {
              <div class="pessoa">
                <ng-container *ngTemplateOutlet="miolo; context: { $implicit: l }" />
              </div>
            }
          </li>
        }
      </ul>
      <div class="toalha" [style.grid-row]="'2 / span ' + (fileiras() || 1)">
        <div class="pano">
          <svg class="tampo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path class="fundo" d="M12 0H88Q94 0 94.6 7L100 100H0L5.4 7Q6 0 12 0z" />
            <path class="bordado" d="M13 3.5H87Q91 3.5 91.4 8L96 96.5H4L8.6 8Q9 3.5 13 3.5z" />
          </svg>
          <ng-content />
        </div>
        <div class="queda" aria-hidden="true"><i></i><app-beira /></div>
      </div>
    </div>

    <ng-template #miolo let-l>
      <span class="figura">
        <app-foto-usuario [nome]="l.pessoa.nome" [foto]="l.pessoa.imagem ?? l.pessoa.foto" />
      </span>
      <span class="texto">
        <span class="nome" [attr.title]="l.pessoa.nome">{{ l.pessoa.nome }}</span>
        <span class="situacao" [class.viva]="l.situacao.viva">{{ l.situacao.texto }}</span>
      </span>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .lugares {
      --figura: 52px;
      --coluna: 78px;
      --fileira: 96px;
      /* quanto quem está de lado avança sobre a toalha */
      --chega: 6px;
      display: grid;
      grid-template-columns: var(--coluna) minmax(0, 1fr) var(--coluna);
      justify-items: center;
    }

    .lugares.sem-lados { --coluna: 0px; }

    ul { display: contents; }

    .lugar {
      z-index: 1;
      min-width: 0;
      max-width: 100%;
      display: flex;
      justify-content: center;
    }

    .cabeceira, .pe { grid-column: 1 / -1; }
    .cabeceira { grid-row: 1; margin-bottom: -12px; }
    .pe { margin-top: -20px; }

    .esquerda, .direita {
      width: var(--coluna);
      min-height: var(--fileira);
      align-self: center;
      align-items: center;
    }

    .esquerda { grid-column: 1; transform: translateX(var(--chega)); }
    .direita { grid-column: 3; transform: translateX(calc(var(--chega) * -1)); }

    .pessoa {
      display: flex;
      min-width: 0;
      max-width: 100%;
      min-height: 44px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: none;
      font: inherit;
      color: inherit;
    }

    button.pessoa { cursor: pointer; }
    button.pessoa:hover .nome { text-decoration: underline; }
    .pessoa:focus-visible { outline: 2px solid var(--app-texto); outline-offset: 2px; }

    .cabeceira .pessoa, .pe .pessoa { gap: 10px; text-align: left; }
    .cabeceira .pessoa { align-items: flex-start; }
    .pe .pessoa { align-items: flex-end; }
    .pe .texto { padding-top: 22px; }

    .esquerda .pessoa, .direita .pessoa {
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 100%;
      text-align: center;
    }

    .texto {
      display: block;
      min-width: 0;
      max-width: 100%;
      line-height: 1.25;
    }

    .esquerda .texto, .direita .texto {
      width: calc(100% - 2 * var(--chega));
      margin-top: 2px;
    }

    .nome, .situacao {
      display: block;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      font-size: 14px;
    }

    .nome { font-weight: 600; }
    .situacao { min-height: 18px; color: var(--app-apagado); }
    .situacao.viva { color: var(--p-button-text-primary-color, var(--app-acao)); font-weight: 600; }

    /* O contorno na cor do fundo solta a figura da toalha; quem usa a peça noutro fundo troca */
    .figura {
      display: grid;
      place-items: end center;
      flex: none;
      width: var(--figura);
      height: var(--figura);
      border-radius: 50%;
      outline: 3px solid var(--app-halo, var(--app-cartao));
    }

    .com-anel .figura { outline-color: var(--app-acao); }
    .fora .figura { outline: 1px dashed var(--app-campo-borda); }
    .fora app-foto-usuario { opacity: 0.4; }

    app-foto-usuario, .figura ::ng-deep .p-avatar {
      width: 100%;
      height: 100%;
    }

    /* Sem foto, o círculo tem o tom do fundo da página no claro: a borda é que o desenha */
    .figura ::ng-deep .p-avatar {
      font-size: 21px;
      box-shadow: inset 0 0 0 1px var(--app-campo-borda);
    }

    .toalha {
      --pano: var(--app-faixa);
      grid-column: 2;
      justify-self: stretch;
      display: flex;
      flex-direction: column;
      min-height: 334px;
    }

    .pano {
      position: relative;
      isolation: isolate;
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      min-height: 0;
      padding: 16px 14px 18px;
      text-align: center;
      color: var(--app-faixa-texto);
    }

    .tampo {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: -1;
    }

    .fundo { fill: var(--app-faixa); }
    .bordado { fill: none; stroke: var(--app-traco); stroke-opacity: 0.5; vector-effect: non-scaling-stroke; }

    /* A mesma cor, mais escura. Precisa de --pano no meio: variável que cita a si mesma não vale */
    .queda {
      --app-faixa: color-mix(in srgb, var(--pano) 78%, black);
      flex: none;
      border-top: 1px solid var(--app-traco);
    }

    .queda i { display: block; height: 16px; background: var(--app-faixa); }

    /* deitado a altura é curta: cabeceira e pano inteiros à vista */
    @media (pointer: coarse) and (max-height: 500px) {
      .lugares { --figura: 40px; --fileira: 74px; }
      .toalha { min-height: 172px; }
    }

    /* celular deitado fica com as pequenas: o centro e o dado cabem sem rolar */
    @media not all and (pointer: coarse) and (max-height: 500px) {
      @container (min-width: 560px) {
        .lugares { --figura: 88px; --coluna: 128px; --fileira: 146px; --chega: 12px; }
        .lugares.sem-lados { --coluna: 0px; }
        .toalha { min-height: 560px; }
        .pano { padding-bottom: 32px; }
        .queda i { height: 30px; }
        .figura ::ng-deep .p-avatar { font-size: 34px; }
        .nome { font-size: 16px; }
        .cabeceira { margin-bottom: -22px; }
        .pe { margin-top: -40px; }
        .pe .texto { padding-top: 44px; }
        .cabeceira .pessoa, .pe .pessoa { gap: 14px; }
      }
    }
  `,
})
export class MesaDesenhadaComponent {
  private readonly store = inject(MesaStore);

  readonly pessoas = input.required<PessoaDaMesa[]>();
  /** Fichas chamadas e ainda sem resposta: só o Mestre sabe */
  readonly esperando = input<ReadonlySet<number>>(new Set());
  /** O jogador deste aparelho foi chamado */
  readonly minhaVez = input(false);
  /** No Painel, tocar na pessoa abre as ações dela */
  readonly tocavel = input(false);
  readonly tocar = output<{ evento: Event; pessoa: PessoaDaMesa }>();

  private readonly rolando = computed(() =>
    this.store.pousou() ? null : quemRolou(this.store.atual(), this.pessoas()));

  protected readonly lugares = computed(() =>
    arrumar(this.pessoas()).map((l) => ({ ...l, situacao: this.situacao(l.pessoa) })));
  protected readonly fileiras = computed(() => Math.max(0, ...this.lugares().map((l) => l.fileira)));
  protected readonly linhas = computed(() => {
    const f = this.fileiras();
    return `auto repeat(${f || 1}, minmax(${f ? 'var(--fileira)' : '0'}, 1fr)) auto`;
  });

  /** Cabeceira na primeira linha, pé na última, lados entre as duas */
  protected linhaDaGrade(l: Lugar): number {
    if (l.onde === 'cabeceira') return 1;
    return l.onde === 'pe' ? (this.fileiras() || 1) + 2 : l.fileira + 1;
  }

  /** Vale a primeira que servir */
  private situacao(p: PessoaDaMesa): Situacao {
    const chamada = (texto: string) => ({ texto, anel: true, viva: true });
    const aviso = (texto: string, viva = false) => ({ texto, anel: false, viva });
    if (p === this.rolando()) return chamada('rolando…');
    if (p.fichaId && this.esperando().has(p.fichaId)) return chamada('esperando');
    if (p.eu && this.minhaVez()) return chamada('sua vez');
    if (p.querRolar) return aviso('quer rolar', true);
    if (p.fora) return aviso('fora agora');
    return aviso(p.eu ? 'você' : '');
  }
}
