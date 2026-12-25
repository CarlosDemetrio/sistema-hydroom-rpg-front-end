import { signal } from '@angular/core';

/**
 * O que um tema desenha, além das cores e da fonte. Os componentes leem o tema em uso
 * por `desenhos()` e nenhum deles pergunta qual é. Runa e Animus trazem os próprios
 * desenhos no arquivo do tema, baixado só quando escolhido.
 */
export interface Desenhos {
  /** Contorno do emblema, num viewBox de 64. */
  forma: string;
  /** Beira sob a faixa: altura em px e o miolo do SVG. */
  beira: { altura: number; svg(id: string): string };
  /** Traço sob o título de seção, com 14 px de altura. */
  traco: { largura: number; svg: string };
  /** Medidor em dez marcas (viewBox 200 x altura). Sem `marca`, é uma barra contínua. */
  medidor: { altura: number; marca?(i: number): string };
  /** Letra que o tema põe no emblema no lugar do ícone. */
  letra?(nome: string): string;
}

const traco = 'style="fill:none;stroke:var(--app-ornamento);stroke-width:1.5px"';

export const DESENHOS_ESCAMA: Desenhos = {
  forma: 'M32 1C44 7 54 9 62 9c0 26-8 44-30 54C10 53 2 35 2 9c8 0 18-2 30-8z',
  beira: {
    altura: 18,
    svg: (id) => `<pattern id="${id}" width="26" height="18" patternUnits="userSpaceOnUse">`
      + '<path d="M0-1c0 10 6 15 13 18c7-3 13-8 13-18z" style="fill:var(--app-faixa);stroke:var(--app-traco);stroke-width:1.5px"/></pattern>'
      + `<rect width="100%" height="18" fill="url(#${id})"/>`,
  },
  traco: {
    largura: 400,
    svg: `<path ${traco} d="${Array.from({ length: 26 }, (_, i) => `M${i * 16} 2c0 6 4 9 8 11c4-2 8-5 8-11z`).join('')}"/>`,
  },
  medidor: { altura: 22, marca: (i) => `M${i * 20 + 1} 1h18c0 11-3 16-9 20c-6-4-9-9-9-20z` },
};

export const desenhos = signal<Desenhos>(DESENHOS_ESCAMA);
