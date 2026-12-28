import { Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
/**
 * Tela de Classes com o template real (sem a tabela e os filhos, que têm spec próprio).
 */
import { fireEvent, render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Select } from 'primeng/select';
import { By } from '@angular/platform-browser';
import { InputNumber } from 'primeng/inputnumber';
import { ConfirmationService } from 'primeng/api';

import { ClassesConfigComponent } from './classes-config.component';
import { ClasseEquipInicialComponent } from './classe-equipamento-inicial/classe-equip-inicial.component';
import { DinheiroInicialComponent } from '../dinheiro-inicial/dinheiro-inicial.component';
import { PorNivelComponent } from './por-nivel/por-nivel.component';
import { ListaDeValoresComponent } from './sempre/lista-de-valores.component';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { ClasseConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { preencher } from '@shared/ajuda/ajuda.component';
import { AJUDA } from '@shared/ajuda/ajuda.textos';
import { prepararAjuda, tocarNaAjuda } from '@shared/ajuda/ajuda.testing';

const classe = {
  id: 1, jogoId: 10, nome: 'Guerreiro', descricao: '', ordemExibicao: 1,
  bonusConfig: [{ id: 10, bonusId: 2, bonusNome: 'B.B.A', valorPorNivel: 1.5 }],
  aptidaoBonus: [{ id: 20, aptidaoId: 5, aptidaoNome: 'Furtividade', bonus: 2 }],
  pontosConfig: [], vantagensPreDefinidas: [], dataCriacao: '', dataUltimaAtualizacao: '',
};

// O p-tabs observa o próprio tamanho, e o jsdom não tem ResizeObserver
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

registrarInputs(PorNivelComponent, ['ganhos', 'tipos', 'opcoes', 'emTodoNivel', 'rodape', 'vazio', 'carregando', 'erro', 'gravando', 'recusa', 'ajudas']);
registrarOutputs(PorNivelComponent, ['por', 'mudar', 'tirar', 'abrir', 'criarNova', 'irParaSempre', 'irPara', 'tentarNovamente', 'mexeu']);
registrarInputs(ListaDeValoresComponent, ['chave', 'linhas', 'opcoes', 'escolha', 'valor', 'rotulo', 'rotuloValor', 'botao', 'sufixo', 'vazio', 'semOpcoes', 'passo', 'casas', 'exemplo', 'aceitaZero']);
registrarOutputs(ListaDeValoresComponent, ['escolhaMudou', 'valorMudou', 'adicionar', 'mudarValor', 'tirar', 'desistiu']);

async function montar(apoio: { bonus?: unknown[] } = {}) {
  const service = {
    loadItems: vi.fn().mockReturnValue(of([classe])),
    currentGameId: () => 10,
    hasCurrentGame: () => true,
    currentGame: () => ({ id: 10, nome: 'Campanha' }),
    updateItem: vi.fn().mockReturnValue(of(classe)),
    createItem: vi.fn().mockReturnValue(of({ ...classe, id: 2, nome: 'Mago' })),
  };
  const api = {
    reordenarClasses: vi.fn().mockReturnValue(of(void 0)),
    listBonus: vi.fn().mockReturnValue(of(apoio.bonus ?? [])),
    listAptidoes: vi.fn().mockReturnValue(of([])),
    listVantagens: vi.fn().mockReturnValue(of([])),
    listHabilidades: vi.fn().mockReturnValue(of([])),
    listClassePontosConfig: vi.fn().mockReturnValue(of([])),
    listClasseVantagensPreDefinidas: vi.fn().mockReturnValue(of([])),
    listEquipamentosIniciais: vi.fn().mockReturnValue(of([])),
    removeClasseBonus: vi.fn().mockReturnValue(of(void 0)),
    removeClasseAptidaoBonus: vi.fn().mockReturnValue(of(void 0)),
    addClassePontosConfig: vi.fn().mockReturnValue(of({})),
    updateClassePontosConfig: vi.fn().mockReturnValue(of({})),
    getClasse: vi.fn().mockReturnValue(of(classe)),
    addClasseAptidaoBonus: vi.fn().mockReturnValue(of({})),
    listRacas: vi.fn().mockReturnValue(of([{ id: 3, nome: 'Elfo' }])),
    updateClasseBonus: vi.fn().mockReturnValue(of({})),
    updateClasseAptidaoBonus: vi.fn().mockReturnValue(of({})),
    removeClassePontosConfig: vi.fn().mockReturnValue(of(void 0)),
    addClasseVantagemPreDefinida: vi.fn().mockReturnValue(of({})),
    removeClasseVantagemPreDefinida: vi.fn().mockReturnValue(of(void 0)),
  };

  const result = await render(ClassesConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(ClassesConfigComponent, {
        remove: { imports: [BaseConfigTableComponent, ClasseEquipInicialComponent, DinheiroInicialComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      provideRouter([]),
      { provide: ClasseConfigService, useValue: service },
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
  const abrir = async (aba = 'nivel', item: unknown = classe) => {
    comp.openDrawer(item);
    comp.aba.set(aba);
    await atualizar();
  };
  return { ...result, comp, api, service, confirmacao, abrir, atualizar };
}

const texto = () => document.body.textContent ?? '';

describe('Tela de Classes', () => {
  beforeAll(prepararAjuda);
  afterEach(() => vi.restoreAllMocks());

  it('o seletor de vantagem inicial marca o que é título', async () => {
    const t = await montar();
    await t.abrir();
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

  it('o "?" da tela vai para o título da lista', async () => {
    const { container } = await montar();
    const tabela = container.querySelector('app-base-config-table') as unknown as { ajuda: string };

    expect(tabela.ajuda).toBe('config.classe.tela');
  });

  it.each([
    ['nome', 'config.ordemExibicao'],
    ['sempre', 'config.classe.bonus'],
    ['sempre', 'config.classe.aptidoes'],
    ['nivel', 'config.classe.pontos'],
    ['nivel', 'config.classe.vantagens'],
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

  it('as abas dizem o efeito de estarem vazias', async () => {
    const { abrir, comp } = await montar();
    comp.items.set([{ ...classe, bonusConfig: [], aptidaoBonus: [] }]);
    await abrir('nivel', { ...classe, bonusConfig: [], aptidaoBonus: [] });

    expect(document.querySelectorAll('p-tab').length).toBe(4);
    expect(document.querySelector('p-fieldset')).toBeNull();
    expect(texto()).toContain('Esta classe ainda não dá nada por nível.');
    expect(texto()).toContain('A classe não soma nada aos bônus do jogo');
    expect(texto()).toContain('Personagens desta classe não ganham bônus em aptidões');
    expect(texto()).toContain('O que você põe, muda ou tira aqui já fica salvo.');
  });

  it('ao reabrir, volta à aba Por nível', async () => {
    const { abrir, comp, atualizar } = await montar();
    await abrir('sempre');

    comp.closeDrawer();
    comp.openDrawer(classe);
    await atualizar();

    expect(comp.aba()).toBe('nivel');
  });

  it('resume a classe em uma linha', async () => {
    const { comp } = await montar();

    expect(comp.linhas()[0].resumo).toBe('+1,5 B.B.A por nível · +2 Furtividade');
    expect(comp.columns.map((c: { field: string }) => c.field)).toEqual(['ordemExibicao', 'nome', 'resumo']);
  });

  it('"Salvar e criar outro" grava, limpa e avança a ordem, só no Novo', async () => {
    const { comp, service, atualizar } = await montar();
    comp.openDrawer();
    await atualizar();
    comp.form.patchValue({ nome: 'Mago', ordemExibicao: 2, descricao: 'a'.repeat(872) }); // as classes prontas passam de 500

    fireEvent.click(screen.getByRole('button', { name: /Salvar e criar outro/ }));
    await atualizar();

    expect(service.createItem).toHaveBeenCalledWith(expect.objectContaining({ nome: 'Mago' }));
    expect(comp.drawerVisible()).toBe(true);
    expect(comp.editMode()).toBe(false);
    expect(comp.form.value).toEqual(expect.objectContaining({ nome: '', descricao: '', ordemExibicao: 3 }));
    expect(document.activeElement?.id).toBe('nome');

    comp.closeDrawer();
    comp.openDrawer(classe);
    await atualizar();
    expect(screen.queryByRole('button', { name: /Salvar e criar outro/ })).toBeNull();
  });

  it('"Criar Classe" mantém o diálogo aberto e vai para Por nível', async () => {
    const { comp, atualizar } = await montar();
    comp.openDrawer();
    await atualizar();
    comp.form.patchValue({ nome: 'Mago' });

    fireEvent.click(screen.getByRole('button', { name: /Criar Classe/ }));
    await atualizar();

    expect(comp.drawerVisible()).toBe(true);
    expect(comp.editMode()).toBe(true);
    expect(comp.aba()).toBe('nivel');
    expect(document.querySelectorAll('p-tab').length).toBe(4);
  });

  it('"Salvar e criar outro" com nome inválido não grava', async () => {
    const { comp, service, atualizar } = await montar();
    comp.openDrawer();
    await atualizar();

    comp.save(true);

    expect(service.createItem).not.toHaveBeenCalled();
    expect(comp.form.get('nome').touched).toBe(true);
  });

  it('ordem recusada volta à do servidor', async () => {
    const { comp, service, api } = await montar();
    api.reordenarClasses.mockReturnValue(throwError(() => ({ status: 500 })));
    service.loadItems.mockReturnValue(of([{ ...classe, nome: 'Do servidor' }]));

    comp.handleReorder([{ itemId: 1, novaOrdem: 1 }]);

    expect(comp.items()[0].nome).toBe('Do servidor');
  });

  it('resposta que chega depois de trocar de jogo é ignorada', async () => {
    const { comp, service } = await montar();
    const pendente = new Subject();
    service.loadItems.mockReturnValue(pendente);
    comp.handleReorder([{ itemId: 1, novaOrdem: 1 }]);
    service.currentGameId = () => 11;
    Object.defineProperty(comp, 'currentGameId', { value: () => 11 });

    pendente.next([]);

    expect(comp.items().length).toBe(1);
  });

  describe('algo preenchido numa seção e não adicionado', () => {
    async function preencher() {
      const tela = await montar();
      await tela.abrir('nivel');
      tela.comp.selectedBonusId.set(2);
      const toast = tela.fixture.componentRef.injector.get(ToastService) as unknown as {
        success: ReturnType<typeof vi.fn>;
        warning: ReturnType<typeof vi.fn>;
      };
      const pergunta = vi.spyOn(tela.confirmacao, 'confirm').mockReturnValue(tela.confirmacao);
      return { ...tela, toast, pergunta };
    }

    it('salvar avisa em vez de dizer sucesso, e mantém o valor', async () => {
      const { comp, service, toast, atualizar } = await preencher();
      service.updateItem.mockReturnValue(of(classe));

      comp.save();
      await atualizar();

      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.warning.mock.calls[0][0]).toContain('falta adicionar: Bônus');
      expect(comp.selectedBonusId()).toBe(2);
      expect(comp.aba()).toBe('sempre');
    });

    it('o X pergunta antes, e recusar mantém o diálogo e o valor', async () => {
      const { comp, pergunta, atualizar } = await preencher();

      document.querySelector<HTMLButtonElement>('.p-dialog-close-button')!.click();
      await atualizar();

      expect(pergunta).toHaveBeenCalled();
      expect(comp.drawerVisible()).toBe(true);
      expect(comp.selectedBonusId()).toBe(2);
      expect(comp.aba()).toBe('sempre');
    });

    it('"Fechar" pergunta e só descarta quando confirmado', async () => {
      const { comp, pergunta } = await preencher();

      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
      expect(comp.drawerVisible()).toBe(true);

      pergunta.mock.calls[0][0].accept!();
      expect(comp.drawerVisible()).toBe(false);
    });

    it('o que está aberto na aba Por nível também conta', async () => {
      const { comp, atualizar } = await montar();
      comp.openDrawer(classe);
      await atualizar();
      expect(comp.pendencias()).toEqual([]);
      comp.porNivelFilho = { temPendencia: () => true };

      expect(comp.pendencias()).toEqual([{ aba: 'nivel', nome: 'Por nível' }]);
    });

    it('dinheiro inicial não salvo também avisa, e diz o botão certo', async () => {
      const { comp, service, abrir, atualizar, fixture } = await montar();
      await abrir('comeca');
      const toast = fixture.componentRef.injector.get(ToastService) as unknown as { warning: ReturnType<typeof vi.fn> };
      service.updateItem.mockReturnValue(of(classe));
      comp.dinheiroInicial = { temPendencia: () => true };
      expect(comp.pendencias()).toEqual([{ aba: 'comeca', nome: 'Dinheiro inicial', botao: 'Salvar dinheiro inicial' }]);

      comp.save();
      await atualizar();

      expect(toast.warning.mock.calls[0][0]).toContain('falta salvar: Dinheiro inicial. Toque em "Salvar dinheiro inicial" na aba.');
    });

    it('sem pendência, fecha direto', async () => {
      const { comp, abrir, confirmacao } = await montar();
      await abrir();
      const pergunta = vi.spyOn(confirmacao, 'confirm');

      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

      expect(pergunta).not.toHaveBeenCalled();
      expect(comp.drawerVisible()).toBe(false);
    });
  });

  describe('"Salvar e criar outro" com a resposta atrasada', () => {
    async function enviar() {
      const tela = await montar();
      const resposta = new Subject();
      tela.service.createItem.mockReturnValue(resposta);
      tela.comp.openDrawer();
      await tela.atualizar();
      tela.comp.form.patchValue({ nome: 'Mago' });
      tela.comp.save(true);
      return { ...tela, resposta };
    }

    it('depois de cancelar, não reabre o diálogo', async () => {
      const { comp, resposta } = await enviar();
      comp.pedirFechar();

      resposta.next({ ...classe, id: 2, nome: 'Mago' });

      expect(comp.drawerVisible()).toBe(false);
    });

    it('depois de trocar de jogo, não põe o registro antigo na lista', async () => {
      const { comp, resposta, service } = await enviar();
      Object.defineProperty(comp, 'currentGameId', { value: () => 11 });
      const cargas = service.loadItems.mock.calls.length;

      resposta.next({ ...classe, id: 2, nome: 'Mago' });

      expect(comp.items().map((i: { id: number }) => i.id)).toEqual([1]);
      expect(service.loadItems.mock.calls.length).toBe(cargas);
    });
  });

  it('a ordem de exibição só aceita inteiro', async () => {
    const { abrir, fixture } = await montar();
    await abrir('nome');

    const campo = fixture.debugElement
      .queryAll(By.directive(InputNumber))
      .map((d) => d.componentInstance as InputNumber)
      .find((c) => c.inputId === 'ordemExibicao')!;
    expect(campo.maxFractionDigits).toBe(0);
  });

  it('campos em que se digita não têm setas pequenas demais para o toque', async () => {
    const { abrir } = await montar();
    await abrir('sempre');
    fireEvent.click(screen.getByRole('button', { name: /Adicionar bônus/ }));

    expect(document.querySelectorAll('.p-inputnumber-stacked').length).toBe(0);
  });

  it('reordenar recarrega sem trocar a lista pelo esqueleto', async () => {
    const { comp, service, api } = await montar();
    const pendente = new Subject();
    service.loadItems.mockReturnValue(pendente);
    const estado = comp.estadoCarga;

    comp.handleReorder([{ itemId: 1, novaOrdem: 1 }]);

    expect(api.reordenarClasses).toHaveBeenCalled();
    expect(service.loadItems).toHaveBeenCalledTimes(2);
    expect(estado.carregando()).toBe(false);
  });

  it('não tem cabeçalho de página repetido nem o campo Ativo, que o back ignora', async () => {
    const { abrir, container, comp } = await montar();
    await abrir('nome');

    expect(container.querySelector('app-page-header')).toBeNull();
    expect(screen.queryByLabelText('Ativo')).toBeNull();
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('só a aba Nome e descrição tem Salvar no rodapé; nas outras, só Fechar', async () => {
    const { abrir, comp, atualizar } = await montar();
    const rodape = () => document.querySelector('.p-dialog-footer')!.textContent!.replace(/\s+/g, ' ').trim();
    for (const aba of ['nivel', 'sempre', 'comeca']) {
      await abrir(aba);
      expect(rodape()).toBe('Fechar');
    }
    comp.aba.set('nome');
    await atualizar();

    expect(rodape()).toContain('Salvar nome e descrição');
  });

  it('diz o que falta cadastrar e leva até lá', async () => {
    const { abrir } = await montar();
    await abrir('sempre', { ...classe, bonusConfig: [] });

    expect(texto()).toContain('Este jogo ainda não tem bônus');
    expect(screen.getByRole('link', { name: 'Cadastrar bônus' }).getAttribute('href')).toBe(
      '/mestre/config/bonus',
    );
  });

  it('diz quando tudo já foi adicionado', async () => {
    const { abrir } = await montar({ bonus: [{ id: 2, nome: 'B.B.A' }] });
    await abrir('sempre');

    expect(texto()).toContain('Todos os bônus do jogo já estão nesta classe');
  });

  it.each([
    ['removeClasseBonus', 10],
    ['removeClasseAptidaoBonus', 20],
  ])('%s pergunta antes de remover', async (metodo, id) => {
    const { abrir, comp, api, confirmacao } = await montar();
    await abrir('sempre');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    comp[metodo](id);
    expect(pergunta.mock.calls[0][0].message).toContain('As fichas desta classe serão recalculadas');

    expect(api[metodo as 'removeClasseBonus']).not.toHaveBeenCalled();
    pergunta.mock.calls[0][0].accept!();
    expect(api[metodo as 'removeClasseBonus']).toHaveBeenCalledWith(1, id);
  });

  it('falha ao carregar vantagens da classe oferece tentar de novo', async () => {
    const { abrir, api } = await montar();
    api.listClasseVantagensPreDefinidas.mockReturnValue(throwError(() => ({ status: 500 })));
    await abrir();

    expect(screen.getByRole('button', { name: /Tentar novamente/ })).toBeTruthy();
    expect(texto()).not.toContain('ainda não dá nada por nível');
  });

  it('edita os pontos de um nível, como na raça', async () => {
    const { comp, api, abrir } = await montar();
    await abrir();
    const dto = { nivel: 1, pontosAtributo: 2, pontosVantagem: 1 };

    comp.salvarPontos({ id: 7, dto });

    expect(api.updateClassePontosConfig).toHaveBeenCalledWith(1, 7, dto);
  });

  it('vantagens carregando não parecem lista vazia', async () => {
    const { abrir, api } = await montar();
    api.listClasseVantagensPreDefinidas.mockReturnValue(new Subject());
    await abrir();

    expect(texto()).not.toContain('ainda não dá nada por nível');
  });

  it('bônus de aptidão apagado não pode ser adicionado', async () => {
    const { abrir, comp, api, atualizar } = await montar();
    await abrir('sempre');
    fireEvent.click(screen.getByRole('button', { name: /Adicionar aptidão/ }));
    comp.selectedAptidaoId.set(6);
    comp.bonusAptidaoInput.set(null);
    await atualizar();

    const painel = document.getElementById('aptidao-valor')!.closest('[data-formulario]')!;
    const botoes = painel.querySelectorAll<HTMLButtonElement>('p-button button');
    expect(botoes[botoes.length - 1].disabled).toBe(true);
    comp.addClasseAptidaoBonus();
    expect(api.addClasseAptidaoBonus).not.toHaveBeenCalled();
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
    nome.setValue('Zé');
    expect(nome.valid).toBe(true);
    nome.setValue('Z');
    expect(nome.valid).toBe(false);
  });

  it('dois toques em "Criar Classe" antes da resposta mandam um pedido só', async () => {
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

describe('habilidades na tela de Classes', () => {
  afterEach(() => vi.restoreAllMocks());

  it('classe nova mostra só o formulário e não busca habilidades', async () => {
    const t = await montar();
    t.comp.openDrawer();
    await t.atualizar();

    expect(document.querySelector('p-tabs')).toBeNull();
    expect(t.api.listHabilidades).not.toHaveBeenCalled();
  });

  it('classe salva mostra as habilidades dela', async () => {
    const t = await montar();
    t.api.listHabilidades.mockReturnValue(of([{ id: 5, nome: 'Golpe Firme', classeIds: [1], nivelMinimo: 1 }]));
    await t.abrir();

    expect(t.api.listHabilidades).toHaveBeenCalledWith(10);
    expect(texto()).toContain('Golpe Firme');
  });
});

describe('Classe em abas', () => {
  afterEach(() => vi.restoreAllMocks());

  async function cheia() {
    const t = await montar();
    t.api.listHabilidades.mockReturnValue(of([{ id: 5, nome: 'Golpe Firme', classeIds: [1], nivelMinimo: 1 }]));
    t.api.listClasseVantagensPreDefinidas.mockReturnValue(of([
      { id: 40, classePersonagemId: 1, nivel: 5, vantagemConfigId: 8, vantagemConfigNome: 'Visão no Escuro' },
    ]));
    t.api.listClassePontosConfig.mockReturnValue(of([{ id: 30, nivel: 5, pontosAtributo: 2, pontosVantagem: 0 }]));
    await t.abrir();
    const toast = t.fixture.componentRef.injector.get(ToastService) as unknown as { warning: ReturnType<typeof vi.fn> };
    return { ...t, toast };
  }

  const niveis = () => [...document.querySelectorAll('[data-nivel]')]
    .map((n) => [n.getAttribute('data-nivel'), [...n.querySelectorAll('[data-ganho]')].map((g) => g.getAttribute('data-ganho'))]);

  it('abrir a classe já mostra os três tipos no nível certo, sem outro toque', async () => {
    await cheia();

    expect(niveis()).toEqual([['1', ['HABILIDADE']], ['5', ['VANTAGEM', 'PONTOS']]]);
    expect(texto()).toContain('Golpe Firme');
    expect(texto()).toContain('+2 de atributo');
    expect(texto()).toContain('Em todo nível: +1,5 B.B.A');
  });

  it('mudar o nome e fechar pergunta antes', async () => {
    const t = await cheia();
    const pergunta = vi.spyOn(t.confirmacao, 'confirm').mockReturnValue(t.confirmacao);
    t.comp.aba.set('nome');
    fireEvent.input(document.getElementById('nome')!, { target: { value: 'Capitão' } });

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(pergunta.mock.calls[0][0].header).toBe('Descartar as alterações?');
    expect(t.comp.drawerVisible()).toBe(true);
    pergunta.mock.calls[0][0].accept!();
    expect(t.comp.drawerVisible()).toBe(false);
  });

  it('salvar o nome limpa a pendência', async () => {
    const t = await cheia();
    const pergunta = vi.spyOn(t.confirmacao, 'confirm');
    fireEvent.input(document.getElementById('nome')!, { target: { value: 'Capitão' } });

    t.comp.save();
    t.comp.pedirFechar();

    expect(pergunta).not.toHaveBeenCalled();
    expect(t.comp.drawerVisible()).toBe(false);
  });

  it('mudar um bônus usa PUT e não apaga', async () => {
    const t = await cheia();

    t.comp.mudarBonus({ id: 10, valor: 2 });

    expect(t.api.updateClasseBonus).toHaveBeenCalledWith(1, 10, 2);
    expect(t.api.removeClasseBonus).not.toHaveBeenCalled();
  });

  it('"Mudar valor" na linha do bônus grava o valor digitado', async () => {
    const t = await cheia();
    const lista = t.fixture.debugElement.query(By.directive(ListaDeValoresComponent)).componentInstance;
    lista.mudando.set({ id: 10, valor: 1.5 });
    lista.digitar(10, 3);

    lista.confirmarMudanca();

    expect(t.api.updateClasseBonus).toHaveBeenCalledWith(1, 10, 3);
  });

  it('mudar o nível da vantagem põe no novo antes de tirar do antigo', async () => {
    const t = await cheia();
    const ordem: string[] = [];
    t.api.addClasseVantagemPreDefinida.mockImplementation(() => (ordem.push('pôr'), of({})));
    t.api.removeClasseVantagemPreDefinida.mockImplementation(() => (ordem.push('tirar'), of(void 0)));

    t.comp.mudar({ ganho: { tipo: 'VANTAGEM', id: 40, nivel: 5 }, nivel: 7 });

    expect(ordem).toEqual(['pôr', 'tirar']);
    expect(t.api.addClasseVantagemPreDefinida).toHaveBeenCalledWith(1, { nivel: 7, vantagemConfigId: 8 });
    expect(t.api.removeClasseVantagemPreDefinida).toHaveBeenCalledWith(1, 40);
  });

  it('falhou ao tirar do nível antigo: avisa que ficou nos dois', async () => {
    const t = await cheia();
    t.api.removeClasseVantagemPreDefinida.mockReturnValue(throwError(() => ({ status: 500 })));

    t.comp.mudar({ ganho: { tipo: 'VANTAGEM', id: 40, nivel: 5 }, nivel: 7 });

    expect(t.toast.warning).toHaveBeenCalledWith('Ficou nos dois níveis. Tire a do nível 5.', 'Atenção');
    expect(t.api.listClasseVantagensPreDefinidas).toHaveBeenCalledTimes(2);
  });

  it('pôr pontos num nível que já tem abre a edição dele', async () => {
    const t = await cheia();
    const filho = t.comp.porNivelFilho;
    filho.adicionar('PONTOS');
    filho.mudarCampo('nivel', 5);

    filho.enviar();
    await t.atualizar();

    expect(t.api.addClassePontosConfig).not.toHaveBeenCalled();
    expect(filho.form().ganho.id).toBe(30);
    expect(filho.form().atributo).toBe(2);
    expect(screen.getByRole('button', { name: /Salvar nível/ })).toBeTruthy();
  });

  it('"Pôr no nível" manda os pontos novos', async () => {
    const t = await cheia();
    const filho = t.comp.porNivelFilho;
    filho.adicionar('PONTOS');
    filho.mudarCampo('nivel', 3);
    filho.mudarCampo('atributo', 1);
    await t.atualizar();

    fireEvent.click(screen.getByRole('button', { name: 'Pôr no nível 3' }));

    expect(t.api.addClassePontosConfig).toHaveBeenCalledWith(1, { nivel: 3, pontosAtributo: 1, pontosVantagem: 0 });
  });

  it('formulário aberto e mexido na aba Por nível pergunta ao fechar', async () => {
    const t = await cheia();
    const pergunta = vi.spyOn(t.confirmacao, 'confirm').mockReturnValue(t.confirmacao);
    t.comp.porNivelFilho.adicionar('PONTOS');
    t.comp.porNivelFilho.mudarCampo('atributo', 1);

    t.comp.pedirFechar();

    expect(pergunta.mock.calls[0][0].message).toContain('Por nível');
    expect(pergunta.mock.calls[0][0]).toMatchObject({ acceptLabel: 'Descartar', rejectLabel: 'Continuar editando' });
  });

  it('o nome da vantagem abre o detalhe dela', async () => {
    const t = await cheia();
    t.comp.todasVantagens.set([{ id: 8, nome: 'Visão no Escuro' }]);

    fireEvent.click(screen.getByRole('button', { name: 'Visão no Escuro' }));

    expect(t.comp.noDetalhe()).toEqual(expect.objectContaining({ tipo: 'vantagem', aberto: true }));
  });

  it('"Editar" na vantagem tocada chega a Vantagens já buscando por ela (FE-232)', async () => {
    const t = await cheia();
    const navegar = vi.spyOn(t.fixture.componentRef.injector.get(Router), 'navigate').mockResolvedValue(true);
    t.comp.todasVantagens.set([{ id: 8, nome: 'Visão no Escuro' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Visão no Escuro' }));

    t.comp.editarNoCadastro('vantagem');

    expect(navegar).toHaveBeenCalledWith(['/mestre/config', 'vantagens'], { queryParams: { busca: 'Visão no Escuro' } });
  });

  it('abrir a classe traz as raças e a insólita já gravadas, sem as apagar ao salvar', async () => {
    const t = await cheia();
    t.comp.closeDrawer();
    // A tela abre o registro que está na lista, não o que veio no clique
    t.comp.items.set([{ ...classe, racaIds: [3], insolita: true }]);
    t.comp.openDrawer(classe);

    t.comp.save();

    expect(t.service.updateItem.mock.calls[0][1]).toEqual(expect.objectContaining({ racaIds: [3], insolita: true }));
  });

  it('o nome da habilidade abre o detalhe dela', async () => {
    const t = await cheia();

    fireEvent.click(screen.getByRole('button', { name: 'Golpe Firme' }));

    expect(t.comp.noDetalhe()).toEqual(expect.objectContaining({ tipo: 'habilidade', aberto: true }));
  });

  it('a classe grava as raças e a marca de insólita junto com o nome', async () => {
    const t = await cheia();
    t.comp.form.patchValue({ racaIds: [3], insolita: true });

    t.comp.save();

    expect(t.service.updateItem.mock.calls[0][1]).toEqual(expect.objectContaining({ racaIds: [3], insolita: true }));
  });

  describe('ajustes da revisão', () => {
    const outra = { ...classe, id: 2, nome: 'Mago' };

    it('o formulário descartado numa classe não aparece na outra', async () => {
      const t = await cheia();
      t.comp.items.set([classe, outra]);
      const pergunta = vi.spyOn(t.confirmacao, 'confirm').mockReturnValue(t.confirmacao);
      t.comp.porNivelFilho.adicionar('PONTOS');
      t.comp.porNivelFilho.mudarCampo('atributo', 1);
      t.comp.pedirFechar();
      pergunta.mock.calls[0][0].accept!();
      await t.atualizar();

      t.comp.openDrawer(outra);
      await t.atualizar();

      expect(t.comp.porNivelFilho.form()).toBeNull();
    });

    it('limpar "Só para as raças" no X grava a lista vazia', async () => {
      const t = await cheia();
      t.comp.form.patchValue({ racaIds: null });

      t.comp.save();

      expect(t.service.updateItem.mock.calls[0][1].racaIds).toEqual([]);
    });

    it('gravar em Aptidões não fecha o "Mudar valor" aberto no bônus', async () => {
      const t = await cheia();
      const lista = t.fixture.debugElement.query(By.directive(ListaDeValoresComponent)).componentInstance;
      lista.digitar(10, 3);
      await t.atualizar();

      t.comp.selectedClasse.set({ ...classe, aptidaoBonus: [] });
      await t.atualizar();

      expect(lista.mudando()).toEqual({ id: 10, valor: 3 });
    });

    it('a mesma lista em outra ordem não fecha o "Mudar valor": o servidor não devolve ordem fixa', async () => {
      const t = await cheia();
      const lista = t.fixture.debugElement.query(By.directive(ListaDeValoresComponent)).componentInstance;
      const primeiro = classe.bonusConfig![0];
      const segundo = { ...primeiro, id: 99, bonusNome: 'Outro', valorPorNivel: 2 };
      t.comp.selectedClasse.set({ ...classe, bonusConfig: [primeiro, segundo] });
      await t.atualizar();
      lista.digitar(primeiro.id, 3);

      t.comp.selectedClasse.set({ ...classe, bonusConfig: [segundo, primeiro] });
      await t.atualizar();

      expect(lista.mudando()).toEqual({ id: primeiro.id, valor: 3 });
    });

    it('a ligação para Níveis pergunta antes de perder o que foi digitado', async () => {
      const t = await cheia();
      const navegar = vi.spyOn(t.fixture.componentRef.injector.get(Router), 'navigate').mockResolvedValue(true);
      const pergunta = vi.spyOn(t.confirmacao, 'confirm').mockReturnValue(t.confirmacao);
      fireEvent.input(document.getElementById('nome')!, { target: { value: 'Capitão' } });

      // .text-primary do app pinta com a cor do texto comum: o link leva a cor primária do tema
      expect(screen.getByRole('link', { name: 'Níveis' }).style.color).toBe('var(--p-primary-color)');

      fireEvent.click(screen.getByRole('link', { name: 'Níveis' }));

      expect(pergunta.mock.calls[0][0].header).toBe('Descartar as alterações?');
      expect(navegar).not.toHaveBeenCalled();
      pergunta.mock.calls[0][0].accept!();
      expect(navegar).toHaveBeenCalledWith(['/mestre/config', 'niveis']);
    });

    it('pontos num nível que já tem abrem a edição com o digitado e dizem o que já dá', async () => {
      const t = await cheia();
      const filho = t.comp.porNivelFilho;
      filho.adicionar('PONTOS');
      filho.mudarCampo('nivel', 5);
      filho.mudarCampo('atributo', 3);

      filho.enviar();
      await t.atualizar();

      expect(filho.form().atributo).toBe(3);
      expect(texto()).toContain('O nível 5 já dá +2 de atributo.');
      filho.enviar();
      expect(t.api.updateClassePontosConfig).toHaveBeenCalledWith(1, 30, { nivel: 5, pontosAtributo: 3, pontosVantagem: 0 });
    });

    it('trocar "O quê" mantém o nível digitado', async () => {
      const t = await cheia();
      const filho = t.comp.porNivelFilho;
      filho.adicionar('PONTOS');
      filho.mudarCampo('nivel', 5);

      filho.trocarTipo('VANTAGEM');

      expect(filho.form().nivel).toBe(5);
    });

    it('criada a habilidade nova, volta para a lista', async () => {
      const t = await cheia();
      t.comp.porNivelFilho.adicionar('HABILIDADE');
      t.api.listHabilidades.mockReturnValue(of([
        { id: 5, nome: 'Golpe Firme', classeIds: [1], nivelMinimo: 1 },
        { id: 6, nome: 'Nova', classeIds: [1], nivelMinimo: 2 },
      ]));

      t.comp.habilidades.criou(t.comp.fecharFormulario());

      expect(t.comp.porNivelFilho.form()).toBeNull();
    });

    it('trocar de jogo não leva o formulário do Por nível para o jogo seguinte', async () => {
      const t = await cheia();
      t.comp.porNivelFilho.adicionar('PONTOS');
      await t.atualizar();

      // É o que a tela base faz na troca de jogo: fecha a janela sem perguntar
      t.comp.drawerVisible.set(false);
      await t.atualizar();
      t.comp.openDrawer(outra);
      await t.atualizar();

      expect(t.comp.porNivelFilho.form()).toBeNull();
    });

    it('trocar de jogo não deixa o detalhe do jogo anterior na tela', async () => {
      const t = await cheia();
      fireEvent.click(screen.getByRole('button', { name: 'Golpe Firme' }));
      await t.atualizar();

      t.comp.drawerVisible.set(false);
      await t.atualizar();

      // Só a gaveta da lista sobra
      expect(t.fixture.debugElement.queryAll(By.css('app-detalhe-gaveta')).length).toBe(1);
    });

    it('com ganhos na tela, cada "?" fica no cabeçalho da coluna dele', async () => {
      const t = await cheia();

      const cabecalhos = [...document.querySelectorAll('th[scope="col"]')]
        .filter((th) => th.querySelector('app-ajuda'))
        .map((th) => th.textContent!.trim());

      expect(cabecalhos).toEqual(['Vantagens', 'Pontos']);
      expect(t.comp.drawerVisible()).toBe(true);
    });

    it('o título é o nome, e a aba Sempre diz que as fichas são recalculadas', async () => {
      await cheia();

      expect(document.querySelector('.p-dialog-title')!.textContent).toContain('Guerreiro');
      expect(texto()).toContain('Mudar, adicionar ou tirar aqui recalcula as fichas desta classe.');
    });
  });
});
