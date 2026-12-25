import { Observable } from 'rxjs';

let caladas = 0;

/** Lido pelo errorInterceptor na hora do pedido: releitura que ninguém pediu não vira toast. */
export const leituraCalada = () => caladas > 0;

/** Os pedidos feitos na assinatura (são síncronos) saem calados. */
export function emSilencio<T>(calar = true) {
  return (fonte: Observable<T>): Observable<T> => !calar ? fonte : new Observable<T>((destino) => {
    caladas++;
    try {
      return fonte.subscribe(destino);
    } finally {
      caladas--;
    }
  });
}
