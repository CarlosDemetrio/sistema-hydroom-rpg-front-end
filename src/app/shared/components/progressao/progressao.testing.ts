import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { ProgressaoNivelComponent } from './progressao-nivel.component';

/** Só para specs: sem isto o pai não passa as entradas ao bloco de progressão (JIT) */
export const registrarProgressao = () =>
  registrarInputs(ProgressaoNivelComponent, [
    'config', 'nivelAtual', 'custoPago', 'custoProximo', 'leitura', 'dadosDoJogo', 'modo', 'outras', 'comEscada', 'origem',
  ]);
