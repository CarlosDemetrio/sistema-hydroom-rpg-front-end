import { AtributoConfig } from '@core/models/atributo-config.model';
import { menos } from '@shared/sinal-de-menos';
import { ContextoDetalhe, Detalhe, linhas, montarDetalhe } from './detalhe.model';

/** "De 1 a 20"; com um lado só, diz qual é; sem nenhum, vazio */
export function faixaDoAtributo({ valorMinimo: min, valorMaximo: max }: AtributoConfig): string {
  if (min != null && max != null) return `De ${menos(min)} a ${menos(max)}`;
  if (min != null) return `Mínimo ${menos(min)}`;
  return max != null ? `Máximo ${menos(max)}` : '';
}

export function detalheAtributo(a: AtributoConfig, _contexto?: ContextoDetalhe): Detalhe {
  return montarDetalhe({
    nome: a.nome,
    apoio: a.abreviacao ? [a.abreviacao] : [],
    descricao: a.descricao,
    secoes: [
      { titulo: 'Limites', linhas: linhas(faixaDoAtributo(a)) },
      { titulo: 'Ímpeto', linhas: linhas(a.formulaImpeto, a.descricaoImpeto) },
    ],
  });
}
