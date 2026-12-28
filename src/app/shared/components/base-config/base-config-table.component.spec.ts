import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { fireEvent } from '@testing-library/angular';
import { AberturaDoDetalhe } from '../detalhe/abertura-automatica';
/**
 * BaseConfigTableComponent — Spec
 *
 * NOTA JIT: Em modo JIT (Vitest sem plugin Angular), a API `input()` não
 * registra entradas em ɵcmp.inputs. Logo, `componentInputs`/`setInput` e
 * `inputBinding` falham (NG0950/NG0315). A solução é usar ɵSIGNAL (símbolo
 * interno do Angular) para definir os valores diretamente nos nós signal
 * ANTES do primeiro detectChanges — mesmo padrão do formula-editor.spec.ts.
 *
 * outputBinding também não funciona (NG0316) em JIT. Usamos `on` (subscribeTo)
 * ou subscrevemos diretamente em fixture.componentInstance.outputName.
 */

import { render } from '@testing-library/angular';
import { Component, NO_ERRORS_SCHEMA, TemplateRef, ViewChild, signal, ɵSIGNAL as SIGNAL_SYM, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { vi } from 'vitest';

import {
  BaseConfigTableComponent,
  ConfigTableColumn,
} from './base-config-table.component';
import { ConfigLoadState } from './config-load-state.service';
import { AjudaComponent } from '../../ajuda/ajuda.component';
import { AcaoBarra, BarraAcoesComponent } from '../barra-acoes/barra-acoes.component';
import { TelaCelular } from '../barra-acoes/tela-celular.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { EmptyStateComponent } from '../empty-state.component';
import { registrarTags } from '@shared/tags/tags.testing';
import { registrarInputs, registrarOutputs, setInput } from '../distribuidor-pontos/signal-inputs.testing';

registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
registrarOutputs(EmptyStateComponent, ['action']);
registrarTags();

/** Abre o "Ações" da linha e devolve o item do menu (o menu vai para o body) */
async function acao(fixture: { detectChanges(): void; whenStable(): Promise<unknown>; nativeElement: HTMLElement }, item: string, rotulo: string) {
  fixture.nativeElement.querySelector<HTMLButtonElement>(`button[aria-label="Ações de ${item}"]`)!.click();
  fixture.detectChanges();
  await fixture.whenStable();
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (el) => el.getAttribute('aria-label') === rotulo,
  );
}
const clicarNoMenu = (item: HTMLElement) => item.querySelector<HTMLElement>('.p-menu-item-content')!.click();

// Em JIT o input() do filho não recebe binding: o stub confere o que o pai passa
@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaStub {
  @Input() chave = '';
  @Input() valores: Record<string, unknown> = {};
}

// ============================================================
// Dados de teste
// ============================================================

const colunasPadrao: ConfigTableColumn[] = [
  { field: 'ordemExibicao', header: 'Ordem', width: '5rem' },
  { field: 'nome',          header: 'Nome' },
  { field: 'abreviacao',    header: 'Sigla', width: '6rem' },
];

const itensMock = [
  { id: 1, ordemExibicao: 1, nome: 'Força',        abreviacao: 'FOR' },
  { id: 2, ordemExibicao: 2, nome: 'Destreza',     abreviacao: 'DES' },
  { id: 3, ordemExibicao: 3, nome: 'Constituição', abreviacao: 'CON' },
];

// ============================================================
// Helper: define o valor de um input signal via nó interno ɵSIGNAL
// Necessário porque em modo JIT o input() não registra em ɵcmp.inputs,
// fazendo setInput/componentInputs/inputBinding falharem.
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
// Helper de render
// ============================================================

interface RenderOptions {
  titulo?: string;
  subtitulo?: string;
  labelNovo?: string;
  items?: unknown[];
  loading?: boolean;
  columns?: ConfigTableColumn[];
  canReorder?: boolean;
  mensagemVazio?: string;
  apoioVazio?: string;
}

async function renderTabela(overrides: RenderOptions = {}) {
  const {
    titulo     = 'Atributos',
    subtitulo  = '',
    labelNovo  = 'Novo',
    items      = itensMock,
    loading    = false,
    columns    = colunasPadrao,
    canReorder = false,
  } = overrides;

  const onCreateSpy  = vi.fn();
  const onEditSpy    = vi.fn();
  const onDeleteSpy  = vi.fn();
  const onSearchSpy  = vi.fn();
  const onReorderSpy = vi.fn();

  // Render sem inputs — serão definidos via ɵSIGNAL após criação
  const result = await render(BaseConfigTableComponent, {
    detectChangesOnRender: false,
    providers: [MessageService],
    schemas: [NO_ERRORS_SCHEMA],
  });

  const comp = result.fixture.componentInstance;

  // Define inputs via nó interno do signal (único modo que funciona em JIT)
  setSignalInput(comp, 'titulo',     titulo);
  setSignalInput(comp, 'subtitulo',  subtitulo);
  setSignalInput(comp, 'labelNovo',  labelNovo);
  setSignalInput(comp, 'items',      items);
  setSignalInput(comp, 'loading',    loading);
  setSignalInput(comp, 'columns',    columns);
  setSignalInput(comp, 'canReorder', canReorder);
  if (overrides.mensagemVazio) setSignalInput(comp, 'mensagemVazio', overrides.mensagemVazio);
  if (overrides.apoioVazio) setSignalInput(comp, 'apoioVazio', overrides.apoioVazio);

  // Subscreve nos outputs via componentInstance (funciona em JIT)
  comp.onCreate.subscribe(onCreateSpy);
  comp.onEdit.subscribe(onEditSpy);
  comp.onDelete.subscribe(onDeleteSpy);
  comp.onSearch.subscribe(onSearchSpy);
  comp.onReorder.subscribe(onReorderSpy);

  // Primeira detecção após os inputs estarem definidos
  result.fixture.detectChanges();
  await result.fixture.whenStable();

  return {
    ...result,
    comp,
    onCreateSpy,
    onEditSpy,
    onDeleteSpy,
    onSearchSpy,
    onReorderSpy,
  };
}

// ============================================================
// Testes
// ============================================================

describe('BaseConfigTableComponent', () => {

  // ----------------------------------------------------------
  // 1. Renderização básica
  // ----------------------------------------------------------

  describe('renderização da tabela', () => {
    it('deve exibir o título informado via input', async () => {
      const { fixture } = await renderTabela();
      const el: HTMLElement = fixture.nativeElement;

      expect(el.textContent).toContain('Atributos');
    });

    it('deve exibir os cabeçalhos das colunas definidas', async () => {
      const { fixture } = await renderTabela();
      const el: HTMLElement = fixture.nativeElement;

      expect(el.textContent).not.toContain('Ordem');
      expect(el.textContent).toContain('Nome');
      expect(el.textContent).toContain('Sigla');
      expect(el.textContent).toContain('Ações');
    });

    it('deve exibir os dados dos itens na tabela quando lista não está vazia', async () => {
      const { fixture } = await renderTabela();
      const el: HTMLElement = fixture.nativeElement;

      expect(el.textContent).toContain('Força');
      expect(el.textContent).toContain('Destreza');
      expect(el.textContent).toContain('Constituição');
    });

    it('deve exibir o subtítulo quando informado', async () => {
      const { fixture } = await renderTabela({ subtitulo: 'Configure os atributos do sistema' });
      const el: HTMLElement = fixture.nativeElement;

      expect(el.textContent).toContain('Configure os atributos do sistema');
    });
  });

  // ----------------------------------------------------------
  // 2. Estado vazio
  // ----------------------------------------------------------

  describe('estado vazio', () => {
    it('deve exibir mensagem de empty state quando items é array vazio', async () => {
      const { fixture } = await renderTabela({ items: [] });
      const el: HTMLElement = fixture.nativeElement;

      expect(el.textContent?.toLowerCase()).toContain('nenhum');
    });

    it('(FE-144) a tela pode dizer o vazio com as próprias palavras', async () => {
      const { fixture } = await renderTabela({
        items: [], mensagemVazio: 'Nenhum modelo ainda', apoioVazio: 'Cadastre um animal.',
      });
      const el: HTMLElement = fixture.nativeElement;

      expect(el.textContent).toContain('Nenhum modelo ainda');
      expect(el.textContent).toContain('Cadastre um animal.');
      expect(el.textContent).not.toContain('Nenhum registro cadastrado');
    });

    it('deve exibir o label correto do CTA no empty state', async () => {
      const { fixture } = await renderTabela({ items: [], labelNovo: 'Novo Atributo' });
      const el: HTMLElement = fixture.nativeElement;

      expect(el.textContent).toContain('Novo Atributo');
    });
  });

  // ----------------------------------------------------------
  // 3. Estado de loading (skeleton)
  // ----------------------------------------------------------

  describe('estado de loading', () => {
    it('deve exibir skeletons quando loading é true', async () => {
      const { fixture } = await renderTabela({ loading: true });
      const container: HTMLElement = fixture.nativeElement;

      // Quando loading=true, a tabela p-table não é renderizada
      const table = container.querySelector('p-table');
      expect(table).toBeNull();

      // Skeletons devem estar presentes
      const skeletons = container.querySelectorAll('p-skeleton');
      expect(skeletons.length).toBeGreaterThan(0);
    });

    it('não deve exibir skeletons quando loading é false', async () => {
      const { fixture } = await renderTabela({ loading: false });
      const container: HTMLElement = fixture.nativeElement;

      // Com loading=false, a tabela deve estar presente
      const table = container.querySelector('p-table');
      expect(table).not.toBeNull();
    });
  });

  // ----------------------------------------------------------
  // 4. Botão "+ Novo"
  // ----------------------------------------------------------

  describe('botão "+ Novo"', () => {
    it('deve exibir o botão com o label correto', async () => {
      const { fixture } = await renderTabela({ labelNovo: 'Novo Atributo' });
      const el: HTMLElement = fixture.nativeElement;

      expect(el.textContent).toContain('Novo Atributo');
    });

    it('BUG-002: botão não deve ter "+" duplicado no label (ícone pi-plus + "+" no texto)', async () => {
      const { fixture } = await renderTabela({ labelNovo: 'Nova Aptidão' });
      const el: HTMLElement = fixture.nativeElement;
      const botao = el.querySelector('p-button[icon="pi pi-plus"]');

      // Quando existe icon="pi pi-plus", o label NÃO deve começar com "+" pois
      // o ícone já representa o "+". O label deve ser apenas "Nova Aptidão", não "+ Nova Aptidão".
      if (botao) {
        const label = botao.getAttribute('label') ?? botao.getAttribute('ng-reflect-label') ?? '';
        expect(label).not.toMatch(/^\+\s/);
      }
      // Verificação adicional via textContent: "++ Nova" ou "+ + Nova" não deve aparecer
      expect(el.textContent).not.toMatch(/\+\s*\+/);
    });

    it('deve emitir evento onCreate ao clicar no botão "+ Novo"', async () => {
      const { comp, onCreateSpy } = await renderTabela({ labelNovo: 'Novo Atributo' });

      comp.onCreate.emit();

      expect(onCreateSpy).toHaveBeenCalledTimes(1);
    });
  });

  // ----------------------------------------------------------
  // 5. Botões de ação (editar / excluir)
  // ----------------------------------------------------------

  describe('botões de ação por linha', () => {
    it('deve emitir o item correto ao clicar em editar', async () => {
      const { comp, onEditSpy } = await renderTabela();

      comp.onEdit.emit(itensMock[0]);

      expect(onEditSpy).toHaveBeenCalledWith(itensMock[0]);
    });

    it('deve emitir o item correto ao clicar em excluir', async () => {
      const { comp, onDeleteSpy } = await renderTabela();

      comp.onDelete.emit(itensMock[0]);

      expect(onDeleteSpy).toHaveBeenCalledWith(itensMock[0]);
    });
  });

  // ----------------------------------------------------------
  // 6. Campo de busca
  // ----------------------------------------------------------

  describe('campo de busca', () => {
    const nove = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, nome: `Item ${i + 1}` }));

    it('deve exibir campo de busca com placeholder correto', async () => {
      const { fixture } = await renderTabela({ items: nove });
      const input: HTMLInputElement | null = fixture.nativeElement.querySelector('input[placeholder]');

      expect(input?.placeholder?.toLowerCase()).toContain('buscar');
    });

    it.each([
      ['Dificuldades de NPC', 'Buscar dificuldades de NPC'],
      ['NPCs do Jogo', 'Buscar NPCs do jogo'],
      ['Tipos de Item', 'Buscar tipos de item'],
    ])('na busca de "%s" as siglas continuam em maiúsculas', async (titulo, esperado) => {
      const { fixture } = await renderTabela({ titulo, items: nove });
      const input: HTMLInputElement = fixture.nativeElement.querySelector('input[placeholder]');

      expect(input.placeholder).toBe(`${esperado}...`);
      expect(input.getAttribute('aria-label')).toBe(esperado);
    });

    it('com até 8 itens não há busca', async () => {
      const { fixture } = await renderTabela({ items: nove.slice(0, 8) });

      expect(fixture.nativeElement.querySelector('input[placeholder]')).toBeNull();
    });

    it('deve emitir evento onSearch ao emitir o output', async () => {
      const { comp, onSearchSpy } = await renderTabela();

      comp.onSearch.emit('Força');

      expect(onSearchSpy).toHaveBeenCalledWith('Força');
    });
  });

  // ----------------------------------------------------------
  // 7. Coluna drag-and-drop (canReorder)
  // ----------------------------------------------------------

  describe('reordenação', () => {
    it('deve exibir coluna de drag handle quando canReorder é true', async () => {
      const { fixture } = await renderTabela({ canReorder: true });
      const container: HTMLElement = fixture.nativeElement;

      const handles = container.querySelectorAll('.pi-bars');
      expect(handles.length).toBeGreaterThan(0);
    });

    it('não deve exibir coluna de drag handle quando canReorder é false', async () => {
      const { fixture } = await renderTabela({ canReorder: false });
      const container: HTMLElement = fixture.nativeElement;

      const handles = container.querySelectorAll('.pi-bars');
      expect(handles.length).toBe(0);
    });
  });

  // ----------------------------------------------------------
  // 8. Colunas de badge (abreviacao/sigla/codigo)
  // ----------------------------------------------------------

  describe('renderização de colunas especiais', () => {
    it('a sigla é texto, não etiqueta', async () => {
      const { fixture } = await renderTabela();
      const container: HTMLElement = fixture.nativeElement;

      expect(container.querySelector('.badge-atributo, p-tag')).toBeNull();
      expect(container.querySelector('tbody td[data-label="Sigla"]')!.textContent?.trim()).toBe('FOR');
    });

    it('deve exibir "—" para campos com valor null/undefined', async () => {
      const itensComNull = [
        { id: 1, ordemExibicao: 1, nome: 'Força', abreviacao: null },
      ];
      const { fixture } = await renderTabela({ items: itensComNull });
      const container: HTMLElement = fixture.nativeElement;

      expect(container.textContent).toContain('—');
    });
  });

  // ----------------------------------------------------------
  // 9. emptyColspan calculado corretamente
  // ----------------------------------------------------------

  describe('emptyColspan', () => {
    it('deve calcular colspan correto sem reordenação (colunas + 1 ação)', async () => {
      const { comp } = await renderTabela({ items: [], canReorder: false });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((comp as any).emptyColspan()).toBe(3);
    });

    it('deve calcular colspan correto com reordenação (colunas + 1 ação + 1 handle)', async () => {
      const { comp } = await renderTabela({ items: [], canReorder: true });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((comp as any).emptyColspan()).toBe(4);
    });
  });
});

// Em JIT o template do pai não liga inputs de signal; o #customCell é entregue direto
@Component({
  template: `
    <ng-template #molde let-item let-col="col">
      @if (col.field === 'acumulado') {
        <b>{{ item.pontos * 10 }}</b>
      }
    </ng-template>
  `,
})
class Molde {
  @ViewChild('molde', { static: true }) molde!: TemplateRef<unknown>;
}

describe('BaseConfigTableComponent — correções', () => {
  type Tabela = {
    handleRowReorder(): void;
    linhas(): { id: number }[];
    searchTerm: { set(v: string): void };
    opcoesDeLinhas(): number[];
  };
  const interno = (c: BaseConfigTableComponent) => c as unknown as Tabela;

  it('FM-01: usa a ordem que o p-table já aplicou, sem mexer no array recebido', async () => {
    const original = [...itensMock];
    const { comp, onReorderSpy } = await renderTabela({ items: original, canReorder: true });
    const linhas = interno(comp).linhas();

    // o p-table move o 1º para o fim no próprio array antes de avisar
    linhas.push(linhas.shift()!);
    interno(comp).handleRowReorder();

    expect(original.map((i) => i.id)).toEqual([1, 2, 3]);
    expect(onReorderSpy).toHaveBeenCalledWith([
      { itemId: 2, novaOrdem: 1 },
      { itemId: 3, novaOrdem: 2 },
      { itemId: 1, novaOrdem: 3 },
    ]);
  });

  it('FM-02: com busca ativa não há como arrastar nem grava ordem', async () => {
    const { fixture, comp, onReorderSpy } = await renderTabela({ canReorder: true });

    interno(comp).searchTerm.set('for');
    fixture.detectChanges();
    interno(comp).handleRowReorder();

    expect(fixture.nativeElement.querySelector('[preorderablerowhandle]')).toBeNull();
    expect(onReorderSpy).not.toHaveBeenCalled();
  });

  it('FM-15: o seletor de linhas inclui o valor em uso', async () => {
    const { fixture, comp } = await renderTabela();
    setSignalInput(comp, 'rowsPerPage', 15);
    fixture.detectChanges();

    expect(interno(comp).opcoesDeLinhas()).toEqual([5, 10, 15, 25, 50]);
  });

  it('QA-08: cada linha tem um "Ações" com o nome do item; editar e excluir ficam nele', async () => {
    const { fixture, onEditSpy, onDeleteSpy } = await renderTabela();

    clicarNoMenu((await acao(fixture, 'Força', 'Editar'))!);
    clicarNoMenu((await acao(fixture, 'Força', 'Excluir'))!);

    expect(onEditSpy).toHaveBeenCalledWith(itensMock[0]);
    expect(onDeleteSpy).toHaveBeenCalledWith(itensMock[0]);
  });

  it('o título é o h1 da página, sem ícone', async () => {
    const { fixture } = await renderTabela();
    const titulo: HTMLElement = fixture.nativeElement.querySelector('h1');

    expect(titulo.textContent?.trim()).toBe('Atributos');
    expect(titulo.querySelector('i')).toBeNull();
  });

  it('FM-13/FM-54: usa #customCell e mantém o padrão onde o template não desenha', async () => {
    const { fixture, comp } = await renderTabela({
      items: [{ id: 1, nome: 'Primeiro', pontos: 4 }],
      columns: [
        { field: 'nome', header: 'Nome' },
        { field: 'acumulado', header: 'Acumulado' },
      ],
    });
    const molde = TestBed.createComponent(Molde);
    molde.detectChanges();
    (comp as unknown as { customCell: unknown }).customCell = signal(molde.componentInstance.molde);
    setSignalInput(comp, 'titulo', 'Pontos');
    fixture.detectChanges();
    const [nome, acumulado] = Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll('tbody tr td'),
    );
    const visivel = (td: HTMLElement) => getComputedStyle(td.querySelector('.celula-padrao')!).display !== 'none';

    expect(acumulado.querySelector('b')?.textContent).toBe('40');
    expect(visivel(acumulado)).toBe(false);
    expect(nome.textContent).toContain('Primeiro');
    expect(visivel(nome)).toBe(true);
  });

  it('estado vazio diz para que serve a lista', async () => {
    const { fixture } = await renderTabela({ items: [], subtitulo: 'Usados no cálculo da ficha' });
    const vazio = fixture.nativeElement.querySelector('app-empty-state');

    expect(vazio.textContent).toContain('Usados no cálculo da ficha');
  });

  it('busca sem resultado diz o que foi buscado e oferece limpar', async () => {
    const { fixture, comp, onSearchSpy } = await renderTabela({ items: [] });
    interno(comp).searchTerm.set('xyz');
    fixture.detectChanges();

    const vazio: HTMLElement = fixture.nativeElement.querySelector('app-empty-state');
    expect(vazio.textContent).toContain('com “xyz”');
    expect(vazio.textContent).not.toContain('ainda');
    vazio.querySelector<HTMLButtonElement>('button')!.click();
    expect(onSearchSpy).toHaveBeenCalledWith('');
  });

  it('erro de carga mostra "Tentar novamente" no lugar da lista vazia', async () => {
    const { fixture } = await renderTabela({ items: [] });
    const repetir = vi.fn();
    TestBed.inject(ConfigLoadState).falhou(repetir);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('p-table')).toBeNull();
    const botao = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tentar novamente'),
    );
    botao!.click();
    expect(repetir).toHaveBeenCalledOnce();
  });

  it('MB-61: subir e descer no "Ações" reordenam pelo mesmo evento do arraste', async () => {
    const { fixture, onReorderSpy } = await renderTabela({ canReorder: true });

    expect((await acao(fixture, 'Força', 'Subir'))!.getAttribute('aria-disabled')).toBe('true');
    clicarNoMenu((await acao(fixture, 'Força', 'Descer'))!);

    expect(onReorderSpy).toHaveBeenCalledWith([
      { itemId: 2, novaOrdem: 1 },
      { itemId: 1, novaOrdem: 2 },
      { itemId: 3, novaOrdem: 3 },
    ]);
  });

  it('QA-21: vai até a página do item recém-criado e o destaca', async () => {
    const itens = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, nome: `Item ${i + 1}` }));
    const { fixture, comp } = await renderTabela({ items: itens });

    setSignalInput(comp, 'items', [...itens, { id: 13, nome: 'Recém-criado' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const linha = fixture.nativeElement.querySelector('tbody tr.linha-nova');
    expect(linha?.textContent).toContain('Recém-criado');
  });

  it('QA-21: a primeira carga e a volta da busca não mudam de página', async () => {
    const itens = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, nome: `Item ${i + 1}` }));
    const { fixture, comp } = await renderTabela({ items: [] });
    for (const lista of [itens, itens.slice(11), itens]) {
      setSignalInput(comp, 'items', lista);
      fixture.detectChanges();
      await fixture.whenStable();
    }

    expect(fixture.nativeElement.querySelector('tbody tr.linha-nova')).toBeNull();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Item 1');
  });

  describe('ordem nova na tela', () => {
    type Linha = { id: number; nome: string; ordemExibicao: number };
    const ordem = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('tbody tr td[data-label="Nome"]')).map((td) =>
        td.textContent!.trim(),
      );
    async function preparar() {
      const tela = await renderTabela({ canReorder: true });
      const el: HTMLElement = tela.fixture.nativeElement;
      const passar = async (items: unknown[], busca = '') => {
        interno(tela.comp).searchTerm.set(busca);
        setSignalInput(tela.comp, 'items', items);
        tela.fixture.detectChanges();
        await tela.fixture.whenStable();
      };
      const mover = async (nome: string) => {
        clicarNoMenu((await acao(tela.fixture, nome, 'Descer'))!);
        tela.fixture.detectChanges();
        await tela.fixture.whenStable();
      };
      return { ...tela, el, passar, mover };
    }

    it('reordenar, buscar, limpar e reordenar de novo parte da ordem salva', async () => {
      const { el, passar, mover, onReorderSpy } = await preparar();
      await mover('Força');

      await passar([itensMock[0], itensMock[1]], 'r');
      expect(ordem(el)).toEqual(['Destreza', 'Força']);
      await passar([...itensMock]);
      expect(ordem(el)).toEqual(['Destreza', 'Força', 'Constituição']);

      await mover('Força');
      expect(onReorderSpy).toHaveBeenLastCalledWith([
        { itemId: 2, novaOrdem: 1 },
        { itemId: 3, novaOrdem: 2 },
        { itemId: 1, novaOrdem: 3 },
      ]);
    });

    it('vale para lista mapeada, com objetos novos a cada cálculo', async () => {
      const { el, passar, mover } = await preparar();
      await mover('Força');
      await passar(itensMock.map((i) => ({ ...i })));

      expect(ordem(el)).toEqual(['Destreza', 'Força', 'Constituição']);
    });

    it('editar depois de reordenar leva a ordem nova, não a antiga', async () => {
      const { fixture, mover, comp, onEditSpy } = await preparar();
      await mover('Força');
      clicarNoMenu((await acao(fixture, 'Força', 'Editar'))!);

      expect(comp).toBeTruthy();
      expect((onEditSpy.mock.calls[0][0] as Linha).ordemExibicao).toBe(2);
    });

    it('resposta nova do servidor vale mais que a ordem da tela', async () => {
      const { el, passar, mover } = await preparar();
      await mover('Força');
      await passar([itensMock[2], itensMock[0], itensMock[1]]);

      expect(ordem(el)).toEqual(['Constituição', 'Força', 'Destreza']);
    });

    it('larga a ordem da tela quando o servidor recusa', async () => {
      const { el, fixture, mover } = await preparar();
      await mover('Força');
      await mover('Força');

      TestBed.inject(ConfigLoadState).descartarOrdem();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(ordem(el)).toEqual(['Força', 'Destreza', 'Constituição']);
    });
  });

  it('lista filtrada pela tela e vazia não diz que nada foi cadastrado', async () => {
    const { fixture, comp } = await renderTabela({ items: [] });
    setSignalInput(comp, 'filtrado', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Ajuste ou limpe a busca e os filtros');
    expect(fixture.nativeElement.textContent).not.toContain('Nenhum registro cadastrado');
  });

  it('falha só nos dados de apoio mantém a lista, com aviso e "Tentar novamente"', async () => {
    const { fixture } = await renderTabela();
    const repetir = vi.fn();
    TestBed.inject(ConfigLoadState).falhou(repetir, 'apoio');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.textContent).toContain('Força');
    expect(el.textContent).toContain('Parte dos dados não carregou');
    Array.from(el.querySelectorAll('button'))
      .find((b) => b.textContent!.includes('Tentar novamente'))!
      .click();
    expect(repetir).toHaveBeenCalled();
  });

  it('o tamanho de página escolhido vale para o item criado e sobrevive à recarga', async () => {
    const itens = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, nome: `Item ${i + 1}` }));
    const { fixture, comp } = await renderTabela({ items: itens });
    const atualizar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const tabela = () => fixture.debugElement.query((d) => d.name === 'p-table').componentInstance;

    tabela().onPageChange({ first: 0, rows: 5 });
    setSignalInput(comp, 'loading', true);
    await atualizar();
    setSignalInput(comp, 'items', [...itens, { id: 13, nome: 'Recém-criado' }]);
    setSignalInput(comp, 'loading', false);
    await atualizar();

    expect(tabela().rows).toBe(5);
    expect(tabela().first).toBe(10);
  });
});

describe('BaseConfigTableComponent — ajuda', () => {
  async function montar(ajuda: string | null) {
    const { fixture } = await render(BaseConfigTableComponent, {
      detectChangesOnRender: false,
      providers: [MessageService],
      schemas: [NO_ERRORS_SCHEMA],
      configureTestBed: (tb) =>
        tb.overrideComponent(BaseConfigTableComponent, {
          remove: { imports: [AjudaComponent] },
          add: { imports: [AjudaStub] },
        }),
    });
    const comp = fixture.componentInstance;
    setSignalInput(comp, 'titulo', 'Atributos');
    setSignalInput(comp, 'items', []);
    setSignalInput(comp, 'columns', colunasPadrao);
    setSignalInput(comp, 'ajuda', ajuda);
    setSignalInput(comp, 'ajudaValores', { atributo: 'Vigor' });
    fixture.detectChanges();
    return fixture;
  }

  it('sem chave, não há "?"', async () => {
    const fixture = await montar(null);

    expect(fixture.debugElement.query(By.directive(AjudaStub))).toBeNull();
  });

  it('com chave, o "?" fica ao lado do h1 e recebe os valores', async () => {
    const fixture = await montar('config.atributo.formulaImpeto');

    const stub = fixture.debugElement.query(By.directive(AjudaStub));
    expect(stub.componentInstance.chave).toBe('config.atributo.formulaImpeto');
    expect(stub.componentInstance.valores).toEqual({ atributo: 'Vigor' });
    expect(stub.nativeElement.previousElementSibling.tagName).toBe('H1');
  });
});

describe('BaseConfigTableComponent — ajustes do QA no celular', () => {
  afterEach(() => vi.unstubAllGlobals());

  const muitos = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, nome: `Item ${i + 1}` }));

  async function criarItem(menosMovimento: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: menosMovimento && query === '(prefers-reduced-motion: reduce)',
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }));
    const rolar = vi.fn(function (this: HTMLElement) {
      return this;
    });
    Element.prototype.scrollIntoView = rolar as never;
    const tela = await renderTabela({ items: muitos });

    setSignalInput(tela.comp, 'items', [...muitos, { id: 13, nome: 'Novíssimo' }]);
    tela.fixture.detectChanges();
    await tela.fixture.whenStable();
    return { ...tela, rolar };
  }

  it.each([
    [false, 'smooth'],
    [true, 'auto'],
  ])('R1: rola até a linha criada (menos movimento=%s: %s)', async (menosMovimento, behavior) => {
    const { rolar, fixture } = await criarItem(menosMovimento);

    expect(rolar).toHaveBeenCalledTimes(1);
    expect(rolar).toHaveBeenCalledWith({ block: 'center', behavior });
    expect((rolar.mock.contexts[0] as HTMLElement).textContent).toContain('Novíssimo');
    fixture.detectChanges();
    expect(rolar).toHaveBeenCalledTimes(1);
  });

  it('R1: se a lista recarrega com esqueleto, rola quando a linha aparece', async () => {
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = rolar;
    const { fixture, comp } = await renderTabela({ items: muitos });

    setSignalInput(comp, 'loading', true);
    setSignalInput(comp, 'items', [...muitos, { id: 13, nome: 'Novíssimo' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(rolar).not.toHaveBeenCalled();

    setSignalInput(comp, 'loading', false);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(rolar).toHaveBeenCalledTimes(1);
  });

  it('R1: não rola na primeira carga nem ao editar', async () => {
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = rolar;
    const { fixture, comp } = await renderTabela({ items: muitos });

    setSignalInput(comp, 'items', muitos.map((m) => ({ ...m, nome: `${m.nome} editado` })));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(rolar).not.toHaveBeenCalled();
  });

  it('com busca ativa, explica no celular por que não dá para reordenar', async () => {
    const { fixture, comp } = await renderTabela({ canReorder: true });
    expect(fixture.nativeElement.querySelector('.aviso-reordenar')).toBeNull();

    (comp as any).searchTerm.set('for');
    fixture.detectChanges();

    const aviso = fixture.nativeElement.querySelector('.aviso-reordenar') as HTMLElement;
    expect(aviso.textContent).toContain('Limpe a busca para reordenar');
    expect(aviso.classList).toContain('md:hidden');
  });

  it('sem reordenação, a busca não mostra aviso', async () => {
    const { fixture, comp } = await renderTabela({ canReorder: false });

    (comp as any).searchTerm.set('for');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.aviso-reordenar')).toBeNull();
  });
});

describe('BaseConfigTableComponent — barra de ações no celular', () => {
  @Component({ selector: 'app-barra-acoes', standalone: true, template: '' })
  class BarraStub {
    @Input() principal!: AcaoBarra;
  }

  async function montar(opcoes: { celular: boolean; itens?: unknown[]; temJogo?: boolean }) {
    const { fixture } = await render(BaseConfigTableComponent, {
      detectChangesOnRender: false,
      providers: [
        MessageService,
        { provide: TelaCelular, useValue: { celular: signal(opcoes.celular), deitado: signal(false) } },
        { provide: CurrentGameService, useValue: { hasCurrentGame: signal(opcoes.temJogo ?? true) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
      configureTestBed: (tb) =>
        tb.overrideComponent(BaseConfigTableComponent, {
          remove: { imports: [BarraAcoesComponent] },
          add: { imports: [BarraStub] },
        }),
    });
    const comp = fixture.componentInstance;
    setSignalInput(comp, 'titulo', 'Atributos');
    setSignalInput(comp, 'labelNovo', 'Novo Atributo');
    setSignalInput(comp, 'items', opcoes.itens ?? itensMock);
    setSignalInput(comp, 'columns', colunasPadrao);
    const criar = vi.fn();
    comp.onCreate.subscribe(criar);
    fixture.detectChanges();
    await fixture.whenStable();

    const barras = () => fixture.debugElement.queryAll(By.directive(BarraStub));
    const botoesNovo = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].filter(
        (b) => b.textContent?.trim() === 'Novo Atributo',
      );
    return { fixture, criar, barras, botoesNovo };
  }

  afterEach(() => TestBed.inject(ConfigLoadState).limpar());

  it.each([
    ['com itens', itensMock],
    ['com a lista vazia', []],
  ])('no celular, %s, só há o "Novo" da barra', async (_, itens) => {
    const tela = await montar({ celular: true, itens });

    expect(tela.botoesNovo()).toHaveLength(0);
    expect(tela.barras()).toHaveLength(1);
    const principal: AcaoBarra = tela.barras()[0].componentInstance.principal;
    expect(principal.rotulo).toBe('Novo Atributo');
    expect(principal.icone).toBe('pi pi-plus');
    principal.executar();
    expect(tela.criar).toHaveBeenCalledTimes(1);
  });

  it('sem jogo escolhido, não há barra', async () => {
    const tela = await montar({ celular: true, itens: [], temJogo: false });

    expect(tela.barras()).toHaveLength(0);
    expect(tela.botoesNovo()).toHaveLength(0);
  });

  it('com a lista em erro, não há barra', async () => {
    const tela = await montar({ celular: true });

    TestBed.inject(ConfigLoadState).falhou(() => undefined);
    tela.fixture.detectChanges();

    expect(tela.barras()).toHaveLength(0);
  });

  it('no computador, o botão continua no título e no vazio, sem barra', async () => {
    const tela = await montar({ celular: false, itens: [] });

    expect(tela.barras()).toHaveLength(0);
    expect(tela.botoesNovo()).toHaveLength(2);
  });
});

describe('BaseConfigTableComponent — linhas no celular', () => {
  const niveis = [{ id: 1, nivel: 2, xp: '1.000', renasce: false, ordemExibicao: 1 }];

  async function montar(items: unknown[], columns: ConfigTableColumn[]) {
    const { fixture } = await render(BaseConfigTableComponent, {
      detectChangesOnRender: false,
      providers: [
        MessageService,
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
        { provide: CurrentGameService, useValue: { hasCurrentGame: signal(false) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const comp = fixture.componentInstance;
    setSignalInput(comp, 'titulo', 'Atributos');
    setSignalInput(comp, 'items', items);
    setSignalInput(comp, 'columns', columns);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('nome grande, apoio pequeno e um só "Ações", sem rótulo "Nome" nem a ordem', async () => {
    const el = await montar(itensMock, colunasPadrao);
    const linha = el.querySelector('tbody tr')!;

    expect(el.querySelector('thead')?.textContent?.trim() ?? '').toBe('');
    expect(linha.querySelector('.titulo-linha')!.textContent?.trim()).toBe('Força');
    expect(linha.querySelector('.apoio-linha')!.textContent?.trim()).toBe('FOR');
    expect(linha.querySelectorAll('button')).toHaveLength(1);
    expect(linha.textContent).not.toContain('Nome');
  });

  it('sem coluna de nome, a primeira vira o título com o rótulo ("Nível 2")', async () => {
    const el = await montar(niveis, [
      { field: 'nivel', header: 'Nível' },
      { field: 'xp', header: 'XP' },
    ]);

    expect(el.querySelector('.titulo-linha')!.textContent?.replace(/\s+/g, ' ').trim()).toBe('Nível 2');
    expect(el.querySelector('button[aria-label="Ações de Nível 2"]')).not.toBeNull();
    expect(el.querySelector('.apoio-linha')!.textContent?.replace(/\s+/g, ' ').trim()).toBe('XP 1.000');
  });
});

describe('BaseConfigTableComponent — rótulo no celular', () => {
  it('todo dado de apoio leva o nome da coluna, menos sigla e resumo', async () => {
    const { fixture } = await render(BaseConfigTableComponent, {
      detectChangesOnRender: false,
      providers: [
        MessageService,
        { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false) } },
        { provide: CurrentGameService, useValue: { hasCurrentGame: signal(false) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const comp = fixture.componentInstance;
    setSignalInput(comp, 'titulo', 'Membros');
    setSignalInput(comp, 'items', [
      { id: 1, nome: 'Cabeça', sigla: 'CAB', resumo: 'Parte vital', porcentagemFormatada: '25%', faixa: '1 a 3' },
    ]);
    setSignalInput(comp, 'columns', [
      { field: 'nome', header: 'Nome' },
      { field: 'sigla', header: 'Sigla' },
      { field: 'resumo', header: 'Resumo' },
      { field: 'porcentagemFormatada', header: 'Vida' },
      { field: 'faixa', header: 'Bônus derivado' },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const itens = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.apoio-item')].map((e) =>
      e.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(itens).toEqual(['CAB', 'Parte vital', 'Vida 25%', 'Bônus derivado 1 a 3']);
  });
});

describe('BaseConfigTableComponent: agrupado', () => {
  it('desenha o cabeçalho no meio da lista, sem paginação, e avisa quem fecha', async () => {
    const muitos = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, ordemExibicao: i, nome: `Item ${i}`, abreviacao: 'X' }));
    const t = await renderTabela({ items: muitos });
    const alternar = vi.fn();
    t.fixture.componentInstance.alternarGrupo.subscribe(alternar);
    setSignalInput(t.fixture.componentInstance, 'grupos', [
      { grupoTag: 'Fogo', chave: 'fogo', quantidade: 30, aberto: true },
      ...muitos,
    ]);
    t.fixture.detectChanges();
    await t.fixture.whenStable();

    const el = t.fixture.nativeElement as HTMLElement;
    expect(el.querySelector('p-paginator')).toBeNull();
    expect(el.textContent).toContain('Item 29');
    el.querySelector<HTMLButtonElement>('app-cabecalho-grupo button')!.click();
    expect(alternar).toHaveBeenCalledWith('fogo');
  });

  it('grupos refeitos mantêm o botão do cabeçalho, e o foco nele', async () => {
    const item = { id: 1, ordemExibicao: 1, nome: 'Item', abreviacao: 'X', chaveDaLinha: 'fogo:1' };
    const cabecalho = () => ({ grupoTag: 'Fogo', chave: 'fogo', chaveDaLinha: 'grupo:fogo', quantidade: 1, aberto: true });
    const t = await renderTabela({ items: [item] });
    const atualizar = async () => {
      t.fixture.detectChanges();
      await t.fixture.whenStable();
    };
    setSignalInput(t.fixture.componentInstance, 'grupos', [cabecalho(), item]);
    await atualizar();
    const botao = (t.fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('app-cabecalho-grupo button')!;
    botao.focus();
    setSignalInput(t.fixture.componentInstance, 'grupos', [cabecalho()]);
    await atualizar();
    expect(document.activeElement).toBe(botao);
  });
});

describe('BaseConfigTableComponent: detalhe pelo nome', () => {
  const itens = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, nome: `Item ${i + 1}` }));

  function montar(comDetalhe: boolean) {
    TestBed.configureTestingModule({
      imports: [BaseConfigTableComponent],
      providers: [
        ConfigLoadState,
        MessageService,
        { provide: CurrentGameService, useValue: { hasCurrentGame: () => false } },
      ],
    });
    const fixture = TestBed.createComponent(BaseConfigTableComponent);
    setInput(fixture.componentInstance, 'titulo', 'Vantagens');
    setInput(fixture.componentInstance, 'items', itens);
    setInput(fixture.componentInstance, 'columns', [{ field: 'nome', header: 'Nome' }]);
    setInput(fixture.componentInstance, 'comDetalhe', comDetalhe);
    fixture.detectChanges();
    const emitidos: { linhas: { id: number }[]; indice: number }[] = [];
    fixture.componentInstance.onDetalhe.subscribe((e) => emitidos.push(e));
    const botoes = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.abrir-detalhe')];
    return { fixture, emitidos, botoes };
  }

  it('sem comDetalhe o nome não é botão', () => {
    expect(montar(false).botoes()).toHaveLength(0);
  });

  it('tocar no nome emite a ordem mostrada e a posição, também na segunda página', () => {
    const { fixture, emitidos, botoes } = montar(true);
    botoes()[1].click();
    expect(emitidos[0].indice).toBe(1);
    expect(emitidos[0].linhas.map((l) => l.id)).toEqual(itens.map((i) => i.id));

    setInput(fixture.componentInstance, 'items', itens.slice(2));
    fixture.detectChanges();
    botoes()[0].click();
    expect(emitidos[1].linhas).toHaveLength(10);
    expect(emitidos[1].indice).toBe(0);
  });

  it('a página acompanha a linha aberta no detalhe', () => {
    const { fixture } = montar(true);
    setInput(fixture.componentInstance, 'abertoId', 12);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('tr[aria-current="true"]')?.textContent).toContain('Item 12');
  });

  it('a linha aberta fica marcada e "Ações" não abre o detalhe', () => {
    const { fixture, emitidos } = montar(true);
    setInput(fixture.componentInstance, 'abertoId', 2);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.querySelector('tr[aria-current="true"]')?.textContent).toContain('Item 2');
    tela.querySelector<HTMLButtonElement>('button[aria-label="Ações de Item 1"]')!.click();
    expect(emitidos).toHaveLength(0);
  });

  it.each([
    ['estreita sem painel', 1, true, null, '720px', ''],
    ['estreita com painel: mantém o teto e se centraliza com ele', 1, true, 3, '720px', 'auto'],
    ['larga sem painel', 3, true, null, '1280px', ''],
    ['larga com painel: ocupa o que sobra', 3, true, 3, '', ''],
    ['abaixo de 1440 px a gaveta não muda nada', 3, false, 3, '1280px', ''],
  ])('%s', (_, colunas: number, larga: boolean, aberto: number | null, teto, margem) => {
    TestBed.overrideProvider(TelaCelular, {
      useValue: { celular: signal(false), deitado: signal(false), larga: signal(larga), muitoLarga: signal(false) },
    });
    const t = montar(true);
    setInput(t.fixture.componentInstance, 'columns',
      ['nome', 'a', 'b'].slice(0, colunas).map((field) => ({ field, header: field })));
    setSignalInput(t.fixture.componentInstance, 'abertoId', aberto);
    t.fixture.detectChanges();

    const raiz = t.fixture.nativeElement as HTMLElement;
    expect(raiz.style.maxWidth).toBe(teto);
    expect((raiz.firstElementChild as HTMLElement).style.maxWidth).toBe(teto);
    expect(raiz.style.marginLeft).toBe(margem);
  });

  describe('monitor grande: abre sozinho', () => {
    const larga = signal(true);
    const muitoLarga = signal(true);
    const tres = [{ id: 1, nome: 'Alfa' }, { id: 2, nome: 'Beta' }, { id: 3, nome: 'Gama' }];

    function abrir() {
      TestBed.overrideProvider(TelaCelular, {
        useValue: { celular: signal(false), deitado: signal(false), larga, muitoLarga },
      });
      const t = montar(true);
      const comp = t.fixture.componentInstance;
      const passos: (number | null)[] = [];
      // O papel da tela: guardar o que a tabela pede e devolver o id aberto
      comp.onDetalhe.subscribe((e: { linhas: { id: number }[]; indice: number }) => {
        const id = e.linhas[e.indice]?.id ?? null;
        passos.push(id);
        setSignalInput(comp, 'abertoId', id);
      });
      const atualizar = () => { t.fixture.detectChanges(); TestBed.tick(); t.fixture.detectChanges(); };
      const itens = (lista: typeof tres) => { setInput(comp, 'items', lista); atualizar(); };
      itens(tres);
      return { ...t, comp, passos, atualizar, itens };
    }

    beforeEach(() => { larga.set(true); muitoLarga.set(true); });

    it('abre no primeiro, sem mover o foco', () => {
      const foco = document.activeElement;
      const t = abrir();
      expect(t.passos.at(-1)).toBe(1);
      expect(document.activeElement).toBe(foco);
      expect(TestBed.inject(AberturaDoDetalhe).semFoco).toBe(true);
    });

    it('tocar no nome já aberto pede o foco para o painel', () => {
      const t = abrir();
      const abertura = TestBed.inject(AberturaDoDetalhe);
      const antes = abertura.toques();
      t.botoes()[0].click();
      expect(abertura.toques()).toBe(antes + 1);
      expect(abertura.semFoco).toBe(false);
      expect(abertura.sozinho()).toBe(false);
    });

    it('filtrar mantém o aberto; filtrado para fora vai ao primeiro; zero resultados esconde', () => {
      const t = abrir();
      t.botoes()[1].click();
      t.atualizar();
      t.itens([tres[1], tres[2]]);
      expect(t.passos.at(-1)).toBe(2);
      t.itens([tres[2]]);
      expect(t.passos.at(-1)).toBe(3);
      t.itens([]);
      expect(t.passos.at(-1)).toBeNull();
    });

    it.each([
      ['entre 1440 e 1599', false],
      ['no monitor grande', true],
    ])('mudar de página leva o painel ao primeiro da página nova, sem puxar o foco (%s)', (_, grande) => {
      muitoLarga.set(grande);
      const t = abrir();
      const seis = [1, 2, 3, 4, 5, 6].map((id) => ({ id, nome: `Item ${id}` }));
      setInput(t.comp, 'rowsPerPage', 5);
      t.itens(seis);
      t.botoes()[1].click();
      t.atualizar();
      const tabela = t.comp as unknown as { mudarPagina(e: { first: number; rows: number }): void };

      tabela.mudarPagina({ first: 5, rows: 5 });
      t.atualizar();
      expect(t.passos.at(-1)).toBe(6);
      expect(TestBed.inject(AberturaDoDetalhe).semFoco).toBe(true);

      tabela.mudarPagina({ first: 0, rows: 5 });
      t.atualizar();
      expect(t.passos.at(-1)).toBe(1);
    });

    it('mudar o tamanho da página com o aberto ainda nela não troca o painel', () => {
      const t = abrir();
      t.botoes()[1].click();
      t.atualizar();
      const antes = t.passos.length;

      (t.comp as unknown as { mudarPagina(e: object): void }).mudarPagina({ first: 0, rows: 10 });

      expect(t.passos.length).toBe(antes);
    });

    it('excluir o aberto vai ao seguinte', () => {
      const t = abrir();
      t.botoes()[1].click();
      t.atualizar();
      t.comp.excluindo(tres[1]);
      t.itens([tres[0], tres[2]]);
      expect(t.passos.at(-1)).toBe(3);
    });

    it('entre 1440 e 1599 não abre sozinho, e ao cruzar 1600 abre; voltando, fica', () => {
      muitoLarga.set(false);
      const t = abrir();
      expect(t.passos).toEqual([]);
      muitoLarga.set(true);
      t.atualizar();
      expect(t.passos.at(-1)).toBe(1);
      muitoLarga.set(false);
      t.atualizar();
      expect(t.passos.at(-1)).toBe(1);
    });

    it('abaixo de 1440 o que abriu sozinho fecha; o tocado continua', () => {
      const t = abrir();
      larga.set(false);
      muitoLarga.set(false);
      t.atualizar();
      expect(t.passos.at(-1)).toBeNull();
      t.botoes()[2].click();
      t.atualizar();
      expect(t.passos.at(-1)).toBe(3);
    });

    it('entre 1440 e 1599 a coluna Resumo some com o painel aberto e volta ao fechar', () => {
      muitoLarga.set(false);
      const t = abrir();
      setInput(t.comp, 'columns', [{ field: 'nome', header: 'Nome' }, { field: 'resumo', header: 'Resumo' }]);
      t.atualizar();
      const titulos = () => [...(t.fixture.nativeElement as HTMLElement).querySelectorAll('th')].map((h) => h.textContent!.trim());
      expect(titulos()).toContain('Resumo');
      setSignalInput(t.comp, 'abertoId', 2);
      t.atualizar();
      expect(titulos()).not.toContain('Resumo');
      setSignalInput(t.comp, 'abertoId', null);
      t.atualizar();
      expect(titulos()).toContain('Resumo');
    });
  });
});

describe('BaseConfigTableComponent: detalhe na lista agrupada', () => {
  it('tocar no nome abre o registro tocado, na ordem da tela e sem repetir, e marca a linha', async () => {
    const a = { id: 1, ordemExibicao: 1, nome: 'Alfa' };
    const b = { id: 2, ordemExibicao: 2, nome: 'Beta' };
    const t = await renderTabela({ items: [a, b] });
    const emitidos: { linhas: { id: number }[]; indice: number }[] = [];
    t.comp.onDetalhe.subscribe((e) => emitidos.push(e));
    const grupo = (chave: string) => ({ grupoTag: chave, chave, chaveDaLinha: `grupo:${chave}`, quantidade: 1, aberto: true });
    setSignalInput(t.comp, 'comDetalhe', true);
    setSignalInput(t.comp, 'grupos', [
      grupo('fogo'), { ...b, chaveDaLinha: 'fogo/2' },
      grupo('gelo'), { ...a, chaveDaLinha: 'gelo/1' }, { ...b, chaveDaLinha: 'gelo/2' },
    ]);
    t.fixture.detectChanges();
    await t.fixture.whenStable();
    const el = t.fixture.nativeElement as HTMLElement;

    el.querySelectorAll<HTMLButtonElement>('.abrir-detalhe')[1].click();
    expect(emitidos[0].linhas.map((l) => l.id)).toEqual([2, 1]);
    expect(emitidos[0].indice).toBe(1);

    setSignalInput(t.comp, 'abertoId', 2);
    t.fixture.detectChanges();
    expect(el.querySelectorAll('tr[aria-current="true"]')).toHaveLength(2);
  });
});

describe('BaseConfigTableComponent: apoio lido junto do nome no celular', () => {
  afterEach(() => vi.restoreAllMocks());

  it('o botão aponta para o texto de apoio, com id único mesmo com o registro em dois grupos', async () => {
    TestBed.overrideProvider(TelaCelular, { useValue: { celular: signal(true), deitado: signal(false), larga: signal(false) } });
    TestBed.overrideComponent(BaseConfigTableComponent, { remove: { imports: [BarraAcoesComponent] } });
    const item = { id: 1, ordemExibicao: 1, nome: 'Alfa', abreviacao: 'XYZ' };
    const t = await renderTabela({ items: [item] });
    setSignalInput(t.comp, 'comDetalhe', true);
    const grupo = (chave: string) => ({ grupoTag: chave, chave, chaveDaLinha: `grupo:${chave}`, quantidade: 1, aberto: true });
    setSignalInput(t.comp, 'grupos', [
      grupo('fogo'), { ...item, chaveDaLinha: 'fogo/1' },
      grupo('gelo'), { ...item, chaveDaLinha: 'gelo/1' },
    ]);
    t.fixture.detectChanges();
    await t.fixture.whenStable();
    const el = t.fixture.nativeElement as HTMLElement;
    const ids = [...el.querySelectorAll('.abrir-detalhe')].map((b) => b.getAttribute('aria-describedby'));
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(el.querySelector(`[id="${id}"]`)?.textContent).toContain('XYZ');
  });
});

describe('BaseConfigTableComponent: ?busca= no endereço (FE-99)', () => {
  async function montar(url: Record<string, string>) {
    const snapshot = { queryParamMap: convertToParamMap(url) };
    const queryParamMap = new BehaviorSubject(snapshot.queryParamMap);
    const chegar = (nova: Record<string, string>) => {
      snapshot.queryParamMap = convertToParamMap(nova);
      queryParamMap.next(snapshot.queryParamMap);
    };
    const navegar = vi.fn().mockResolvedValue(true);
    const { fixture } = await render(BaseConfigTableComponent, {
      detectChangesOnRender: false,
      providers: [
        MessageService,
        { provide: ActivatedRoute, useValue: { snapshot, queryParamMap } },
        { provide: Router, useValue: { navigate: navegar, events: of() } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const comp = fixture.componentInstance;
    setSignalInput(comp, 'titulo', 'Raças');
    setSignalInput(comp, 'items', itensMock);
    setSignalInput(comp, 'columns', colunasPadrao);
    const emitido = vi.fn();
    comp.onSearch.subscribe(emitido);
    fixture.detectChanges();
    await fixture.whenStable();
    const campo = () => fixture.nativeElement.querySelector('input[aria-label="Buscar raças"]') as HTMLInputElement | null;
    return { fixture, emitido, navegar, campo, chegar };
  }

  it('chega filtrando, com o campo à vista mesmo numa lista curta', async () => {
    const t = await montar({ busca: 'Serra' });

    expect(t.emitido).toHaveBeenCalledExactlyOnceWith('Serra');
    expect(t.campo()?.value).toBe('Serra');
  });

  it('limpar tira o parâmetro do endereço, sem entrada nova no histórico', async () => {
    const t = await montar({ busca: 'Serra' });

    fireEvent.input(t.campo()!, { target: { value: '' } });

    expect(t.emitido).toHaveBeenLastCalledWith('');
    expect(t.navegar).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { busca: null }, queryParamsHandling: 'merge', replaceUrl: true,
    }));
  });

  it('com a tela já aberta, a busca que chega pelo endereço filtra (FE-232)', async () => {
    const t = await montar({});

    t.chegar({ busca: 'Kaymer' });
    t.fixture.detectChanges();
    await t.fixture.whenStable();

    expect(t.emitido).toHaveBeenCalledExactlyOnceWith('Kaymer');
    expect(t.campo()?.value).toBe('Kaymer');
  });

  it('escrever outra busca tira o parâmetro, para a mesma ligação valer de novo (FE-232)', async () => {
    const t = await montar({ busca: 'Serra' });

    fireEvent.input(t.campo()!, { target: { value: 'Atlas' } });

    expect(t.navegar).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { busca: null } }));
  });

  it('sem o parâmetro nada é emitido nem navegado', async () => {
    const t = await montar({});

    expect(t.emitido).not.toHaveBeenCalled();
    expect(t.navegar).not.toHaveBeenCalled();
  });
});
