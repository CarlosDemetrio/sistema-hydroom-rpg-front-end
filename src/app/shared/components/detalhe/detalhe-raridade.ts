import { RaridadeItemConfig } from '@core/models/raridade-item-config.model';
import { menos } from '@shared/sinal-de-menos';
import { Detalhe, linhas, montarDetalhe } from './detalhe.model';

function faixa(rotulo: string, min?: number | null, max?: number | null): string {
  return min == null && max == null ? '' : `${rotulo}: de ${menos(min ?? 0)} a ${menos(max ?? 0)}`;
}

export function detalheRaridade(r: RaridadeItemConfig): Detalhe {
  return montarDetalhe({
    nome: r.nome,
    cor: r.cor,
    descricao: r.descricao,
    secoes: [
      { titulo: 'Quem pode adicionar', linhas: linhas(r.podeJogadorAdicionar ? 'Mestre e jogador' : 'Só o Mestre') },
      {
        titulo: 'Bônus',
        linhas: linhas(
          faixa('De atributo', r.bonusAtributoMin, r.bonusAtributoMax),
          faixa('Derivado', r.bonusDerivadoMin, r.bonusDerivadoMax),
        ),
      },
    ],
  });
}
