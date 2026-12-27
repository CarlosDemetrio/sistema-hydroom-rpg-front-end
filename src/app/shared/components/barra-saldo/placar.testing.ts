import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { PontosNpcComponent } from '@shared/components/pontos-npc/pontos-npc.component';
import { BarraSaldoComponent } from './barra-saldo.component';

/** Só para specs: o placar e o quadro do NPC dentro de outra tela */
export function registrarPlacar(): void {
  registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
  registrarInputs(BarraSaldoComponent, ['restantes', 'total', 'tipo', 'vitais', 'semLimite', 'titulo', 'teto', 'ajuda']);
  registrarInputs(PontosNpcComponent, ['semLimite', 'salvando', 'nivel', 'linhas', 'bonusAMais', 'companheiro', 'inputId']);
  registrarOutputs(PontosNpcComponent, ['semLimiteMudou']);
}
