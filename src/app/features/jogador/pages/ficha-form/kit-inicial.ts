import { ItemDoKit, KitInicial, SalvarKitDto } from '@core/models/kit-inicial.model';

const chave = (i: { origem: string; equipamentoId: number }) => `${i.origem}/${i.equipamentoId}`;

/** Os fixos e a opção escolhida de cada grupo */
export function itensDoPersonagem(kit: KitInicial): ItemDoKit[] {
  const escolhidos = kit.grupos.flatMap((g) => g.opcoes.filter((o) => o.equipamentoId === g.escolhidoId));
  return [...kit.fixos, ...escolhidos];
}

/** O que se veste ou se empunha; o resto o servidor deixa equipar, mas só um a um */
const DE_VESTIR_OU_EMPUNHAR = ['ARMA', 'ARMADURA', 'ACESSORIO'];

/** Os entregues que dá para vestir ou empunhar agora e ainda estão na mochila */
export function itensParaEquipar(kit: KitInicial): ItemDoKit[] {
  return itensDoPersonagem(kit).filter(
    (i) =>
      i.fichaItemId !== null && i.equipavel && i.podeEquipar && !i.equipado &&
      DE_VESTIR_OU_EMPUNHAR.includes(i.categoria ?? ''),
  );
}

export function dtoDoKit(kit: KitInicial): SalvarKitDto {
  const curto = ({ origem, equipamentoId }: ItemDoKit) => ({ origem, equipamentoId });
  return {
    escolhas: kit.grupos
      .filter((g) => g.escolhidoId !== null)
      .map((g) => ({ origem: g.origem, equipamentoId: g.escolhidoId! })),
    equipados: itensDoPersonagem(kit).filter((i) => i.equipado).map(curto),
  };
}

/** O kit com o que a pessoa acabou de marcar, antes de o servidor responder */
export function kitComMudanca(kit: KitInicial, dto: SalvarKitDto | null): KitInicial {
  if (!dto) return kit;
  const pulado = dto.pular ?? kit.pulado;
  if (!dto.escolhas || !dto.equipados) return { ...kit, pulado };
  const escolhidos = new Set(dto.escolhas.map(chave));
  const equipados = new Set(dto.equipados.map(chave));
  const item = (i: ItemDoKit) => ({ ...i, equipado: equipados.has(chave(i)) });
  return {
    ...kit,
    pulado,
    fixos: kit.fixos.map(item),
    grupos: kit.grupos.map((g) => ({
      ...g,
      escolhidoId: g.opcoes.find((o) => escolhidos.has(chave(o)))?.equipamentoId ?? null,
      opcoes: g.opcoes.map(item),
    })),
  };
}

const juntar = (nomes: string[]) =>
  nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] ?? '');

const NOME_DA_CATEGORIA: Record<string, string> = { ARMA: 'a arma', ARMADURA: 'a armadura', ACESSORIO: 'o acessório' };

/** "a arma", quando todas as opções do grupo são da mesma categoria conhecida */
function nomeDaEscolha(grupo: KitInicial['grupos'][number]): string | undefined {
  const [primeira, ...outras] = grupo.opcoes.map((o) => o.categoria ?? '');
  return outras.every((c) => c === primeira) ? NOME_DA_CATEGORIA[primeira ?? ''] : undefined;
}

/** Vazio quando não falta escolher nada */
export function textoDoQueFalta(kit: KitInicial | null): string {
  if (!kit?.temKit || kit.pulado) return '';
  const grupos = kit.grupos.filter((g) => g.escolhidoId === null);
  const nomes = grupos.map(nomeDaEscolha);
  const faltam = grupos.map((g, i) => {
    const nome = nomes[i];
    if (!nome) return `grupo ${g.grupo} de ${g.origemNome}`;
    return nomes.indexOf(nome) === nomes.lastIndexOf(nome) ? nome : `${nome} (grupo ${g.grupo})`;
  });
  return faltam.length ? `Falta escolher: ${juntar(faltam)}.` : '';
}

/** O que já estava com o personagem e o kit novo não dá mais */
export function textoDoQueSaiu(antes: KitInicial | null, depois: KitInicial): string {
  if (!antes) return '';
  const ficam = new Set([...depois.fixos, ...depois.grupos.flatMap((g) => g.opcoes)].map(chave));
  const sairam = [...antes.fixos, ...antes.grupos.flatMap((g) => g.opcoes)].filter(
    (i) => i.fichaItemId !== null && !ficam.has(chave(i)),
  );
  const origens = [...new Set(sairam.map((i) => i.origemNome))];
  return origens
    .map((o) => `Saiu o que era de ${o}: ${juntar(sairam.filter((i) => i.origemNome === o).map((i) => i.nome))}.`)
    .join(' ');
}

/** O que o personagem perde se a raça ou a classe mudarem, e se algo disso foi escolha da pessoa */
export function saidaNaTroca(kit: KitInicial | null, mudou: Record<'RACA' | 'CLASSE', boolean>) {
  const itens = kit && !kit.pulado ? itensDoPersonagem(kit).filter((i) => i.fichaItemId !== null && mudou[i.origem]) : [];
  const escolhidos = new Set(kit?.grupos.map((g) => `${g.origem}/${g.escolhidoId}`));
  return {
    texto: itens.length ? `Sai: ${juntar(itens.map((i) => i.nome))}.` : '',
    perdeEscolha: itens.some((i) => i.equipado || escolhidos.has(chave(i))),
  };
}

/** Vazio quando o kit não dá dinheiro ou foi pulado */
export function textoDoDinheiro(kit: KitInicial | null): string {
  if (!kit || kit.pulado || !kit.dinheiro?.length) return '';
  const partes = kit.dinheiro.map(
    (d) => `${d.quantidade.toLocaleString('pt-BR')} ${d.nome} (${d.origem === 'CLASSE' ? 'classe' : 'raça'})`,
  );
  return `Começa com: ${partes.join(', ')}`;
}
