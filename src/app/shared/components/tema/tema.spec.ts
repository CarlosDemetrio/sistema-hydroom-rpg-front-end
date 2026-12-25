import { Component, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { render } from '@testing-library/angular';

import { EmblemaComponent, FaixaComponent, MedidorComponent } from '.';

// Em JIT o input() não recebe binding: escreve direto no sinal
function definir(alvo: unknown, nome: string, valor: unknown): void {
  const sinal = (alvo as Record<string, Record<symbol, { applyValueToInputSignal(n: unknown, v: unknown): void }>>)[nome];
  const no = sinal[SIGNAL_SYM as symbol];
  no.applyValueToInputSignal(no, valor);
}

@Component({
  imports: [FaixaComponent],
  template: `<app-faixa><div titulo><h1>Dravok</h1><p class="resumo">Guerreiro</p></div></app-faixa>`,
})
class ComFaixa {}

describe('Peças do tema', () => {
  it('o emblema mostra o ícone da sigla e, sem ícone, a primeira letra', async () => {
    const { fixture, container } = await render(EmblemaComponent, { detectChangesOnRender: false });
    definir(fixture.componentInstance, 'chave', 'FOR');
    definir(fixture.componentInstance, 'nome', 'Força');
    fixture.detectChanges();
    expect(container.querySelector('.icone path')).not.toBeNull();

    definir(fixture.componentInstance, 'chave', 'CAR');
    definir(fixture.componentInstance, 'nome', 'carisma');
    fixture.detectChanges();
    expect(container.querySelector('.icone')).toBeNull();
    expect(container.querySelector('text')!.textContent!.trim()).toBe('C');
  });

  it('foto que não abre dá lugar à inicial', async () => {
    const { fixture, container } = await render(EmblemaComponent, { detectChangesOnRender: false });
    definir(fixture.componentInstance, 'nome', 'Vilão');
    definir(fixture.componentInstance, 'foto', '/nao-existe');
    fixture.detectChanges();
    container.querySelector('image')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(container.querySelector('image')).toBeNull();
    expect(container.querySelector('text')!.textContent!.trim()).toBe('V');
  });

  it('o medidor enche dez escamas na proporção e diz o número', async () => {
    const { fixture, container } = await render(MedidorComponent, { detectChangesOnRender: false });
    definir(fixture.componentInstance, 'valor', 30);
    definir(fixture.componentInstance, 'maximo', 40);
    fixture.detectChanges();
    expect(container.querySelectorAll('path').length).toBe(10);
    expect(container.querySelectorAll('path.cheia').length).toBe(8);
    expect(container.textContent).toContain('30 / 40');
  });

  it('a faixa traz título, resumo e a beira, sem desenho lido em voz alta', async () => {
    const { container } = await render(ComFaixa);
    expect(container.querySelector('.faixa h1')!.textContent).toContain('Dravok');
    expect(container.querySelector('.faixa .resumo')!.textContent).toContain('Guerreiro');
    expect(container.querySelector('app-beira')!.getAttribute('aria-hidden')).toBe('true');
  });
});
