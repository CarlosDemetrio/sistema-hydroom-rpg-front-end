/**
 * Só para specs. Os testes rodam em JIT, que não enxerga `input()`: sem isto o
 * "?" colocado em um template não recebe a chave do pai.
 */
import { Input } from '@angular/core';
import { fireEvent, screen } from '@testing-library/angular';
import { vi } from 'vitest';

import { AjudaComponent } from './ajuda.component';
import { AJUDA, AjudaChave } from './ajuda.textos';

for (const nome of ['chave', 'titulo', 'valores']) {
  Input({ isSignal: true, alias: nome } as Input)(AjudaComponent.prototype, nome);
}

/** Toca no "?" como no celular e devolve o que abriu */
export async function tocarNaAjuda(chave: AjudaChave, atualizar: () => unknown): Promise<string> {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
  fireEvent.click(screen.getByRole('button', { name: `Ajuda: ${AJUDA[chave].titulo}`, hidden: true }));
  await atualizar();
  return document.querySelector('.ajuda-drawer')?.textContent ?? '';
}

/** jsdom não tem matchMedia */
export function prepararAjuda(): void {
  window.matchMedia ??= (() => ({ matches: false }) as MediaQueryList) as typeof window.matchMedia;
}
