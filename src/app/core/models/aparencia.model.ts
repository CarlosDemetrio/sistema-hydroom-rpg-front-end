/** Aparência e origem do personagem. Altura em centímetros, peso em quilos. */
export interface Aparencia {
  altura: number | null;
  peso: number | null;
  idade: number | null;
  olhos: string | null;
  cabelo: string | null;
  pele: string | null;
  origem: string | null;
  /** Exceção do Mestre: a ficha vale mesmo com valores fora da raça */
  foraDaRacaLiberado: boolean;
}

export type CampoAparencia = 'altura' | 'idade' | 'peso' | 'olhos' | 'cabelo' | 'pele';

export interface ViolacaoAparencia {
  campo: CampoAparencia;
  mensagem: string;
}

export interface AparenciaResposta extends Aparencia {
  foraDaRaca: ViolacaoAparencia[];
}

export interface RacaAparencia {
  alturaMin: number | null;
  alturaMax: number | null;
  idadeMin: number | null;
  idadeMax: number | null;
  pesoMin: number | null;
  pesoMax: number | null;
  coresOlhos: string[];
  coresCabelo: string[];
  coresPele: string[];
}
