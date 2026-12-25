import { type Desenhos, DESENHOS_ESCAMA } from '@shared/components/tema/desenhos';
import { ESCAMA_PRESET } from './escama';

export type TemaId = 'escama' | 'runa' | 'animus';

/** Um tema é um preset completo do PrimeNG e os desenhos dele. Claro e escuro são escolha à parte. */
export interface TemaCarregado {
  preset: typeof ESCAMA_PRESET;
  desenhos: Desenhos;
}

/** O que o app sabe de um tema sem baixar: o bastante para a amostra e a cor do navegador. */
export interface Tema {
  id: TemaId;
  nome: string;
  amostra: { forma: string; fundo: string; traco: string };
  /** --app-faixa (igual no claro e no escuro): a barra do sistema acompanha o cabeçalho. */
  barra: string;
  carregar(): Promise<TemaCarregado>;
}

export const TEMAS: readonly Tema[] = [
  {
    id: 'escama', nome: 'Escama',
    amostra: { forma: DESENHOS_ESCAMA.forma, fundo: '#114534', traco: '#F19B64' },
    barra: '#114534',
    carregar: async () => ({ preset: ESCAMA_PRESET, desenhos: DESENHOS_ESCAMA }),
  },
  {
    id: 'runa', nome: 'Runa',
    amostra: { forma: 'M10 2h44l8 8v44l-8 8H10l-8-8V10z', fundo: '#23261F', traco: '#CBD546' },
    barra: '#23261F',
    carregar: () => import('./runa').then((t) => ({ preset: t.RUNA_PRESET, desenhos: t.DESENHOS_RUNA })),
  },
  {
    id: 'animus', nome: 'Animus',
    amostra: { forma: 'M32 2a30 30 0 1 1 0 60a30 30 0 1 1 0-60z', fundo: '#38184F', traco: '#F0C987' },
    barra: '#38184F',
    carregar: () => import('./animus').then((t) => ({ preset: t.ANIMUS_PRESET, desenhos: t.DESENHOS_ANIMUS })),
  },
];

export const TEMA_PADRAO = { id: TEMAS[0].id, nome: TEMAS[0].nome, preset: ESCAMA_PRESET };

/** Valor desconhecido (ou nada guardado) volta para o padrão. */
export const temaPorId = (id: string | null): Tema => TEMAS.find((t) => t.id === id) ?? TEMAS[0];
