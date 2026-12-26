import { PontosVantagemConfig } from '@core/models/config.models';
import { menos } from '@shared/sinal-de-menos';
import { Detalhe, linhas, montarDetalhe } from './detalhe.model';

/** `acumulado` vem da linha da tela, que soma a lista inteira */
export function detalhePontosVantagem(p: PontosVantagemConfig & { acumulado?: number }): Detalhe {
  return montarDetalhe({
    nome: `Nível ${p.nivel}`,
    secoes: [
      { titulo: 'Pontos neste nível', linhas: linhas(menos(p.pontosGanhos)) },
      { titulo: 'Total até aqui', linhas: linhas(p.acumulado != null && menos(p.acumulado)) },
    ],
  });
}
