import { VantagemPreRequisito } from '@core/models/vantagem-config.model';

/** "2 renascimentos", "1 ascensão" */
export function quantasVidas(tipo: 'RENASCIMENTO' | 'ASCENSAO', n: number | undefined): string {
  const [um, varios] = tipo === 'RENASCIMENTO' ? ['renascimento', 'renascimentos'] : ['ascensão', 'ascensões'];
  return `${n ?? '?'} ${n === 1 ? um : varios}`;
}

export function textoDoPreRequisito(pr: VantagemPreRequisito): string {
  switch (pr.tipo) {
    case 'VANTAGEM':
      return `Vantagem: ${pr.requisitoNome ?? '(excluído)'} (nível ${pr.nivelMinimo ?? 1})`;
    case 'ATRIBUTO':
      return `${pr.atributoAbreviacao ?? pr.atributoNome ?? '(excluído)'} \u2265 ${pr.valorMinimo ?? '?'}`;
    case 'BONUS':
      return `${pr.bonusNome ?? '(excluído)'} \u2265 ${pr.valorMinimo ?? '?'}`;
    case 'NIVEL':
      return `Nível \u2265 ${pr.valorMinimo ?? '?'}`;
    case 'APTIDAO':
      return `Aptidão: ${pr.aptidaoNome ?? '(excluído)'} \u2265 ${pr.valorMinimo ?? '?'}`;
    case 'RENASCIMENTO':
    case 'ASCENSAO':
      return quantasVidas(pr.tipo, pr.valorMinimo);
    default:
      return 'Pré-requisito';
  }
}
