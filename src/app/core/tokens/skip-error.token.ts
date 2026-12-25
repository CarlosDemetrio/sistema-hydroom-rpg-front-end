import { HttpContextToken } from '@angular/common/http';

/**
 * Token para sinalizar ao ErrorInterceptor que a request não deve disparar
 * toast genérico de erro. O caller assume responsabilidade pelo tratamento.
 *
 * Uso:
 * ```ts
 * import { HttpContext } from '@angular/common/http';
 * import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
 *
 * this.http.get('/api/v1/auth/me', {
 *   context: new HttpContext().set(SKIP_ERROR_INTERCEPTOR, true)
 * });
 * ```
 *
 * Default: `false` (interceptor age normalmente).
 */
export const SKIP_ERROR_INTERCEPTOR = new HttpContextToken<boolean>(() => false);

/** Quem pede já trata a recusa (403): só ela fica sem aviso, as outras falhas seguem avisando. */
export const SEM_AVISO_DE_RECUSA = new HttpContextToken<boolean>(() => false);

/** Com o aviso calado, o 401 ainda leva ao login e guarda a tela */
export const LOGIN_NO_401 = new HttpContextToken<boolean>(() => false);

/** Quem pede confere antes o que o servidor gravou e avisa ele mesmo: sem o aviso de "sem servidor". */
export const SEM_AVISO_DE_REDE = new HttpContextToken<boolean>(() => false);

/** Leitura que demora por ser grande (exportação): não é cortada pelo prazo total. */
export const SEM_PRAZO = new HttpContextToken<boolean>(() => false);
