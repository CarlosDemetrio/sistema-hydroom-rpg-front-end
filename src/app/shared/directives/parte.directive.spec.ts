/** Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não liga input() pelo template. */
import { Component, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';

import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ParteDirective } from './parte.directive';

@Component({
  imports: [ParteDirective],
  template: `<ng-template appParte><span>essência</span></ng-template>`,
})
class Hospedeiro {}

function definir(sinal: unknown, valor: unknown): void {
  const no = (sinal as Record<symbol, { applyValueToInputSignal: (n: unknown, v: unknown) => void }>)[SIGNAL_SYM as symbol];
  no.applyValueToInputSignal(no, valor);
}

describe('ParteDirective', () => {
  it('só renderiza a parte ligada no jogo pedido', () => {
    const ligada = signal(true);
    TestBed.configureTestingModule({
      providers: [{
        provide: PartesJogoService,
        useValue: { ligada: (parte: string, jogoId: number) => parte === 'ESSENCIA' && jogoId === 2 && ligada() },
      }],
    });
    const tela = TestBed.createComponent(Hospedeiro);
    const diretiva = tela.debugElement.queryAllNodes(By.directive(ParteDirective))[0].injector.get(ParteDirective);
    definir(diretiva.appParte, 'ESSENCIA');
    definir(diretiva.appParteJogoId, 2);
    tela.detectChanges();
    expect(tela.nativeElement.textContent).toContain('essência');

    ligada.set(false);
    tela.detectChanges();
    expect(tela.nativeElement.textContent).toBe('');

    ligada.set(true);
    tela.detectChanges();
    expect(tela.nativeElement.textContent).toContain('essência');
  });
});
