/** Os inputs são atribuídos pelo sinal: o Vitest (JIT) não liga input() pelo template. */
import { Input, Output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';

import { FichaResumo } from '@core/models/ficha.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { GavetaDeTestesComponent } from './gaveta-de-testes.component';
import { NumeroDeTesteComponent } from './numero-de-teste.component';

for (const [peca, entradas] of [
  [GavetaDeTestesComponent, ['titulo', 'resumo', 'jogoId', 'aberta', 'favoritas']],
  [NumeroDeTesteComponent, ['nome', 'valor', 'dado', 'compacto']],
] as [{ prototype: object }, string[]][]) {
  for (const nome of entradas) Input({ isSignal: true, alias: nome } as Input)(peca.prototype, nome);
}
Output()(NumeroDeTesteComponent.prototype, 'abrir');
for (const nome of ['fechar', 'usou', 'favoritar']) Output()(GavetaDeTestesComponent.prototype, nome);

const RESUMO = {
  id: 7, bonusTotais: {},
  origens: { atributos: [], aptidoes: [
    { id: 1, configId: 11, nome: 'Furtividade', total: 3, origens: [] },
    { id: 2, configId: 12, nome: 'Atletismo', total: 1, origens: [] },
  ] },
} as unknown as FichaResumo;

async function montar(favoritas: number[] | null) {
  const favoritar = vi.fn();
  await render(GavetaDeTestesComponent, {
    componentInputs: {},
    providers: [
      { provide: PartesJogoService, useValue: { dadoDosTestes: () => 20, ligada: () => true } },
      { provide: ConfigStore, useValue: { aptidoes: signal([]) } },
      { provide: TelaCelular, useValue: { celular: signal(true) } },
    ],
    detectChangesOnRender: false,
  }).then((view) => {
    for (const [nome, valor] of [['titulo', 'Aptidões'], ['resumo', RESUMO], ['jogoId', 1], ['aberta', true], ['favoritas', favoritas]] as const) {
      view.fixture.componentRef.setInput(nome, valor);
    }
    view.fixture.componentInstance.favoritar.subscribe(favoritar);
    view.fixture.detectChanges();
  });
  TestBed.tick();
  const estrelas = () => Array.from(document.body.querySelectorAll<HTMLButtonElement>('button[aria-pressed]'));
  return { favoritar, estrelas };
}

describe('GavetaDeTestesComponent: favoritas', () => {
  it('(FE-239) cada aptidão tem a estrela, com o estado dito, e o toque pede o contrário', async () => {
    const t = await montar([11]);
    expect(t.estrelas().map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')])).toEqual([
      ['Marcar Furtividade como favorita', 'true'],
      ['Marcar Atletismo como favorita', 'false'],
    ]);
    fireEvent.click(t.estrelas()[0]);
    fireEvent.click(t.estrelas()[1]);
    expect(t.favoritar.mock.calls).toEqual([[{ id: 11, favorita: false }], [{ id: 12, favorita: true }]]);
  });

  it('(FE-239) sem a lista de favoritas não há estrela', async () => {
    const t = await montar(null);
    expect(t.estrelas()).toHaveLength(0);
  });
});
