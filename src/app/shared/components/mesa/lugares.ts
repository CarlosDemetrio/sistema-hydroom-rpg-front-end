import type { Jogada, PessoaDaMesa } from '@core/models/mesa.model';

export interface Lugar {
  pessoa: PessoaDaMesa;
  onde: 'cabeceira' | 'pe' | 'esquerda' | 'direita';
  /** Fileira dos lados, a partir de 1; 0 na cabeceira e ao pé */
  fileira: number;
}

/** O Mestre na cabeceira, o primeiro ao pé, os outros alternando: quem entra não muda ninguém de lado */
export function arrumar(pessoas: PessoaDaMesa[]): Lugar[] {
  const mestre = pessoas.find((p) => p.mestre);
  const outros = pessoas.filter((p) => p !== mestre);
  return [
    ...(mestre ? [{ pessoa: mestre, onde: 'cabeceira' as const, fileira: 0 }] : []),
    ...outros.map((pessoa, i): Lugar => i === 0
      ? { pessoa, onde: 'pe', fileira: 0 }
      : { pessoa, onde: i % 2 ? 'esquerda' : 'direita', fileira: Math.ceil(i / 2) }),
  ];
}

/** De quem é a jogada. O jogador não recebe a ficha: vale o nome, se for de uma pessoa só. */
export function quemRolou(jogada: Jogada | null, pessoas: PessoaDaMesa[]): PessoaDaMesa | null {
  if (!jogada) return null;
  const fichaId = jogada.soTotal ? undefined : jogada.fichaId;
  const achadas = pessoas.filter((p) => (fichaId ? p.fichaId === fichaId : p.nome === jogada.quem));
  return achadas.length === 1 ? achadas[0] : null;
}
