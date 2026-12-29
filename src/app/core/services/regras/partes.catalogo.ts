/** Partes que o Mestre liga e desliga. A ordem aqui é a da tela "Regras do jogo". */
export type Parte =
  | 'PESO_CARGA' | 'DURABILIDADE' | 'DANO_MEMBRO' | 'ESSENCIA'
  | 'AMEACA' | 'PROSPECCAO' | 'APTIDOES' | 'HABILIDADES' | 'CONDICOES' | 'ROLAR_DADOS' | 'RENASCIMENTO' | 'DADO_TESTE' | 'COMPANHEIROS'
  | 'INFLUENCIA' | 'BADALARES' | 'CONFLITO' | 'MESA_ONLINE' | 'ITENS_QUE_DAO';

export interface ItemCatalogo {
  chave: Parte;
  nome: string;
  frase: string;
  grupo: 'Na mesa' | 'Personagem' | 'Itens';
  /** A frase com que o servidor recusa uma ação da parte desligada (`ParteDoJogo`) */
  recusa: string;
  /** Nasce desligada: não conta como parte que o Mestre desligou */
  opcional?: boolean;
}

export const PARTES: ItemCatalogo[] = [
  { chave: 'ESSENCIA', grupo: 'Na mesa', nome: 'Essência', frase: 'A energia que se gasta para agir.', recusa: 'A essência está desligada neste jogo.' },
  { chave: 'DANO_MEMBRO', grupo: 'Na mesa', nome: 'Dano por membro do corpo', frase: 'Braço, perna e cabeça levam dano separado.', recusa: 'O dano por membro está desligado neste jogo.' },
  { chave: 'AMEACA', grupo: 'Na mesa', nome: 'Ameaça', frase: 'O número que mede o perigo do personagem.', recusa: 'A ameaça está desligada neste jogo.' },
  { chave: 'CONDICOES', grupo: 'Na mesa', nome: 'Condições', frase: 'Caído, envenenado e afins: mudam os números por um tempo, na ficha e no painel.', recusa: 'As condições estão desligadas neste jogo.' },
  { chave: 'DADO_TESTE', grupo: 'Na mesa', nome: 'Dado nos testes', frase: 'Mostra o total de cada bônus e aptidão para cada número do dado.', recusa: 'O dado nos testes está desligado neste jogo.' },
  { chave: 'PROSPECCAO', grupo: 'Na mesa', nome: 'Dados de prospecção', frase: 'Dados que o Mestre dá e o jogador gasta.', recusa: 'A prospecção está desligada neste jogo.' },
  { chave: 'ROLAR_DADOS', grupo: 'Na mesa', nome: 'Rolar dados no aplicativo', frase: 'A aba Dados e o botão de rolar. A tabela para o dado físico continua.', recusa: 'Rolar dados no aplicativo está desligado neste jogo.' },
  { chave: 'INFLUENCIA', grupo: 'Na mesa', nome: 'Influência', frase: 'Como o mundo trata cada personagem, sessão a sessão.', recusa: 'A influência está desligada neste jogo.', opcional: true },
  { chave: 'MESA_ONLINE', grupo: 'Na mesa', nome: 'Mesa online', frase: 'Para jogar à distância: as jogadas aparecem para todos. Você abre e encerra pelo Painel.', recusa: 'A mesa online está desligada neste jogo.', opcional: true },
  { chave: 'CONFLITO', grupo: 'Na mesa', nome: 'Conflitos', frase: 'Dois grupos de NPCs lutam fora da mesa e você vê o resultado.', recusa: 'Os conflitos estão desligados neste jogo.' },
  { chave: 'APTIDOES', grupo: 'Personagem', nome: 'Aptidões', frase: 'Testes específicos, separados dos atributos.', recusa: 'As aptidões estão desligadas neste jogo.' },
  { chave: 'HABILIDADES', grupo: 'Personagem', nome: 'Habilidades', frase: 'Ataques, técnicas e manobras.', recusa: 'As habilidades estão desligadas neste jogo.' },
  { chave: 'BADALARES', grupo: 'Personagem', nome: 'Badalares', frase: 'Ferramenta opcional: fundamentos para montar habilidades.', recusa: 'Os Badalares estão desligados neste jogo.', opcional: true },
  { chave: 'COMPANHEIROS', grupo: 'Personagem', nome: 'Companheiros', frase: 'Águia, lobo, montaria: uma ficha curta ligada ao personagem.', recusa: 'Os companheiros estão desligados neste jogo.' },
  { chave: 'RENASCIMENTO', grupo: 'Personagem', nome: 'Renascimento e ascensão', frase: 'Para campanha longa: o personagem recomeça mais forte e controla melhor a sorte.', recusa: 'Renascimento e ascensão estão desligados neste jogo.' },
  { chave: 'PESO_CARGA', grupo: 'Itens', nome: 'Peso e carga', frase: 'Cada item pesa; passar do limite sobrecarrega.', recusa: 'Peso e carga estão desligados neste jogo.' },
  { chave: 'DURABILIDADE', grupo: 'Itens', nome: 'Desgaste dos itens', frase: 'Itens perdem durabilidade e quebram.', recusa: 'O desgaste dos itens está desligado neste jogo.' },
  { chave: 'ITENS_QUE_DAO', grupo: 'Itens', nome: 'Itens que dão algo', frase: 'Item equipado empresta vantagem, condição ou habilidade.', recusa: 'Itens que dão vantagem, condição ou habilidade estão desligados neste jogo.' },
];
