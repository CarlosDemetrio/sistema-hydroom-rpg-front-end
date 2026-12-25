/** Imagem de um cadastro do jogo (raça, item). Os endereços vêm prontos do servidor. */
export interface ImagemCadastro {
  url: string;
  urlMiniatura: string;
}

/** Cadastros que aceitam imagem: é o trecho da rota em /configuracoes. */
export type CadastroComImagem = 'racas' | 'itens';
