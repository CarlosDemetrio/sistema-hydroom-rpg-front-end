/** Os inputs vão direto no sinal porque o Vitest (JIT) não liga input(). */
import { HttpErrorResponse } from '@angular/common/http';
import { signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { render } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { FichasApiService } from '@core/services/api/fichas-api.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { DesfazerRenascimentoDialogComponent } from './desfazer-renascimento-dialog.component';

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, Record<symbol, unknown>>)[nome];
  const node = sinal[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: unknown) => void };
  node.applyValueToInputSignal(node, valor);
}

describe('DesfazerRenascimentoDialogComponent', () => {
  async function montar(api: { desfazerRenascimento: ReturnType<typeof vi.fn> }) {
    const view = await render(DesfazerRenascimentoDialogComponent, {
      detectChangesOnRender: false,
      providers: [
        { provide: FichasApiService, useValue: api },
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
      ],
    });
    const c = view.fixture.componentInstance;
    setSignalInput(c, 'fichaId', 3);
    setSignalInput(c, 'ato', { id: 4, tipo: 'RENASCIMENTO', numero: 1 });
    const atualizar = async () => {
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    await atualizar();
    return { c, atualizar, texto: () => (document.body.textContent ?? '').replace(/\s+/g, ' ') };
  }

  it('abre simulando e só grava ao confirmar', async () => {
    const api = { desfazerRenascimento: vi.fn().mockReturnValue(of({ antes: { nivel: 4 }, depois: { nivel: 35 }, avisos: ['Saldo negativo.'] })) };
    const { c, texto } = await montar(api);

    expect(api.desfazerRenascimento).toHaveBeenCalledWith(3, 4, true);
    expect(texto()).toContain('Nível 4 → 35');
    expect(texto()).toContain('Saldo negativo.');
    const feito = vi.fn();
    c.feito.subscribe(feito);
    c['confirmar']();
    expect(api.desfazerRenascimento).toHaveBeenLastCalledWith(3, 4, false);
    expect(feito).toHaveBeenCalled();
  });

  it('sem rede avisa e não grava sem prévia', async () => {
    const api = { desfazerRenascimento: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 }))) };
    const { c, texto } = await montar(api);

    expect(texto()).toContain('Sem conexão');
    c['confirmar']();
    expect(api.desfazerRenascimento).toHaveBeenCalledTimes(1);
  });
});
