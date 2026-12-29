import { render, screen } from '@testing-library/angular';

import { BarraSaldoComponent } from './barra-saldo.component';
import { registrarInputs, setInput } from '../distribuidor-pontos/signal-inputs.testing';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);

async function montar(inputs: Record<string, unknown>) {
  const resultado = await render(BarraSaldoComponent, { detectChangesOnRender: false });
  for (const [nome, valor] of Object.entries(inputs)) {
    setInput(resultado.fixture.componentInstance, nome, valor);
  }
  resultado.fixture.detectChanges();
  return resultado.fixture.nativeElement as HTMLElement;
}

const texto = (el: HTMLElement) => el.textContent!.replace(/\s+/g, ' ');

describe('BarraSaldoComponent', () => {
  it.each([
    [16, 60, 'Gastos 44 de 60 · Sobram 16'],
    [1, 10, 'Gastos 9 de 10 · Sobra 1'],
    [0, 10, 'Gastos 10 de 10 · Sobram 0'],
    [0, 0, 'Sem pontos para distribuir'],
    [-4, 0, 'Gastos 4 de 0 · 4 a mais'],
  ])('saldo %i de %i: "%s"', async (restantes, total, esperado) => {
    expect(texto(await montar({ restantes, total }))).toContain(esperado);
  });

  it('passou: na cor de perda, e diz o que fazer', async () => {
    const el = await montar({ restantes: -3, total: 60 });

    expect(texto(el)).toContain('Gastos 63 de 60 · 3 a mais');
    expect(texto(el)).toContain('Tire 3 pontos de atributo.');
    expect(el.querySelector<HTMLElement>('[role=status] strong.text-2xl')!.style.color).toBe('var(--app-perda)');
  });

  it('passou e o jogador não tira o que já estava salvo: diz de quem é', async () => {
    const el = await montar({ restantes: -3, total: 60, soSobe: true });
    expect(texto(el)).toContain('Passou 3 pontos de atributo. O que já estava salvo, só o Mestre tira.');
    expect(texto(el)).not.toContain('Tire 3');
  });

  it('vantagem que passou se baixa ou retira', async () => {
    expect(texto(await montar({ restantes: -1, total: 9, tipo: 'vantagem' })))
      .toContain('Baixe ou retire vantagens até acertar 1 ponto de vantagem.');
  });

  it('sem limite, passar é só informação', async () => {
    const el = await montar({ restantes: -70, total: 10, semLimite: true });

    expect(texto(el)).toContain('Gastos 80 de 10 · 70 a mais');
    expect(texto(el)).toContain('Sem limite: pode passar do total.');
    expect(texto(el)).not.toContain('Tire');
    expect(el.querySelector<HTMLElement>('[role=status] strong.text-2xl')!.style.color).toBe('');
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
