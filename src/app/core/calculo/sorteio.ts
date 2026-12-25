export type Fonte = (b: Uint32Array<ArrayBuffer>) => unknown;
export interface Grupo { faces: number; quantos: number }
export interface Mao { grupos: Grupo[]; soma: number; vale: 'todos' | 'maior' | 'menor' }
export interface DadoRolado { faces: number; valor: number; fora: boolean }
export interface Rolagem { dados: DadoRolado[]; soma: number; total: number }

const TUDO = 2 ** 32;
/** De 1 a `faces`, todos com a mesma chance. O que sobra da divisão é jogado fora e sorteado de novo. */
export function sortear(faces: number, fonte: Fonte = (b) => crypto.getRandomValues(b)): number {
  if (!Number.isInteger(faces) || faces < 2 || faces > 1000) throw new RangeError('Dado inválido');
  const limite = TUDO - (TUDO % faces);
  const b = new Uint32Array(1);
  do fonte(b); while (b[0] >= limite);
  return (b[0] % faces) + 1;
}
/** Rola tudo de uma vez. `vale`: 'todos' | 'maior' | 'menor'. */
export function rolar({ grupos, soma = 0, vale = 'todos' }: Mao, fonte?: Fonte): Rolagem {
  const dados = grupos.flatMap(({ faces, quantos }) =>
    Array.from({ length: quantos }, () => ({ faces, valor: sortear(faces, fonte), fora: false })));
  if (vale !== 'todos' && dados.length > 1) {
    const alvo = Math[vale === 'maior' ? 'max' : 'min'](...dados.map((d) => d.valor));
    const fica = dados.findIndex((d) => d.valor === alvo);
    dados.forEach((d, i) => { d.fora = i !== fica; });
  }
  return { dados, soma, total: dados.reduce((s, d) => s + (d.fora ? 0 : d.valor), soma) };
}
