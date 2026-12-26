/** O que a pessoa escolheu imprimir, guardado só neste aparelho. */
import { PARTES_DA_FOLHA, ParteDaFolha } from './folha';

const CHAVE = 'imprimir-ficha';

export interface Preferencias {
  tinta: boolean;
  partes: Record<ParteDaFolha, boolean>;
}

export function lerPreferencias(): Preferencias {
  const partes = Object.fromEntries(
    PARTES_DA_FOLHA.map((p) => [p.chave, !('desligada' in p)]),
  ) as Preferencias['partes'];
  try {
    const guardado = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<Preferencias> | null;
    for (const { chave } of PARTES_DA_FOLHA) {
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
    localStorage.setItem(CHAVE, JSON.stringify(preferencias));
  } catch {
    // Sem armazenamento, a escolha vale até sair da tela
  }
}
