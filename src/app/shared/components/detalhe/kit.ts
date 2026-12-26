import { ClasseEquipamentoInicial } from '@core/models/classe-equipamento-inicial.model';
import { DinheiroInicial } from '@core/models/moeda-config.model';

const comQuantidade = (i: ClasseEquipamentoInicial) =>
  i.quantidade > 1 ? `${i.quantidade}× ${i.itemConfigNome}` : i.itemConfigNome;

/** Dinheiro e depois itens; os de um mesmo grupo são alternativas numa linha só */
export function textosDoKit(dinheiro: DinheiroInicial[], itens: ClasseEquipamentoInicial[]): string[] {
  const grupos = new Map<string, ClasseEquipamentoInicial[]>();
  for (const item of itens) {
    const chave = item.grupoEscolha != null ? `g${item.grupoEscolha}` : `i${item.id}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), item]);
  }
  return [
    ...dinheiro.filter((d) => d.quantidade > 0).map((d) => `${d.quantidade} ${d.nome}`),
    ...[...grupos.values()].map((grupo) => {
      const texto = grupo.map(comQuantidade).join(' ou ');
      if (grupo.length > 1) return `${texto} (à escolha)`;
      return grupo[0].obrigatorio ? texto : `${texto} (opcional)`;
    }),
  ];
}
