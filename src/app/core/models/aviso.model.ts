/** Aviso do mural do grupo. As datas vêm do servidor, sem fuso: devolva como vieram. */
export interface Aviso {
  id: number;
  titulo: string;
  /** HTML do editor: só vai para a tela passando pela limpeza do Angular. */
  conteudo: string;
  fixado: boolean;
  autorNome: string;
  criadoEm: string;
  publicadoEm: string;
  novo: boolean;
}

export interface TextoDoAviso {
  titulo: string;
  conteudo: string;
}
