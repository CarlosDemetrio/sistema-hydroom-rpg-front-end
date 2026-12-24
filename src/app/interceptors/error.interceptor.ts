import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { ToastService } from '@services/toast.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

/** Junta as mensagens dos campos (`errors`) da resposta 400, sem repetir. */
function mensagensDosCampos(error: HttpErrorResponse): string | null {
  const errors = error.error?.errors as Record<string, string> | null | undefined;
  const mensagens = [...new Set(Object.values(errors ?? {}))].filter(Boolean);
  return mensagens.length ? mensagens.join('; ') : null;
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const toast = inject(ToastService);

  const skip = req.context.get(SKIP_ERROR_INTERCEPTOR);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (skip) {
        return throwError(() => error);
      }

      switch (error.status) {
        case 401:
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
            ?? error.error?.error
            ?? `Erro ${error.status}: ${error.statusText || 'Erro inesperado'}`;
          toast.error(message);
          break;
        }
      }

      return throwError(() => error);
    })
  );
};
