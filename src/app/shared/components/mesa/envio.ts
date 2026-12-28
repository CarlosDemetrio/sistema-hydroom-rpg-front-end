import { HttpErrorResponse } from '@angular/common/http';

/** Quanto esperar o servidor antes de oferecer tentar de novo */
export const PRAZO_DO_ENVIO_MS = 15_000;
export const MESA_ENCERRADA = 'A mesa online está encerrada.';

/** Prazo, rede, erro do servidor ou disputa: pode ter gravado, e só repetir o mesmo id é seguro. */
export function podeTerGravado(erro: unknown): boolean {
  if (!(erro instanceof HttpErrorResponse)) return true;
  const { status } = erro;
  if (status === 409) return erro.error?.message !== MESA_ENCERRADA;
  return status === 0 || status >= 500 || status === 408 || status === 429;
}

export function motivoDaRecusa(erro: unknown): string {
  return (erro as HttpErrorResponse).error?.message ?? 'O servidor não aceitou.';
}
