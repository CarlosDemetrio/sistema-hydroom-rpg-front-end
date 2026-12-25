import { Input, Output } from '@angular/core';

import { CarteiraComponent } from './carteira.component';
import { JanelaDaCarteiraComponent } from './janela-da-carteira.component';

/** O Vitest roda em JIT e não enxerga input()/output(): os decoradores os ligam. */
export function ligarCarteira(): void {
  for (const nome of ['fichaId', 'podeEditar', 'ehDono']) {
    Input({ isSignal: true, alias: nome } as Input)(CarteiraComponent.prototype, nome);
  }
  for (const nome of ['titulo', 'travada']) {
    Input({ isSignal: true, alias: nome } as Input)(JanelaDaCarteiraComponent.prototype, nome);
  }
  Output('fechar')(JanelaDaCarteiraComponent.prototype, 'fechar');
}
