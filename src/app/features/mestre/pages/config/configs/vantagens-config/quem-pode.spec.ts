import { render, screen } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';
import { Component, ɵSIGNAL as SIGNAL } from '@angular/core';

import { AjudaComponent } from '../../../../../../shared/ajuda/ajuda.component';
import { QuemPodeComponent } from './quem-pode.component';

import { fraseQuemPode, rotuloQuemPode, mudancasQuemPode } from './quem-pode';

describe('quem pode ter', () => {
  it('sem marcar nada, todos podem e a lista não ganha etiqueta', () => {
    expect(fraseQuemPode([], [])).toBe('Todos podem ter.');
    expect(rotuloQuemPode([], [])).toBe('');
  });

  it('diz o "ou" dentro do tipo e o "e" entre raça e classe', () => {
    expect(fraseQuemPode(['Elfo', 'Anão'], [])).toBe('Só Elfo ou Anão.');
    expect(fraseQuemPode([], ['Mago'])).toBe('Só Mago.');
    expect(fraseQuemPode(['Elfo'], ['Mago'])).toBe('Só Elfo que também seja Mago.');
    expect(fraseQuemPode(['Elfo', 'Anão', 'Orc'], ['Mago'])).toBe(
      'Só Elfo, Anão ou Orc que também seja Mago.',
    );
    expect(rotuloQuemPode(['Elfo', 'Anão'], ['Mago'])).toBe('Elfo ou Anão + Mago');
  });

  it('grava só a diferença entre o salvo e o marcado', () => {
    const atuais = [
      { id: 1, vantagemId: 9, tipo: 'RACA' as const, racaId: 3 },
      { id: 2, vantagemId: 9, tipo: 'CLASSE' as const, classeId: 4 },
      { id: 3, vantagemId: 9, tipo: 'NIVEL' as const, valorMinimo: 2 },
    ];

    expect(mudancasQuemPode(atuais, [5], [4])).toEqual({
      adicionar: [{ tipo: 'RACA', racaId: 5 }],
      remover: [1],
    });
    expect(mudancasQuemPode(atuais, [3], [4])).toEqual({ adicionar: [], remover: [] });
  });
});

@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaStubComponent {}

describe('app-quem-pode sem os dados de apoio', () => {
  it('diz que não carregou e deixa tentar de novo, sem afirmar que o jogo não tem raças', async () => {
    const tentar = vi.fn();
    const { fixture } = await render(QuemPodeComponent, {
      componentProperties: {},
      configureTestBed: (tb) => {
        tb.overrideComponent(QuemPodeComponent, {
          remove: { imports: [AjudaComponent] },
          add: { imports: [AjudaStubComponent] },
        });
      },
      detectChangesOnRender: false,
    });
    const comp = fixture.componentInstance;
    comp.tentarNovamente.subscribe(tentar);
    definir(comp, 'carregado', false);
    definir(comp, 'falhou', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('não carregaram');
    expect(fixture.nativeElement.textContent).not.toContain('não tem raças');
    expect(screen.queryByTestId('frase-quem-pode')).toBeNull();
    screen.getByRole('button', { name: /Tentar novamente/ }).click();
    expect(tentar).toHaveBeenCalled();
  });
});

/** Em JIT o input() não recebe binding: escreve direto no signal */
function definir(componente: object, nome: string, valor: unknown): void {
  const sinal = (componente as Record<string, object>)[nome] as unknown as Record<symbol, unknown>;
  const no = sinal[SIGNAL as symbol] as { applyValueToInputSignal(n: unknown, v: unknown): void };
  no.applyValueToInputSignal(no, valor);
}
