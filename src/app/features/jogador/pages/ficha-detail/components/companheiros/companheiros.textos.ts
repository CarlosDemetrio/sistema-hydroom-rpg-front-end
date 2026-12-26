/**
 * Excluir um NPC leva os companheiros junto, e a pergunta precisa dizer. `nomes` nulo: a lista não
 * carregou. Sem companheiro devolve nulo, e vale a pergunta de sempre de quem chamou.
 */
export function perguntaComCompanheiros(nome: string, nomes: string[] | null): string | null {
  if (nomes && !nomes.length) return null;
  const quais = nomes ? ` (${nomes.join(', ')})` : ', se houver';
  return `Excluir ${nome} e os companheiros dele${quais}? Não dá para desfazer.`;
}
