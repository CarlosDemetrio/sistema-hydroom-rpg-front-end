import { Detalhe, montarDetalhe } from './detalhe.model';

/** Cadastro que é só nome, descrição e uma linha de apoio */
export function detalheSimples(registro: { nome: string; descricao?: string | null }, apoio: string[] = []): Detalhe {
  return montarDetalhe({ nome: registro.nome, apoio, descricao: registro.descricao });
}
