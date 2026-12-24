import { TestBed } from '@angular/core/testing';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { vi } from 'vitest';
import { EmptyStateComponent } from './empty-state.component';

// Em JIT o input() não registra em ɵcmp.inputs, então o valor vai direto no nó do signal
function definir<T>(componente: unknown, nome: string, valor: T): void {
  const node = (componente as Record<string, Record<symbol, unknown>>)[nome][SIGNAL_SYM as symbol] as {
    applyValueToInputSignal: (node: unknown, v: T) => void;
  };
  node.applyValueToInputSignal(node, valor);
}

function criar(entradas: Record<string, string>) {
  const fixture = TestBed.createComponent(EmptyStateComponent);
  for (const [nome, valor] of Object.entries(entradas)) {
    definir(fixture.componentInstance, nome, valor);
  }
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('EmptyStateComponent', () => {
  it.each(['pi-book', 'pi pi-book'])('FM-44: mostra o ícone recebido como "%s"', (icon) => {
    const { el } = criar({ icon });
    const icone = el.querySelector('i')!;
    expect(icone.classList.contains('pi')).toBe(true);
    expect(icone.classList.contains('pi-book')).toBe(true);
  });

  it('sem actionLabel não mostra botão', () => {
    expect(criar({}).el.querySelector('button')).toBeNull();
  });

  it('com actionLabel mostra o botão que emite action', () => {
    const { fixture, el } = criar({ actionLabel: 'Criar jogo' });
    const acao = vi.fn();
    fixture.componentInstance.action.subscribe(acao);

    const botao = el.querySelector('button')!;
    expect(botao.textContent).toContain('Criar jogo');
    botao.click();

    expect(acao).toHaveBeenCalledOnce();
  });
});
