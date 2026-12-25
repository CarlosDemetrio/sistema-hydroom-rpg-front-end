import { ChangeDetectionStrategy, Component } from '@angular/core';

import type { DadoRolado } from '@core/calculo/sorteio';

/**
 * Onde a animação dos dados se encaixa. Recebe os dados já sorteados (não sorteia nada) e
 * resolve quando terminou. Ainda não há desenho: termina na hora.
 */
@Component({
  selector: 'app-mesa-de-dados',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  styles: ':host { display: contents; }',
})
export class MesaDeDadosComponent {
  /** Há animação em curso */
  get rolando(): boolean {
    return false;
  }

  /** A promessa resolve sempre, inclusive se pular ou a tela fechar */
  rolar(_dados: DadoRolado[]): Promise<void> {
    return Promise.resolve();
  }

  /** Vai direto para o fim */
  pular(): void {
    // nada a pular enquanto não há animação
  }
}
