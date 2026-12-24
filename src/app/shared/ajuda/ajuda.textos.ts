export interface AjudaTexto {
  titulo: string;
  texto: string;
  exemplo?: string;
}

export type AjudaValores = Record<string, string | number | null | undefined>;

export const AJUDA = {
  'config.atributo.formulaImpeto': {
    titulo: 'Fórmula de Ímpeto',
    texto: 'Calcula o Ímpeto a partir do total do atributo.',
    exemplo: '{atributo} 10 com a fórmula total / 2 dá Ímpeto 5.',
  },
} as const satisfies Record<string, AjudaTexto>;

export type AjudaChave = keyof typeof AJUDA;
