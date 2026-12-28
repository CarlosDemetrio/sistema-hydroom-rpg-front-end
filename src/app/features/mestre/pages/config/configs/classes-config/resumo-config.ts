import { menos } from '@shared/sinal-de-menos';

/** Textos curtos da lista e das seções de Classes e Raças */

export function comSinal(valor: number): string {
  const numero = valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return valor > 0 ? `+${numero}` : menos(numero);
}

/** Até duas partes por extenso; o resto vira contagem */
export function resumir(partes: string[]): string {
  const visiveis = partes.slice(0, 2);
  if (partes.length > 2) visiveis.push(`mais ${partes.length - 2}`);
  return visiveis.join(' · ');
}

export type Aba = 'nivel' | 'sempre' | 'comeca' | 'nome';

/** Aba do formulário com algo preenchido e não gravado */
export interface Pendencia {
  aba: Aba;
  nome: string;
  /** O botão que grava; sem ele, é "Adicionar" */
  botao?: string;
}

export const nomes = (pendentes: Pendencia[]) => pendentes.map((p) => p.nome).join(', ');

/** O que falta fazer depois de salvar o cadastro com uma aba pendente, e em que botão */
export function faltaNasAbas(pendentes: Pendencia[]): string {
  const comSalvar = pendentes.some((p) => p.botao);
  const comAdicionar = pendentes.some((p) => !p.botao);
  const verbo = !comSalvar ? 'adicionar' : comAdicionar ? 'adicionar e salvar' : 'salvar';
  const botoes = [...new Set(pendentes.map((p) => p.botao ?? 'Adicionar'))];
  return `falta ${verbo}: ${nomes(pendentes)}. Toque em ${botoes.map((b) => `"${b}"`).join(' e ')} na aba.`;
}

/** O aviso ao fechar com algo pendente: o que tem botão se salva, o resto se adiciona */
export function avisoAoFechar(pendentes: Pendencia[]): { header: string; message: string } {
  const soSalvar = pendentes.every((p) => p.botao);
  const header = pendentes.some((p) => p.aba === 'nome')
    ? 'Descartar as alterações?'
    : soSalvar ? 'Não foi salvo' : 'Ficou sem adicionar';
  return {
    header,
    message: `Você não ${soSalvar ? 'salvou' : 'adicionou o que preencheu em'}: ${nomes(pendentes)}. Fechar mesmo assim?`,
  };
}
