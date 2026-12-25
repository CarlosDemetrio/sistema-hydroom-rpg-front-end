import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';

import { RegrasJogoService } from './regras-jogo.service';

const GRAVACOES = ['POST', 'PUT', 'PATCH', 'DELETE'];
const DE_REGRA = /\/(configuracoes|config)\/|\/jogos\/\d+\/regras(\/|\?|$)|\/ia\/propostas\/[^/]+\/aplicar(\?|$)/;

/**
 * Gravou configuração: o que foi pedido antes não vale mais. A aba ignora o próprio aviso em
 * tempo real, então sem isto a tela mostraria o valor velho depois de salvar.
 */
export const regrasMudaramInterceptor: HttpInterceptorFn = (req, next) => {
  if (!GRAVACOES.includes(req.method) || !DE_REGRA.test(req.url)) return next(req);
  const regras = inject(RegrasJogoService);
  return next(req).pipe(tap((evento) => evento instanceof HttpResponse && regras.sujar()));
};
