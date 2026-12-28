import { leituraCalada } from '@core/services/tempo-real/leitura-calada';
import { Location } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, tap, throwError } from 'rxjs';
import { AcessoNegadoService } from '@core/services/acesso-negado.service';
import { AuthService, ehContaBanida, ehContaPendente } from '@services/auth.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { LOGIN_NO_401, SEM_AVISO_DE_RECUSA, SEM_AVISO_DE_REDE, SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { servidorFora } from './servidor-fora';

/** Junta as mensagens dos campos (`errors`) da resposta 400, sem repetir. */
function mensagensDosCampos(error: HttpErrorResponse): string | null {
  const errors = error.error?.errors as Record<string, string> | null | undefined;
  const mensagens = [...new Set(Object.values(errors ?? {}))].filter(Boolean);
  return mensagens.length ? mensagens.join('; ') : null;
}

/** A pessoa precisa do texto para corrigir o que enviou; mesmo assim o aviso some sozinho. */
export const TEMPO_PARA_CORRIGIR = 15000;
const recusado = (metodo: string, status: number) => metodo !== 'GET' && [400, 409, 422].includes(status);

/**
 * Sem servidor, a leitura que falhou costuma deixar na tela o erro com "Tentar novamente": o aviso
 * só repetiria, por cima dos botões. A espera dá tempo de a tela se desenhar, e de chegar a leitura
 * dela quando a que falhou antes foi a da navegação.
 */
const ESPERA_DA_TELA_MS = 1500;
const telaJaDiz = () => [...document.querySelectorAll('button')].some(
  (b) => /^Tentar (novamente|de novo)$/.test(b.textContent?.trim() ?? '') && (b.checkVisibility?.() ?? true));

/**
 * No atributo e na aptidão o servidor diz "Faltam 4 pontos" quando se gastou 4 além do total, e a
 * pessoa entende que precisa pôr mais. Vantagem fica de fora: ali falta saldo mesmo.
 */
function pontosARetirar(error: HttpErrorResponse): HttpErrorResponse {
  const message: unknown = error.error?.message;
  const trocada = typeof message === 'string'
    ? message.replace(/^Faltam? (\d+ pontos? de (?:atributo|aptidão)\.)$/, 'Retire $1')
    : message;
  return comMensagem(error, trocada);
}

function comMensagem(error: HttpErrorResponse, message: unknown): HttpErrorResponse {
  if (message === error.error?.message) return error;
  const { headers, status, statusText, url } = error;
  return new HttpErrorResponse({
    error: { ...error.error, message }, headers, status, statusText, url: url ?? undefined,
  });
}

/** "Ficha não encontrada: 64" → sem o número, que não diz nada a quem lê. */
function semNumeroInterno(error: HttpErrorResponse): HttpErrorResponse {
  const message: unknown = error.error?.message;
  const limpa = typeof message === 'string'
    ? message
      .replace(/(não encontrad[oa]s?\b[^:]*): \d+$/, '$1')
      .replace(/ com ID \d+(?= não encontrad)/, '')
      .replace(/(não encontrada) para ficha \d+ e dado(?: de prospecção)? \d+$/, '$1')
    : message;
  return comMensagem(error, limpa);
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const toast = inject(ToastService);
  const injector = inject(Injector);

  const skip = req.context.get(SKIP_ERROR_INTERCEPTOR);

  // Só na hora do pedido se sabe: a resposta chega depois
  const calada = leituraCalada();

  return next(req).pipe(
    // Mudança de configuração que mexe nos números: o servidor diz quantas fichas refez
    tap((evento) => {
      if (!(evento instanceof HttpResponse)) return;
      const fichas = Number(evento.headers.get('X-Fichas-Recalculadas'));
      if (fichas > 0) {
        toast.info(fichas === 1 ? '1 ficha foi recalculada' : `${fichas} fichas foram recalculadas`, 'Fichas atualizadas');
      }
    }),
    catchError((original: HttpErrorResponse) => {
      // Antes de tudo: também quem mostra o erro na própria tela lê a mensagem limpa
      const error = original.status === 404 ? semNumeroInterno(original)
        : original.status === 422 ? pontosARetirar(original) : original;
      if (error.status === 404 && req.method !== 'GET') injector.get(AcessoNegadoService).naoAchado();
      // Ação recusada: o Mestre pode ter desligado a parte agora
      if (error.status === 422) injector.get(PartesJogoService).relerLidas();
      // Vale para qualquer chamada, mesmo as que pulam este interceptor, e sem aviso:
      // a tela de espera já diz o que aconteceu.
      if (ehContaPendente(error)) {
        injector.get(AuthService).marcarPendente(
          router.currentNavigation()?.extractedUrl.toString() ?? injector.get(Location).path());
        router.navigate(['/aguardando']);
        return throwError(() => error);
      }

      // Bloqueado: um aviso só, o da tela de entrada, venha de que chamada vier
      if (ehContaBanida(error)) {
        const auth = injector.get(AuthService);
        // Um 401 comum pode ter chegado antes, dizendo que a sessão expirou
        if (!auth.bloqueada()) toast.clear();
        auth.bloquear();
        router.navigate(['/login'], { queryParams: { error: 'conta_banida' } });
        return throwError(() => error);
      }

      // Também o das chamadas que pulam este interceptor ou saem em silêncio: não avisam, mas contam
      if (error.status === 403) {
        // Quem decide sair da tela são os guards: a chamada negada pode ser secundária.
        injector.get(AcessoNegadoService).negado(skip || calada || req.context.get(SEM_AVISO_DE_RECUSA)
          ? () => {}
          : () => toast.error(error.error?.message ?? 'Você não tem permissão para fazer isso.'));
        return throwError(() => error);
      }

      // Sessão vencida continua levando ao login
      const pedeLogin = error.status === 401 && req.context.get(LOGIN_NO_401);
      if ((skip && !pedeLogin) || (calada && error.status !== 401)) {
        return throwError(() => error);
      }

      const avisarSemServidor = (avisar: () => void) => {
        if (req.context.get(SEM_AVISO_DE_REDE)) return;
        if (req.method === 'GET') setTimeout(() => { if (!telaJaDiz()) avisar(); }, ESPERA_DA_TELA_MS);
        else avisar();
      };

      const sessaoCaiu = () => {
        if (injector.get(AuthService).bloqueada()) return;
        // Durante uma navegação, o destino é a tela pedida, e não a que ainda está aberta.
        // Fora dela vale o endereço da barra: o passo da criação muda por Location, sem o Router.
        // O AuthService só é buscado aqui: ele também usa o HttpClient.
        injector.get(AuthService).expirarSessao(router.currentNavigation()?.extractedUrl.toString() ?? injector.get(Location).path());
        toast.info('Sua sessão expirou. Faça login novamente.');
        router.navigate(['/login']);
      };

      // Chegou "com sucesso" e não é o que o app espera (página de portal, de proxy, de entrada)
      if (error.status >= 200 && error.status < 300) {
        const avisar = () => toast.error('Não deu para ler a resposta. Recarregue a tela.');
        injector.get(AuthService).getUserInfo().subscribe({
          next: avisar,
          error: (e: HttpErrorResponse) => (e.status === 401 ? sessaoCaiu() : avisar()),
        });
        return throwError(() => error);
      }

      switch (error.status) {
        case 401:
          sessaoCaiu();
          break;
        case 0:
          // Uma linha e pouco tempo: no celular o aviso fica por cima da tela, e dos botões dela
          avisarSemServidor(() => toast.error('', 'Sem conexão', 4000, 'rodape'));
          break;
        case 404: {
          const avisar = () => toast.warning(error.error?.message ?? 'Recurso não encontrado.');
          const fichaId = /\/fichas\/(\d+)(?=[/?]|$)/.exec(req.url)?.[1];
          if (fichaId) injector.get(AcessoNegadoService).fichaNaoAchada(Number(fichaId), avisar);
          else avisar();
          break;
        }
        default: {
          // Do túnel ou do proxy não vem texto que sirva: só vale a mensagem do nosso servidor
          const semResposta = servidorFora(error.status)
            ? `O servidor não respondeu. ${req.method === 'GET' ? 'Tente de novo' : 'Confira antes de repetir'}.`
            : null;
          const message = (error.status === 400 ? mensagensDosCampos(error) : null)
            ?? error.error?.message
            ?? semResposta
            ?? (typeof error.error?.error === 'string' ? error.error.error : null)
            ?? `Erro ${error.status}: ${error.statusText || 'Erro inesperado'}`;
          if (recusado(req.method, error.status)) toast.error(message, 'Erro', TEMPO_PARA_CORRIGIR);
          else if (servidorFora(error.status)) avisarSemServidor(() => toast.error(message));
          else toast.error(message);
          break;
        }
      }

      return throwError(() => error);
    })
  );
};
