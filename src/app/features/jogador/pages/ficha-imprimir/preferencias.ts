/** O que a pessoa escolheu imprimir, guardado só neste aparelho. */
import { PARTES_DA_FOLHA, ParteDaFolha } from './folha';

const CHAVE = 'imprimir-ficha';

export interface Preferencias {
  tinta: boolean;
  partes: Record<ParteDaFolha, boolean>;
}

/** A parte que nasce desligada é escolha de uma ficha só: não se guarda, nem se lê de quem já guardou */
const GUARDADAS = PARTES_DA_FOLHA.filter((p) => !('desligada' in p)).map((p) => p.chave);

export function lerPreferencias(): Preferencias {
  const partes = Object.fromEntries(
    PARTES_DA_FOLHA.map((p) => [p.chave, !('desligada' in p)]),
  ) as Preferencias['partes'];
  try {
    const guardado = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Preferencias> | null;
    for (const chave of GUARDADAS) {
      const valor = guardado?.partes?.[chave];
      if (typeof valor === 'boolean') partes[chave] = valor;
    }
    return { tinta: guardado?.tinta === true, partes };
  } catch {
    return { tinta: false, partes };
  }
}

export function guardarPreferencias(preferencias: Preferencias): void {
  try {
    const partes = Object.fromEntries(GUARDADAS.map((chave) => [chave, preferencias.partes[chave]]));
    localStorage.setItem(CHAVE, JSON.stringify({ tinta: preferencias.tinta, partes }));
  } catch {
    // Sem armazenamento, a escolha vale até sair da tela
  }
}
