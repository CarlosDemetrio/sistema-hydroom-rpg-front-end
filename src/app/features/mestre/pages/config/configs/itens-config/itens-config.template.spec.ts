/** Template de verdade: o spec principal usa um stub e não enxerga a tela. */
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Component, Input, Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ItensConfigComponent } from './itens-config.component';
import { ItemConfigService } from '@core/services/business/config/item-config.service';
import { KitsLidosService } from '@core/services/regras/kits-lidos.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { registrarTags } from '@shared/tags/tags.testing';
import { AJUDA } from '@shared/ajuda/ajuda.textos';
import { prepararAjuda, tocarNaAjuda } from '@shared/ajuda/ajuda.testing';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { CampoImagemComponent } from '@shared/components/campo-imagem/campo-imagem.component';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { AuthService } from '@services/auth.service';
import { doJogo, registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

registrarInputs(CampoImagemComponent, ['cadastro', 'idDoCadastro', 'nome', 'imagem', 'entregarDepois']);
registrarOutputs(CampoImagemComponent, ['mudou']);
registrarTags();

@Component({ selector: 'app-barra-acoes', standalone: true, template: '' })
class BarraStub {
  @Input() principal!: AcaoBarra;
  @Input() mais: AcaoBarra[] = [];
}

/** Só o sinal de celular e o dublê da barra: o JIT não liga input() do filho */
const noCelular = (componente: Type<unknown>) => ({
  providers: [{ provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false), larga: signal(false) } }],
  configureTestBed: (tb: TestBed) =>
    tb.overrideComponent(componente, {
      remove: { imports: [BarraAcoesComponent] },
      add: { imports: [BarraStub] },
    }),
});

const item = {
  id: 7, jogoId: 10, nome: 'Espada', raridadeId: 1, tipoId: 2, peso: 1.5, valor: 50,
  duracaoPadrao: 10, nivelMinimo: 3, propriedades: 'versátil', descricao: 'Ferro', ordemExibicao: 4,
  efeitos: [], requisitos: [],
};

registerLocaleData(localePt, 'pt-BR');

async function abrir(
  loadItems = vi.fn().mockReturnValue(of([])),
  raridades: unknown[] = [],
  celular = false,
  temJogo = true,
  moedas: unknown[] = [],
) {
  const vazio = vi.fn().mockReturnValue(of([]));
  const updateItem = vi.fn().mockReturnValue(of({}));
  const extra = celular ? noCelular(ItensConfigComponent) : undefined;
  const r = await render(ItensConfigComponent, {
    configureTestBed: extra?.configureTestBed,
    providers: [
      ...(extra?.providers ?? []),
      { provide: LOCALE_ID, useValue: 'pt-BR' },
      provideRouter([]),
      {
        provide: ItemConfigService,
        useValue: {
          loadItems,
          createItem: vi.fn().mockReturnValue(of({})),
          updateItem,
          getItem: vi.fn().mockReturnValue(of(item)),
          currentGameId: () => 10,
          hasCurrentGame: () => temJogo,
          currentGame: () => ({ nome: 'Campanha' }),
        },
      },
      {
        provide: ConfigApiService,
        useValue: {
          listRaridadesItem: vi.fn().mockReturnValue(of(raridades)),
          listTiposItem: vazio,
          listAtributos: vazio,
          listAptidoes: vazio,
          listBonus: vazio,
          listRacas: vazio,
          listClasses: vazio,
          listVantagens: vazio, listCondicoes: vazio, listHabilidades: vazio,
          listMoedas: vi.fn().mockReturnValue(of(moedas)),
        },
      },
      { provide: AuthService, useValue: { currentUser: () => ({ id: '1' }) } },
      { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
    ],
  });
  const atualizar = async () => {
    r.fixture.detectChanges();
    await r.fixture.whenStable();
    r.fixture.detectChanges();
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comp = r.fixture.componentInstance as any;
  return { ...r, comp, atualizar, loadItems, updateItem };
}

const link = (nome: string) => screen.getAllByRole('link', { name: new RegExp(nome) })[0].getAttribute('href');

describe('ItensConfigComponent — tela', () => {
  beforeAll(() => {
    // O jsdom não tem ResizeObserver, que as abas do PrimeNG usam
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  beforeAll(prepararAjuda);
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => vi.unstubAllGlobals());

  it.each([
    [[{ id: 1, nome: 'Prata', precoCatalogo: false }, { id: 2, nome: 'Ouro', precoCatalogo: true }], '50 Ouro', 'Valor (Ouro)'],
    [[], '50', 'Valor'],
  ])('o preço leva o nome da moeda do catálogo (%#)', async (moedas, preco, rotulo) => {
    const { comp, atualizar } = await abrir(
      vi.fn().mockReturnValue(of([{ ...item, raridadeNome: 'Comum', raridadeCor: '#999999', categoria: 'ARMA' }])),
      [], false, true, moedas,
    );
    await atualizar();
    expect(document.querySelector('td[data-label="Valor"]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(preco);

    comp.openDialog();
    await atualizar();
    expect(document.querySelector('label[for="item-valor"]')?.textContent?.trim()).toBe(rotulo);
  });

  it('preço por moeda no formulário: salvar sem mexer grava o mesmo número, e digitar soma', async () => {
    const { comp, atualizar, updateItem } = await abrir(undefined, [], false, true, doJogo('Ouro'));
    comp.editItem({ ...item, valor: 50 });
    await atualizar();
    const campo = (nome: string) => screen.queryByLabelText(nome) as HTMLInputElement;
    expect(campo('Ouro').value).toBe('50');
    expect(campo('Prata')).toBeNull();
    comp.save();
    await atualizar();
    expect(updateItem).toHaveBeenLastCalledWith(7, expect.objectContaining({ valor: 50 }));

    comp.editItem(item);
    await atualizar();
    fireEvent.input(campo('Joia'), { target: { value: '2' } });
    await atualizar();
    comp.save();
    expect(updateItem).toHaveBeenLastCalledWith(7, expect.objectContaining({ valor: 2050 }));
  });

  it('preço acima do limite não é enviado', async () => {
    const { comp, atualizar, updateItem } = await abrir(undefined, [], false, true, doJogo('Bronze'));
    comp.editItem(item);
    await atualizar();
    fireEvent.input(screen.getByLabelText('Joia'), { target: { value: '300' } });
    await atualizar();
    comp.save();
    expect(updateItem).not.toHaveBeenCalled();
    expect(screen.getByText(/O preço máximo é 214 Joia/)).toBeTruthy();
  });

  describe('moedas relidas ao abrir o formulário', () => {
    const moedas = (ouro: number) => [
      { id: 1, nome: 'Prata', cor: '#c0c0c0', valorBase: 1, precoCatalogo: true },
      { id: 2, nome: 'Ouro', cor: '#d4af37', valorBase: ouro },
    ];
    const ouro = () => document.querySelector<HTMLInputElement>('#item-valor-2')!;

    // Editando, os 50 Prata gravados continuam no campo deles
    it.each([['criar', 'openDialog', 2000], ['editar', 'editItem', 2050]])('%s lê as moedas de novo', async (_nome, metodo, esperado) => {
      const t = await abrir(vi.fn().mockReturnValue(of([item])), [], false, true, moedas(100));
      TestBed.inject(ConfigApiService).listMoedas = vi.fn(() => of(moedas(1000))) as never;
      t.comp[metodo](item);
      await t.atualizar();
      fireEvent.input(ouro(), { target: { value: '2' } });
      expect(t.comp.form.value.valor).toBe(esperado);
    });

    it('se a releitura falhar, o formulário abre com as moedas de antes', async () => {
      const t = await abrir(vi.fn().mockReturnValue(of([item])), [], false, true, moedas(100));
      TestBed.inject(ConfigApiService).listMoedas = vi.fn(() => throwError(() => ({ status: 0 }))) as never;
      t.comp.openDialog();
      await t.atualizar();
      fireEvent.input(ouro(), { target: { value: '2' } });
      expect(t.comp.form.value.valor).toBe(200);
    });
  });

  describe('atalho para Kits', () => {
    const atalho = () => screen.getByRole('link', { name: /Kits de aventureiro/ });
    const buscar = async (t: Awaited<ReturnType<typeof abrir>>, texto: string) => {
      t.comp.filtroBusca = texto;
      t.comp.aplicarFiltros();
      await t.atualizar();
    };
    const vazio = () => document.querySelector('.rpg-empty-state')?.textContent?.replace(/\s+/g, ' ') ?? '';

    it('sempre à vista, com a quantidade só quando os kits deste jogo já foram lidos', async () => {
      const t = await abrir(vi.fn().mockReturnValue(of([item])));
      expect(atalho().getAttribute('href')).toBe('/mestre/config/kits');
      expect(atalho().textContent).not.toContain('(');

      const lidos = TestBed.inject(KitsLidosService);
      lidos.guardar(99, ['De outro jogo']);
      await t.atualizar();
      expect(atalho().textContent).not.toContain('(');

      lidos.guardar(10, ['Kit do Viajante', 'Mochileiro']);
      await t.atualizar();
      expect(atalho().textContent).toContain('Kits de aventureiro (2)');
    });

    it('sem jogo não há atalho', async () => {
      await abrir(undefined, [], false, false);
      expect(screen.queryByRole('link', { name: /Kits de aventureiro/ })).toBeNull();
    });

    it.each(['kit', 'Kits', 'kit de cura'])('buscar "%s" sem achar item leva aos kits', async (busca) => {
      const t = await abrir(vi.fn().mockReturnValue(of([item])));
      await buscar(t, busca);
      expect(vazio()).toContain('Os kits ficam em outra tela.');
      expect(screen.getByRole('button', { name: 'Ver kits' })).toBeTruthy();
    });

    it('nome que só existe em kit diz qual e leva a busca junto', async () => {
      const t = await abrir(vi.fn().mockReturnValue(of([item])));
      TestBed.inject(KitsLidosService).guardar(10, ['Mochileiro', 'Kit do Caçador']);
      await buscar(t, 'cacador');
      expect(vazio()).toContain('Há um kit com esse nome: Kit do Caçador.');
      expect(t.comp.kitsNoVazio().endereco).toEqual({ busca: 'cacador' });
    });

    it('achou item, ou nada combina: a tela fica como era', async () => {
      const t = await abrir(vi.fn().mockReturnValue(of([{ ...item, nome: 'Kit de costura' }])));
      TestBed.inject(KitsLidosService).guardar(10, ['Kit do Viajante']);
      await buscar(t, 'kit');
      expect(vazio()).toBe('');
      await buscar(t, 'xyz');
      expect(vazio()).toContain('Nenhum item encontrado com os filtros aplicados');
      expect(screen.queryByRole('button', { name: 'Ver kits' })).toBeNull();
    });
  });

  it('o "?" da tela abre o texto pelo toque', async () => {
    const { atualizar } = await abrir();

    expect(await tocarNaAjuda('config.item.tela', atualizar)).toContain(AJUDA['config.item.tela'].texto);
  });

  it('o peso aparece com vírgula', async () => {
    await abrir(vi.fn().mockReturnValue(of([item])));

    expect(document.body.textContent).toContain('1,5 kg');
    expect(document.body.textContent).not.toContain('1.5 kg');
  });

  it('o título é o das outras telas de configuração', async () => {
    await abrir();

    const titulo = screen.getByRole('heading', { level: 1, name: 'Catálogo de Itens' });
    expect(titulo.className).toBe('text-3xl md:text-4xl font-semibold m-0');
  });

  it.each(['config.item.peso', 'config.item.durabilidade', 'config.item.efeitos'] as const)(
    'o "?" %s abre o texto pelo toque',
    async (chave) => {
      const { comp, atualizar } = await abrir();
      comp.editItem(item);
      await atualizar();
      if (chave === 'config.item.efeitos') {
        comp.activeTab.set('efeitos');
        await atualizar();
      }

      expect(await tocarNaAjuda(chave, atualizar)).toContain(AJUDA[chave].texto);
    },
  );

  it('valor com vírgula é recusado com texto, sem virar outro número', async () => {
    const { comp, atualizar } = await abrir();
    comp.openDialog();
    await atualizar();
    const campo = document.getElementById('item-valor') as HTMLInputElement;
    fireEvent.input(campo, { target: { value: '2,5' } });
    await atualizar();

    expect(campo.value).toBe('2,5');
    expect(document.body.textContent).toContain('Use número inteiro, sem vírgula');
    expect(comp.form.invalid).toBe(true);
  });

  it('durabilidade e nível mínimo só aceitam inteiro', async () => {
    const { comp, atualizar } = await abrir();
    comp.openDialog();
    await atualizar();

    for (const id of ['item-duracaoPadrao', 'item-nivelMinimo']) {
      const campo = document.getElementById(id) as HTMLInputElement;
      campo.focus();
      fireEvent.keyPress(campo, { key: ',', code: 'Comma', which: 44, charCode: 44 });
      fireEvent.input(campo, { target: { value: '2,5' } });
      fireEvent.blur(campo);
      expect(campo.value).not.toContain(',');
    }
  });

  it('a aba volta a "Dados" ao abrir outro item (FM-81)', async () => {
    const { comp, atualizar } = await abrir();
    comp.editItem(item);
    await atualizar();
    const aba = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) =>
      t.textContent?.includes('Efeitos'),
    )!;
    aba.click();
    await atualizar();
    expect(comp.activeTab()).toBe('efeitos');

    comp.closeDialog();
    comp.openDialog();
    expect(comp.activeTab()).toBe('dados');
  });

  it('escolher a raridade no select mostra a cor dela (FM-08)', async () => {
    const { comp, atualizar } = await abrir(undefined, [{ id: 1, nome: 'Comum', cor: '#9d9d9d' }]);
    comp.openDialog();
    await atualizar();

    fireEvent.click(document.querySelector('#item-raridade')!.closest('p-select')!);
    await atualizar();
    fireEvent.click(screen.getByRole('option', { name: 'Comum', hidden: true }));
    await atualizar();

    expect(comp.raridadeSelecionadaCor()).toBe('#9d9d9d');
    expect(comp.form.value.raridadeId).toBe(1);
  });

  it('editar um item envia todos os campos, com o id dele', async () => {
    const { comp, atualizar, updateItem } = await abrir();
    comp.editItem(item);
    await atualizar();

    comp.save();

    const fora = ['id', 'jogoId', 'efeitos', 'requisitos'];
    const campos = Object.fromEntries(Object.entries(item).filter(([nome]) => !fora.includes(nome)));
    // As tags vão sempre, mesmo vazias
    campos['tags'] = [];
    expect(updateItem).toHaveBeenCalledWith(item.id, campos);
  });

  it('jogo vazio diz o que falta e leva até lá', async () => {
    await abrir();

    expect(screen.getByText('Nenhum item cadastrado')).toBeTruthy();
    expect(link('Raridades')).toBe('/mestre/config/raridades-item');
    expect(link('Tipos de Item')).toBe('/mestre/config/tipos-item');
  });

  it('erro de carga oferece tentar de novo e não parece lista vazia', async () => {
    const carga = vi.fn().mockReturnValueOnce(throwError(() => new Error('x'))).mockReturnValue(of([]));
    const { fixture } = await abrir(carga);

    expect(screen.queryByText('Nenhum item cadastrado')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    fixture.detectChanges();

    expect(carga).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Nenhum item cadastrado')).toBeTruthy();
  });

  it('o diálogo tem os botões no rodapé e o rótulo de durabilidade sem "null"', async () => {
    const { fixture } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: /Novo Item/ }));
    fixture.detectChanges();
    await fixture.whenStable();

    const rodape = document.querySelector('.p-dialog-footer')!;
    expect(rodape.textContent).toContain('Criar Item');
    expect(rodape.textContent).toContain('Cancelar');
    expect(document.body.textContent).toContain('deixe vazio para indestrutível');
    expect(document.body.textContent).not.toContain('null =');
  });

  it('Valor Fixo do efeito aceita negativo pelo toque: botões dos lados', async () => {
    const { comp, atualizar } = await abrir();
    comp.editItem(item);
    await atualizar();
    comp.activeTab.set('efeitos');
    comp.novoEfeitoTipo.set('BONUS_VIDA');
    await atualizar();

    const campo = document.querySelector('.p-inputnumber-horizontal');
    expect(campo).toBeTruthy();
    fireEvent.mouseDown(campo!.querySelector('.p-inputnumber-decrement-button')!);
    fireEvent.mouseUp(campo!.querySelector('.p-inputnumber-decrement-button')!);
    await atualizar();

    expect(comp.novoEfeitoValorFixo()).toBeLessThan(0);
  });

  it('efeito antigo com problema aparece avisado; fórmula lista as siglas do jogo', async () => {
    const { comp, atualizar } = await abrir();
    comp.editItem(item);
    await atualizar();
    comp.efeitos.set([{ id: 1, tipoEfeito: 'EFEITO_DADO', problema: 'Falta informar as faces do dado.' }]);
    comp.atributos.set([{ id: 1, nome: 'Força', abreviacao: 'FOR' }]);
    comp.activeTab.set('efeitos');
    comp.novoEfeitoTipo.set('FORMULA_CUSTOMIZADA');
    await atualizar();

    expect(document.body.textContent).toContain('Falta informar as faces do dado.');
    expect(document.body.textContent).toContain('Use nivel e as siglas: FOR');
    expect(document.body.textContent).toContain('Onde soma');
  });

  const barras = (f: { debugElement: any }) => f.debugElement.queryAll(By.directive(BarraStub));

  it('no celular, o único "Novo Item" é o da barra, e ele abre o diálogo', async () => {
    const { fixture } = await abrir(undefined, [], true);

    expect(screen.queryByRole('button', { name: /Novo Item/ })).toBeNull();
    expect(barras(fixture)).toHaveLength(1);
    const barra: BarraStub = barras(fixture)[0].componentInstance;
    expect(barra.principal.rotulo).toBe('Novo Item');
    expect(barra.mais.map((a) => a.rotulo)).toEqual(['Trazer itens do padrão', 'Atualizar itens prontos']);
    barra.principal.executar();
    fixture.detectChanges();
    expect((fixture.componentInstance as any).dialogVisible()).toBe(true);
  });

  it('no celular, com filtro, "Limpar filtros" vai para "Mais" e fica no estado vazio', async () => {
    const { fixture } = await abrir(undefined, [], true);
    fireEvent.input(screen.getByRole('textbox', { name: 'Buscar item por nome ou tag' }), { target: { value: 'zzz' } });
    fixture.detectChanges();

    // O da linha de filtros desceu para a barra; o do estado vazio é o que resolve ali
    const noVazio = screen.getByRole('button', { name: /Limpar filtros/ });
    expect(noVazio.closest('.rpg-empty-state')).toBeTruthy();
    const barra: BarraStub = barras(fixture)[0].componentInstance;
    expect(barra.mais.map((a) => a.rotulo)).toEqual(['Trazer itens do padrão', 'Atualizar itens prontos', 'Limpar filtros']);
    barra.mais[2].executar();
    fixture.detectChanges();
    expect(barra.mais.map((a) => a.rotulo)).toEqual(['Trazer itens do padrão', 'Atualizar itens prontos']);
  });

  it.each([
    ['sem jogo', vi.fn().mockReturnValue(of([])), false],
    ['com a lista em erro', vi.fn().mockReturnValue(throwError(() => new Error('x'))), true],
  ])('no celular, %s, não há barra', async (_, carga, temJogo) => {
    const { fixture } = await abrir(carga, [], true, temJogo);

    expect(barras(fixture)).toHaveLength(0);
  });

  it('com envio em curso, o botão de salvar fica desligado', async () => {
    const { comp, atualizar } = await abrir();
    comp.openDialog();
    await atualizar();
    const botao = () => screen.getByText('Criar Item').closest('button') as HTMLButtonElement;
    expect(botao().disabled).toBe(false);

    comp.salvando.set(true);
    await atualizar();
    expect(botao().disabled).toBe(true);
  });
});


describe('ItensConfigComponent — efeito especial', () => {
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  });

  const resumo = (id: number, nome: string, descricao: string) => ({
    ...item, id, nome, descricao, raridadeNome: 'Raro', raridadeCor: '#0070dd', tipoNome: 'Arma', categoria: 'ARMA',
  });

  it('o item com efeito ganha a linha com o nome; o Comum, não', async () => {
    const lista = [
      resumo(1, 'Lâmina', 'Aço.\n\nEfeito especial · Fio faminto: ataque de novo.'),
      resumo(2, 'Faca', 'Só uma faca.'),
    ];
    await abrir(vi.fn().mockReturnValue(of(lista)));

    const linhas = [...document.querySelectorAll('.efeito-especial')];
    expect(linhas.map((l) => l.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Efeito especial: Fio faminto']);
    expect(linhas[0].querySelector('i')!.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('ItensConfigComponent — imagem', () => {
  const imagem = { url: '/img/7', urlMiniatura: '/img/7/mini' };
  const campo = () => document.querySelector('app-campo-imagem');
  const APOIO = 'Depois de criar, abra o item para pôr uma imagem.';

  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  beforeAll(prepararAjuda);
  afterAll(() => vi.unstubAllGlobals());

  it('na criação há só o texto de apoio; o campo aparece na edição', async () => {
    const { comp, atualizar } = await abrir();

    comp.openDialog();
    await atualizar();
    expect(campo()).toBeNull();
    expect(document.body.textContent).toContain(APOIO);

    comp.editItem(item);
    await atualizar();
    expect(campo()?.textContent).toContain('Escolher imagem');
    expect(document.body.textContent).not.toContain(APOIO);
  });

  it('pôr imagem atualiza o diálogo e a lista, sem marcar o formulário nem ir no salvar', async () => {
    const resumo = { ...item, raridadeNome: 'Comum', raridadeCor: '#999999', categoria: 'ARMA' };
    const { comp, atualizar, updateItem, fixture } = await abrir(vi.fn().mockReturnValue(of([resumo])));
    comp.editItem(item);
    await atualizar();

    fixture.debugElement.query(By.directive(CampoImagemComponent)).componentInstance.mudou.emit(imagem);
    await atualizar();

    expect(campo()!.querySelector('img')?.getAttribute('src')).toBe('/img/7');
    expect(comp.items()[0].imagem).toEqual(imagem);
    expect(comp.form.dirty).toBe(false);

    comp.save();
    expect(updateItem.mock.calls[0][1]).not.toHaveProperty('imagem');
  });

  it('envio que termina com o diálogo fechado ainda chega à lista', async () => {
    const resumo = { ...item, raridadeNome: 'Comum', raridadeCor: '#999999', categoria: 'ARMA' };
    const { comp, atualizar, fixture } = await abrir(vi.fn().mockReturnValue(of([resumo])));
    comp.editItem(item);
    await atualizar();
    const entregar = fixture.debugElement
      .query(By.directive(CampoImagemComponent))
      .componentInstance.entregarDepois();

    comp.closeDialog();
    await atualizar();
    entregar(7, imagem);

    expect(comp.items()[0].imagem).toEqual(imagem);
  });

  it.each(['salvar', 'fechar'])(
    'envio que falha depois de %s o diálogo vira aviso',
    async (como) => {
      const resumo = { ...item, raridadeNome: 'Comum', raridadeCor: '#999999', categoria: 'ARMA' };
      const { comp, atualizar, fixture } = await abrir(vi.fn().mockReturnValue(of([resumo])));
      const injetor = fixture.debugElement.injector;
      const resposta = new Subject<unknown>();
      Object.assign(injetor.get(ConfigApiService), { enviarImagem: () => resposta });
      comp.editItem(item);
      await atualizar();
      const filho = fixture.debugElement.query(By.directive(CampoImagemComponent)).componentInstance;
      filho.preparar = async (arquivo: File) => ({ arquivo });
      filho.aoEscolher({ files: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })] });
      await atualizar();

      if (como === 'salvar') comp.save();
      else comp.closeDialog();
      // O p-dialog só destrói o conteúdo no fim da animação
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(campo()).toBeNull();
      });
      resposta.error(new HttpErrorResponse({ status: 0 }));

      expect(injetor.get(ToastService).error).toHaveBeenCalledWith(`${item.nome}: Sem conexão com o servidor.`);
    },
  );

  it('abrir um item novo não herda a imagem do anterior', async () => {
    const { comp, atualizar } = await abrir();
    comp.editItem(item);
    await atualizar();
    comp.aoMudarImagem(7, imagem);
    comp.openDialog();
    expect(comp.imagemDoItem()).toBeNull();
  });
});

describe('ItensConfigComponent — tags', () => {
  const resumo = { ...item, raridadeNome: 'Comum', raridadeCor: '#999999', categoria: 'ARMA' };
  const espada = { ...resumo, tags: ['Cidade X', 'Arma'] };
  const escudo = { ...resumo, id: 8, nome: 'Escudo', tags: ['Arma'] };
  const elmo = { ...resumo, id: 9, nome: 'Elmo', tags: [] };

  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  beforeAll(prepararAjuda);
  afterAll(() => vi.unstubAllGlobals());

  async function comLista(lista: unknown[] = [espada, escudo, elmo]) {
    return abrir(vi.fn().mockReturnValue(of(lista)));
  }

  async function editar(tags: string[]) {
    const t = await comLista();
    Object.assign(t.fixture.debugElement.injector.get(ItemConfigService), {
      getItem: vi.fn().mockReturnValue(of({ ...item, tags })),
    });
    t.comp.editItem(espada);
    await t.atualizar();
    return t;
  }

  it('abrir traz as tags e salvar sem mexer manda as mesmas', async () => {
    const t = await editar(['Cidade X', 'Arma']);
    expect(document.querySelector('app-campo-tags')?.textContent).toContain('Cidade X');
    expect(document.querySelector('app-campo-tags')?.textContent).toContain('Ex.: Loja de Pedravale, Tesouro do dragão, Clã do Norte.');
    expect(document.querySelector('app-campo-tags')?.textContent).toContain('Os jogadores também veem. Não escreva segredos.');
    t.comp.save();
    expect(t.updateItem.mock.calls[0][1].tags).toEqual(['Cidade X', 'Arma']);
  });

  it('item novo sem tags manda []', async () => {
    const t = await comLista();
    const createItem = t.fixture.debugElement.injector.get(ItemConfigService).createItem as ReturnType<typeof vi.fn>;
    t.comp.openDialog();
    await t.atualizar();
    expect(t.comp.form.value.tags).toEqual([]);
    t.comp.form.patchValue({ nome: 'Lança', raridadeId: 1, tipoId: 1 });
    t.comp.save();
    expect(createItem.mock.calls[0][0].tags).toEqual([]);
  });

  it('apagar todas manda []', async () => {
    const t = await editar(['Cidade X']);
    t.comp.form.controls.tags.setValue([]);
    t.comp.save();
    expect(t.updateItem.mock.calls[0][1].tags).toEqual([]);
  });

  it('mostra as tags abaixo do nome e acha pelo texto da tag', async () => {
    const t = await comLista();
    expect(document.body.textContent).toContain('Cidade X · Arma');
    t.comp.filtroBusca = 'cidade';
    t.comp.aplicarFiltros();
    expect(t.comp.itensFiltrados().map((i: { nome: string }) => i.nome)).toEqual(['Espada']);
  });

  it('duas tags no filtro mostram só quem tem as duas, e "Limpar filtros" limpa', async () => {
    const t = await comLista();
    t.comp.mudarFiltroTags(['Arma']);
    expect(t.comp.itensFiltrados().length).toBe(2);
    t.comp.mudarFiltroTags(['Arma', 'Cidade X']);
    expect(t.comp.itensFiltrados().map((i: { nome: string }) => i.nome)).toEqual(['Espada']);
    expect(t.comp.filtroAtivo()).toBe(true);
    t.comp.limparFiltros();
    expect(t.comp.itensFiltrados().length).toBe(3);
    expect(t.comp.filtroTags).toEqual([]);
  });

  it('o filtro só aparece quando o jogo tem alguma tag', async () => {
    await comLista([elmo]);
    expect(document.querySelector('app-filtro-tags p-multiselect')).toBeNull();
  });

  it('com tag no jogo o filtro aparece', async () => {
    await comLista();
    expect(document.querySelector('app-filtro-tags p-multiselect')).not.toBeNull();
  });
});

describe('ItensConfigComponent — agrupar por tag', () => {
  const resumo = { ...item, raridadeNome: 'Comum', raridadeCor: '#999999', categoria: 'ARMA' };

  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => localStorage.clear());

  it('o botão liga os grupos na tabela, e fechar um grupo esconde os itens dele', async () => {
    const { comp, atualizar } = await abrir(vi.fn().mockReturnValue(of([{ ...resumo, tags: ['Arma'] }])));
    document.querySelector<HTMLElement>('app-filtro-tags p-togglebutton')!.click();
    await atualizar();
    const grupo = document.querySelector<HTMLButtonElement>('app-cabecalho-grupo button')!;
    expect(grupo.textContent).toContain('Arma');
    expect(grupo.getAttribute('aria-expanded')).toBe('true');
    grupo.click();
    await atualizar();
    expect(document.querySelector('[aria-label="Editar Espada"]')).toBeNull();
    expect(comp.agrupamento.ligado()).toBe(true);
  });

  it('fechar um grupo pelo teclado deixa o foco no cabeçalho', async () => {
    const { atualizar } = await abrir(vi.fn().mockReturnValue(of([{ ...resumo, tags: ['Arma'] }])));
    document.querySelector<HTMLElement>('app-filtro-tags p-togglebutton')!.click();
    await atualizar();
    const grupo = document.querySelector<HTMLButtonElement>('app-cabecalho-grupo button')!;
    grupo.focus();
    grupo.click();
    await atualizar();
    expect(grupo.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(grupo);
  });

  it('agrupada, tocar no nome abre o detalhe do item tocado', async () => {
    const lista = [{ ...resumo, tags: ['Arma'] }, { ...resumo, id: 8, nome: 'Escudo', tags: ['Arma', 'Ferro'] }];
    const { comp, atualizar } = await abrir(vi.fn().mockReturnValue(of(lista)));
    const abrirDetalhe = vi.spyOn(comp, 'abrirDetalhe').mockImplementation(() => undefined);
    comp.agrupamento.ligar(true);
    await atualizar();
    const botoes = document.querySelectorAll<HTMLButtonElement>('button[aria-label="Detalhes de Escudo"]');
    expect(botoes).toHaveLength(2);
    botoes[1].click();
    const [{ linhas, indice }] = abrirDetalhe.mock.calls[0] as [{ linhas: { id: number }[]; indice: number }];
    expect(linhas.map((l) => l.id)).toEqual([7, 8]);
    expect(indice).toBe(1);
  });

  it('item novo abre com Efeitos e Requisitos liberados, e o Criar Item aparece neles', async () => {
    const { comp, atualizar } = await abrir();
    comp.openDialog();
    await atualizar();
    for (const nome of [/Efeitos/, /Requisitos/]) {
      const aba = screen.getByRole('tab', { name: nome });
      expect(aba.getAttribute('aria-disabled')).not.toBe('true');
      expect(aba.hasAttribute('disabled')).toBe(false);
    }
    comp.activeTab.set('requisitos');
    comp.mudarTipoRequisito('RACA');
    await atualizar();
    expect(screen.getByText(/valem como "uma destas"/)).toBeTruthy();
    expect(screen.getByText('Escolha a raça.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Criar Item/ })).toBeTruthy();
  });
});

