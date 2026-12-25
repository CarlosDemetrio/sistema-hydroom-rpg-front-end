/** CADASTRADO vem das vantagens do jogo; AVULSO o Mestre escreveu na hora, sem efeito. */
export type TipoTitulo = 'CADASTRADO' | 'AVULSO';

/** O `id` se repete entre os tipos: a chave é `tipo` + `id`. No CADASTRADO é o id da vantagem da ficha. */
export interface FichaTitulo {
  tipo: TipoTitulo;
  id: number;
  nome: string;
  descricao: string | null;
  exibido: boolean;
}

export interface CriarTituloDto {
  nome: string;
  descricao?: string;
}
