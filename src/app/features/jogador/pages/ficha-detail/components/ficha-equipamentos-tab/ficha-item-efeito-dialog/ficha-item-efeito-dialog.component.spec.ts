/** Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não liga input() pelo template. */
import { provideHttpClient } from '@angular/common/http';
import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { render } from '@testing-library/angular';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { digitarPorCima } from '@shared/digitar-numero.testing';
import { FichaItemEfeitoDialogComponent } from './ficha-item-efeito-dialog.component';

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const no = (component as Record<string, Record<symbol, any>>)[nome][SIGNAL as symbol];
  no.applyValueToInputSignal(no, valor);
}

describe('FichaItemEfeitoDialogComponent', () => {
  it('"-100" selecionado, digitar "-50" dá −50', async () => {
    const view = await render(FichaItemEfeitoDialogComponent, {
      detectChangesOnRender: false,
      providers: [provideNoopAnimations(), provideHttpClient()],
    });
    const comp = view.fixture.componentInstance as any;
    setSignalInput(comp, 'fichaId', 7);
    setSignalInput(comp, 'alvos', { atributos: [], aptidoes: [], bonus: [], essencia: true, ameaca: false });
    const assentar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    comp.abrir(1, { id: 2, alvo: 'VIDA', alvoConfigId: null, valor: -100, nome: 'Peso' });
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('#efeito-valor')!;

    await digitarPorCima(campo, '-50', assentar);

    expect(campo.value).toBe('-50');
    expect(comp.form().valor).toBe(-50);
  });
});
