/** Última tela do Mestre fora das configurações, nesta aba: é para lá que "Voltar ao jogo" leva. */
const CHAVE = 'ultimaTela';

export interface UltimaTela {
  jogoId: number;
  url: string;
}

export function guardarUltimaTela(jogoId: number, url: string): void {
  // Só telas de um jogo, no papel que abre as configurações: a lista e o cadastro ficam de fora
  if (!url.startsWith('/mestre/') || /^\/mestre\/(config|jogos(\/novo)?)([/?#]|$)/.test(url)) return;
  sessionStorage.setItem(CHAVE, JSON.stringify({ jogoId, url }));
}

export function lerUltimaTela(): UltimaTela | null {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null');
  } catch {
    return null;
  }
}

export function esquecerUltimaTela(): void {
  sessionStorage.removeItem(CHAVE);
}
