import { render, screen } from '@testing-library/angular';

import { BarraSaldoComponent } from './barra-saldo.component';
import { registrarInputs, setInput } from '../distribuidor-pontos/signal-inputs.testing';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);

async function montar(inputs: Record<string, unknown>) {
  const resultado = await render(BarraSaldoComponent, { detectChangesOnRender: false });
  for (const [nome, valor] of Object.entries({ rotulo: 'Atributos', ...inputs })) {
    setInput(resultado.fixture.componentInstance, nome, valor);
  }
  resultado.fixture.detectChanges();
  return resultado.fixture.nativeElement as HTMLElement;
}

const texto = (el: HTMLElement) => el.textContent!.replace(/\s+/g, ' ');

describe('BarraSaldoComponent', () => {
  it.each([
    [6, 10, 'Restam 6 de 10 pontos'],
    [1, 10, 'Resta 1 de 10 pontos'],
    [1, 1, 'Resta 1 de 1 ponto'],
    [0, 10, 'Todos os 10 pontos usados'],
    [0, 1, 'O único ponto foi usado'],
    [0, 0, 'Sem pontos para distribuir'],
    [-4, 0, '4 pontos a mais do que você tem'],
  ])('saldo %i de %i: "%s"', async (restantes, total, esperado) => {
    const el = await montar({ restantes, total });

    expect(texto(el)).toContain(esperado);
    expect(texto(el)).not.toContain('/ 0');
  });

  it('sem limite (NPC) só informa o gasto', async () => {
    const el = await montar({ restantes: -70, total: 10, semLimite: true });

    expect(texto(el)).toContain('Gastos: 80 (sugerido: 10)');
    expect(texto(el)).not.toContain('a mais');
  });

  it('mostra os vitais com o ganho ou a perda', async () => {
    const el = await montar({
      restantes: 1,
      total: 2,
      vitais: [
        { nome: 'Vida', antes: 14, depois: 16 },
        { nome: 'Essência', antes: 5, depois: 4 },
        { nome: 'Ameaça', antes: 2, depois: 2 },
      ],
    });

    expect(texto(el)).toContain('Vida 16 ▲2');
    expect(texto(el)).toContain('Essência 4 ▼1');
    expect(texto(el)).toContain('Ameaça 2');
  });

  it('tem a ajuda dos pontos', async () => {
    await montar({ restantes: 1, total: 2 });

    expect(screen.getByRole('button', { name: 'Ajuda: Seus pontos' })).toBeTruthy();
  });
});
