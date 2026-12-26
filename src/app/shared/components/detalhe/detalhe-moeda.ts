import { MoedaConfig } from '@core/models/moeda-config.model';
import { Detalhe, linhas, montarDetalhe } from './detalhe.model';

/** `resumo` e `totalTexto` dependem da lista toda: vêm da linha da tela */
export function detalheMoeda(m: MoedaConfig & { resumo?: string; totalTexto?: string }): Detalhe {
  return montarDetalhe({
    nome: m.nome,
    cor: m.cor,
    secoes: [
      { titulo: 'Vale', linhas: linhas(m.resumo) },
      { titulo: 'Na menor moeda', linhas: linhas(m.totalTexto) },
      { titulo: 'Preço dos itens', linhas: linhas(m.precoCatalogo && 'O preço dos itens é nesta moeda.') },
    ],
  });
}
