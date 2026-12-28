import type { Jogada, JogadaAVista } from '@core/models/mesa.model';

/**
 * Os dados e as somas ("d20 17 + 6 − 2"). Dados iguais e sem nome se juntam ("4d10 (7 + 6 + 1 + 8)").
 * A linha e o centro da mesa dizem o mesmo.
 */
export function somaDaJogada(j: JogadaAVista): string {
  const grupos: { faces: number; nome: string; valores: number[] }[] = [];
  for (const d of j.dados) {
    // Dado batizado com o próprio tipo ("d10") não repete o nome
    const nome = d.nome && d.nome.trim().toLowerCase() !== `d${d.faces}` ? ` (${d.nome})` : '';
    // O batizado fica sozinho
    const igual = nome ? undefined : grupos.find((g) => g.faces === d.faces && !g.nome);
    if (igual) igual.valores.push(d.valor);
    else grupos.push({ faces: d.faces, nome, valores: [d.valor] });
  }
  const dados = grupos
    .map(({ faces, nome, valores }) =>
      valores.length > 1 ? `${valores.length}d${faces} (${valores.join(' + ')})` : `d${faces} ${valores[0]}${nome}`)
    .join(' + ');
  const somas = [j.bonus, j.ajuste]
    .filter((n) => n !== 0)
    .map((n) => (n > 0 ? ` + ${n}` : ` − ${-n}`))
    .join('');
  return dados + somas;
}

/** Quem mais vê esta jogada. A visibilidade só chega ao Mestre. */
export function segredoDaJogada(j: Jogada): string | null {
  switch (j.soTotal ? undefined : j.visibilidade) {
    case 'ESCONDIDA': return 'Só você vê';
    case 'SO_TOTAL': return 'Os jogadores veem só o total';
    default: return null;
  }
}
