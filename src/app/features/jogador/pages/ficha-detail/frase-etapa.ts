import { FichaResumo } from '@core/models/ficha.model';

/** "5 renascimentos e 1 ascensão · rola 1 d4 junto do d20"; null para quem nunca renasceu */
export function fraseDaEtapa(etapa: FichaResumo['renascimento']): string | null {
  if (!etapa || (!etapa.renascimentos && !etapa.ascensoes)) return null;
  const partes: string[] = [];
  if (etapa.renascimentos) {
    partes.push(`${etapa.renascimentos} ${etapa.renascimentos === 1 ? 'renascimento' : 'renascimentos'}`);
  }
  if (etapa.ascensoes) {
    partes.push(`${etapa.ascensoes} ${etapa.ascensoes === 1 ? 'ascensão' : 'ascensões'}`);
  }
  const frase = partes.join(' e ');
  return etapa.ascensoes && etapa.dadoAscensao ? `${frase} · rola 1 ${etapa.dadoAscensao.nome} junto do d20` : frase;
}
