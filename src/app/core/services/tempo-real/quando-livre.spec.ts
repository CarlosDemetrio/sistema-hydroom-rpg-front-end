import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { aoMudarFora } from './quando-livre';

describe('aoMudarFora', () => {
  it('com alguém editando, segura e aplica tudo de uma vez quando terminar', () => {
    vi.useFakeTimers();
    let ocupado = false;
    const fonte = new Subject<string>();
    const aplicar = vi.fn();
    const aviso = TestBed.runInInjectionContext(() => aoMudarFora(fonte, aplicar, () => ocupado));

    fonte.next('a');
    vi.advanceTimersByTime(100);
    expect(aplicar).toHaveBeenLastCalledWith(['a']);
    expect(aviso.pendente()).toBe(false);

    ocupado = true;
    fonte.next('b');
    fonte.next('c');
    vi.advanceTimersByTime(5_000);
    expect(aplicar).toHaveBeenCalledTimes(1);
    expect(aviso.pendente()).toBe(true);

    ocupado = false;
    vi.advanceTimersByTime(800);
    expect(aplicar).toHaveBeenLastCalledWith(['b', 'c']);
    expect(aviso.pendente()).toBe(false);
    vi.useRealTimers();
  });

  it('"Atualizar" aplica mesmo ocupado', () => {
    const fonte = new Subject<string>();
    const aplicar = vi.fn();
    const aviso = TestBed.runInInjectionContext(() => aoMudarFora(fonte, aplicar, () => true));
    fonte.next('a');
    aviso.atualizar();
    expect(aplicar).toHaveBeenCalledWith(['a']);
    TestBed.resetTestingModule();
  });
});
