import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize, tap } from 'rxjs';

import { ConfigLoadState } from './config-load-state.service';

/**
 * Sinal explícito de ordem recusada: observa os PUT `.../reordenar?jogoId=` sem
 * alterar a requisição nem o erro, e avisa de qual jogo foi.
 */
export const reordenacaoInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'PUT' || !/\/reordenar(\?|$)/.test(req.urlWithParams)) return next(req);

  const jogoId = Number(new URL(req.urlWithParams, 'http://local').searchParams.get('jogoId'));
  if (!jogoId) return next(req);

  const estado = inject(ConfigLoadState);
  let falhou = false;
  estado.reordenacaoIniciou(jogoId);
  return next(req).pipe(
    tap({ error: () => (falhou = true) }),
    finalize(() => estado.reordenacaoTerminou(jogoId, falhou)),
  );
};
