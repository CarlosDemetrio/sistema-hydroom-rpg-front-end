import { BadalarConfig, TIPOS_BADALAR } from '@core/models/badalar-config.model';
import { ContextoDetalhe, Detalhe, linhas, montarDetalhe } from './detalhe.model';

export function detalheBadalar(b: BadalarConfig, { ligada }: ContextoDetalhe): Detalhe {
  const essencia = ligada('ESSENCIA');
  return montarDetalhe({
    nome: b.nome,
    apoio: [TIPOS_BADALAR.find((t) => t.valor === b.tipo)?.rotulo ?? ''].filter(Boolean),
    descricao: b.descricao,
    secoes: [
      { titulo: 'Custo de essência', linhas: linhas(
        essencia && !!b.custoAtivacao && `${b.custoAtivacao} para ativar`,
        essencia && !!b.custoTurno && `${b.custoTurno} por turno`) },
      { titulo: 'Bônus usados', linhas: linhas(b.bonusUsados) },
      { titulo: 'Bônus concedido', linhas: linhas(b.bonusConcedido) },
      { titulo: 'Efeito que escala', linhas: linhas(b.efeitoEscala) },
      { titulo: 'Contramedida', linhas: linhas(b.contramedida) },
      { titulo: 'Treino', linhas: linhas(b.treino) },
    ],
  });
}
