import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
/**
 * Tela de Raças com o template real (sem a tabela e o filho, que têm spec próprio).
 */
import { fireEvent, render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { Select } from 'primeng/select';
import { By } from '@angular/platform-browser';
import { ConfirmationService } from 'primeng/api';

import { RacasConfigComponent } from './racas-config.component';
import { digitar } from '@shared/altura/digitar.testing';
import { DinheiroInicialComponent } from '../dinheiro-inicial/dinheiro-inicial.component';
import { PontosNivelComponent } from '../classes-config/pontos-nivel/pontos-nivel.component';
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
  };

  const result = await render(RacasConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(RacasConfigComponent, {
        remove: { imports: [BaseConfigTableComponent, ClasseEquipInicialComponent, DinheiroInicialComponent, PontosNivelComponent] },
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
    if (aba !== 'dados') comp.alternarSecao(aba, true);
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

  it('(FE-70) faixa de altura em centímetros vira metros; o peso não muda', async () => {
    const { comp, abrir, atualizar } = await montar();
    await abrir('aparencia');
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
    ['opcoes', 'config.ordemExibicao'],
    ['bonus', 'config.raca.bonusAtributo'],
    ['classes', 'config.raca.classesPermitidas'],
    ['pontos', 'config.raca.pontos'],
    ['vantagens', 'config.raca.vantagens'],
  ] as const)('o "?" de %s abre o texto pelo toque', async (secao, chave) => {
    const { abrir, atualizar } = await montar();
    await abrir(secao);

    expect(await tocarNaAjuda(chave, atualizar)).toContain(preencher(AJUDA[chave].texto, {}));
  });

  it('seções vêm recolhidas, dizem o efeito de vazias e voltam assim ao reabrir', async () => {
    const { abrir, comp, atualizar } = await montar();
    comp.items.set([{ ...raca, bonusAtributos: [], classesPermitidas: [] }]);
    await abrir('dados');

    expect(texto()).toContain('Classes permitidas (0): todas');
    expect(texto()).toContain('Bônus em atributos (0): não altera atributos');
    expect(document.querySelectorAll('.p-fieldset-collapsed').length).toBe(8);

    const legenda = [...document.querySelectorAll<HTMLElement>('.p-fieldset-legend button')].find((b) =>
      b.textContent?.includes('Classes permitidas'),
    )!;
    legenda.click();
    await atualizar();
    expect(comp.aberta('classes')).toBe(true);

    comp.closeDrawer();
    comp.openDrawer();
    expect(comp.aberta('classes')).toBe(false);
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
    comp.form.patchValue({ nome: 'Anão', ordemExibicao: 2 });

    fireEvent.click(screen.getByRole('button', { name: /Salvar e criar outro/ }));
    await atualizar();

    expect(service.createItem).toHaveBeenCalled();
    expect(comp.editMode()).toBe(false);
    expect(comp.form.value).toEqual({ nome: '', descricao: '', ordemExibicao: 3 });
    expect(document.activeElement?.id).toBe('nome');
  });

  it('não tem o campo Ativo', async () => {
    const { abrir, comp } = await montar();
    await abrir('dados');

    expect(screen.queryByLabelText('Ativo')).toBeNull();
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('penalidade é digitada com botões: o teclado do iOS não tem sinal de menos', async () => {
    const { abrir } = await montar();
    await abrir('bonus');

    expect(document.querySelector('.p-inputnumber-horizontal')).toBeTruthy();
  });

  it('diz o que falta cadastrar e leva até lá', async () => {
    const { abrir } = await montar();
    await abrir('classes');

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
    await abrir('bonus');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
    const remover = api[chamada as 'removeRacaBonusAtributo'];

    comp[metodo](id);

    expect(remover).not.toHaveBeenCalled();
    pergunta.mock.calls[0][0].accept!();
    expect(remover).toHaveBeenCalledWith(1, id);
  });

  it('valor de atributo apagado não pode ser adicionado', async () => {
    const { abrir, comp, api, atualizar } = await montar();
    await abrir('bonus');
    comp.selectedAtributoId.set(5);
    comp.bonusValor.set(null);
    await atualizar();

    const painel = document.getElementById('atributo-bonus')!.closest('.grid')!;
    const botoes = painel.querySelectorAll<HTMLButtonElement>('p-button button');
    expect(botoes[botoes.length - 1].disabled).toBe(true);
    comp.addRacaBonus();
    expect(api.addRacaBonusAtributo).not.toHaveBeenCalled();
  });

  it('classe escolhida e não adicionada: avisa ao fechar e mantém o valor', async () => {
    const { comp, abrir, confirmacao } = await montar();
    await abrir('classes');
    comp.selectedClasseId.set(7);
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(pergunta.mock.calls[0][0].message).toContain('Classes permitidas');
    expect(comp.drawerVisible()).toBe(true);
    expect(comp.selectedClasseId()).toBe(7);
  });

  it('dinheiro inicial não salvo avisa ao fechar', async () => {
    const { comp, abrir, confirmacao } = await montar();
    await abrir('equipamentos');
    comp.dinheiroInicial = { temPendencia: () => true };
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(pergunta.mock.calls[0][0].message).toBe('Você não salvou: Dinheiro inicial. Fechar mesmo assim?');
    expect(pergunta.mock.calls[0][0].header).toBe('Não foi salvo');
    expect(comp.drawerVisible()).toBe(true);
  });

  it.each([
    [false, 'falta salvar: Dinheiro inicial. Toque em "Salvar dinheiro inicial" na seção.'],
    [true, 'falta salvar: Dinheiro inicial, Aparência. Toque em "Salvar dinheiro inicial" e "Salvar aparência" na seção.'],
  ])('salvar com dinheiro pendente diz o botão que grava (aparência junto: %s)', async (comAparencia, esperado) => {
    const { comp, service, abrir, atualizar, fixture } = await montar();
    await abrir('equipamentos');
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
    await abrir('aparencia');

    const rotulos = [...document.querySelectorAll('label[for^="raca-"]')]
      .map((l) => l.textContent!.trim());

    expect(rotulos.slice(0, 6)).toEqual([
      'Altura mínima', 'Altura máxima',
      'Idade mínima', 'Idade máxima',
      'Peso mínimo', 'Peso máximo',
    ]);
  });

  describe('equipamentos iniciais', () => {
    const legendas = () => [...document.querySelectorAll('.p-fieldset-legend')].map((l) => l.textContent!.trim());
    const filho = () =>
      document.querySelector('app-classe-equip-inicial') as unknown as { donoId: number; jogoId: number } | null;

    it('só aparece com a raça já criada e conta o que ela entrega', async () => {
      const { comp, api, abrir, atualizar } = await montar();
      comp.openDrawer();
      await atualizar();
      expect(texto()).not.toContain('Equipamentos iniciais');
      expect(api.listEquipamentosIniciais).not.toHaveBeenCalled();

      await abrir('dados');
      expect(api.listEquipamentosIniciais).toHaveBeenCalledWith('raca', 1);
      expect(legendas()).toContain('Equipamentos iniciais (0): a raça não entrega itens');
      expect(legendas().indexOf('Equipamentos iniciais (0): a raça não entrega itens'))
        .toBe(legendas().findIndex((l) => l.startsWith('Vantagens iniciais')) + 1);
      expect(filho()).toBeNull();
    });

    it('aberta, entrega a raça ao componente do kit e a legenda acompanha', async () => {
      const { comp, abrir, atualizar } = await montar();
      await abrir('equipamentos');

      expect((filho() as unknown as Element).getAttribute('dono')).toBe('raca');
      expect(filho()).toMatchObject({ donoId: 1, jogoId: 10 });
      comp.totalEquipamentos.set(2);
      await atualizar();
      expect(legendas().some((l) => l.startsWith('Equipamentos iniciais (2)'))).toBe(true);
    });

    it('trocar de raça zera a contagem, e a resposta atrasada não vale', async () => {
      const { comp, api, atualizar } = await montar();
      const primeira = new Subject<unknown[]>();
      const segunda = new Subject<unknown[]>();
      api.listEquipamentosIniciais.mockReturnValueOnce(primeira).mockReturnValueOnce(segunda);

      comp.openDrawer(comp.items()[0]);
      comp.openDrawer({ ...raca, id: 2, nome: 'Anão' });
      primeira.next([{}, {}, {}]);
      await atualizar();

      expect(comp.totalEquipamentos()).toBeNull();
      expect(legendas()).toContain('Equipamentos iniciais');
      segunda.next([{}]);
      expect(comp.totalEquipamentos()).toBe(1);
    });

    it('raça recém-criada já pede a contagem', async () => {
      const { comp, api, atualizar } = await montar();
      comp.openDrawer();
      comp.form.patchValue({ nome: 'Anão' });
      comp.save();
      await atualizar();

      expect(api.listEquipamentosIniciais).toHaveBeenCalledWith('raca', 2);
    });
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
