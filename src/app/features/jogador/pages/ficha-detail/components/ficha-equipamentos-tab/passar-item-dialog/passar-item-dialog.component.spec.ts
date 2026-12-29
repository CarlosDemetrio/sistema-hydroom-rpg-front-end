/** NOTA JIT: os input() vão por ɵSIGNAL. */
import '@shared/ajuda/ajuda.testing';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent } from '@testing-library/angular';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { PassarItemDialogComponent } from './passar-item-dialog.component';

const api = {
  destinos: () => of({ podePassar: true, destinos: [{ id: 2, nome: 'Bruna', tipo: 'PERSONAGEM' }] }),
  transferir: vi.fn(() => of(undefined)),
};

async function montar(quantidade: number) {
  const fixture = TestBed.createComponent(PassarItemDialogComponent);
  for (const [nome, valor] of Object.entries({ fichaId: 1, item: { id: 5, nome: 'Flecha', quantidade } })) {
    const no = (fixture.componentInstance as any)[nome][SIGNAL_SYM];
    no.applyValueToInputSignal(no, valor);
  }
  document.body.appendChild(fixture.nativeElement);
  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
  const campo = () => document.querySelector<HTMLInputElement>('#passar-quantidade');
  const tudo = () => [...document.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Tudo');
  return { atualizar, campo, tudo };
}

describe('PassarItemDialogComponent', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    TestBed.configureTestingModule({ providers: [{ provide: FichaItemService, useValue: api }] });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('abre em 1, e "Tudo" põe a pilha', async () => {
    const t = await montar(10);
    expect(t.campo()!.value).toBe('1');
    fireEvent.click(t.tudo()!);
    await t.atualizar();
    expect(t.campo()!.value).toBe('10');
  });

  it('com 1 na pilha não há campo nem "Tudo"', async () => {
    const t = await montar(1);
    expect(t.campo()).toBeNull();
    expect(t.tudo()).toBeUndefined();
  });
});
