import { render, screen, fireEvent } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { StepAtributosComponent } from './step-atributos.component';
import { FichaAtributoEditavel } from '../../ficha-wizard.types';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BarraSaldoComponent } from '@shared/components/barra-saldo/barra-saldo.component';
import { DistribuidorPontosComponent } from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import { registrarInputs, registrarOutputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(BarraSaldoComponent, ['restantes', 'total', 'rotulo', 'vitais', 'semLimite']);
registrarInputs(DistribuidorPontosComponent, ['itens', 'restantes', 'teto', 'semLimite']);
registrarOutputs(DistribuidorPontosComponent, ['mudou']);

const atributo = (id: number, extra: Partial<FichaAtributoEditavel> = {}): FichaAtributoEditavel => ({
  atributoConfigId: id,
  atributoNome: `Atributo ${id}`,
  atributoAbreviacao: `A${id}`,
  base: 0,
  outros: 0,
  ...extra,
});

async function montar(inputs: Record<string, unknown> = {}) {
  const resultado = await render(StepAtributosComponent, {
    detectChangesOnRender: false,
    providers: [provideRouter([])],
  });
  const comp = resultado.fixture.componentInstance;
  const emitido = vi.fn();
  comp.atributosChanged.subscribe(emitido);
  const padrao = { atributos: [atributo(1), atributo(2)], pontosDisponiveis: 10, limitadorAtributo: 10 };
  for (const [nome, valor] of Object.entries({ ...padrao, ...inputs })) setInput(comp, nome, valor);
  resultado.fixture.detectChanges();
  await resultado.fixture.whenStable();
  const texto = () => resultado.fixture.nativeElement.textContent.replace(/\s+/g, ' ') as string;
  return { ...resultado, emitido, texto };
}

const botao = (nome: string) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;

describe('StepAtributosComponent', () => {
  it('o saldo desconta base e pontos de nível', async () => {
    const t = await montar({ atributos: [atributo(1, { base: 3, nivel: 2 }), atributo(2)] });

    expect(t.texto()).toContain('Restam 5 de 10 pontos');
    expect(t.texto()).toContain('Limite por atributo: 10');
  });

  it('com nível 3 e teto 10 a base para em 7', async () => {
    await montar({ atributos: [atributo(1, { base: 7, nivel: 3 })], pontosDisponiveis: 40 });

    expect(botao('Aumentar Atributo 1').disabled).toBe(true);
  });

  it('emite a lista com a base nova, sem perder os outros campos', async () => {
    const t = await montar({ atributos: [atributo(1, { id: 99, outros: 2 }), atributo(2)] });

    fireEvent.click(botao('Aumentar Atributo 1'));

    expect(t.emitido).toHaveBeenCalledWith([atributo(1, { id: 99, outros: 2, base: 1 }), atributo(2)]);
  });

  it('chama o campo outros de "Outros bônus", nunca de bônus de raça', async () => {
    const t = await montar({ atributos: [atributo(1, { base: 2, nivel: 1, outros: 5 })] });

    expect(t.texto()).toContain('Nível +1 · Outros bônus +5 · total 8');
    expect(t.texto()).not.toMatch(/ra[çc]a/i);
  });

  it('sem níveis: avisa, sem teto e sem "/ 20"; jogador fala com o Mestre', async () => {
    const t = await montar({ semNiveis: true, pontosDisponiveis: 40, limitadorAtributo: 20, atributos: [atributo(1, { base: 30 })] });

    expect(t.texto()).toContain('Este jogo ainda não tem níveis configurados, por isso não há pontos de nível para distribuir.');
    expect(t.texto()).toContain('Fale com o Mestre.');
    expect(t.texto()).not.toContain('/ 20');
    expect(t.texto()).not.toContain('Limite por atributo');
    expect(botao('Aumentar Atributo 1').disabled).toBe(false);
  });

  it('sem níveis: o Mestre tem o caminho para configurar', async () => {
    await montar({ semNiveis: true, isMestre: true });

    expect(screen.getByRole('link', { name: 'Configurar níveis' }).getAttribute('href')).toBe('/mestre/config/niveis');
  });

  it('limitador nulo não tem teto', async () => {
    await montar({ limitadorAtributo: null, pontosDisponiveis: 40, atributos: [atributo(1, { base: 30 })] });

    expect(botao('Aumentar Atributo 1').disabled).toBe(false);
  });

  it('sem limite (NPC) passa do saldo sem travar', async () => {
    const t = await montar({ semLimite: true, atributos: [atributo(1, { base: 80 })] });

    expect(t.texto()).toContain('Gastos: 80 (sugerido: 10)');
    expect(botao('Aumentar Atributo 1').disabled).toBe(false);
  });

  it('sem pontos, diz isso em texto', async () => {
    const t = await montar({ pontosDisponiveis: 0 });

    expect(t.texto()).toContain('Você não tem pontos para distribuir agora.');
  });

  it('todos no limite e sobrando ponto: explica que ficam guardados', async () => {
    const t = await montar({ limitadorAtributo: 3, atributos: [atributo(1, { base: 3 }), atributo(2, { base: 3 })] });

    expect(t.texto()).toContain('Todos chegaram ao limite (3). Os 4 pontos que sobram ficam guardados.');
  });

  it('jogo sem atributos: explica, sem barra de saldo', async () => {
    const t = await montar({ atributos: [] });

    expect(t.texto()).toContain('Este jogo ainda não tem atributos. Pode avançar; o Mestre cadastra depois.');
    expect(t.texto()).not.toContain('Restam');
    expect(screen.queryByRole('link', { name: 'Cadastrar atributos' })).toBeNull();
  });

  it('jogo sem atributos: o Mestre vai direto cadastrar', async () => {
    await montar({ atributos: [], isMestre: true });

    expect(screen.getByRole('link', { name: 'Cadastrar atributos' }).getAttribute('href')).toBe('/mestre/config/atributos');
  });
});
