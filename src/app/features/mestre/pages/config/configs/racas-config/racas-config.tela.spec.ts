import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
/**
 * Tela de Raças com o template real (sem a tabela e o filho, que têm spec próprio).
 */
import { fireEvent, render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Select } from 'primeng/select';
import { By } from '@angular/platform-browser';
import { ConfirmationService } from 'primeng/api';

import { RacasConfigComponent } from './racas-config.component';
import { digitar } from '@shared/altura/digitar.testing';
import { DinheiroInicialComponent } from '../dinheiro-inicial/dinheiro-inicial.component';
import { PorNivelComponent } from '../classes-config/por-nivel/por-nivel.component';
import { ListaDeValoresComponent } from '../classes-config/sempre/lista-de-valores.component';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { ClasseEquipInicialComponent } from '../classes-config/classe-equipamento-inicial/classe-equip-inicial.component';
import { RacaConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { preencher } from '@shared/ajuda/ajuda.component';
import { AJUDA } from '@shared/ajuda/ajuda.textos';
import { prepararAjuda, tocarNaAjuda } from '@shared/ajuda/ajuda.testing';
import { CampoImagemComponent } from '@shared/components/campo-imagem/campo-imagem.component';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

registrarInputs(CampoImagemComponent, ['cadastro', 'idDoCadastro', 'nome', 'imagem', 'entregarDepois']);
registrarOutputs(CampoImagemComponent, ['mudou']);
registrarInputs(PorNivelComponent, ['ganhos', 'tipos', 'opcoes', 'emTodoNivel', 'rodape', 'vazio', 'carregando', 'erro', 'gravando', 'recusa', 'ajudas']);
registrarOutputs(PorNivelComponent, ['por', 'mudar', 'tirar', 'abrir', 'criarNova', 'irParaSempre', 'irPara', 'tentarNovamente', 'mexeu']);
registrarInputs(ListaDeValoresComponent, ['chave', 'linhas', 'opcoes', 'escolha', 'valor', 'rotulo', 'rotuloValor', 'botao', 'sufixo', 'vazio', 'semOpcoes', 'passo', 'casas', 'exemplo', 'aceitaZero']);
registrarOutputs(ListaDeValoresComponent, ['escolhaMudou', 'valorMudou', 'adicionar', 'mudarValor', 'tirar', 'desistiu']);

const raca = {
  id: 1, jogoId: 10, nome: 'Elfo', descricao: '', ordemExibicao: 1,
  bonusAtributos: [{ id: 30, atributoId: 3, atributoNome: 'Vigor', bonus: -1 }],
  classesPermitidas: [{ id: 40, classeId: 7, classeNome: 'Mago' }],
  dataCriacao: '', dataUltimaAtualizacao: '',
};

// O p-tabs observa o próprio tamanho, e o jsdom não tem ResizeObserver
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

async function montar() {
  const service = {
    loadItems: vi.fn().mockReturnValue(of([raca])),
    currentGameId: () => 10,
    hasCurrentGame: () => true,
    currentGame: () => ({ id: 10, nome: 'Campanha' }),
    createItem: vi.fn().mockReturnValue(of({ ...raca, id: 2, nome: 'Anão' })),
    updateItem: vi.fn().mockReturnValue(of(raca)),
  };
  const api = {
    reordenarRacas: vi.fn().mockReturnValue(of(void 0)),
    listAtributos: vi.fn().mockReturnValue(of([{ id: 5, nome: 'Força' }])),
    listClasses: vi.fn().mockReturnValue(of([])),
    listVantagens: vi.fn().mockReturnValue(of([])),
    listRacaPontosConfig: vi.fn().mockReturnValue(of([])),
    listRacaVantagensPreDefinidas: vi.fn().mockReturnValue(of([])),
    listEquipamentosIniciais: vi.fn().mockReturnValue(of([])),
    removeRacaBonusAtributo: vi.fn().mockReturnValue(of(void 0)),
    removeRacaClassePermitida: vi.fn().mockReturnValue(of(void 0)),
    getRaca: vi.fn().mockReturnValue(of(raca)),
    addRacaBonusAtributo: vi.fn().mockReturnValue(of({})),
    updateRacaBonusAtributo: vi.fn().mockReturnValue(of({})),
    createRacaVantagemPreDefinida: vi.fn().mockReturnValue(of({})),
    deleteRacaVantagemPreDefinida: vi.fn().mockReturnValue(of(void 0)),
  };

  const result = await render(RacasConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(RacasConfigComponent, {
        remove: { imports: [BaseConfigTableComponent, ClasseEquipInicialComponent, DinheiroInicialComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      provideRouter([]),
      { provide: RacaConfigService, useValue: service },
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } },
    ],
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comp = result.fixture.componentInstance as any;
  const confirmacao = result.fixture.componentRef.injector.get(ConfirmationService);
  const atualizar = async () => {
    result.fixture.detectChanges();
    await result.fixture.whenStable();
    result.fixture.detectChanges();
  };
  const abrir = async (aba: string) => {
    comp.openDrawer(comp.items()[0]);
    comp.aba.set(aba);
    await atualizar();
  };
  return { ...result, comp, api, service, confirmacao, abrir, atualizar };
}

const texto = () => document.body.textContent ?? '';

describe('Tela de Raças', () => {
  beforeAll(prepararAjuda);
  afterEach(() => vi.restoreAllMocks());

  it('o seletor de vantagem inicial marca o que é título', async () => {
    const t = await montar();
    await t.abrir('nivel');
    t.comp.todasVantagens.set([
      { id: 7, nome: 'o Teimoso', tipoVantagem: 'TITULO' },
      { id: 8, nome: 'Ataque', tipoVantagem: 'VANTAGEM' },
    ]);
    await t.atualizar();
    t.comp.porNivelFilho.adicionar('VANTAGEM');
    await t.atualizar();
    const seletor = t.fixture.debugElement
      .queryAll(By.directive(Select))
      .find((d) => d.nativeElement.querySelector('#ganho-escolha'))!;
    (seletor.componentInstance as Select).show();
    await t.atualizar();

    const opcoes = [...document.querySelectorAll('.p-select-overlay li')].map((o) => o.textContent!.replace(/\s+/g, ' ').trim());
    expect(opcoes).toEqual(['o TeimosoTítulo', 'Ataque']);
  });

  it('(FE-70) faixa de altura em centímetros vira metros; o peso não muda', async () => {
    const { comp, abrir, atualizar } = await montar();
    await abrir('nome');
    const campo = (id: string) => document.querySelector<HTMLInputElement>(`#raca-${id}`)!;

    digitar(campo('alturaMin'), '172');
    digitar(campo('pesoMin'), '172');
    await atualizar();

    expect(comp.aparencia()).toMatchObject({ alturaMin: 172, pesoMin: 172 });
    expect(campo('alturaMin').value).toBe('1,72 m');
  });

  it('o "?" da tela vai para o título da lista', async () => {
    const { container } = await montar();
    const tabela = container.querySelector('app-base-config-table') as unknown as { ajuda: string };

    expect(tabela.ajuda).toBe('config.raca.tela');
  });

  it.each([
    ['nome', 'config.ordemExibicao'],
    ['sempre', 'config.raca.bonusAtributo'],
    ['sempre', 'config.raca.classesPermitidas'],
    ['nivel', 'config.raca.pontos'],
    ['nivel', 'config.raca.vantagens'],
  ] as const)('o "?" da aba %s (%s) abre o texto pelo toque', async (aba, chave) => {
    const { comp, abrir, atualizar } = await montar();
    await abrir(aba);
    // Sem tabela na tela, o "?" dos ganhos fica dentro do Adicionar, na escolha do tipo
    if (chave.endsWith('.pontos') || chave.endsWith('.vantagens')) {
      comp.porNivelFilho.adicionar(chave.endsWith('.pontos') ? 'PONTOS' : 'VANTAGEM');
      await atualizar();
    }

    expect(await tocarNaAjuda(chave, atualizar)).toContain(preencher(AJUDA[chave].texto, {}));
  });

  it('abre em Por nível, sem habilidades, dizendo o efeito de estar vazia', async () => {
    const { abrir, comp, atualizar } = await montar();
    comp.items.set([{ ...raca, bonusAtributos: [], classesPermitidas: [] }]);
    await abrir('nivel');

    expect(document.querySelectorAll('p-tab').length).toBe(4);
    expect(texto()).toContain('Esta raça ainda não dá nada por nível.');
    expect(texto()).toContain('A raça não altera atributos');
    expect(texto()).toContain('a raça não limita as classes');
    expect(comp.tiposDeGanho()).toEqual(['VANTAGEM', 'PONTOS']);

    comp.aba.set('sempre');
    comp.closeDrawer();
    comp.openDrawer(comp.items()[0]);
    await atualizar();
    expect(comp.aba()).toBe('nivel');
  });

  it('resume a raça em uma linha', async () => {
    const { comp } = await montar();
    comp.items.set([
      { ...comp.items()[0], bonusAtributos: [{ atributoNome: 'Força', bonus: 1 }], classesPermitidas: [{}, {}] },
    ]);

    expect(comp.racasComInfo()[0].resumo).toBe('+1 Força · 2 classes');
    expect(comp.columns.map((c: { field: string }) => c.field)).toEqual(['ordemExibicao', 'nome', 'resumo']);
  });

  it('o resumo lista os bônus do maior para o menor, empate pelo nome, na ordem que vierem', async () => {
    const { comp } = await montar();
    comp.items.set([{
      ...comp.items()[0],
      classesPermitidas: [],
      bonusAtributos: [
        { atributoNome: 'Vigor', bonus: -1 },
        { atributoNome: 'Sabedoria', bonus: 2 },
        { atributoNome: 'Agilidade', bonus: 2 },
      ],
    }]);

    expect(comp.racasComInfo()[0].resumo).toContain('+2 Agilidade · +2 Sabedoria · mais 1');
  });

  it('"Salvar e criar outro" grava, limpa e avança a ordem', async () => {
    const { comp, service, atualizar } = await montar();
    comp.openDrawer();
    await atualizar();
    comp.form.patchValue({ nome: 'Anão', ordemExibicao: 2, descricao: 'a'.repeat(536) }); // uma raça pronta passa de 500

    fireEvent.click(screen.getByRole('button', { name: /Salvar e criar outro/ }));
    await atualizar();

    expect(service.createItem).toHaveBeenCalled();
    expect(comp.editMode()).toBe(false);
    expect(comp.form.value).toEqual({ nome: '', descricao: '', ordemExibicao: 3 });
    expect(document.activeElement?.id).toBe('nome');
  });

  it('não tem o campo Ativo', async () => {
    const { abrir, comp } = await montar();
    await abrir('nome');

    expect(screen.queryByLabelText('Ativo')).toBeNull();
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('penalidade é digitada com botões: o teclado do iOS não tem sinal de menos', async () => {
    const { abrir } = await montar();
    await abrir('sempre');
    fireEvent.click(screen.getByRole('button', { name: /Adicionar atributo/ }));

    expect(document.querySelector('.p-inputnumber-horizontal')).toBeTruthy();
  });

  it('diz o que falta cadastrar e leva até lá', async () => {
    const { abrir } = await montar();
    await abrir('sempre');

    expect(texto()).toContain('Este jogo ainda não tem classes');
    expect(screen.getByRole('link', { name: 'Cadastrar classes' }).getAttribute('href')).toBe(
      '/mestre/config/classes',
    );
  });

  it.each([
    ['removeRacaBonus', 'removeRacaBonusAtributo', 30],
    ['removeRacaClasse', 'removeRacaClassePermitida', 40],
  ])('%s pergunta antes de remover', async (metodo, chamada, id) => {
    const { abrir, comp, api, confirmacao } = await montar();
    await abrir('sempre');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
    const remover = api[chamada as 'removeRacaBonusAtributo'];

    comp[metodo](id);

    expect(remover).not.toHaveBeenCalled();
    if (metodo === 'removeRacaBonus') {
      expect(pergunta.mock.calls[0][0].message).toContain('As fichas desta raça serão recalculadas');
    }
    pergunta.mock.calls[0][0].accept!();
    expect(remover).toHaveBeenCalledWith(1, id);
  });

  it('valor de atributo apagado não pode ser adicionado', async () => {
    const { abrir, comp, api, atualizar } = await montar();
    await abrir('sempre');
    fireEvent.click(screen.getByRole('button', { name: /Adicionar atributo/ }));
    comp.selectedAtributoId.set(5);
    comp.bonusValor.set(null);
    await atualizar();

    const painel = document.getElementById('atributo-valor')!.closest('[data-formulario]')!;
    const botoes = painel.querySelectorAll<HTMLButtonElement>('p-button button');
    expect(botoes[botoes.length - 1].disabled).toBe(true);
    comp.addRacaBonus();
    expect(api.addRacaBonusAtributo).not.toHaveBeenCalled();
  });

  it('classe escolhida e não adicionada: avisa ao fechar e mantém o valor', async () => {
    const { comp, abrir, confirmacao } = await montar();
    await abrir('sempre');
    comp.selectedClasseId.set(7);
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(pergunta.mock.calls[0][0].message).toContain('Classes permitidas');
    expect(comp.drawerVisible()).toBe(true);
    expect(comp.selectedClasseId()).toBe(7);
  });

  it('dinheiro inicial não salvo avisa ao fechar', async () => {
    const { comp, abrir, confirmacao } = await montar();
    await abrir('comeca');
    comp.dinheiroInicial = { temPendencia: () => true };
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(pergunta.mock.calls[0][0].message).toBe('Você não salvou: Dinheiro inicial. Fechar mesmo assim?');
    expect(pergunta.mock.calls[0][0].header).toBe('Não foi salvo');
    expect(comp.drawerVisible()).toBe(true);
  });

  it.each([
    [false, 'falta salvar: Dinheiro inicial. Toque em "Salvar dinheiro inicial" na aba.'],
    [true, 'falta salvar: Dinheiro inicial, Aparência. Toque em "Salvar dinheiro inicial" e "Salvar aparência" na aba.'],
  ])('salvar com dinheiro pendente diz o botão que grava (aparência junto: %s)', async (comAparencia, esperado) => {
    const { comp, service, abrir, atualizar, fixture } = await montar();
    await abrir('comeca');
    const toast = fixture.componentRef.injector.get(ToastService) as unknown as { warning: ReturnType<typeof vi.fn> };
    service.updateItem.mockReturnValue(of(raca));
    comp.dinheiroInicial = { temPendencia: () => true };
    if (comAparencia) vi.spyOn(comp, 'aparenciaMudou').mockReturnValue(true);

    comp.save();
    await atualizar();

    expect(toast.warning.mock.calls[0][0]).toBe(`Os dados foram salvos, mas ${esperado}`);
  });

  it('resposta de "Salvar e criar outro" depois de cancelar não reabre', async () => {
    const { comp, service, atualizar } = await montar();
    const resposta = new Subject();
    service.createItem.mockReturnValue(resposta);
    comp.openDrawer();
    await atualizar();
    comp.form.patchValue({ nome: 'Anão' });
    comp.save(true);
    comp.pedirFechar();

    resposta.next({ ...raca, id: 2 });

    expect(comp.drawerVisible()).toBe(false);
  });

  it('reordenar recarrega sem trocar a lista pelo esqueleto', async () => {
    const { comp, service, api } = await montar();
    service.loadItems.mockReturnValue(new Subject());

    comp.handleReorder([{ itemId: 1, novaOrdem: 1 }]);

    expect(api.reordenarRacas).toHaveBeenCalled();
    expect(service.loadItems).toHaveBeenCalledTimes(2);
    expect(comp.estadoCarga.carregando()).toBe(false);
  });
});

describe('mínimo do nome, igual ao do servidor', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('aceita 2 letras e recusa 1', async () => {
    const { fixture } = await montar();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const comp = fixture.componentInstance as any;
    comp.openDialog();
    const nome = comp.form.get('nome');
    nome.setValue('Ou');
    expect(nome.valid).toBe(true);
    nome.setValue('O');
    expect(nome.valid).toBe(false);
  });

  it('dois toques em "Criar Raça" antes da resposta mandam um pedido só', async () => {
    const { comp, service, atualizar } = await montar();
    service.createItem.mockReturnValue(new Subject());
    comp.openDrawer();
    await atualizar();
    comp.form.patchValue({ nome: 'Novo' });

    comp.save();
    comp.save();

    expect(service.createItem).toHaveBeenCalledTimes(1);
    expect(comp.loading()).toBe(true);
  });
});

describe('Aparência da raça (FE-33)', () => {
  it('os limites concordam com o nome: peso é mínimo, altura é mínima', async () => {
    const { abrir } = await montar();
    await abrir('nome');

    const rotulos = [...document.querySelectorAll('label[for^="raca-"]')]
      .map((l) => l.textContent!.trim());

    expect(rotulos.slice(0, 6)).toEqual([
      'Altura mínima', 'Altura máxima',
      'Idade mínima', 'Idade máxima',
      'Peso mínimo', 'Peso máximo',
    ]);
  });

  describe('aba Começa com', () => {
    const filho = () =>
      document.querySelector('app-classe-equip-inicial') as unknown as { donoId: number; jogoId: number } | null;

    it('só aparece com a raça já criada, e entrega a raça ao componente do kit', async () => {
      const { comp, abrir, atualizar } = await montar();
      comp.openDrawer();
      await atualizar();
      expect(filho()).toBeNull();

      await abrir('comeca');
      expect((filho() as unknown as Element).getAttribute('dono')).toBe('raca');
      expect(filho()).toMatchObject({ donoId: 1, jogoId: 10 });
    });
  });
});

describe('Raça em abas', () => {
  it('atributo muda por PUT, sem apagar', async () => {
    const { comp, api, abrir } = await montar();
    await abrir('sempre');

    comp.mudarBonusAtributo({ id: 30, valor: 2 });

    expect(api.updateRacaBonusAtributo).toHaveBeenCalledWith(1, 30, 2);
    expect(api.removeRacaBonusAtributo).not.toHaveBeenCalled();
  });

  async function comVantagemNoNivel5() {
    const t = await montar();
    t.api.listRacaVantagensPreDefinidas.mockReturnValue(of([
      { id: 40, racaId: 1, nivel: 5, vantagemConfigId: 8, vantagemConfigNome: 'Visão no Escuro' },
    ]));
    await t.abrir('nivel');
    const ordem: string[] = [];
    t.api.createRacaVantagemPreDefinida.mockImplementation(() => (ordem.push('pôr'), of({})));
    t.api.deleteRacaVantagemPreDefinida.mockImplementation(() => (ordem.push('tirar'), of(void 0)));
    const toast = t.fixture.componentRef.injector.get(ToastService) as unknown as { warning: ReturnType<typeof vi.fn> };
    const mudarPara7 = () => t.comp.mudar({ ganho: { tipo: 'VANTAGEM', id: 40, nivel: 5 }, nivel: 7 });
    return { ...t, ordem, toast, mudarPara7 };
  }

  it('"Editar" na vantagem tocada chega a Vantagens já buscando por ela (FE-232)', async () => {
    const t = await comVantagemNoNivel5();
    const navegar = vi.spyOn(t.fixture.componentRef.injector.get(Router), 'navigate').mockResolvedValue(true);
    t.comp.noDetalhe.set({ linhas: [{ id: 8, nome: 'Visão no Escuro' }], aberto: true });

    t.comp.editarNoCadastro();

    expect(navegar).toHaveBeenCalledWith(['/mestre/config', 'vantagens'], { queryParams: { busca: 'Visão no Escuro' } });
  });

  it('mudar o nível da vantagem da raça põe no novo antes de tirar do antigo', async () => {
    const t = await comVantagemNoNivel5();

    t.mudarPara7();

    expect(t.ordem).toEqual(['pôr', 'tirar']);
    expect(t.api.createRacaVantagemPreDefinida).toHaveBeenCalledWith(1, { nivel: 7, vantagemConfigId: 8 });
    expect(t.api.deleteRacaVantagemPreDefinida).toHaveBeenCalledWith(1, 40);
  });

  it('raça: falhou ao tirar do nível antigo, avisa que ficou nos dois', async () => {
    const t = await comVantagemNoNivel5();
    t.api.deleteRacaVantagemPreDefinida.mockReturnValue(throwError(() => ({ status: 500 })));

    t.mudarPara7();

    expect(t.toast.warning).toHaveBeenCalledWith('Ficou nos dois níveis. Tire a do nível 5.', 'Atenção');
  });

  it('diz quantas e quais classes o jogador pode mesmo escolher', async () => {
    const { comp, abrir, atualizar } = await montar();
    await abrir('sempre');
    comp.todasClasses.set([
      { id: 7, nome: 'Mago' },
      { id: 8, nome: 'Arqueiro' },
      { id: 9, nome: 'Só de anão', racaIds: [99] },
      { id: 10, nome: 'Rara', insolita: true },
    ]);
    comp.selectedRaca.set({ ...raca, classesPermitidas: [] });
    comp.items.set([{ ...raca, classesPermitidas: [] }]);
    await atualizar();

    expect(document.querySelector('[data-classes-de-verdade]')!.textContent).toContain(
      'Hoje o jogador desta raça pode escolher 2 de 4 classes: Mago, Arqueiro. Só o Mestre concede: Rara.');
    expect(comp.racasComInfo()[0].resumo).toContain('2 classes');
  });

  it('descrição digitada e não salva pergunta ao fechar', async () => {
    const { comp, abrir, confirmacao } = await montar();
    await abrir('nome');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
    fireEvent.input(document.getElementById('descricao')!, { target: { value: 'Outra' } });

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(pergunta.mock.calls[0][0].header).toBe('Descartar as alterações?');
    expect(comp.drawerVisible()).toBe(true);
  });

  it('raça: o formulário descartado não aparece na próxima abertura', async () => {
    const { comp, abrir, confirmacao, atualizar } = await montar();
    await abrir('nivel');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
    comp.porNivelFilho.adicionar('PONTOS');
    comp.porNivelFilho.mudarCampo('atributo', 1);
    comp.pedirFechar();
    expect(pergunta.mock.calls[0][0]).toMatchObject({ acceptLabel: 'Descartar', rejectLabel: 'Continuar editando' });
    pergunta.mock.calls[0][0].accept!();
    await atualizar();

    await abrir('nivel');

    expect(comp.porNivelFilho.form()).toBeNull();
  });

  it('raça: a ligação para Pontos de vantagem pergunta antes de perder o digitado', async () => {
    const { comp, abrir, confirmacao } = await montar();
    await abrir('nivel');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
    fireEvent.input(document.getElementById('nome')!, { target: { value: 'Outra' } });

    fireEvent.click(screen.getByRole('link', { name: 'Pontos de vantagem' }));

    expect(pergunta.mock.calls[0][0].header).toBe('Descartar as alterações?');
    expect(comp.drawerVisible()).toBe(true);
  });
});

describe('RacasConfigComponent: imagem', () => {
  const imagem = { url: '/img/1', urlMiniatura: '/img/1/mini' };
  const campo = () => document.querySelector('app-campo-imagem');

  it('o campo só aparece na edição', async () => {
    const t = await montar();

    t.comp.openDrawer();
    await t.atualizar();
    expect(campo()).toBeNull();

    t.comp.openDrawer(t.comp.items()[0]);
    await t.atualizar();
    expect(campo()?.textContent).toContain('Escolher imagem');
  });

  it('pôr imagem atualiza a tela e a lista, sem marcar o formulário nem ir no salvar', async () => {
    const t = await montar();
    t.comp.openDrawer(t.comp.items()[0]);
    await t.atualizar();
    const antes = t.service.loadItems.mock.calls.length;

    const filho = t.fixture.debugElement.query(By.directive(CampoImagemComponent));
    filho.componentInstance.mudou.emit(imagem);
    await t.atualizar();

    expect(campo()!.querySelector('img')?.getAttribute('src')).toBe('/img/1');
    expect(t.comp.items()[0].imagem).toEqual(imagem);
    expect(t.comp.form.dirty).toBe(false);
    expect(t.service.loadItems.mock.calls.length).toBe(antes);

    t.comp.save();
    expect(t.service.updateItem.mock.calls[0][1]).not.toHaveProperty('imagem');
  });

  it('envio que termina com o diálogo fechado ainda chega à lista', async () => {
    const t = await montar();
    t.comp.openDrawer(t.comp.items()[0]);
    await t.atualizar();
    const entregar = t.fixture.debugElement
      .query(By.directive(CampoImagemComponent))
      .componentInstance.entregarDepois();

    t.comp.closeDrawer();
    await t.atualizar();
    entregar(1, imagem);

    expect(t.comp.items()[0].imagem).toEqual(imagem);
  });

  it('depois de renomear e salvar, o campo usa o nome novo', async () => {
    const t = await montar();
    t.service.updateItem.mockReturnValue(of({ ...raca, nome: 'Elfo Alto' }));
    t.comp.openDrawer(t.comp.items()[0]);
    await t.atualizar();
    t.service.loadItems.mockReturnValue(of([{ ...raca, nome: 'Elfo Alto' }]));
    t.comp.form.patchValue({ nome: 'Elfo Alto' });
    t.comp.save();
    await t.atualizar();

    const filho = t.fixture.debugElement.query(By.directive(CampoImagemComponent));
    expect(filho.componentInstance.nome()).toBe('Elfo Alto');
  });

  it('envio que falha depois de fechar o diálogo vira aviso', async () => {
    const t = await montar();
    const injetor = t.fixture.debugElement.injector;
    const resposta = new Subject<unknown>();
    Object.assign(injetor.get(ConfigApiService), { enviarImagem: () => resposta });
    t.comp.openDrawer(t.comp.items()[0]);
    await t.atualizar();
    const filho = t.fixture.debugElement.query(By.directive(CampoImagemComponent)).componentInstance;
    filho.preparar = async (arquivo: File) => ({ arquivo });
    filho.aoEscolher({ files: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })] });
    await t.atualizar();

    t.comp.closeDrawer();
    await t.atualizar();
    resposta.error(new HttpErrorResponse({ status: 0 }));

    expect(injetor.get(ToastService).error).toHaveBeenCalledWith(`${raca.nome}: Sem conexão com o servidor.`);
  });
});
