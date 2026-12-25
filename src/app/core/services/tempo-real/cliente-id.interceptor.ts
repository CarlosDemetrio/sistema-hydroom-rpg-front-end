import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '@env/environment';

/** Um por aba: o servidor devolve em `origem` e a aba ignora o próprio eco. */
export const CLIENTE_ID = Math.random().toString(36).slice(2, 12);

/** Só para a API: a outro servidor o cabeçalho quebraria o CORS. */
export const clienteIdInterceptor: HttpInterceptorFn = (req, next) =>
  next(req.url.startsWith(`${environment.apiUrl}/`)
    ? req.clone({ setHeaders: { 'X-Cliente-Id': CLIENTE_ID } })
    : req);
