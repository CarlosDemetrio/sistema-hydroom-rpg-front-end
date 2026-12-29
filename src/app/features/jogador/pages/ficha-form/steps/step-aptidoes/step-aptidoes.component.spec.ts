import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, fireEvent } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { StepAptidoesComponent } from './step-aptidoes.component';
import { FichaAptidaoEditavel, TipoAptidaoComAptidoes } from '../../ficha-wizard.types';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { DistribuidorPontosComponent } from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import { registrarInputs, registrarOutputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { registrarPlacar } from '@shared/components/barra-saldo/placar.testing';

registrarPlacar();

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(DistribuidorPontosComponent, ['itens', 'restantes', 'teto', 'semLimite']);

registrarOutputs(DistribuidorPontosComponent, ['mudou']);

const aptidao = (id: number, tipo: string, extra: Partial<FichaAptidaoEditavel> = {}): FichaAptidaoEditavel => ({
  aptidaoConfigId: id,
  aptidaoNome: `Aptidão ${id}`,
  tipoAptidaoNome: tipo,
  base: 0,
  sorte: 0,
  classe: 0,
  ...extra,
});

const grupos: TipoAptidaoComAptidoes[] = [
  { tipoNome: 'Físicas', aptidoes: [aptidao(1, 'Físicas', { base: 2, sorte: 1 }), aptidao(2, 'Físicas')] },
  { tipoNome: 'Mentais', aptidoes: [aptidao(3, 'Mentais', { classe: 2 })] },
];

async function montar(inputs: Record<string, unknown> = {}) {
  const resultado = await render(StepAptidoesComponent, {
    detectChangesOnRender: false,
    providers: [provideRouter([])],
  });
  const comp = resultado.fixture.componentInstance;
  const emitido = vi.fn();
  comp.aptidoesChanged.subscribe(emitido);
  for (const [nome, valor] of Object.entries({ aptidoesAgrupadas: grupos, pontosDisponiveis: 10, ...inputs })) {
    setInput(comp, nome, valor);
  }
  resultado.fixture.detectChanges();
  await resultado.fixture.whenStable();
  const texto = () => resultado.fixture.nativeElement.textContent.replace(/\s+/g, ' ') as string;
  return { ...resultado, emitido, texto };
}

// O acordeão fica "invisível" no jsdom (a animação de abrir não roda): busca pelo rótulo
const botao = (nome: string) => screen.getByLabelText(nome, { selector: 'button' }) as HTMLButtonElement;

describe('StepAptidoesComponent', () => {
  it('mostra o saldo, os grupos e o que sorte e classe dão', async () => {
    const t = await montar();

    expect(t.texto()).toContain('Gastos 2 de 10 · Sobram 8');
    expect(t.texto()).toContain('Físicas (2)');
    expect(t.texto()).toContain('Mentais (1)');
    expect(t.texto()).toContain('Sorte +1 · total 3');
    expect(t.texto()).toContain('Classe +2 · total 2');
  });

  it('emite a lista achatada com a base nova', async () => {
    const t = await montar();

    fireEvent.click(botao('Aumentar Aptidão 2'));

    const lista = t.emitido.mock.calls[0][0] as FichaAptidaoEditavel[];
    expect(lista.map((a) => a.base)).toEqual([2, 1, 0]);
    expect(lista[0].sorte).toBe(1);
  });

  it('sem saldo, o [+] trava', async () => {
    await montar({ pontosDisponiveis: 2 });

    expect(botao('Aumentar Aptidão 2').disabled).toBe(true);
    expect(botao('Diminuir Aptidão 1').disabled).toBe(false);
  });

  it('sem limite (NPC) passa do saldo sem travar', async () => {
    await montar({ pontosDisponiveis: 2, semLimite: true });

    expect(botao('Aumentar Aptidão 2').disabled).toBe(false);
  });

  it('sem pontos, diz isso em texto', async () => {
    const t = await montar({ pontosDisponiveis: 0, aptidoesAgrupadas: [grupos[1]] });

    expect(t.texto()).toContain('Você não tem pontos para distribuir agora.');
  });

  it('sem níveis: avisa; o Mestre tem o caminho', async () => {
    const t = await montar({ semNiveis: true, isMestre: true });

    expect(t.texto()).toContain('Este jogo ainda não tem níveis configurados');
    expect(screen.getByRole('link', { name: 'Configurar níveis' })).toBeTruthy();
  });

  it('sem níveis: as duas frases saem separadas', async () => {
    const t = await montar({ semNiveis: true });
    expect(t.texto()).toContain('para distribuir. Fale com o Mestre.');
  });

  it('jogo sem aptidões: explica e leva o Mestre a cadastrar', async () => {
    const t = await montar({ aptidoesAgrupadas: [], isMestre: true });

    expect(t.texto()).toContain('Este jogo ainda não tem aptidões. Pode avançar.');
    expect(t.texto()).not.toContain('Restam');
    expect(screen.getByRole('link', { name: 'Cadastrar aptidões' }).getAttribute('href')).toBe('/mestre/config/aptidoes');
  });
});

// Voltando pelo teclado, de baixo para cima, o botão focado parava debaixo do saldo preso no topo
describe('passo de aptidões: o saldo preso no topo', () => {
  it('a rolagem até o foco desconta a altura dele', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

    expect(css).toMatch(/html:has\(app-step-aptidoes app-barra-saldo\)\s*\{\s*scroll-padding-top:\s*\d+px/);
  });
});

describe('StepAptidoesComponent com exigência', () => {
  const exige = [{ alternativas: [{ texto: 'Aptidão 1 3', tem: 0, atendido: false, aptidaoConfigId: 1, minimo: 3 }] }];
  const com = (base1: number, base2 = 0): TipoAptidaoComAptidoes[] => [
    { tipoNome: 'Físicas', aptidoes: [aptidao(1, 'Físicas', { base: base1 }), aptidao(2, 'Físicas', { base: base2, requisitos: exige })] },
  ];

  it('trava quem não cumpre e libera assim que a outra aptidão chega lá', async () => {
    const t = await montar({ aptidoesAgrupadas: com(2) });
    expect(botao('Aumentar Aptidão 2').disabled).toBe(true);
    expect(t.texto()).toContain('Requer Aptidão 1 3 (tem 2).');

    setInput(t.fixture.componentInstance, 'aptidoesAgrupadas', com(3));
    t.fixture.detectChanges();

    expect(botao('Aumentar Aptidão 2').disabled).toBe(false);
    expect(t.texto()).not.toContain('Requer');
  });

  it('o Mestre passa, com o aviso', async () => {
    const t = await montar({ aptidoesAgrupadas: com(0), isMestre: true });

    expect(botao('Aumentar Aptidão 2').disabled).toBe(false);
    expect(t.texto()).toContain('Você pode pôr mesmo assim.');
  });
});

describe('StepAptidoesComponent: só o Mestre tira ponto (FE-241)', () => {
  it('o gravado é o mínimo, e a frase muda', async () => {
    const t = await montar({ pontosDisponiveis: 2, gravados: new Map([[1, 2]]) });

    expect(botao('Diminuir Aptidão 1').disabled).toBe(true);
    expect(t.texto()).toContain('Neste jogo, só o Mestre tira pontos já distribuídos.');
  });
});
