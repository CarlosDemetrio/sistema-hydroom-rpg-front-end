import { render, screen, fireEvent } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { StepAtributosComponent } from './step-atributos.component';
import { FichaAtributoEditavel } from '../../ficha-wizard.types';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { DistribuidorPontosComponent } from '@shared/components/distribuidor-pontos/distribuidor-pontos.component';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { EmblemaComponent } from '@shared/components/tema';
import { FichaPreview } from '@core/models/ficha.model';
import { registrarInputs, registrarOutputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { registrarPlacar } from '@shared/components/barra-saldo/placar.testing';

registrarPlacar();

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(EmblemaComponent, ['chave', 'nome', 'foto', 'tamanho']);
registrarInputs(ParcelasComponent, ['parcelas', 'total', 'numero', 'comLigacao']);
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

const formulas = { 1: 'VIG / 3', 2: 'VIG' };

/** Preview com um atributo e dois bônus; Bloqueio vale o que for passado */
function calculo(bloqueio = 8): FichaPreview {
  const bonus = (id: number, nome: string, total: number) => ({
    fichaBonusId: id, bonusConfigId: id, nome, sigla: nome, base: total - 1, vantagens: 0, classe: 1,
    itens: 0, gloria: 0, outros: 0, total,
  });
  return {
    fichaId: 1, nivel: 1, xp: 0,
    atributos: [{
      fichaAtributoId: 1, atributoConfigId: 1, nome: 'Atributo 1', abreviacao: 'VIG', base: 0, nivel: 0,
      outros: 24, total: 24, impeto: 0,
      origens: [{ origem: 'RACA', nome: 'Anão', valor: 24, insolitus: false, formula: null, atributos: null }],
    }],
    bonus: [bonus(1, 'Bloqueio', bloqueio), bonus(2, 'Defesa', 5)],
    vida: { vt: 0, outros: 0, vidaTotal: 25, membros: [] },
    essencia: { vantagens: 0, outros: 0, total: 13 },
    ameaca: { itens: 0, titulos: 0, renascimentos: 0, outros: 0, total: 0 },
  };
}

const botao = (nome: string) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;

describe('StepAtributosComponent', () => {
  it('o saldo desconta base e pontos de nível', async () => {
    const t = await montar({ atributos: [atributo(1, { base: 3, nivel: 2 }), atributo(2)] });

    expect(t.texto()).toContain('Gastos 5 de 10 · Sobram 5');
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

  it('sem origem no dado, o que veio além dos pontos é "Outros", nunca bônus de raça', async () => {
    const t = await montar({ atributos: [atributo(1, { base: 2, nivel: 1, outros: 5 })] });

    expect(t.texto()).toContain('Nível +1 · Outros +5');
    expect(t.texto()).not.toMatch(/ra[çc]a/i);
  });

  it('sem níveis: avisa, sem teto e sem "/ 20"; jogador fala com o Mestre', async () => {
    const t = await montar({ semNiveis: true, pontosDisponiveis: 40, limitadorAtributo: 20, atributos: [atributo(1, { base: 30 })] });

    expect(t.texto()).toContain('Este jogo ainda não tem níveis configurados, por isso não há pontos de nível para distribuir.');
    expect(t.texto()).toContain('Fale com o Mestre.');
    expect(t.texto()).toContain('para distribuir. Fale');
    expect(t.texto()).not.toContain('/ 20');
    expect(t.texto()).not.toContain('em cada');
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

    expect(t.texto()).toContain('Gastos 80 de 10 · 70 a mais');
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
    expect(t.texto()).not.toContain('para usar');
    expect(screen.queryByRole('link', { name: 'Cadastrar atributos' })).toBeNull();
  });

  it('jogo sem atributos: o Mestre vai direto cadastrar', async () => {
    await montar({ atributos: [], isMestre: true });

    expect(screen.getByRole('link', { name: 'Cadastrar atributos' }).getAttribute('href')).toBe('/mestre/config/atributos');
  });

  it('o bônus de raça aparece com o nome da origem e o atributo diz onde conta', async () => {
    const t = await montar({ atributos: [atributo(1, { atributoAbreviacao: 'VIG', outros: 24 })], calculo: calculo(), formulas });

    expect(t.texto()).toContain('Raça +24 · Conta em Bloqueio e Defesa');
  });

  it('atributo reduzido por peso diz o motivo sem precisar tocar (FE-145)', async () => {
    const c = calculo();
    c.atributos[0].origens = [
      { origem: 'CONDICAO', nome: 'Excesso de peso', valor: -2, insolitus: false, formula: null, atributos: null },
    ];
    const t = await montar({ atributos: [atributo(1, { atributoAbreviacao: 'VIG' })], calculo: c, formulas });

    expect(t.texto()).toContain('Excesso de peso −2');
  });

  it('na criação, o excesso de peso diz que vem dos itens iniciais (FE-161)', async () => {
    const c = calculo();
    c.atributos[0].origens = [
      { origem: 'CONDICAO', nome: 'Excesso de peso', valor: -2, insolitus: false, formula: null, atributos: null },
    ];
    const t = await montar({ atributos: [atributo(1)], calculo: c, formulas, itensDoKit: true });

    expect(t.texto()).toContain('Excesso de peso −2 (dos itens iniciais)');
  });

  it('excesso de peso do kit avisa em cima e leva aos itens (FE-244)', async () => {
    const c = calculo();
    c.atributos[0].origens = [
      { origem: 'CONDICAO', nome: 'Excesso de peso', valor: -2, insolitus: false, formula: null, atributos: null },
    ];
    const frase = 'Os itens iniciais pesam mais do que o personagem carrega. Veja o que veio neles.';
    const t = await montar({ atributos: [atributo(1)], calculo: c, formulas });
    expect(t.texto()).not.toContain(frase);

    setInput(t.fixture.componentInstance, 'itensDoKit', true);
    t.fixture.detectChanges();
    await t.fixture.whenStable();
    const ver = vi.fn();
    t.fixture.componentInstance.verItens.subscribe(ver);

    expect(t.texto()).toContain(frase);
    fireEvent.click(botao('Ver itens iniciais'));
    expect(ver).toHaveBeenCalledTimes(1);

    setInput(t.fixture.componentInstance, 'calculo', calculo());
    t.fixture.detectChanges();
    await t.fixture.whenStable();
    expect(t.texto()).not.toContain(frase);
  });

  it('mostra quanto cada bônus mudou desde que entrou no passo', async () => {
    const t = await montar({ atributos: [atributo(1, { atributoAbreviacao: 'VIG' })], calculo: calculo(8), formulas });

    setInput(t.fixture.componentInstance, 'calculo', calculo(9));
    t.fixture.detectChanges();
    await t.fixture.whenStable();

    expect(t.texto()).toContain('Bloqueio818 → 9');
  });

  it('coluna sem valor não aparece na tabela de bônus', async () => {
    const t = await montar({ calculo: calculo(), formulas });

    const colunas = [...t.fixture.nativeElement.querySelectorAll('th')].map((th: Element) => th.textContent!.trim());
    expect(colunas).toEqual(['Bônus', 'Atributos', 'Classe', 'Total']);
  });

  it('jogo sem bônus não mostra o painel', async () => {
    const t = await montar({ calculo: { ...calculo(), bonus: [] }, formulas: {} });

    expect(t.texto()).not.toContain('Seus bônus');
  });

  it('fórmula inválida não quebra a tela', async () => {
    const t = await montar({ calculo: calculo(), formulas: { 1: 'VIG / (', 2: null } });

    expect(t.texto()).toContain('Atributo 1');
  });

  it('avisa quando o servidor não conferiu o valor', async () => {
    const t = await montar({ calculo: calculo(), formulas, semConferencia: true });

    expect(t.texto()).toContain('Ainda não conferido pelo servidor.');
  });
});

describe('StepAtributosComponent: só o Mestre tira ponto (FE-241)', () => {
  const lista = [atributo(1, { base: 3 }), atributo(2, { base: 1 })];

  it('o gravado é o mínimo; o que subiu agora ainda volta, e a frase muda', async () => {
    const t = await montar({ atributos: lista, pontosDisponiveis: 4, gravados: new Map([[1, 3], [2, 0]]) });

    expect(botao('Diminuir Atributo 1').disabled).toBe(true);
    expect(botao('Diminuir Atributo 2').disabled).toBe(false);
    expect(t.texto()).toContain('Sem pontos para aumentar. Neste jogo, só o Mestre tira pontos já distribuídos.');
    expect(t.texto()).not.toContain('diminua outro');
  });

  it('sem gravados, como antes', async () => {
    const t = await montar({ atributos: lista, pontosDisponiveis: 4 });

    expect(botao('Diminuir Atributo 1').disabled).toBe(false);
    expect(t.texto()).toContain('Para subir um, diminua outro.');
  });
});
