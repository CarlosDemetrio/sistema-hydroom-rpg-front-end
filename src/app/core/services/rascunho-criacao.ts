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

const PREFIXO = 'CRIACAO_RASCUNHO';

/** Uma entrada por tela (jogo, NPC ou não, ficha): abrir uma não mexe no que a outra guardou */
export type TelaDaCriacao = Pick<RascunhoCriacao, 'jogo' | 'npc' | 'fichaId'>;

const chaveDe = ({ jogo, npc, fichaId }: TelaDaCriacao) =>
  `${PREFIXO}:${jogo}:${npc}:${fichaId ?? 'nova'}`;

export function lerRascunho<P>(tela: TelaDaCriacao): RascunhoCriacao<P> | null {
  let guardado: RascunhoCriacao<P> | null;
  try {
    guardado = JSON.parse(sessionStorage.getItem(chaveDe(tela)) ?? 'null');
  } catch {
    return null;
  }
  const passo1 = guardado?.passo1 as { nome?: unknown } | undefined;
  // Estragado, derrubaria a tela a cada recarga
  if (passo1 && typeof passo1.nome !== 'string') {
    apagarRascunho(tela);
    delete guardado!.passo1;
  }
  return guardado;
}

export function gravarRascunho<P>(rascunho: RascunhoCriacao<P>): void {
  sessionStorage.setItem(chaveDe(rascunho), JSON.stringify(rascunho));
}

export function apagarRascunho(tela: TelaDaCriacao): void {
  sessionStorage.removeItem(chaveDe(tela));
}

/** Sair da conta apaga tudo; entrar com outra, o que não é dela */
export function apagarRascunhos(menosDe?: number | null): void {
  for (const chave of Object.keys(sessionStorage)) {
    if (!chave.startsWith(PREFIXO)) continue;
    let dono: unknown;
    try {
      dono = JSON.parse(sessionStorage.getItem(chave)!)?.usuario;
    } catch {
      dono = undefined;
    }
    if (menosDe === undefined || dono !== menosDe) sessionStorage.removeItem(chave);
  }
}
