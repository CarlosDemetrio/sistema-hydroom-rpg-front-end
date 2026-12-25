import { Observable, firstValueFrom, timeout } from 'rxjs';

import { Carteira } from '@core/models/carteira.model';
import { lerQuantia } from '@shared/components/campo-quantia/ler-quantia';

/** Sem resposta neste prazo, a tela deixa tentar de novo (com o mesmo id) */
const PRAZO_MS = 20_000;

export interface Falha {
  /** Pode ter sido gravado: o que foi digitado não muda, só se repete */
  incerta: boolean;
  texto: string;
  moedaSumiu?: boolean;
  sessaoVencida?: boolean;
}

export type Resultado = { carteira: Carteira; falha?: undefined } | { carteira?: undefined; falha: Falha };

export async function enviar(chamada: Observable<Carteira>): Promise<Resultado> {
  try {
    return { carteira: await firstValueFrom(chamada.pipe(timeout(PRAZO_MS))) };
  } catch (erro) {
    const { status, error } = erro as { status?: number; error?: { message?: string } };
    // Recusa clara (o servidor respondeu que não): 4xx, menos espera e conflito
    const recusou = !!status && status < 500 && ![408, 409, 429].includes(status);
    if (status === 404 && error?.message?.startsWith('Moeda')) {
      return { falha: { incerta: false, moedaSumiu: true, texto: 'Essa moeda não existe mais.' } };
    }
    return {
      falha: recusou
        ? { incerta: false, sessaoVencida: status === 401, texto: error?.message ?? 'O servidor não aceitou.' }
        : { incerta: true, texto: 'Sem resposta do servidor. Tentar novamente não conta duas vezes.' },
    };
  }
}

/** Quantidade a partir de 1, com até 12 dígitos; 0 = não dá para usar o que foi digitado */
export const lerQuantidade = (texto: string) => lerQuantia(texto, 999_999_999_999) ?? 0;

export const emNumero = (valor: number) => valor.toLocaleString('pt-BR');
