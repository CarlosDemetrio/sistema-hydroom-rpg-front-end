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
import { PontosNivelComponent } from './pontos-nivel/pontos-nivel.component';
import { ClasseHabilidadesComponent } from './classe-habilidades/classe-habilidades.component';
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

registrarInputs(ClasseHabilidadesComponent, ['classeId', 'jogoId', 'classes']);
registrarOutputs(ClasseHabilidadesComponent, ['totalMudou']);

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
  };

  const result = await render(ClassesConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(ClassesConfigComponent, {
        remove: { imports: [BaseConfigTableComponent, ClasseEquipInicialComponent, DinheiroInicialComponent, PontosNivelComponent] },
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
  const abrir = async (secao: string, item: unknown = classe) => {
    comp.openDrawer(item);
    if (secao !== 'dados') comp.alternarSecao(secao, true);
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
    await t.abrir('vantagens');
    t.comp.todasVantagens.set([
      { id: 7, nome: 'o Teimoso', tipoVantagem: 'TITULO' },
      { id: 8, nome: 'Ataque', tipoVantagem: 'VANTAGEM' },
    ]);
    await t.atualizar();
    const seletor = t.fixture.debugElement
      .queryAll(By.directive(Select))
      .find((d) => d.nativeElement.querySelector('#vantagem-id'))!;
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
    ['dados', 'config.ordemExibicao'],
    ['bonus', 'config.classe.bonus'],
    ['aptidoes', 'config.classe.aptidoes'],
    ['pontos', 'config.classe.pontos'],
    ['vantagens', 'config.classe.vantagens'],
  ] as const)('o "?" de %s abre o texto pelo toque', async (secao, chave) => {
    const { abrir, comp, atualizar } = await montar();
    await abrir(secao);
    if (secao === 'dados') {
      comp.alternarSecao('opcoes', true);
      await atualizar();
    }

    expect(await tocarNaAjuda(chave, atualizar)).toContain(preencher(AJUDA[chave].texto, {}));
  });

  it('seções vêm recolhidas e dizem o efeito de estarem vazias', async () => {
    const { abrir, comp } = await montar();
    comp.items.set([{ ...classe, bonusConfig: [], aptidaoBonus: [] }]);
    await abrir('dados');

    expect(document.querySelectorAll('p-tabs').length).toBe(0);
    expect(texto()).toContain('Bônus por nível (0): a classe não soma bônus');
    expect(texto()).toContain('Aptidões (0): sem bônus em aptidões');
    expect(texto()).toContain('Pontos por nível (0): só os da tabela de níveis');
    expect(texto()).toContain('Vantagens iniciais (0): nenhuma de graça');
    expect(texto()).toContain('Habilidades (0): nenhuma só desta classe');
    expect(document.querySelectorAll('.p-fieldset-collapsed').length).toBe(8);
    expect(document.querySelector('app-classe-equip-inicial')).toBeNull();
  });

  it('ao reabrir, as seções voltam recolhidas', async () => {
    const { abrir, comp, atualizar } = await montar();
    await abrir('bonus');
    expect(comp.aberta('bonus')).toBe(true);

    comp.closeDrawer();
    comp.openDrawer();
    await atualizar();

    expect(comp.aberta('bonus')).toBe(false);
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
    comp.form.patchValue({ nome: 'Mago', ordemExibicao: 2 });

    fireEvent.click(screen.getByRole('button', { name: /Salvar e criar outro/ }));
    await atualizar();

    expect(service.createItem).toHaveBeenCalledWith(expect.objectContaining({ nome: 'Mago' }));
    expect(comp.drawerVisible()).toBe(true);
    expect(comp.editMode()).toBe(false);
    expect(comp.form.value).toEqual({ nome: '', descricao: '', ordemExibicao: 3 });
    expect(document.activeElement?.id).toBe('nome');

    comp.closeDrawer();
    comp.openDrawer(classe);
    await atualizar();
    expect(screen.queryByRole('button', { name: /Salvar e criar outro/ })).toBeNull();
  });

  it('"Criar Classe" mantém o diálogo aberto e abre os bônus, como antes', async () => {
    const { comp, atualizar } = await montar();
    comp.openDrawer();
    await atualizar();
    comp.form.patchValue({ nome: 'Mago' });

    fireEvent.click(screen.getByRole('button', { name: /Criar Classe/ }));
    await atualizar();

    expect(comp.drawerVisible()).toBe(true);
    expect(comp.editMode()).toBe(true);
    expect(comp.aberta('bonus')).toBe(true);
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
      await tela.abrir('bonus');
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
      comp.alternarSecao('bonus', false);

      comp.save();
      await atualizar();

      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.warning.mock.calls[0][0]).toContain('falta adicionar: Bônus');
      expect(comp.selectedBonusId()).toBe(2);
      expect(comp.aberta('bonus')).toBe(true);
    });

    it('o X pergunta antes, e recusar mantém o diálogo e o valor', async () => {
      const { comp, pergunta, atualizar } = await preencher();

      document.querySelector<HTMLButtonElement>('.p-dialog-close-button')!.click();
      await atualizar();

      expect(pergunta).toHaveBeenCalled();
      expect(comp.drawerVisible()).toBe(true);
      expect(comp.selectedBonusId()).toBe(2);
      expect(document.getElementById('bonus-id')).not.toBeNull();
    });

    it('"Fechar" pergunta e só descarta quando confirmado', async () => {
      const { comp, pergunta } = await preencher();

      fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
      expect(comp.drawerVisible()).toBe(true);

      pergunta.mock.calls[0][0].accept!();
      expect(comp.drawerVisible()).toBe(false);
    });

    it('pontos digitados no app-pontos-nivel também contam', async () => {
      const { comp, atualizar } = await montar();
      comp.openDrawer(classe);
      await atualizar();
      expect(comp.pendencias()).toEqual([]);
      comp.pontosNivel = { temPendencia: () => true };

      expect(comp.pendencias()).toEqual([{ secao: 'pontos', nome: 'Pontos por nível' }]);
    });

    it('dinheiro inicial não salvo também avisa, e diz o botão certo', async () => {
      const { comp, service, abrir, atualizar, fixture } = await montar();
      await abrir('equipamentos');
      const toast = fixture.componentRef.injector.get(ToastService) as unknown as { warning: ReturnType<typeof vi.fn> };
      service.updateItem.mockReturnValue(of(classe));
      comp.dinheiroInicial = { temPendencia: () => true };
      expect(comp.pendencias()).toEqual([{ secao: 'dinheiro', nome: 'Dinheiro inicial' }]);

      comp.save();
      await atualizar();

      expect(toast.warning.mock.calls[0][0]).toContain('falta salvar: Dinheiro inicial. Toque em "Salvar dinheiro inicial" na seção.');
    });

    it('sem pendência, fecha direto', async () => {
      const { comp, abrir, confirmacao } = await montar();
      await abrir('dados');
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

  it('equipamentos iniciais dizem o efeito de estarem vazios', async () => {
    const { abrir } = await montar();
    await abrir('dados');

    expect(texto()).toContain('Equipamentos iniciais (0): a classe não entrega itens');
  });

  it('a ordem de exibição só aceita inteiro', async () => {
    const { abrir, fixture } = await montar();
    await abrir('opcoes');

    const campo = fixture.debugElement
      .queryAll(By.directive(InputNumber))
      .map((d) => d.componentInstance as InputNumber)
      .find((c) => c.inputId === 'ordemExibicao')!;
    expect(campo.maxFractionDigits).toBe(0);
  });

  it('campos em que se digita não têm setas pequenas demais para o toque', async () => {
    const { abrir } = await montar();
    await abrir('bonus');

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
    await abrir('dados');

    expect(container.querySelector('app-page-header')).toBeNull();
    expect(screen.queryByLabelText('Ativo')).toBeNull();
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('deixa Salvar no rodapé do diálogo', async () => {
    const { abrir } = await montar();
    await abrir('dados');

    expect(document.querySelector('.p-dialog-footer')?.textContent).toContain('Salvar');
  });

  it('diz o que falta cadastrar e leva até lá', async () => {
    const { abrir } = await montar();
    await abrir('bonus', { ...classe, bonusConfig: [] });

    expect(texto()).toContain('Este jogo ainda não tem bônus');
    expect(screen.getByRole('link', { name: 'Cadastrar bônus' }).getAttribute('href')).toBe(
      '/mestre/config/bonus',
    );
  });

  it('diz quando tudo já foi adicionado', async () => {
    const { abrir } = await montar({ bonus: [{ id: 2, nome: 'B.B.A' }] });
    await abrir('bonus');

    expect(texto()).toContain('Todos os bônus do jogo já estão nesta classe');
  });

  it.each([
    ['removeClasseBonus', 10],
    ['removeClasseAptidaoBonus', 20],
  ])('%s pergunta antes de remover', async (metodo, id) => {
    const { abrir, comp, api, confirmacao } = await montar();
    await abrir('bonus');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    comp[metodo](id);

    expect(api[metodo as 'removeClasseBonus']).not.toHaveBeenCalled();
    pergunta.mock.calls[0][0].accept!();
    expect(api[metodo as 'removeClasseBonus']).toHaveBeenCalledWith(1, id);
  });

  it('falha ao carregar vantagens da classe oferece tentar de novo', async () => {
    const { abrir, api } = await montar();
    api.listClasseVantagensPreDefinidas.mockReturnValue(throwError(() => ({ status: 500 })));
    await abrir('vantagens');

    expect(screen.getByRole('button', { name: /Tentar novamente/ })).toBeTruthy();
    expect(texto()).not.toContain('Nenhuma vantagem pré-definida');
  });

  it('edita os pontos de um nível, como na raça', async () => {
    const { comp, api, abrir } = await montar();
    await abrir('pontos');
    const dto = { nivel: 1, pontosAtributo: 2, pontosVantagem: 1 };

    comp.salvarPontos({ id: 7, dto });

    expect(api.updateClassePontosConfig).toHaveBeenCalledWith(1, 7, dto);
  });

  it('vantagens carregando não parecem lista vazia', async () => {
    const { abrir, api } = await montar();
    api.listClasseVantagensPreDefinidas.mockReturnValue(new Subject());
    await abrir('vantagens');

    expect(texto()).not.toContain('Nenhuma vantagem pré-definida');
  });

  it('bônus de aptidão apagado não pode ser adicionado', async () => {
    const { abrir, comp, api, atualizar } = await montar();
    await abrir('aptidoes');
    comp.selectedAptidaoId.set(6);
    comp.bonusAptidaoInput.set(null);
    await atualizar();

    const painel = document.getElementById('aptidao-bonus')!.closest('.grid')!;
    expect(painel.querySelector<HTMLButtonElement>('p-button button')!.disabled).toBe(true);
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

  it('classe nova pede para salvar antes', async () => {
    const t = await montar();
    t.comp.openDrawer();
    await t.atualizar();

    expect(texto()).toContain('Salve a classe primeiro');
  });

  it('classe salva mostra a seção com as habilidades dela', async () => {
    const t = await montar();
    t.api.listHabilidades.mockReturnValue(of([{ id: 5, nome: 'Golpe Firme', classeIds: [1], nivelMinimo: 1 }]));
    await t.abrir('habilidades');

    expect(t.api.listHabilidades).toHaveBeenCalledWith(10);
    expect(texto()).toContain('Habilidades (1)');
    expect(texto()).toContain('Golpe Firme');
  });
});
