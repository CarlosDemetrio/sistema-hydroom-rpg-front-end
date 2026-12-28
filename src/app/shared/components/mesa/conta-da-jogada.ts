import type { Jogada, JogadaAVista } from '@core/models/mesa.model';

/** Os dados e as somas ("d20 17 + 6 − 2"). A linha e o centro da mesa dizem o mesmo. */
export function somaDaJogada(j: JogadaAVista): string {
  const dados = j.dados
    .map((d) => {
      // Dado batizado com o próprio tipo ("d10") não repete o nome
      const nome = d.nome && d.nome.trim().toLowerCase() !== `d${d.faces}` ? ` (${d.nome})` : '';
      return `d${d.faces} ${d.valor}${nome}`;
    })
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
