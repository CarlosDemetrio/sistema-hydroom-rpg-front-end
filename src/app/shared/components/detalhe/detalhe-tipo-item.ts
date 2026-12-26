import { CATEGORIA_LABELS, SUBCATEGORIA_LABELS, TipoItemConfig } from '@core/models/tipo-item-config.model';
import { Detalhe, linhas, montarDetalhe } from './detalhe.model';

export function detalheTipoItem(t: TipoItemConfig): Detalhe {
  return montarDetalhe({
    nome: t.nome,
    apoio: [CATEGORIA_LABELS[t.categoria], t.subcategoria ? SUBCATEGORIA_LABELS[t.subcategoria] : '']
      .filter((texto): texto is string => !!texto),
    descricao: t.descricao,
    secoes: [{ titulo: 'Uso', linhas: linhas(t.requerDuasMaos && 'Usa as duas mãos') }],
  });
}
