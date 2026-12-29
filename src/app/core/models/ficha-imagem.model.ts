/**
 * Tipo de imagem em uma ficha.
 * Alinhado com backend TipoImagem enum.
 *
 * AVATAR: imagem principal do personagem (apenas uma ativa por ficha)
 * GALERIA: imagens secundarias de referencia
 */
export type TipoImagem = 'AVATAR' | 'GALERIA';

/**
 * Imagem associada a uma ficha de personagem.
 * Alinhado com backend FichaImagemResponse record.
 * `url` e `urlMiniatura` vem do servidor, ja comecam em /api/v1 e pedem a sessao.
 */
export interface FichaImagem {
  id: number;
  fichaId: number;
  url: string;
  urlMiniatura: string;
  titulo: string | null;
  tipoImagem: TipoImagem;
  ordemExibicao: number;
  /** Só o Mestre recebe: em NPC, a imagem que o jogador não vê. */
  soDoMestre?: boolean | null;
  dataCriacao: string;
  dataUltimaAtualizacao: string;
}

/**
 * DTO para fazer upload de nova imagem.
 * Enviado como FormData (multipart/form-data), nao como JSON.
 * Montar via FormData no service antes de enviar.
 */
export interface UploadImagemDto {
  arquivo: File;
  miniatura?: File;
  tipoImagem: TipoImagem;
  titulo?: string;
  /** Só vale em NPC. */
  soDoMestre?: boolean;
}

/**
 * DTO para editar imagem existente (apenas metadados — nao troca o arquivo).
 * Alinhado com backend AtualizarImagemRequest record.
 * Todos os campos opcionais.
 */
export interface AtualizarImagemDto {
  titulo?: string;
  ordemExibicao?: number;
  soDoMestre?: boolean;
  /** Só promove: a imagem vira o retrato, e o anterior volta para a galeria. */
  tipoImagem?: 'AVATAR';
}
