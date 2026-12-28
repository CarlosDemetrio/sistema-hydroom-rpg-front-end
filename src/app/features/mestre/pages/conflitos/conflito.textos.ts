import { formatDate } from '@angular/common';

import { Conflito, ItemConflito, Lance, Participante } from '@core/models/conflito.model';

/** "26/12 às 16:04" */
export const quando = (data: string | null): string =>
  data ? formatDate(data, "dd/MM 'às' HH:mm", 'en-US') : '';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const rodadas = (n: number) => plural(n, 'rodada', 'rodadas');

export function quemVenceu(c: ItemConflito): string {
  if (c.vencedor === 'EMPATE') return 'Empate';
  const nome = c.vencedor === 'A' ? c.nomeA : c.nomeB;
  // Sem grupo o lado se chama "Lado A": um só. Nome de grupo ("Goblins") continua no plural
  return `${nome} ${/^Lado [AB]$/.test(nome) ? 'venceu' : 'venceram'}`;
}

/** O destaque da tela do resultado. Empate antes do limite só acontece com todos caídos. */
export function titulo(c: ItemConflito): string {
  if (c.vencedor !== 'EMPATE') return `${quemVenceu(c)} em ${rodadas(c.rodadas)}`;
  return c.peloLimite ? 'Empate' : 'Empate: ninguém sobrou';
}

/** Nomes por lado, na ordem em que o lance aponta */
export function nomesPorLado(participantes: Participante[]): string[][] {
  return (['A', 'B'] as const).map((lado) => participantes.filter((p) => p.lado === lado).map((p) => p.nome));
}

export function frase(l: Lance, nomes: string[][]): string {
  const quem = nomes[l.lado]?.[l.quem] ?? 'Alguém';
  const alvo = l.alvo < 0 ? 'sem alvo' : nomes[1 - l.lado]?.[l.alvo] ?? 'alguém';
  const texto = {
    ACERTOU: `${quem} acertou ${alvo}: ${l.danoNoAlvo} de dano`,
    DEFENDEU: `${alvo} se defendeu de ${quem}`,
    SUPER_ACERTO: `20! ${quem} acertou em cheio ${alvo}: ${l.danoNoAlvo} de dano`,
    SUPER_DEFESA: `20! ${alvo} se defendeu de ${quem}`,
    ERRO_FATAL: `1! ${quem} errou feio e tomou ${l.danoEmQuem}`,
    DESCUIDO_FATAL: `1! ${alvo} se descuidou e tomou ${l.danoNoAlvo}`,
    DOIS_ERROS: `1 dos dois! ${quem} tomou ${l.danoEmQuem} e ${alvo} tomou ${l.danoNoAlvo}`,
    COMECA_MAGIA: `${quem} começa a preparar uma magia`,
    PREPARA_MAGIA: `${quem} continua preparando`,
    PERDE_MAGIA: `${quem} perde a magia`,
    SOLTA_MAGIA: `${quem} solta a magia em ${alvo}: ${l.danoNoAlvo} de dano`,
  }[l.desfecho];
  const cairam = [
    l.danoEmQuem > 0 && l.vidaDeQuem === 0 ? quem : null,
    l.alvo >= 0 && l.danoNoAlvo > 0 && l.vidaDoAlvo === 0 ? alvo : null,
  ].filter((nome) => nome !== null);
  return cairam.length ? `${[texto, ...cairam.map((nome) => `${nome} caiu`)].join('. ')}.` : texto;
}

/** "d20 14 + 7 = 21" */
function soma(d20: number, total: number): string {
  const bonus = total - d20;
  return `d20 ${d20} ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)} = ${total}`;
}

/** Os dados do lance; vazio quando não há o que mostrar */
export function dados(l: Lance): string {
  if (l.desfecho === 'PERDE_MAGIA') return `${soma(l.d20Ataque, l.ataque)}, precisava de ${l.defesa}`;
  if (l.desfecho.endsWith('_MAGIA')) return '';
  return `${soma(l.d20Ataque, l.ataque)} contra ${soma(l.d20Defesa, l.defesa)}`;
}

/** Os dois lados de uma luta, para lutar de novo com os mesmos NPCs */
export function mesmosLados(c: Conflito) {
  const lado = (letra: 'A' | 'B', nome: string) => ({
    nome, fichaIds: c.participantes.filter((p) => p.lado === letra).map((p) => p.fichaId),
  });
  return { ladoA: lado('A', c.nomeA), ladoB: lado('B', c.nomeB) };
}
