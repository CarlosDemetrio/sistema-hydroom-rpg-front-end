import { ChangeDetectorRef, DebugElement } from '@angular/core';
import { By } from '@angular/platform-browser';
import { Component, Input, Output, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { FichaResumoTabComponent } from './ficha-resumo-tab.component';
import { AjudaComponent } from '@shared/ajuda';
import { ContaComDadoComponent } from '@shared/components/parcelas/conta-com-dado.component';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { FichaAjustesComponent } from '../ficha-ajustes/ficha-ajustes.component';
import { FichaTitulosComponent } from '../ficha-titulos/ficha-titulos.component';
import { FichaHistoricoXpComponent } from '../ficha-historico-xp/ficha-historico-xp.component';
import { FichaNumeroSorteComponent } from '../ficha-numero-sorte/ficha-numero-sorte.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { ConfigStore } from '@core/stores/config.store';
import { TabelaDoDadoComponent } from '@shared/components/parcelas/tabela-do-dado.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { Ficha, FichaResumo } from '@core/models/ficha.model';
import { NivelConfig } from '@core/models/config.models';

Input({ isSignal: true, alias: 'conta' } as Input)(GavetaDaContaComponent.prototype, 'conta');
Input({ isSignal: true, alias: 'daFicha' } as Input)(GavetaDaContaComponent.prototype, 'daFicha');
Input({ isSignal: true, alias: 'dado' } as Input)(GavetaDaContaComponent.prototype, 'dado');
Input({ isSignal: true, alias: 'jogoId' } as Input)(GavetaDaContaComponent.prototype, 'jogoId');
for (const nome of ['nome', 'valor', 'dado', 'compacto']) Input({ isSignal: true, alias: nome } as Input)(NumeroDeTesteComponent.prototype, nome);
Output()(NumeroDeTesteComponent.prototype, 'abrir');
for (const nome of ['bonus', 'faces', 'daFicha', 'semFrase', 'marcada']) Input({ isSignal: true, alias: nome } as Input)(TabelaDoDadoComponent.prototype, nome);
for (const nome of ['conta', 'dado', 'de', 'daFicha', 'jogoId']) Input({ isSignal: true, alias: nome } as Input)(ContaComDadoComponent.prototype, nome);
for (const nome of ['parcelas', 'total', 'numero', 'comLigacao']) Input({ isSignal: true, alias: nome } as Input)(ParcelasComponent.prototype, nome);

@Component({ selector: 'app-ajuda', template: '<span [attr.data-ajuda]="chave">{{ valores?.[\'atributoVida\'] }}</span>' })
class AjudaStub {
  @Input() chave = '';
  @Input() valores: Record<string, unknown> | undefined;
}

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, unknown>)[nome] as Record<symbol, any>;
  const no = sinal[SIGNAL as symbol];
  no.applyValueToInputSignal(no, valor);
}

const nivel = (n: number, xpNecessaria: number) => ({ id: n, jogoId: 10, nivel: n, xpNecessaria }) as NivelConfig;
const tabelaPadrao = [nivel(1, 1000), nivel(2, 3000), nivel(3, 6000)];

const ficha = {
  id: 1, jogoId: 10, racaNome: 'Humano', classeNome: 'Guerreiro',
  indoleNome: 'Bom', presencaNome: 'Boa', isNpc: false,
} as Ficha;

const resumo = (over: Partial<FichaResumo> = {}): FichaResumo => ({
  id: 1, nome: 'Aria', nivel: 1, xp: 0, racaNome: 'Humano', classeNome: 'Guerreiro',
  atributosTotais: { FOR: 4 }, bonusTotais: { 'B.B.A': 6, Defesa: -1 },
  vidaTotal: 18, vidaAtual: 18, essenciaTotal: 4, essenciaAtual: 4, ameacaTotal: 2,
  pontosVantagemDisponiveis: 0, pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0,
  ...over,
});

interface Opcoes {
  resumo?: FichaResumo;
  ficha?: Ficha | null;
  niveis?: NivelConfig[];
  isMestre?: boolean;
  podeEditar?: boolean;
  veNumeroSorte?: boolean;
  parte?: 'tudo' | 'numeros' | 'personagem';
  /** Faces do dado dos testes; sem isso o jogo não usa dado */
  dado?: number;
  store?: { jogoId?: number | null; loading?: boolean; error?: string | null; niveis?: NivelConfig[] };
}

/** Componente próprio, com spec dele; aqui só se confere o que recebe */
@Component({ selector: 'app-ficha-ajustes', template: '' })
class AjustesStub {
  @Input() fichaId?: number;
  @Input() isMestre?: boolean;
  @Input() alvos?: unknown;
  @Input() encerrada?: boolean;
  @Input() recarregar?: number;
  @Input() gloria?: unknown;
  @Input() etapa?: unknown;
}

@Component({ selector: 'app-ficha-titulos', template: '' })
class TitulosStub {
  @Input() fichaId?: number;
  @Input() jogoId?: number;
  @Input() isMestre?: boolean;
  @Input() podeEditar?: boolean;
  @Input() recarregar?: number;
}

@Component({ selector: 'app-ficha-historico-xp', template: '' })
class HistoricoStub {
  @Input() fichaId?: number;
  @Input() temEtapas?: boolean;
  @Input() isMestre?: boolean;
  @Input() encerrada?: boolean;
  @Input() recarregar?: number;
}

@Component({ selector: 'app-ficha-numero-sorte', template: '' })
class SorteStub {
  @Input() fichaId?: number;
  @Input() jogoId?: number;
  @Input() numero?: number | null;
  @Input() encerrada?: boolean;
  @Input() podeTravar?: boolean;
}

async function montar(o: Opcoes = {}) {
  const s = { jogoId: 10, loading: false, error: null, niveis: tabelaPadrao, ...o.store };
  const carregar = vi.fn().mockReturnValue(of(undefined));
  TestBed.overrideComponent(FichaResumoTabComponent, {
    remove: { imports: [AjudaComponent, FichaAjustesComponent, FichaTitulosComponent, FichaHistoricoXpComponent, FichaNumeroSorteComponent] },
    add: { imports: [AjudaStub, AjustesStub, TitulosStub, HistoricoStub, SorteStub] },
  });
  const r = await render(FichaResumoTabComponent, {
    detectChangesOnRender: false,
    providers: [
      provideRouter([]),
      { provide: PartesJogoService, useValue: {
        dadoDosTestes: (jogoId: number) => (jogoId === 10 ? (o.dado ?? null) : null), ligada: () => false,
        evolucaoCompanheiro: () => 'SEGUE_DONO',
      } },
      { provide: ConfigLoaderService, useValue: { carregar } },
      { provide: RegrasJogoService, useValue: { regrasDeCalculo: () => ({ formulasBonus: { 3: '(VIG + SAB) / 5' } }) } },
      { provide: FichaBusinessService, useValue: { irParaConfiguracaoDoJogo: vi.fn() } },
      {
        provide: ConfigStore,
        useValue: {
          jogoId: signal(s.jogoId), loading: signal(s.loading), error: signal(s.error),
          niveis: signal(s.niveis),
          atributos: signal([{ id: 1, abreviacao: 'VIG', nome: 'Vigor' }, { id: 2, abreviacao: 'CON', nome: 'Constituição' }]),
          atributoVidaId: signal(2), atributoEssenciaId: signal(1),
        },
      },
    ],
  });
  const c = r.fixture.componentInstance;
  setSignalInput(c, 'resumo', o.resumo ?? resumo());
  setSignalInput(c, 'ficha', o.ficha === undefined ? ficha : o.ficha);
  setSignalInput(c, 'isMestre', o.isMestre ?? false);
  if (o.niveis) setSignalInput(c, 'niveis', o.niveis);
  if (o.podeEditar) setSignalInput(c, 'podeEditar', true);
  if (o.veNumeroSorte) setSignalInput(c, 'veNumeroSorte', true);
  if (o.parte) setSignalInput(c, 'parte', o.parte);
  r.fixture.detectChanges();
  return { ...r, carregar, texto: () => (r.container.textContent ?? '').replace(/\s+/g, ' ') };
}

const barra = (el: Element) => el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow');

describe('FichaResumoTabComponent', () => {
  it('nível 1 e 0 XP na tabela padrão: faltam 3.000 XP e barra em 0%', async () => {
    const { texto, container } = await montar();
    expect(texto()).toContain('Faltam 3.000 XP para o nível 2');
    expect(barra(container)).toBe('0');
  });

  it('nível 1 com 1.500 XP: barra em 50%', async () => {
    const { container } = await montar({ resumo: resumo({ xp: 1500 }) });
    expect(barra(container)).toBe('50');
  });

  it('acima do nível 1 a barra parte da XP do nível atual, mesmo com lacuna na sequência', async () => {
    const { texto, container } = await montar({
      resumo: resumo({ nivel: 2, xp: 4500 }),
      store: { niveis: [nivel(2, 3000), nivel(5, 6000)] },
    });
    expect(texto()).toContain('Faltam 1.500 XP para o nível 5');
    expect(barra(container)).toBe('50');
  });

  it('jogo sem níveis: texto próprio, sem barra, e o Mestre tem o atalho', async () => {
    const { texto, container } = await montar({ store: { niveis: [] }, isMestre: true });
    expect(texto()).toContain('Este jogo ainda não tem níveis configurados');
    expect(texto()).not.toContain('Nível máximo');
    expect(barra(container)).toBeUndefined();
    expect(container.querySelector('a[href="/mestre/config/niveis"]')).not.toBeNull();
  });

  it('no último nível diz que é o máximo', async () => {
    const { texto, container } = await montar({ resumo: resumo({ nivel: 3, xp: 9000 }) });
    expect(texto()).toContain('Nível máximo');
    expect(barra(container)).toBeUndefined();
  });

  it('falha ao carregar não vira "sem níveis"', async () => {
    const { texto } = await montar({ store: { niveis: [], error: 'x' } });
    expect(texto()).toContain('Não foi possível carregar os níveis');
    expect(texto()).not.toContain('ainda não tem níveis');
  });

  it('pede as regras só quando o store é de outro jogo', async () => {
    const { carregar } = await montar({ store: { jogoId: 99 } });
    expect(carregar).toHaveBeenCalledWith(10);
    TestBed.resetTestingModule();
    expect((await montar()).carregar).not.toHaveBeenCalled();
  });

  it('mostra identificação, ameaça e bônus, sem repetir os atributos', async () => {
    const { texto, container } = await montar();
    expect(texto()).toContain('Humano · Guerreiro · Índole Bom · Presença Boa');
    expect(texto()).toMatch(/Ameaça.*2/);
    expect(texto()).toContain('+6');
    expect(texto()).toContain('−1');
    expect(texto()).not.toContain('FOR');
    expect(container.querySelector('table')).toBeNull();
    const chaves = [...container.querySelectorAll('[data-ajuda]')].map((e) => e.getAttribute('data-ajuda'));
    expect(chaves).toEqual(['ficha.nivel', 'ficha.vida', 'ficha.essencia', 'ficha.ameaca', 'ficha.bonus']);
    expect(container.querySelector('[data-ajuda="ficha.vida"]')?.textContent).toBe('Constituição');
  });

  it('jogador vendo NPC: atributos do resumo, sem pedir regras', async () => {
    const { texto, carregar } = await montar({
      ficha: { ...ficha, isNpc: true }, store: { jogoId: null, niveis: [] },
    });
    expect(texto()).toContain('FOR');
    expect(carregar).not.toHaveBeenCalled();
    expect(texto()).not.toContain('níveis configurados');
  });

  it('avisa quando há pontos distribuídos a mais', async () => {
    const { texto } = await montar({
      resumo: resumo({ pontosAtributoDisponiveis: -2, pontosAptidaoDisponiveis: -1 }),
    });
    expect(texto()).toContain('Você distribuiu 2 pontos de atributo a mais');
    expect(texto()).toContain('Você distribuiu 1 ponto de aptidão a mais');
  });

  it('não repete o aviso de pontos a mais quando a tela já o dá em cima', async () => {
    const { texto, fixture } = await montar({ resumo: resumo({ pontosAtributoDisponiveis: -2 }) });
    setSignalInput(fixture.componentInstance, 'avisarExcesso', false);
    // o sinal foi posto por fora: sem isto o OnPush não redesenha
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(texto()).not.toContain('a mais');
  });

  it('falha ao carregar oferece "Tentar novamente", que pede as regras de novo', async () => {
    const { carregar, fixture } = await montar({ store: { niveis: [], error: 'x' } });
    carregar.mockClear();
    screen.getByRole('button', { name: /tentar novamente/i }).click();
    fixture.detectChanges();
    expect(carregar).toHaveBeenCalledWith(10);
  });

  it('enquanto carrega mostra o esqueleto, sem texto de erro nem de jogo sem níveis', async () => {
    const { container, texto } = await montar({ store: { niveis: [], loading: true } });
    expect(container.querySelector('p-skeleton')).not.toBeNull();
    expect(texto()).not.toContain('ainda não tem níveis');
    expect(screen.queryByRole('button', { name: /tentar novamente/i })).toBeNull();
  });

  it('com XP já suficiente não diz que faltam 0', async () => {
    const { texto } = await montar({ resumo: resumo({ xp: 3200 }) });
    expect(texto()).toContain('Você já tem XP para o nível 2. Ele sobe na próxima XP recebida.');
    expect(texto()).not.toContain('Faltam');
  });

  it('o botão de XP do Mestre continua emitindo', async () => {
    const { fixture } = await montar({ isMestre: true });
    const emitido = vi.fn();
    fixture.componentInstance.abrirDialogXp.subscribe(emitido);
    screen.getByRole('button', { name: /conceder xp/i }).click();
    expect(emitido).toHaveBeenCalled();
  });

  it('essência e ameaça desligadas: nem quadro, nem "0", nem "null"', async () => {
    const t = await montar({ resumo: resumo({ essenciaTotal: null, essenciaAtual: null, ameacaTotal: null }) });
    expect(t.texto()).not.toMatch(/Essência|Ameaça|null/);
    expect(t.container.querySelectorAll('.grade--numeros .quadro')).toHaveLength(1);
  });

  it('bônus total negativo fica em vermelho', async () => {
    await montar();
    expect(screen.getByText('−1').style.color).toBe('var(--app-perda)');
    expect(screen.getByText('+6').style.color).toBe('');
  });

  it('diz a etapa de quem renasceu; quem nunca renasceu não vê nada', async () => {
    const renascimento = { renascimentos: 5, ascensoes: 1, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: { id: 1, nome: 'd4', faces: 4 } };
    const com = await montar({ resumo: resumo({ renascimento }) });
    expect(com.texto()).toContain('5 renascimentos e 1 ascensão · rola 1 d4 junto do d20');
    TestBed.resetTestingModule();
    const sem = await montar({ resumo: resumo() });
    expect(sem.texto()).not.toContain('renascimento');
  });
});

describe('de onde vêm os bônus e a vida (FE-111)', () => {
  const origens = {
    atributos: [],
    bonus: [{ id: 1, configId: 1, nome: 'B.B.A', total: 6, origens: [
      { origem: 'FORMULA' as const, nome: 'Fórmula', valor: 5, insolitus: false, formula: '(FOR + AGI) / 2', atributos: { FOR: 6, AGI: 4 } },
      { origem: 'ITEM' as const, nome: 'Anel', valor: 1, insolitus: false, formula: null, atributos: null },
    ] }],
  };

  it('o bônus com conta é um botão que abre a fórmula com os valores, o item e o total', async () => {
    const r = await montar({ resumo: resumo({ origens }) });

    fireEvent.click(screen.getByRole('button', { name: /^B\.B\.A: \+6\. Ver de onde vem/ }));
    r.fixture.detectChanges();

    expect(document.body.textContent).toContain('(FOR + AGI) / 2 = (6 + 4) / 2');
    expect(document.body.textContent).toContain('Equipamento: Anel');
    expect(screen.queryByRole('button', { name: /^Defesa/ })).toBeNull();
  });

  it('bônus zerado abre a fórmula do jogo com os valores (FE-145)', async () => {
    const zerado = { atributos: [], bonus: [{ id: 3, configId: 3, nome: 'Defesa', total: 0, origens: [] }] };
    const r = await montar({ resumo: resumo({ origens: zerado, bonusTotais: { Defesa: 0 }, atributosTotais: { VIG: 1, SAB: 0 } }) });

    fireEvent.click(screen.getByRole('button', { name: /^Defesa/ }));
    r.fixture.detectChanges();

    expect(document.body.textContent).toContain('(VIG + SAB) / 5 = (1 + 0) / 5');
  });

  it('índole tem rótulo na linha de identificação', async () => {
    await montar();

    expect(document.body.textContent).toContain('Índole Bom · Presença Boa');
  });
});

describe('número da sorte na aba', () => {
  const linha = (r: { container: Element }) => r.container.querySelector('app-ficha-numero-sorte');

  it('só para quem edita a ficha e com o servidor mandando o campo', async () => {
    expect(linha(await montar({ resumo: resumo({ numeroSorte: null }), podeEditar: true }))).not.toBeNull();
  });

  it('jogador de outra ficha não vê', async () => {
    expect(linha(await montar({ resumo: resumo({ numeroSorte: 8 }) }))).toBeNull();
  });

  it('servidor antigo não mostra', async () => {
    expect(linha(await montar({ podeEditar: true }))).toBeNull();
  });
});

describe('FichaResumoTabComponent: partes (FE-120)', () => {
  const tudo = () => ({
    isMestre: true,
    podeEditar: true,
    resumo: resumo({ numeroSorte: 7, pontosAtributoDisponiveis: -1 }),
  });
  const blocos = (el: Element) => ({
    historico: !!el.querySelector('app-ficha-historico-xp'),
    ajustes: !!el.querySelector('app-ficha-ajustes'),
    titulos: !!el.querySelector('app-ficha-titulos'),
    sorte: !!el.querySelector('app-ficha-numero-sorte'),
  });

  it('numeros: aviso, Vida, Essência, Ameaça e Bônus', async () => {
    const { texto, container } = await montar({ ...tudo(), parte: 'numeros' });
    expect(texto()).toContain('a mais');
    expect(texto()).toContain('Vida');
    expect(texto()).toContain('Bônus');
    expect(texto()).not.toContain('Nível 1');
    expect(texto()).not.toContain('Humano');
    expect(texto()).not.toContain('Conceder XP');
    expect(blocos(container)).toEqual({ historico: false, ajustes: false, titulos: false, sorte: false });
  });

  it('personagem: identificação, nível, XP, títulos, sorte e ajustes', async () => {
    const { texto, container } = await montar({ ...tudo(), parte: 'personagem' });
    expect(texto()).toContain('Humano · Guerreiro');
    expect(texto()).toContain('Nível 1');
    expect(texto()).toContain('Conceder XP');
    expect(texto()).not.toContain('a mais');
    expect(texto()).not.toContain('Ameaça');
    expect(texto()).not.toContain('Bônus');
    expect(blocos(container)).toEqual({ historico: true, ajustes: true, titulos: true, sorte: true });
  });

  describe('com o dado dos testes', () => {
    const botao = (nome: string) => screen.getByRole('button', { name: nome });

    it('o bônus vira botão e a gaveta traz a tabela do dado, mesmo sem origem no servidor', async () => {
      const { fixture } = await montar({ dado: 20 });
      fireEvent.click(botao('B.B.A: +6. Ver com o dado'));
      fixture.detectChanges();
      expect(document.body.textContent).toContain('Ache o número do d20');
      expect(document.body.textContent).toContain('Sem detalhes desta conta');
    });

    it('vida e essência não ganham dado', async () => {
      const { container } = await montar({ dado: 20 });
      expect(container.querySelectorAll('app-numero-de-teste')).toHaveLength(2);
    });

    it('jogador vendo NPC não ganha botão', async () => {
      const { container } = await montar({ dado: 20, ficha: { ...ficha, isNpc: true } });
      expect(container.querySelector('app-numero-de-teste')).toBeNull();
      expect(screen.queryByRole('button', { name: /Ver com o dado/ })).toBeNull();
    });

    it('sem dado continua como antes: sem origem, o número não se toca', async () => {
      await montar();
      expect(screen.queryByRole('button', { name: /B\.B\.A/ })).toBeNull();
    });
  });
});

describe('FichaResumoTabComponent: quando dá para renascer', () => {
  const etapa = (over: object) => ({
    renascimentos: 0, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5,
    dadoProspeccao: null, dadoAscensao: null, proximo: 'RENASCIMENTO' as const, pode: false, ...over,
  });
  const texto = async (nivelAtual: number, over: object, isMestre = false) => {
    const t = await montar({ resumo: resumo({ nivel: nivelAtual, renascimento: etapa(over) }), isMestre });
    const lido = t.texto();
    TestBed.resetTestingModule();
    return lido;
  };

  it('a 5 níveis ou menos diz a partir de qual nível', async () => {
    expect(await texto(26, { abreNoNivel: 31 })).toContain('Renasce a partir do nível 31.');
    expect(await texto(30, { abreNoNivel: 31 })).toContain('Renasce a partir do nível 31.');
    expect(await texto(25, { abreNoNivel: 31 })).not.toContain('Renasce a partir');
    expect(await texto(30, { abreNoNivel: null })).not.toContain('Renasce a partir');
    expect(await texto(30, { abreNoNivel: 31, proximo: null })).not.toContain('Renasce a partir');
  });

  it('nível aberto: o jogador sabe que quem faz é o Mestre; o Mestre usa o menu', async () => {
    expect(await texto(31, { pode: true })).toContain('Já pode renascer. Quem faz isso é o Mestre.');
    expect(await texto(31, { pode: true }, true)).not.toContain('Já pode renascer');
  });
});

describe('FichaResumoTabComponent: XP com os renascimentos', () => {
  it('usa o XP do servidor na barra e no texto', async () => {
    const t = await montar({ resumo: resumo({ nivel: 2, xp: 6750, xpNivelAtual: 4500, xpProximoNivel: 9000 }) });
    expect(t.texto()).toContain('Faltam 2.250 XP para o nível 3');
    expect(barra(t.container)).toBe('50');
  });
});

describe('FichaResumoTabComponent: regra ligada depois', () => {
  it('XP menor que o do nível atual deixa a barra em 0, nunca negativa', async () => {
    const t = await montar({ resumo: resumo({ nivel: 2, xp: 3000, xpNivelAtual: 4500, xpProximoNivel: 9000 }) });
    expect(barra(t.container)).toBe('0');
    expect(t.texto()).toContain('Faltam 6.000 XP para o nível 3');
  });
});

describe('FichaResumoTabComponent: barra de XP', () => {
  it('XP acima do que o próximo nível pede: barra em 100%', async () => {
    const t = await montar({ resumo: resumo({ nivel: 2, xp: 20000, xpNivelAtual: 4500, xpProximoNivel: 9000 }) });
    expect(barra(t.container)).toBe('100');
  });

  it('companheiro que segue o dono não mostra barra, quanto falta nem "nível máximo"', async () => {
    const t = await montar({ ficha: { ...ficha, donoFichaId: 99 } as typeof ficha });
    expect(barra(t.container)).toBeUndefined();
    expect(t.texto()).not.toContain('Faltam');
    expect(t.texto()).not.toContain('Nível máximo');
  });
});

describe('FichaResumoTabComponent: número da sorte na ficha só para leitura (FE-241)', () => {
  const sorte = (r: { fixture: { debugElement: DebugElement } }) =>
    r.fixture.debugElement.query(By.directive(SorteStub))?.componentInstance as SorteStub | undefined;

  it('sem poder editar, o dono continua vendo o número', async () => {
    const r = await montar({ resumo: resumo({ numeroSorte: 8 }), veNumeroSorte: true });

    expect(sorte(r)?.numero).toBe(8);
  });

  it('colega, sem editar e sem ser dono, não vê', async () => {
    const r = await montar({ resumo: resumo({ numeroSorte: 8 }) });

    expect(sorte(r)).toBeUndefined();
  });

  it.each([
    ['jogador, ficha ativa', false, 'ATIVA', true],
    ['jogador, rascunho', false, 'RASCUNHO', false],
    ['Mestre', true, 'ATIVA', false],
  ])('a trava vale para %s', async (_caso, isMestre, status, vale) => {
    const r = await montar({
      resumo: resumo({ numeroSorte: 8 }), podeEditar: true, isMestre, ficha: { ...ficha, status } as Ficha,
    });

    expect(sorte(r)?.podeTravar).toBe(vale);
  });
});
