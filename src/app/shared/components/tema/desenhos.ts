/** Desenhos do tema Escama. Junto com icones.ts, é o que um tema troca além das cores e da fonte. */
export const DESENHOS = {
  /** Contorno do emblema, num viewBox de 64. */
  forma: 'M32 1C44 7 54 9 62 9c0 26-8 44-30 54C10 53 2 35 2 9c8 0 18-2 30-8z',
  /** Uma escama da beira da faixa, num módulo de 26 x 18. */
  beira: 'M0-1c0 10 6 15 13 18c7-3 13-8 13-18z',
  /** As escamas do traço sob o título de seção, num viewBox de 400 x 14. */
  traco: Array.from({ length: 26 }, (_, i) => `M${i * 16} 2c0 6 4 9 8 11c4-2 8-5 8-11z`).join(''),
  /** Uma marca do medidor, num viewBox de 200 x 22 com dez marcas. */
  marca: (i: number) => `M${i * 20 + 1} 1h18c0 11-3 16-9 20c-6-4-9-9-9-20z`,
} as const;
