import { ChangeDetectionStrategy, Component, effect, inject, input, linkedSignal } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';

import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EstadoSalvamento } from '@features/jogador/pages/ficha-form/ficha-wizard.types';

const AVISOS: Record<EstadoSalvamento, string> = {
  idle: '',
  salvando: 'Salvando…',
  salvo: 'Rascunho salvo',
  erro: 'Não foi salvo',
};

const ICONES: Record<EstadoSalvamento, string> = {
  idle: '',
  salvando: 'pi pi-spin pi-spinner',
  salvo: 'pi pi-check-circle',
  erro: 'pi pi-exclamation-triangle',
};

/** Quanto tempo "Rascunho salvo" fica na tela */
export const TEMPO_DO_AVISO = 4000;

/**
 * Rodapé do assistente (dumb): no celular, a barra fixa de ações; no computador,
 * os botões no fim do passo. O motivo de estar desabilitado fica sempre escrito.
 */
@Component({
  selector: 'app-wizard-rodape',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, BarraAcoesComponent],
  styles: `
    :host {
      display: block;
    }

    /* Fora do fundo: a folga para o conteúdo não vira faixa do rodapé */
    :host(.grudado) {
      margin-top: 21px;
    }

    /* No host: dentro dele o rodapé não teria para onde grudar */
    :host(.grudado) {
      position: sticky;
      bottom: 0;
      z-index: 3;
      background: var(--app-bg-solid);
      border-top: 1px solid var(--p-content-border-color);
    }
  `,
  host: { '[class.grudado]': '!tela.celular()' },
  template: `
    @if (tela.celular()) {
      <app-barra-acoes
        [principal]="principal()"
        [secundaria]="secundaria()"
        [mais]="mais()"
        rotulo="Navegação da criação"
      >
        <div estado class="flex align-items-center gap-2 text-sm" aria-live="polite">
          @if (aviso()) {
            <i [class]="icone()" aria-hidden="true"></i><span>{{ aviso() }}</span>
          }
        </div>
      </app-barra-acoes>
    } @else {
      <div class="flex flex-wrap align-items-center justify-content-between gap-3 py-2">
        <div class="flex align-items-center gap-2 text-sm" aria-live="polite">
          @if (aviso()) {
            <i [class]="icone()" aria-hidden="true"></i><span>{{ aviso() }}</span>
          }
        </div>
        <div class="flex flex-wrap align-items-center justify-content-end gap-2 ml-auto">
          @if (principal().desabilitada; as motivo) {
            <span class="text-sm text-color-secondary">{{ motivo }}</span>
          }
          @if (secundaria(); as acao) {
            <p-button
              [label]="acao.rotulo"
              [icon]="acao.icone"
              severity="secondary"
              [outlined]="true"
              [style]="{ minHeight: '44px' }"
              [disabled]="!!acao.desabilitada"
              (onClick)="acao.executar()"
            />
          }
          <p-button
            [label]="principal().rotulo"
            [icon]="principal().icone"
            [style]="{ minHeight: '44px' }"
            [ariaLabel]="principal().descricao"
            [disabled]="!!principal().desabilitada"
            [loading]="!!principal().carregando"
            (onClick)="principal().executar()"
          />
        </div>
      </div>
    }
  `,
})
export class WizardRodapeComponent {
  protected readonly tela = inject(TelaCelular);

  readonly principal = input.required<AcaoBarra>();
  readonly secundaria = input<AcaoBarra | null>(null);
  /** Só no celular: no computador essas ações já estão na tela */
  readonly mais = input<AcaoBarra[]>([]);
  readonly estado = input<EstadoSalvamento>('idle');

  /** Cada mudança de estado volta a mostrar o aviso */
  private readonly vencido = linkedSignal({ source: this.estado, computation: () => false });

  constructor() {
    effect((aoLimpar) => {
      if (this.estado() !== 'salvo') return;
      const espera = setTimeout(() => this.vencido.set(true), TEMPO_DO_AVISO);
      aoLimpar(() => clearTimeout(espera));
    });
  }

  protected aviso(): string {
    return this.vencido() ? '' : AVISOS[this.estado()];
  }

  protected icone(): string {
    return ICONES[this.estado()];
  }
}
