import { MembroCorpoConfig } from '@core/models/config.models';
import { nomeDaPosicao } from '../corpo/posicoes';
import { Detalhe, linhas, montarDetalhe } from './detalhe.model';

export const porcentagemDeVida = (parte: number | null) => (parte == null ? '' : `${Math.round(parte * 100)}% da vida`);

export function detalheMembro(m: MembroCorpoConfig): Detalhe {
  return montarDetalhe({
    nome: m.nome,
    secoes: [
      { titulo: 'Parte da vida', linhas: linhas(porcentagemDeVida(m.porcentagemVida)) },
      { titulo: 'Onde fica no corpo', linhas: linhas(nomeDaPosicao(m.posicao)) },
    ],
  });
}
