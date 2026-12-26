import { VantagemPreRequisito } from '@core/models/vantagem-config.model';

export function textoDoPreRequisito(pr: VantagemPreRequisito): string {
  switch (pr.tipo) {
    case 'VANTAGEM':
      return `Vantagem: ${pr.requisitoNome ?? '(excluído)'} (nível ${pr.nivelMinimo ?? 1})`;
    case 'ATRIBUTO':
      return `${pr.atributoAbreviacao ?? pr.atributoNome ?? '(excluído)'} \u2265 ${pr.valorMinimo ?? '?'}`;
    case 'NIVEL':
      return `Nível \u2265 ${pr.valorMinimo ?? '?'}`;
    case 'APTIDAO':
      return `Aptidão: ${pr.aptidaoNome ?? '(excluído)'} \u2265 ${pr.valorMinimo ?? '?'}`;
    default:
      return 'Pré-requisito';
  }
}
