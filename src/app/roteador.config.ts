import { RouterConfigOptions } from '@angular/router';

/**
 * Saída recusada por um guard desfaz o "voltar" andando no histórico. O padrão do Angular
 * escreve a tela atual por cima da anterior, e o "voltar" seguinte já não tem para onde ir.
 */
export const OPCOES_DO_ROTEADOR: RouterConfigOptions = { canceledNavigationResolution: 'computed' };
