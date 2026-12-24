/**
 * O que a criação de personagem tem na tela e ainda não está no servidor. Fica na aba:
 * sobrevive a recarregar e a sessão caída, e não a fechar o navegador.
 */
export interface RascunhoCriacao<P = unknown> {
  /** Quem digitou: outra conta na mesma aba não recebe */
  usuario: number | null;
  jogo: number;
  npc: boolean;
  /** null enquanto a ficha não foi criada */
  fichaId: number | null;
  passo: number;
  passo1?: P;
  /** Pontos por id de configuração */
  atributos?: Record<number, number>;
  aptidoes?: Record<number, number>;
  /** O que o servidor tinha quando a pessoa mexeu: só o que ela mudou é reposto */
  passo1Partida?: Partial<P>;
  atributosPartida?: Record<number, number>;
  aptidoesPartida?: Record<number, number>;
}

/**
 * Junta o guardado com o que o servidor tem agora: fica o que só a pessoa mudou; onde os dois
 * mudaram o mesmo campo, vale o servidor. Sem o valor de partida, vale o servidor.
 */
export function reporMudancas<T extends object>(
  servidor: T,
  guardado: Partial<T>,
  partida: Partial<T> | undefined,
): { valor: T; repostos: (keyof T)[]; conflito: boolean } {
  const valor = { ...servidor };
  const repostos: (keyof T)[] = [];
  let conflito = false;
  for (const campo of Object.keys(guardado) as (keyof T)[]) {
    const meu = guardado[campo] as T[keyof T];
    if (!partida || meu === partida[campo] || meu === servidor[campo]) continue;
    if (servidor[campo] !== partida[campo]) {
      conflito = true;
      continue;
    }
    valor[campo] = meu;
    repostos.push(campo);
  }
  return { valor, repostos, conflito };
}

const CHAVE = 'CRIACAO_RASCUNHO';

export function lerRascunho<P>(): RascunhoCriacao<P> | null {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null');
  } catch {
    return null;
  }
}

export function gravarRascunho<P>(rascunho: RascunhoCriacao<P>): void {
  sessionStorage.setItem(CHAVE, JSON.stringify(rascunho));
}

export function apagarRascunho(): void {
  sessionStorage.removeItem(CHAVE);
}
