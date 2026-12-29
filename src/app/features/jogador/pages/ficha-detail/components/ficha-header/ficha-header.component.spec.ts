/**
 * Cabeçalho compacto da ficha. input() é escrito pelo sinal (JIT).
 */

import { TestBed } from '@angular/core/testing';
import { render, screen, fireEvent } from '@testing-library/angular';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { vi } from 'vitest';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

import { FichaHeaderComponent } from './ficha-header.component';
import { Ficha, FichaResumo } from '@core/models/ficha.model';

// ============================================================
// Helper JIT (Armadilha 1): atribuir valor a input.required() signal
// antes do primeiro detectChanges().
// ============================================================

function setSignalInput<T>(component: unknown, inputName: string, value: T): void {
  const signalFn = (component as Record<string, unknown>)[inputName];
  if (signalFn && (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol]) {
    const node = (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol] as {
      applyValueToInputSignal: (node: unknown, v: T) => void;
    };
    node.applyValueToInputSignal(node, value);
  }
}

// ============================================================
// Dados de teste
// ============================================================

const fichaMock: Ficha = {
  id: 1,
  jogoId: 10,
  nome: 'Aldric',
  jogadorId: 42,
  racaId: 2,
  racaNome: 'Humano',
  classeId: 3,
  classeNome: 'Guerreiro',
  generoId: null,
  generoNome: null,
  indoleId: null,
  indoleNome: null,
  presencaId: null,
  presencaNome: null,
  nivel: 3,
  xp: 300,
  renascimentos: 0,
  isNpc: false,
  descricao: null,
  status: 'ATIVA',
  dataCriacao: '2024-01-01T00:00:00',
  dataUltimaAtualizacao: '2024-01-01T00:00:00',
};

function criarResumo(overrides: Partial<FichaResumo> = {}): FichaResumo {
  return {
    id: 1,
    nome: 'Aldric',
    nivel: 3,
    xp: 300,
    racaNome: 'Humano',
    classeNome: 'Guerreiro',
    atributosTotais: {},
    bonusTotais: {},
    vidaTotal: 80,
    vidaAtual: 80,
    essenciaTotal: 20,
    essenciaAtual: 20,
    ameacaTotal: 5,
    pontosVantagemDisponiveis: 0,
    pontosAtributoDisponiveis: 0,
    pontosAptidaoDisponiveis: 0,
    ...overrides,
  };
}

async function renderComponent(entradas: Record<string, unknown> = {}, celular = false, deitado = false) {
  const result = await render(FichaHeaderComponent, {
    detectChangesOnRender: false,
    providers: [{ provide: TelaCelular, useValue: { celular: signal(celular), deitado: signal(deitado) } }],
  });
  const component = result.fixture.componentInstance;
  const todas = { ficha: fichaMock, resumo: criarResumo({ vidaAtual: 40 }), ...entradas };
  for (const [nome, valor] of Object.entries(todas)) setSignalInput(component, nome, valor);
  result.fixture.detectChanges();
  const rotulos = () => (component as unknown as { itens(): { label?: string }[] }).itens().map((i) => i.label ?? '—');
  return { ...result, component, rotulos, texto: () => result.container.textContent!.replace(/\s+/g, ' ') };
}

describe('FichaHeaderComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('no computador mostra nome, origem com nível, vida e essência', async () => {
    const t = await renderComponent();
    expect(screen.getByRole('heading', { name: 'Aldric' })).toBeTruthy();
    expect(t.texto()).toContain('Humano, Guerreiro, nível 3');
    expect(t.texto()).toContain('40 Vida, de 80');
    expect(t.texto()).toContain('20 Essência, de 20');
  });

  it('no celular, a linha de vida separa número e rótulo e leva à Sessão', async () => {
    const t = await renderComponent({}, true);
    const linha = t.container.querySelector<HTMLButtonElement>('.linha-vida')!;
    expect(linha.textContent!.replace(/\s+/g, ' ')).toContain('40 de 80 de Vida');
    const ir = vi.spyOn(t.component.vidaClick, 'emit');
    fireEvent.click(linha);
    expect(ir).toHaveBeenCalledOnce();
  });

  it('na aba Sessão o celular não repete vida e essência', async () => {
    const t = await renderComponent({ mostrarVida: false }, true);
    expect(t.container.querySelector('.linha-vida')).toBeNull();
  });

  it('só o celular deitado encolhe o topo', async () => {
    expect((await renderComponent({}, true, true)).fixture.nativeElement.classList).toContain('deitado');
    TestBed.resetTestingModule();
    expect((await renderComponent({}, true)).fixture.nativeElement.classList).not.toContain('deitado');
  });

  it('ficha ativa não leva etiqueta; morta e NPC levam', async () => {
    expect((await renderComponent()).container.querySelector('p-tag')).toBeNull();
    TestBed.resetTestingModule();
    const t = await renderComponent({ ficha: { ...fichaMock, status: 'MORTA', isNpc: true } });
    expect(t.texto()).toContain('Morta');
    expect(t.texto()).toContain('NPC');
  });

  it('o menu só tem o que é permitido, com as destrutivas no fim', async () => {
    const t = await renderComponent({ podeEditar: true, podeMarcar: true, podeDeletar: true });
    expect(t.rotulos()).toEqual(['Editar', 'Retrato e imagens', 'Imprimir ou salvar em PDF', '—', 'Marcar como morto', 'Marcar como abandonado', 'Excluir ficha']);
  });

  it('no celular, o menu tem "Retrato e imagens", que avisa quem pediu', async () => {
    const t = await renderComponent({ podeEditar: true }, true);
    const pedir = vi.spyOn(t.component.retratoClick, 'emit');
    const itens = (t.component as unknown as { itens(): { label?: string; icon?: string; command?: () => void }[] }).itens();
    const item = itens.find((i) => i.label === 'Retrato e imagens')!;
    expect(item.icon).toBe('pi pi-image');
    item.command!();
    expect(pedir).toHaveBeenCalledOnce();
  });

  it('no computador, o escudo é um botão com nome e avisa quem pediu', async () => {
    const t = await renderComponent({ podeEditar: true });
    const pedir = vi.spyOn(t.component.retratoClick, 'emit');
    const botao = screen.getByRole('button', { name: 'Retrato e imagens' });
    expect(botao.querySelector('app-emblema')).not.toBeNull();
    expect(botao.hasAttribute('emblema')).toBe(true);
    fireEvent.click(botao);
    expect(pedir).toHaveBeenCalledOnce();
  });

  it.each([true, false])('o escudo fica na linha do título, e não embaixo dela (edita: %s)', async (podeEditar) => {
    const t = await renderComponent({ podeEditar });
    expect(t.container.querySelector('.faixa > .flex > [emblema]')).not.toBeNull();
  });

  it('quem não edita não tem o item nem o botão no escudo', async () => {
    const t = await renderComponent({ podeEditar: false });
    expect(t.rotulos()).not.toContain('Retrato e imagens');
    expect(screen.queryByRole('button', { name: 'Retrato e imagens' })).toBeNull();
    expect(t.container.querySelector('app-emblema[emblema]')).not.toBeNull();
  });

  it('"Reabrir criação" vem depois de "Editar" e avisa quem pediu', async () => {
    const t = await renderComponent({ podeEditar: true, podeReabrir: true });
    expect(t.rotulos().slice(0, 2)).toEqual(['Editar', 'Retrato e imagens']);
    expect(t.rotulos()).toContain('Reabrir criação');
    const pedir = vi.spyOn(t.component.reabrirClick, 'emit');
    (t.component as unknown as { itens(): { label?: string; command?: (e: unknown) => void }[] })
      .itens().find((i) => i.label === 'Reabrir criação')!.command!({});
    expect(pedir).toHaveBeenCalledOnce();
  });

  it('imprimir é do dono e do Mestre: leva à folha; quem só vê o NPC não tem o item', async () => {
    const t = await renderComponent({ podeEditar: true });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const itens = (t.component as unknown as { itens(): { label?: string; command?: (e: unknown) => void }[] }).itens();
    itens.find((i) => i.label === 'Imprimir ou salvar em PDF')!.command!({});
    expect(navegar).toHaveBeenCalledWith(['/fichas', 1, 'imprimir']);
    TestBed.resetTestingModule();
    const npc = await renderComponent({ ficha: { ...fichaMock, isNpc: true }, podeEditar: false });
    expect(npc.rotulos()).not.toContain('Imprimir ou salvar em PDF');
  });

  it('ficha só para leitura: sai só o "Editar"', async () => {
    const t = await renderComponent({ podeEditar: true, podeDuplicar: true, mexe: false });
    expect(t.rotulos()).not.toContain('Editar');
    expect(t.rotulos()).toEqual(expect.arrayContaining(['Retrato e imagens', 'Imprimir ou salvar em PDF', 'Duplicar']));
  });

  it('sem nenhuma ação, o botão do menu não aparece', async () => {
    await renderComponent();
    expect(screen.queryByRole('button', { name: 'Ações da ficha' })).toBeNull();
  });

  it('com a essência desligada não sobra número, "null" nem a ação dela', async () => {
    const resumo = criarResumo({ essenciaTotal: null, essenciaAtual: null });
    for (const celular of [false, true]) {
      const t = await renderComponent({ resumo, podeResetar: true }, celular);
      expect(t.texto()).not.toMatch(/Essência|null/);
      expect(t.rotulos()).toEqual(['Restaurar vida']);
      TestBed.resetTestingModule();
    }
  });
});

describe('título junto do nome', () => {
  it('escreve "Nome, título" no h1, com quebra de linha', async () => {
    await renderComponent({ ficha: { ...fichaMock, titulo: 'o Matador de Dragões' } });
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent!.replace(/\s+/g, ' ').trim()).toBe('Aldric, o Matador de Dragões');
    expect(h1.querySelector('.titulo-ficha')).not.toBeNull();
    // FE-73: duas linhas no celular, com o nome inteiro ainda alcançável
    expect(h1.getAttribute('title')).toBe(h1.textContent!.trim());
  });

  it('sem título o h1 é só o nome', async () => {
    await renderComponent();
    expect(screen.getByRole('heading', { level: 1 }).textContent!.trim()).toBe('Aldric');
  });

  it('"Tags do NPC" vai junto com "Visibilidade do NPC"; quem não a vê, não vê as tags', async () => {
    const sem = await renderComponent();
    expect(sem.component['itens']().find((i) => i.label === 'Tags do NPC')?.visible).toBeFalsy();
    TestBed.resetTestingModule();
    const com = await renderComponent({ mostrarBotaoVisibilidade: true });
    expect(com.component['itens']().find((i) => i.label === 'Tags do NPC')?.visible).toBe(true);
  });

  it('"Renascimento e ascensão" é do Mestre, com a parte ligada e a ficha aberta', async () => {
    const renascimento = { renascimentos: 5, ascensoes: 1, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: { id: 1, nome: 'd4', faces: 4 } };
    const tem = async (entradas: Record<string, unknown>) => {
      const t = await renderComponent(entradas);
      const item = (t.component as unknown as { itens(): { label?: string; visible?: boolean }[] }).itens()
        .find((i) => i.label === 'Renascimento e ascensão');
      TestBed.resetTestingModule();
      return !!item?.visible;
    };
    const resumo = criarResumo({ renascimento });

    expect(await tem({ podeConcederXp: true, resumo })).toBe(true);
    expect(await tem({ podeConcederXp: true, resumo, ficha: { ...fichaMock, status: 'RASCUNHO' } })).toBe(true);
    expect(await tem({ podeConcederXp: false, resumo })).toBe(false);
    expect(await tem({ podeConcederXp: true, resumo: criarResumo() })).toBe(false);
    expect(await tem({ podeConcederXp: true, resumo, ficha: { ...fichaMock, status: 'MORTA' } })).toBe(false);
  });

  it('"Renascer" só com o nível aberto; com ato a desfazer, some o anotar', async () => {
    const base = { renascimentos: 1, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: null };
    const rotulos = async (entradas: Record<string, unknown>) => {
      const t = await renderComponent(entradas);
      const itens = (t.component as unknown as { itens(): { label?: string }[] }).itens().map((i) => i.label);
      TestBed.resetTestingModule();
      return itens;
    };
    const aberto = criarResumo({ renascimento: { ...base, pode: true, proximo: 'RENASCIMENTO' } });

    expect(await rotulos({ podeConcederXp: true, resumo: aberto })).toContain('Renascer');
    expect(await rotulos({ podeConcederXp: false, resumo: aberto })).not.toContain('Renascer');
    expect(await rotulos({ podeConcederXp: true, resumo: criarResumo({ renascimento: base }) })).not.toContain('Renascer');
    const feito = await rotulos({ podeConcederXp: true, resumo: aberto, atoDesfazivel: { id: 1, tipo: 'RENASCIMENTO', numero: 1 } });
    expect(feito).toContain('Desfazer renascimento');
    expect(feito).not.toContain('Renascimento e ascensão');
  });
});

describe('índole e presença com rótulo (FE-111)', () => {
  it('"Bom, Bom" vira "Índole Bom, Presença Bom"', async () => {
    await renderComponent({ ficha: { ...fichaMock, indoleNome: 'Bom', presencaNome: 'Bom' } });

    expect(document.body.textContent).toContain('Índole Bom, Presença Bom, nível');
  });

  describe('companheiro (FE-140)', () => {
    const iris: Ficha = {
      ...fichaMock, id: 30, nome: 'Íris', racaNome: null, classeNome: null,
      donoFichaId: 7, donoNome: 'Kael', tipoCompanheiro: 'Águia',
    };
    const comRota = async (entradas: Record<string, unknown>, celular = false) => {
      TestBed.configureTestingModule({ providers: [provideRouter([])] });
      return renderComponent(entradas, celular);
    };

    it.each([
      [false, 'Águia · companheiro de Kael · nível 3'],
      [true, 'Águia · de Kael'],
    ])('no lugar de raça e classe, o tipo e o dono (celular=%s)', async (celular, frase) => {
      const t = await comRota({ ficha: iris, area: '/mestre' }, celular);

      expect(t.container.querySelector('.resumo')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(frase);
      expect(screen.getByRole('link', { name: 'Kael' }).getAttribute('href')).toBe('/mestre/fichas/7');
    });

    it('sem o nome do dono, só o tipo', async () => {
      const t = await comRota({ ficha: { ...iris, donoNome: null } }, true);

      expect(t.container.querySelector('.resumo')!.textContent!.trim()).toBe('Águia');
      expect(screen.queryByRole('link')).toBeNull();
    });

    it('(FE-141) edita e duplica quando a tela deixa; XP ele não tem', async () => {
      const t = await comRota({ ficha: iris, podeEditar: true, podeDuplicar: true, podeConcederXp: true, podeMarcar: true });

      expect(t.rotulos()).toEqual(['Editar', 'Retrato e imagens', 'Imprimir ou salvar em PDF', 'Duplicar', '—', 'Marcar como morto', 'Marcar como abandonado']);
    });

    it('(FE-143) com XP próprio, "Conceder XP" volta ao menu', async () => {
      const t = await comRota({ ficha: iris, podeConcederXp: true, xpProprio: true });

      expect(t.rotulos()).toContain('Conceder XP');
    });

    it('(FE-141) "Novo companheiro" só quando a tela deixa', async () => {
      const t = await comRota({ ficha: { ...fichaMock }, podeEditar: true, podeCriarCompanheiro: true });

      expect(t.rotulos()).toContain('Novo companheiro');
    });
  });
});

describe('FichaHeaderComponent: companheiro (FE-169)', () => {
  it.each([[null, true], [8, false]])('donoFichaId %s: oferece renascimento = %s', async (donoFichaId, oferece) => {
    const { component } = await renderComponent({
      ficha: { ...fichaMock, donoFichaId },
      resumo: criarResumo({ renascimento: { renascimentos: 0, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: null } }),
      podeConcederXp: true,
    });
    const rotulos = component['itens']().map((i) => i.label);
    expect(rotulos.includes('Renascimento e ascensão')).toBe(oferece);
  });
});

describe('FichaHeaderComponent: Glória (FE-199)', () => {
  afterEach(() => TestBed.resetTestingModule());

  const com = (noCiclo: number) => criarResumo({ gloria: { noCiclo, maximo: 10, paraAscender: 0, total: noCiclo } });
  const botao = (t: { container: Element }) => t.container.querySelector<HTMLButtonElement>('.gloria');

  it.each([false, true])('celular = %s: mostra "Glória 0 de 10" também sem nada anotado', async (celular) => {
    const t = await renderComponent({ resumo: com(0) }, celular);
    expect(botao(t)!.textContent!.replace(/\s+/g, ' ')).toContain('Glória 0 de 10');
    expect(botao(t)!.textContent).not.toContain('completa');
  });

  it('ciclo completo se diz em palavra, não só na cor', async () => {
    const t = await renderComponent({ resumo: com(10) }, true);
    expect(botao(t)!.textContent!.replace(/\s+/g, ' ')).toContain('Glória 10 de 10, completa');
  });

  it('jogo sem renascimento (sem Glória no resumo) e companheiro não têm', async () => {
    expect(botao(await renderComponent({ resumo: criarResumo({ gloria: null }) }))).toBeNull();
    TestBed.resetTestingModule();
    expect(botao(await renderComponent({ ficha: { ...fichaMock, donoFichaId: 8 }, resumo: com(3) }))).toBeNull();
  });

  it('no celular vem depois da vida, e continua na aba Sessão', async () => {
    const t = await renderComponent({ resumo: com(7) }, true);
    const linha = t.container.querySelector('.linha-vida')!;
    expect(linha.compareDocumentPosition(botao(t)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    TestBed.resetTestingModule();
    expect(botao(await renderComponent({ resumo: com(7), mostrarVida: false }, true))).not.toBeNull();
  });

  it('tocar pede os feitos', async () => {
    const t = await renderComponent({ resumo: com(7) });
    const pedir = vi.spyOn(t.component.gloriaClick, 'emit');
    fireEvent.click(botao(t)!);
    expect(pedir).toHaveBeenCalledOnce();
  });
});

describe('FichaHeaderComponent: cena (FE-193)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([[null, []], [false, ['Pôr em cena']], [true, ['Tirar de cena']]])(
    'emCena %s: o menu do NPC mostra %j', async (emCena, esperado) => {
      const t = await renderComponent({ mostrarBotaoVisibilidade: true, emCena });
      expect(t.rotulos().filter((r) => r.includes('cena'))).toEqual(esperado);
    });

  it('sem o painel do NPC o item não aparece', async () => {
    const t = await renderComponent({ emCena: true });
    expect(t.rotulos().some((r) => r.includes('cena'))).toBe(false);
  });
});
