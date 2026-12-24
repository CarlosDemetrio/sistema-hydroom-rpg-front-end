import { ESCAMA_PRESET } from './escama';

/** Um tema é um preset completo do PrimeNG. Claro e escuro são escolha à parte. */
export interface Tema {
  id: string;
  nome: string;
  preset: typeof ESCAMA_PRESET;
}

export const TEMA_PADRAO: Tema = { id: 'escama', nome: 'Escama', preset: ESCAMA_PRESET };
