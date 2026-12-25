/** Textos curtos da lista e das seções de Classes e Raças */

export function comSinal(valor: number): string {
  const numero = valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return valor > 0 ? `+${numero}` : numero;
}

/** Até duas partes por extenso; o resto vira contagem */
export function resumir(partes: string[]): string {
  const visiveis = partes.slice(0, 2);
  if (partes.length > 2) visiveis.push(`mais ${partes.length - 2}`);
  return visiveis.join(' · ');
}

/** "Classes permitidas (0): todas" — vazia, a seção diz o efeito */
export function legendaDaSecao(nome: string, total: number, seVazia: string): string {
  return total ? `${nome} (${total})` : `${nome} (0): ${seVazia}`;
}

/** Seção do formulário com algo preenchido e não adicionado */
export interface Pendencia {
  secao: string;
  nome: string;
}

export const nomes = (pendentes: Pendencia[]) => pendentes.map((p) => p.nome).join(', ');

/** O botão que grava o que ficou pendente */
export function botaoDaSecao(pendentes: Pendencia[]): string {
  if (pendentes.every((p) => p.secao === 'aparencia')) return 'Salvar aparência';
  if (pendentes.every((p) => p.secao === 'dinheiro')) return 'Salvar dinheiro inicial';
  return 'Adicionar';
}

/** O aviso ao fechar com algo pendente: o dinheiro se salva, o resto se adiciona */
export function avisoAoFechar(pendentes: Pendencia[]): { header: string; message: string } {
  const soDinheiro = pendentes.every((p) => p.secao === 'dinheiro');
  return {
    header: soDinheiro ? 'Não foi salvo' : 'Ficou sem adicionar',
    message: `Você não ${soDinheiro ? 'salvou' : 'adicionou o que preencheu em'}: ${nomes(pendentes)}. Fechar mesmo assim?`,
  };
}
