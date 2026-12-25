import { HttpErrorResponse } from '@angular/common/http';

/** Antes da redução só se recusa o que é grande demais para abrir no celular. */
export const MAXIMO_NA_ESCOLHA_MB = 40;
/** O servidor aceita até este tamanho: confere depois da redução. */
export const MAXIMO_NO_ENVIO_MB = 10;
export const passaDe = (arquivo: File, mb: number) => arquivo.size > mb * 1024 * 1024;
export const avisoDeTamanho = (mb: number) => `A imagem passa de ${mb} MB. Escolha outra.`;

/** O que dizer na tela: a mensagem do servidor, quando ele manda uma. */
export function mensagemDeEnvio(erro: HttpErrorResponse): string {
  const doServidor: unknown = erro.error?.message;
  if (typeof doServidor === 'string' && doServidor) return doServidor.replace(/\.?$/, '.');
  if (erro.status === 0) return 'Sem conexão com o servidor.';
  if (erro.status === 413) return 'A imagem é grande demais. O limite é 10 MB.';
  return 'Não foi possível enviar.';
}
