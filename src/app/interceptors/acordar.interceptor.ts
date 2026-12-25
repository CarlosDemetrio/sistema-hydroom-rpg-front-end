import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { defer, finalize, map, retry, takeUntil, throwError, timer } from 'rxjs';
import { ServidorService } from '@core/services/servidor.service';
import { SEM_PRAZO } from '@core/tokens/skip-error.token';
import { servidorFora } from './servidor-fora';

/**
 * Espera antes de cada nova tentativa (a última se repete) e até quando começar uma. O servidor
 * fica sempre ligado e só some por cerca de 1 minuto numa publicação: a entrada no app pode cair
 * no meio dela e espera; o resto mostra o erro logo, com "Tentar novamente".
 */
const COMUM = { esperas: [2000, 3000, 5000], prazo: 15_000 };
const LONGA = { esperas: [2000, 5000, 10_000, 20_000], prazo: 120_000 };
/** Com menos que isto de prazo, não vale tentar de novo. É também o que a última tentativa tem para responder. */
const MINIMO_MS = 1000;
/** Sem resposta neste tempo, a entrada no app avisa que o servidor está demorando. */
const DEMORA_MS = 2000;
const ENTRADA = /\/(usuarios\/me|public\/health)$/;
/** A fila da Sessão decide sozinha quando reenviar. */
const FILA_DA_SESSAO = /\/sessao\/acoes$/;

/**
 * Repetir sozinho só o que não grava em dobro: leitura sem resposta do servidor, ou 503 com
 * Retry-After, que o Worker manda quando o pedido nem chegou a ser entregue. Gravação com outro
 * código do túnel ou do proxy nunca: pode já ter gravado.
 */
function podeRepetir(req: HttpRequest<unknown>, erro: HttpErrorResponse): boolean {
  if (FILA_DA_SESSAO.test(req.url)) return false;
  // Vale até para gravação: o Worker só manda este 503 quando não entregou o pedido ao servidor
  if (erro.status === 503 && erro.headers.has('retry-after')) return true;
  if (req.method !== 'GET') return false;
  // Aparelho sem rede não é servidor demorando: o erro aparece na hora
  return servidorFora(erro.status) || (erro.status === 0 && navigator.onLine);
}

export const acordarInterceptor: HttpInterceptorFn = (req, next) => {
  const servidor = inject(ServidorService);

  return defer(() => {
    const inicio = Date.now();
    const { esperas, prazo } = req.method === 'GET' && ENTRADA.test(req.url) ? LONGA : COMUM;
    let liberar: (() => void) | undefined;
    const avisar = () => (liberar ??= servidor.esperar());
    const demora = ENTRADA.test(req.url) ? setTimeout(avisar, DEMORA_MS) : undefined;

    const pedido$ = next(req).pipe(
      retry({
        delay: (erro: HttpErrorResponse, tentativa) => {
          if (!podeRepetir(req, erro)) return throwError(() => erro);
          const pedido = Number(erro.headers.get('retry-after')) * 1000 || 0;
          let espera = Math.max(pedido, esperas[Math.min(tentativa, esperas.length) - 1]);
          const resta = prazo - (Date.now() - inicio);
          if (prazo === LONGA.prazo) {
            if (resta <= 0) return throwError(() => erro);
          } else {
            // A última espera encolhe: o tempo das respostas empurrava a tentativa para depois do prazo
            if (resta < MINIMO_MS || pedido > resta) return throwError(() => erro);
            espera = Math.min(espera, resta);
          }
          avisar();
          return timer(espera);
        },
      }),
    );
    // Leitura que não responde também acaba: sem isto, o servidor mudo deixava a tela esperando
    // para sempre. Gravação (e envio de imagem) nunca se corta: pode já ter gravado.
    const comPrazo$ = req.method !== 'GET' || req.context.get(SEM_PRAZO) ? pedido$ : pedido$.pipe(
      takeUntil(timer(prazo + MINIMO_MS).pipe(map(() => {
        throw new HttpErrorResponse({ status: 504, statusText: 'Gateway Timeout', url: req.url });
      }))),
    );

    return comPrazo$.pipe(
      finalize(() => {
        clearTimeout(demora);
        liberar?.();
      }),
    );
  });
};
