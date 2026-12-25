import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from './toast.service';

function montar() {
  const add = vi.fn();
  TestBed.configureTestingModule({ providers: [{ provide: MessageService, useValue: { add } }] });
  return { toast: TestBed.inject(ToastService), add };
}

describe('ToastService: rodapé', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it.each(['success', 'error'] as const)('%s manda a chave só quando pedida', (metodo) => {
    const { toast, add } = montar();
    toast[metodo]('Texto', 'Título', 4000);
    toast[metodo]('Texto', 'Título', 4000, 'rodape');
    expect(add.mock.calls[0][0]).not.toHaveProperty('key', 'rodape');
    expect(add.mock.calls[1][0]).toMatchObject({ key: 'rodape', detail: 'Texto', summary: 'Título', life: 4000 });
  });

  it.each(['success', 'error'] as const)('%s no computador sai como sempre, sem a chave', (metodo) => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { toast, add } = montar();
    toast[metodo]('Texto', 'Título', 4000, 'rodape');
    expect(add.mock.calls[0][0].key).toBeUndefined();
  });
});
