export type GuiaPapel = 'mestre' | 'jogador';

export interface GuiaPasso {
  titulo: string;
  frase: string;
  /** Sem rota, o passo não tem botão "Ir" */
  rota?: string;
}

export const GUIA: Record<GuiaPapel, { titulo: string; passos: GuiaPasso[] }> = {
  mestre: {
    titulo: 'Primeiros passos do Mestre',
    passos: [
      { titulo: 'Crie o jogo', frase: 'Dê um nome à campanha. Ela já vem com regras prontas.', rota: '/mestre/jogos/novo' },
      { titulo: 'Confira as regras', frase: 'Veja atributos, raças e classes e mude o que quiser.', rota: '/mestre/config' },
      { titulo: 'Convide os jogadores', frase: 'Avise-os para abrir "Jogos" e tocar em "Entrar no jogo". Com "Aprovar quem entra" ligado, o botão é "Pedir para entrar".', rota: '/mestre/jogos' },
      { titulo: 'Veja quem chegou', frase: 'Os jogadores aparecem no seu jogo. Se você aprova a entrada, os pedidos também.', rota: '/mestre/jogos' },
    ],
  },
  jogador: {
    titulo: 'Primeiros passos do Jogador',
    passos: [
      { titulo: 'Entre em um jogo', frase: 'Entre no jogo. Se o Mestre aprova a entrada, espere a aprovação.', rota: '/jogador/jogos' },
      { titulo: 'Crie seu personagem', frase: 'São poucos passos, e dá para parar e continuar depois.', rota: '/jogador/fichas' },
      { titulo: 'Use na sessão', frase: 'Abra a ficha e anote dano, cura e essência.', rota: '/jogador/fichas' },
      { titulo: 'Toque no "?"', frase: 'Ele explica cada número e cada escolha.' },
    ],
  },
};
