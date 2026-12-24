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
