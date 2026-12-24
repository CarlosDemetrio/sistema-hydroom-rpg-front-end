import { Input, Output } from '@angular/core';

import { EmptyStateComponent } from '../empty-state.component';
import { AvisoConexaoComponent } from './aviso-conexao.component';
import { CarregandoComponent } from './carregando.component';
import { EstadoLinhaComponent } from './estado-linha.component';

/**
 * Em JIT o compilador não enxerga input() nem output(): sem isto as peças de estado não recebem o
 * texto do pai nem avisam o clique. Chamar uma vez no topo do spec da tela que as usa.
 */
export function prepararEstados(): void {
  const entradas = [
    [EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel', 'actionIcon', 'discreto']],
    [CarregandoComponent, ['forma', 'rotulo']],
    [EstadoLinhaComponent, ['mensagem', 'rotulo']],
    [AvisoConexaoComponent, ['ultimaLeitura']],
  ] as const;
  for (const [componente, nomes] of entradas) {
    for (const nome of nomes) {
      Input({ isSignal: true, alias: nome } as Input)(componente.prototype, nome);
    }
  }
  Output()(EmptyStateComponent.prototype, 'action');
  Output()(EstadoLinhaComponent.prototype, 'tentar');
}
