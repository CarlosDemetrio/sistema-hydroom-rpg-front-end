import { Observable, firstValueFrom, timeout } from 'rxjs';

import { Carteira } from '@core/models/carteira.model';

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

/** Inteiro, com ou sem ponto de milhar. O resto ("2,5", "-3", grande demais) vira 0: nada é adivinhado */
export function lerQuantidade(texto: string): number {
  const limpo = texto.trim();
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(limpo)) return 0;
  const digitos = limpo.replaceAll('.', '');
  return digitos.length > 12 ? 0 : Number(digitos);
}

export const emNumero = (valor: number) => valor.toLocaleString('pt-BR');
