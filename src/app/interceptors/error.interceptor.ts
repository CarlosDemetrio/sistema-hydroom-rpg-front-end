import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

/** Junta as mensagens dos campos (`errors`) da resposta 400, sem repetir. */
function mensagensDosCampos(error: HttpErrorResponse): string | null {
  const errors = error.error?.errors as Record<string, string> | null | undefined;
  const mensagens = [...new Set(Object.values(errors ?? {}))].filter(Boolean);
  return mensagens.length ? mensagens.join('; ') : null;
}

/** A pessoa precisa do texto para corrigir o que enviou; mesmo assim o aviso some sozinho. */
export const TEMPO_PARA_CORRIGIR = 15000;
const FALHOU = 'Não deu para concluir agora. Tente de novo em instantes.';
const recusado = (metodo: string, status: number) => metodo !== 'GET' && [400, 409, 422].includes(status);

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const toast = inject(ToastService);
  const injector = inject(Injector);

  const skip = req.context.get(SKIP_ERROR_INTERCEPTOR);

  return next(req).pipe(
    catchError((recebido: HttpErrorResponse) => {
      // Resposta 2xx que não deu para ler (uma página no lugar dos dados): o corpo traz o
      // SyntaxError, que nenhuma tela pode mostrar. Sai daqui sem ele, para todas.
      const error = recebido.status >= 200 && recebido.status < 300
        ? new HttpErrorResponse({
            status: recebido.status,
            statusText: recebido.statusText,
            headers: recebido.headers,
            url: recebido.url ?? undefined,
          })
        : recebido;

      if (skip) {
        return throwError(() => error);
      }

      switch (error.status) {
        case 401:
          // Durante uma navegação, o destino é a tela pedida, e não a que ainda está aberta.
          // O AuthService só é buscado aqui: ele também usa o HttpClient.
          injector.get(AuthService).expirarSessao(router.currentNavigation()?.extractedUrl.toString() ?? router.url);
          toast.info('Sua sessão expirou. Faça login novamente.');
          router.navigate(['/login']);
          break;
        case 403:
          // Quem decide sair da tela são os guards: a chamada negada pode ser secundária.
          toast.error(error.error?.message ?? 'Você não tem permissão para fazer isso.');
          break;
        case 0:
          toast.error('Sem conexão com o servidor. Verifique sua internet.');
          break;
        case 404:
          toast.warning(error.error?.message ?? 'Recurso não encontrado.');
          break;
        default: {
          const message = (error.status === 400 ? mensagensDosCampos(error) : null)
            ?? error.error?.message
            ?? FALHOU;
          if (recusado(req.method, error.status)) toast.error(message, 'Erro', TEMPO_PARA_CORRIGIR);
          else toast.error(message);
          break;
        }
      }

      return throwError(() => error);
    })
  );
};
