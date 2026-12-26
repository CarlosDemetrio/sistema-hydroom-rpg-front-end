/** As frases do golpe numa parte, iguais no painel do Mestre e na Sessão. */
import { MembroEstado } from '@core/models/ficha.model';

/** O que ainda cabe de dano na parte */
export const restanteDaParte = (m: MembroEstado) => Math.max(0, m.vida - Math.max(0, m.danoRecebido));

/** Por que o dano não entra nesta parte; nulo quando entra */
export function bloqueioDoGolpe(m: MembroEstado | null | undefined, continua: boolean): string | null {
  if (!m || continua || restanteDaParte(m) > 0) return null;
  return `${m.vida > 0 ? 'Parte já perdida' : 'Sem vida própria'}: dano não entra aqui.`;
}

/** Antes de enviar, só quando o golpe passa do que resta na parte */
export function previaDoGolpe(m: MembroEstado | null | undefined, dano: number, continua: boolean): string | null {
  if (!m || bloqueioDoGolpe(m, continua)) return null;
  const resta = restanteDaParte(m);
  if (dano <= resta) return null;
  return continua
    ? `${resta} na parte. Os outros ${dano - resta} saem só da vida.`
    : `${resta === 1 ? 'Entra' : 'Entram'} ${resta} dos ${dano}. O resto se perde.`;
}

/** Depois do golpe; nulo quando não houve perda nem corte e vale o texto de sempre */
export function textoDoGolpe(g: {
  nome: string; dano: number; entrou: number; perdida: boolean;
  /** O que passou da parte saiu da vida */
  continuou: boolean;
}): string | null {
  if (!g.perdida && g.entrou >= g.dano) return null;
  const quanto = g.continuou
    ? `${g.entrou} na parte, o resto saiu só da vida.`
    : `${g.entrou} dos ${g.dano} ${g.entrou === 1 ? 'entrou' : 'entraram'}.`;
  return g.perdida ? `Parte perdida: ${g.nome}. ${quanto}` : `${g.nome}: ${quanto}`;
}
