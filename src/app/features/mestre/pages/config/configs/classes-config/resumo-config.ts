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

/** As seções que têm botão próprio de salvar; nas outras o botão é "Adicionar" */
const BOTAO_DE_SALVAR: Partial<Record<string, string>> = {
  aparencia: 'Salvar aparência',
  dinheiro: 'Salvar dinheiro inicial',
};

/** O que falta fazer depois de salvar o cadastro com uma seção pendente, e em que botão */
export function faltaNasSecoes(pendentes: Pendencia[]): string {
  const comDinheiro = pendentes.some((p) => p.secao === 'dinheiro');
  const comAdicionar = pendentes.some((p) => !BOTAO_DE_SALVAR[p.secao]);
  const verbo = !comDinheiro ? 'adicionar' : comAdicionar ? 'adicionar e salvar' : 'salvar';
  const botoes = [...new Set(pendentes.map((p) => BOTAO_DE_SALVAR[p.secao] ?? 'Adicionar'))];
  return `falta ${verbo}: ${nomes(pendentes)}. Toque em ${botoes.map((b) => `"${b}"`).join(' e ')} na seção.`;
}

/** O aviso ao fechar com algo pendente: o dinheiro se salva, o resto se adiciona */
export function avisoAoFechar(pendentes: Pendencia[]): { header: string; message: string } {
  const soDinheiro = pendentes.every((p) => p.secao === 'dinheiro');
  return {
    header: soDinheiro ? 'Não foi salvo' : 'Ficou sem adicionar',
    message: `Você não ${soDinheiro ? 'salvou' : 'adicionou o que preencheu em'}: ${nomes(pendentes)}. Fechar mesmo assim?`,
  };
}
