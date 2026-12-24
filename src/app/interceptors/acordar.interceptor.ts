import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { defer, finalize, retry, throwError, timer } from 'rxjs';
import { ServidorService } from '@core/services/servidor.service';

/** Espera antes de cada nova tentativa; a última se repete até o prazo. */
const ESPERAS_MS = [2000, 5000, 10_000, 20_000];
const PRAZO_MS = 120_000;
/** Sem resposta neste tempo, a entrada no app avisa que o servidor está acordando. */
const DEMORA_MS = 2000;
const ENTRADA = /\/(usuarios\/me|public\/health)$/;
/** A fila da Sessão decide sozinha quando reenviar. */
const FILA_DA_SESSAO = /\/sessao\/acoes$/;

/**
 * Repetir sozinho só o que não grava em dobro: leitura sem resposta do servidor, ou 503 com
 * Retry-After, que o Worker manda quando o pedido nem chegou a ser entregue. 502 nunca.
 */
function podeRepetir(req: HttpRequest<unknown>, erro: HttpErrorResponse): boolean {
  if (FILA_DA_SESSAO.test(req.url) || erro.status === 502) return false;
  // Vale até para gravação: o Worker só manda este 503 quando não entregou o pedido ao servidor
  if (erro.status === 503 && erro.headers.has('retry-after')) return true;
  if (req.method !== 'GET') return false;
  // Aparelho sem rede não é servidor dormindo: o erro aparece na hora
  return erro.status === 503 || erro.status === 504 || (erro.status === 0 && navigator.onLine);
}

export const acordarInterceptor: HttpInterceptorFn = (req, next) => {
  const servidor = inject(ServidorService);

  return defer(() => {
    const inicio = Date.now();
    let liberar: (() => void) | undefined;
    const avisar = () => (liberar ??= servidor.esperar());
    const demora = ENTRADA.test(req.url) ? setTimeout(avisar, DEMORA_MS) : undefined;

    return next(req).pipe(
      retry({
        delay: (erro: HttpErrorResponse, tentativa) => {
          if (!podeRepetir(req, erro) || Date.now() - inicio >= PRAZO_MS) return throwError(() => erro);
          avisar();
          const pedido = Number(erro.headers.get('retry-after')) * 1000 || 0;
          return timer(Math.max(pedido, ESPERAS_MS[Math.min(tentativa, ESPERAS_MS.length) - 1]));
        },
      }),
      finalize(() => {
        clearTimeout(demora);
        liberar?.();
      }),
    );
  });
};
