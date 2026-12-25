import { Observable, firstValueFrom, timeout } from 'rxjs';

import { Carteira } from '@core/models/carteira.model';

/** Sem resposta neste prazo, a tela deixa tentar de novo (com o mesmo id) */
const PRAZO_MS = 20_000;

export interface Falha {
  /** Pode ter sido gravado: o que foi digitado não muda, só se repete */
  incerta: boolean;
  texto: string;
}

export type Resultado = { carteira: Carteira; falha?: undefined } | { carteira?: undefined; falha: Falha };

export async function enviar(chamada: Observable<Carteira>): Promise<Resultado> {
  try {
    return { carteira: await firstValueFrom(chamada.pipe(timeout(PRAZO_MS))) };
  } catch (erro) {
    const { status, error } = erro as { status?: number; error?: { message?: string } };
    // Recusa clara (o servidor respondeu que não): 4xx, menos espera e conflito
    const recusou = !!status && status < 500 && ![408, 409, 429].includes(status);
    return {
      falha: recusou
        ? { incerta: false, texto: error?.message ?? 'O servidor não aceitou.' }
        : { incerta: true, texto: 'Sem resposta do servidor. Tentar novamente não conta duas vezes.' },
    };
  }
}

/** Só dígitos; vazio ou zero vira 0 */
export function lerQuantidade(texto: string): number {
  return Number(texto.replace(/\D/g, '').slice(0, 12));
}

export const emNumero = (valor: number) => valor.toLocaleString('pt-BR');
