import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { Observable, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { FichaVantagensTabComponent } from './ficha-vantagens-tab.component';
import { StepVantagensComponent } from '../../../ficha-form/steps/step-vantagens/step-vantagens.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { registrarProgressao } from '@shared/components/progressao/progressao.testing';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { registrarInputs, registrarOutputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { FonteDetalheService } from '@shared/components/detalhe/fonte-detalhe.service';
import { gavetaAberta, registrarGaveta } from '@shared/components/detalhe/detalhe.testing';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ToastService } from '@services/toast.service';
import { FichaVantagemResponse, VantagemDisponivel } from '@core/models/ficha.model';
import { registrarPlacar } from '@shared/components/barra-saldo/placar.testing';

registrarPlacar();

registrarGaveta();
registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarProgressao();
registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
registrarOutputs(EmptyStateComponent, ['action']);

@Component({ selector: 'app-step-vantagens', standalone: true, template: 'passo de vantagens' })
class VantagensFalsas {
  fichaId = input<number>();
  jogoId = input<number>();
  pontosDisponiveis = input<number>();
  pontosAtualizados = output<number>();
  comprando = output<boolean>();
}
registrarInputs(VantagensFalsas, ['fichaId', 'jogoId', 'pontosDisponiveis']);
registrarOutputs(VantagensFalsas, ['pontosAtualizados', 'comprando']);

const config = (id: number, nome: string, extra: Record<string, unknown> = {}) => ({
  id,
  nome,
  categoriaNome: 'Treinamento',
  nivelMaximo: 5,
  descricao: `Descrição de ${nome}`,
  descricaoEfeito: `Efeito de ${nome}`,
  tipoVantagem: 'VANTAGEM',
  ...extra,
});

const minha = (id: number, nome: string, extra: Record<string, unknown> = {}): FichaVantagemResponse =>
  ({
    id: 100 + id,
    vantagemConfigId: id,
    nomeVantagem: nome,
    nivelAtual: 1,
    nivelMaximo: 5,
    custoPago: 4,
    ...extra,
  }) as FichaVantagemResponse;

const situacao = (id: number, extra: Partial<VantagemDisponivel> = {}): VantagemDisponivel => ({
  vantagemConfigId: id,
  nivelAtual: 1,
  nivelMaximo: 5,
  custoProximoNivel: 2,
  podeComprar: true,
  motivos: [],
  ...extra,
});

interface Cenario {
  compradas?: FichaVantagemResponse[];
  disponiveis?: VantagemDisponivel[];
  configs?: unknown[];
  saldo?: number;
  mestre?: boolean;
  podeEditar?: boolean;
  carga?: () => Observable<FichaVantagemResponse[]>;
  ativa?: boolean;
  status?: string;
  /** Ids que a raça e a classe da ficha dão; 'erro' falha a leitura */
  daRaca?: number[] | 'erro';
  daClasse?: number[] | 'erro';
}

const predefinidas = (ids: number[] | 'erro' = []) =>
  vi.fn(() => (ids === 'erro' ? throwError(() => new Error('falhou')) : of(ids.map((vantagemConfigId) => ({ vantagemConfigId })))));
const RACA_E_CLASSE = { racaId: 3, racaNome: 'Atlas', classeId: 4, classeNome: 'Guerreiro' };

async function montar(cenario: Cenario = {}) {
  const compradas = cenario.compradas ?? [minha(1, 'Combate Ofensivo')];
  const fichasApi = {
    getFicha: vi.fn(() => of({ ...RACA_E_CLASSE, id: 42, jogoId: 7, nome: 'Aria', isNpc: false, status: cenario.status ?? 'ATIVA' })),
    comprarVantagem: vi.fn(() => of(compradas[0])),
    getFichaResumo: vi.fn(() => of({ pontosVantagemDisponiveis: cenario.saldo ?? 2 })),
    listVantagens: vi.fn(cenario.carga ?? (() => of(compradas))),
    listarVantagensDisponiveis: vi.fn(() => of(cenario.disponiveis ?? [situacao(1)])),
    aumentarNivelVantagem: vi.fn(() => of(compradas[0])),
    baixarNivelVantagem: vi.fn(() => of(compradas[0])),
    revogarVantagem: vi.fn(() => of(undefined)),
    concederInsolitus: vi.fn(() => of(compradas[0])),
  };
  const configs = cenario.configs ?? [config(1, 'Combate Ofensivo')];
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };

  TestBed.overrideComponent(FichaVantagensTabComponent, {
    remove: { imports: [StepVantagensComponent] },
    add: { imports: [VantagensFalsas] },
  });
  const { fixture } = await render(FichaVantagensTabComponent, {
    detectChangesOnRender: false,
    providers: [
      provideRouter([]),
      { provide: FichasApiService, useValue: fichasApi },
      {
        provide: ConfigApiService,
        useValue: {
          listVantagens: vi.fn(() => of(configs)),
          listRacaVantagensPreDefinidas: predefinidas(cenario.daRaca),
          listClasseVantagensPreDefinidas: predefinidas(cenario.daClasse),
        },
      },
      { provide: FonteDetalheService, useValue: { regras: () => of(null) } },
      { provide: ToastService, useValue: toast },
      { provide: MessageService, useValue: { add: vi.fn(), clear: vi.fn() } },
    ],
  });
  const comp = fixture.componentInstance;
  const alteradas = vi.fn();
  comp.vantagensAlteradas.subscribe(alteradas);
  setInput(comp, 'fichaId', 42);
  setInput(comp, 'jogoId', 7);
  setInput(comp, 'isMestre', cenario.mestre ?? false);
  setInput(comp, 'podeAumentarNivel', cenario.podeEditar ?? true);
  setInput(comp, 'ativa', cenario.ativa ?? true);

  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();

  const confirmacoes: Confirmation[] = [];
  const confirmacao = fixture.debugElement.injector.get(ConfirmationService);
  vi.spyOn(confirmacao, 'confirm').mockImplementation((c) => {
    confirmacoes.push(c);
    return confirmacao;
  });

  // A gaveta só monta o conteúdo depois de um ciclo
  const clicar = async (nome: string | RegExp) => {
    const alvo = await vi.waitFor(() => {
      fixture.detectChanges();
      return screen.getByRole('button', { name: nome });
    });
    alvo.click();
    await atualizar();
  };
  return { fixture, comp, fichasApi, toast, alteradas, confirmacoes, clicar, atualizar, setInput };
}

const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;

describe('FichaVantagensTabComponent', () => {
  it('lista por categoria com nível e efeito, e mostra o saldo', async () => {
    await montar();
    expect(screen.getByText('Treinamento')).toBeTruthy();
    expect(document.body.textContent!.replace(/\s+/g, ' ')).toMatch(/nível 1 de 5/i);
    expect(screen.getByText('Efeito de Combate Ofensivo')).toBeTruthy();
    expect(screen.getByTestId('saldo').textContent).toContain('2');
  });

  it('não carrega enquanto a aba não foi aberta', async () => {
    const { fichasApi } = await montar({ ativa: false });
    expect(fichasApi.listVantagens).not.toHaveBeenCalled();
  });

  it('saldo 2 e próximo nível custando 2: "Subir" habilitado mesmo com 4 já pagos', async () => {
    const { clicar, confirmacoes, fichasApi, alteradas, atualizar } = await montar();
    await clicar(/Combate Ofensivo/);
    await vi.waitFor(() => expect(botao('Subir para o nível 2 (2 pts)').disabled).toBe(false));
    await clicar('Subir para o nível 2 (2 pts)');
    expect(confirmacoes[0].message).toBe('Subir Combate Ofensivo por 2 pontos? Restam 0 depois. Só o Mestre pode desfazer.');
    confirmacoes[0].accept!();
    await atualizar();
    expect(fichasApi.aumentarNivelVantagem).toHaveBeenCalledWith(42, 101);
    expect(alteradas).toHaveBeenCalled();
  });

  it('sem saldo para o próximo nível: botão travado e o motivo escrito', async () => {
    const { clicar } = await montar({ saldo: 1 });
    await clicar(/Combate Ofensivo/);
    await vi.waitFor(() => expect(botao('Subir para o nível 2 (2 pts)').disabled).toBe(true));
    expect(screen.getByText('Falta 1 ponto.')).toBeTruthy();
  });

  it('usa os motivos do servidor quando ele diz que não pode', async () => {
    const { clicar } = await montar({
      disponiveis: [situacao(1, { podeComprar: false, motivos: ['Requer Força 5'] })],
    });
    await clicar(/Combate Ofensivo/);
    await vi.waitFor(() => expect(botao('Subir para o nível 2 (2 pts)').disabled).toBe(true));
    expect(screen.getByText('Requer Força 5')).toBeTruthy();
  });

  it('sem saldo, "Comprar vantagem" fica desabilitado com o motivo', async () => {
    await montar({ saldo: 0 });
    expect(botao('Comprar vantagem').disabled).toBe(true);
    expect(screen.getByText('Sem pontos de vantagem. Eles chegam ao subir de nível.')).toBeTruthy();
  });

  it('"Comprar vantagem" abre o passo de vantagens', async () => {
    const { clicar } = await montar();
    await clicar('Comprar vantagem');
    expect(screen.getByText('passo de vantagens')).toBeTruthy();
  });

  it('(FE-206) cada linha diz o gasto e o próximo passo, e "Posso subir agora" filtra', async () => {
    const { atualizar } = await montar({
      carga: () => of([minha(1, 'Combate Ofensivo'), minha(2, 'Ambidestria', { nivelAtual: 5 })]),
      configs: [config(1, 'Combate Ofensivo'), config(2, 'Ambidestria')],
    });
    const proximos = () => screen.getAllByTestId('proximo').map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(proximos()).toEqual(expect.arrayContaining(['Subir custa 2', 'Nível máximo']));

    [...document.querySelectorAll<HTMLElement>('p-togglebutton, p-togglebutton button')]
      .find((b) => b.textContent!.includes('Posso subir agora'))!.click();
    await atualizar();
    expect(proximos()).toEqual(['Subir custa 2']);
  });

  it('saldo negativo é explicado', async () => {
    await montar({ saldo: -2 });
    expect(screen.getByTestId('saldo').textContent).toContain('2 a mais');
  });

  it('jogador não revoga nem concede', async () => {
    const { clicar } = await montar();
    await clicar(/Combate Ofensivo/);
    expect(screen.queryByRole('button', { name: 'Revogar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Conceder Insólitus' })).toBeNull();
  });

  it('Mestre revoga depois de confirmar, com o nome do personagem', async () => {
    const { clicar, confirmacoes, fichasApi, alteradas, atualizar } = await montar({ mestre: true });
    await clicar(/Combate Ofensivo/);
    await clicar('Revogar');
    expect(confirmacoes[0].message).toBe('Revogar Combate Ofensivo de Aria?');
    expect(fichasApi.revogarVantagem).not.toHaveBeenCalled();
    confirmacoes[0].accept!();
    await atualizar();
    expect(fichasApi.revogarVantagem).toHaveBeenCalledWith(42, 101);
    expect(alteradas).toHaveBeenCalled();
  });

  it('Mestre concede Insólitus que a ficha ainda não tem', async () => {
    const { clicar, fichasApi, alteradas, atualizar } = await montar({
      mestre: true,
      configs: [config(1, 'Combate Ofensivo'), config(9, 'Visão no escuro', { tipoVantagem: 'INSOLITUS' })],
    });
    await clicar('Conceder Insólitus');
    expect(botao('Conceder').disabled).toBe(true);
    fireEvent.click(screen.getByText('Visão no escuro'));
    await atualizar();
    await clicar('Conceder');
    expect(fichasApi.concederInsolitus).toHaveBeenCalledWith(42, 9);
    expect(alteradas).toHaveBeenCalled();
  });

  it('Conceder Insólitus: o detalhe abre por cima e devolve a busca e a escolha', async () => {
    const insolitus = (id: number, nome: string) => config(id, nome, { tipoVantagem: 'INSOLITUS' });
    const t = await montar({ mestre: true, configs: [insolitus(8, 'Visão distante'), insolitus(9, 'Visão no escuro'), insolitus(10, 'Voo')] });
    await t.clicar('Conceder Insólitus');
    fireEvent.input(screen.getByLabelText('Buscar Insólitus'), { target: { value: 'visao' } });
    await t.atualizar();
    fireEvent.click(screen.getByText('Visão distante'));
    await t.atualizar();
    await t.clicar('Detalhes de Visão no escuro');
    await vi.waitFor(() => { t.fixture.detectChanges(); expect(gavetaAberta.titulo()).toBe('Visão no escuro'); });
    expect(gavetaAberta.texto()).toContain('Descrição de Visão no escuro');
    expect(gavetaAberta.texto()).toContain('Efeito de Visão no escuro');
    // Anterior e próximo andam pelo que a busca deixou
    expect(gavetaAberta.texto()).toContain('2 de 2');

    gavetaAberta.tocar('Fechar');
    await t.atualizar();
    expect((screen.getByLabelText('Buscar Insólitus') as HTMLInputElement).value).toBe('visao');
    await t.clicar('Conceder');
    expect(t.fichasApi.concederInsolitus).toHaveBeenCalledWith(42, 8);
  });

  it('Insólitus aparece à parte, como dado pelo Mestre, sem "Subir"', async () => {
    const { clicar } = await montar({
      compradas: [minha(9, 'Visão no escuro', { tipoVantagem: 'INSOLITUS', custoPago: 0 })],
      configs: [config(9, 'Visão no escuro', { tipoVantagem: 'INSOLITUS' })],
      disponiveis: [],
    });
    expect(screen.getByText('Insólitus')).toBeTruthy();
    expect(screen.getByText('Dado pelo Mestre')).toBeTruthy();
    await clicar(/Visão no escuro/);
    expect(screen.queryByRole('button', { name: /Subir/ })).toBeNull();
  });

  it('vantagem excluída da configuração é marcada e não sobe', async () => {
    const { clicar } = await montar({ configs: [] });
    expect(screen.getByText('Combate Ofensivo (excluído)')).toBeTruthy();
    await clicar(/Combate Ofensivo/);
    expect(screen.queryByRole('button', { name: /Subir/ })).toBeNull();
  });

  it('mostra a exclusividade e avisa quando saiu do perfil', async () => {
    await montar({
      disponiveis: [situacao(1, { exclusivaDe: { racas: ['Elfo'], classes: ['Mago'] }, irregular: true, foraDoPerfil: true })],
    });
    expect(screen.getByText(/Exclusiva: Elfo \+ Mago/)).toBeTruthy();
    expect(screen.getByText(/Saiu do perfil do personagem/)).toBeTruthy();
  });

  it('irregular por requisito diz o que falta, sem falar em concluir nem em remover', async () => {
    const t = await montar({
      disponiveis: [situacao(1, { irregular: true, foraDoPerfil: false, motivos: ['Requer 1 ascensão (você tem 0)'] })],
    });
    const frase = 'Requer 1 ascensão (você tem 0). Você continua com ela, mas não sobe de nível até cumprir.';
    expect(screen.getByText(frase)).toBeTruthy();
    expect(screen.queryByText(/impede a conclusão/)).toBeNull();
    expect(t.fixture).toBeTruthy();
  });

  it('o Mestre lê o requisito sobre o personagem (FE-232)', async () => {
    await montar({
      mestre: true,
      disponiveis: [situacao(1, { irregular: true, foraDoPerfil: false, motivos: ['Requer nível 5 (você está no 1)'] })],
    });
    expect(screen.getByText(
      'Requer nível 5 (o personagem está no 1). O personagem continua com ela, mas não sobe de nível até cumprir.',
    )).toBeTruthy();
  });

  it('vazio e erro', async () => {
    await montar({ compradas: [] });
    expect(screen.getByText('Nenhuma vantagem ainda')).toBeTruthy();
  });

  it('falha ao carregar oferece tentar de novo', async () => {
    const { clicar, fichasApi } = await montar({ carga: () => throwError(() => new Error('x')) });
    await clicar('Tentar novamente');
    expect(fichasApi.listVantagens).toHaveBeenCalledTimes(2);
  });

  it('depois de subir, o botão só libera quando a releitura termina', async () => {
    const releitura = new Subject<FichaVantagemResponse[]>();
    let leituras = 0;
    const { clicar, confirmacoes, atualizar } = await montar({
      carga: () => (leituras++ === 0 ? of([minha(1, 'Combate Ofensivo')]) : releitura),
    });
    await clicar(/Combate Ofensivo/);
    await clicar('Subir para o nível 2 (2 pts)');
    confirmacoes[0].accept!();
    await atualizar();
    expect(botao('Subir para o nível 2 (2 pts)').disabled).toBe(true);

    releitura.next([minha(1, 'Combate Ofensivo', { nivelAtual: 2 })]);
    releitura.complete();
    await atualizar();
    expect(botao('Subir para o nível 3 (2 pts)').disabled).toBe(false);
  });

  it('comprando: o Esc não fecha o diálogo de compra', async () => {
    const { fixture, clicar, atualizar } = await montar();
    await clicar('Comprar vantagem');
    const passo = fixture.debugElement.query((el) => el.componentInstance instanceof VantagensFalsas);
    (passo.componentInstance as VantagensFalsas).comprando.emit(true);
    await atualizar();
    fireEvent.keyDown(document, { key: 'Escape' });
    await atualizar();
    expect(screen.getByText('passo de vantagens')).toBeTruthy();
  });

  it('depois de subir, relê a lista e mostra o nível novo', async () => {
    let leituras = 0;
    const { clicar, confirmacoes, atualizar } = await montar({
      carga: () => of([minha(1, 'Combate Ofensivo', { nivelAtual: leituras++ === 0 ? 1 : 2 })]),
    });
    await clicar(/Combate Ofensivo/);
    await clicar('Subir para o nível 2 (2 pts)');
    confirmacoes[0].accept!();
    await atualizar();
    expect(document.body.textContent!.replace(/\s+/g, ' ')).toMatch(/nível 2 de 5/i);
  });

  it('confirmar duas vezes com a rede lenta compra um nível só', async () => {
    const { clicar, confirmacoes, fichasApi, atualizar } = await montar();
    fichasApi.aumentarNivelVantagem.mockImplementation(() => new Subject<FichaVantagemResponse>());
    await clicar(/Combate Ofensivo/);
    await clicar('Subir para o nível 2 (2 pts)');
    confirmacoes[0].accept!();
    confirmacoes[0].accept!();
    await atualizar();
    expect(fichasApi.aumentarNivelVantagem).toHaveBeenCalledTimes(1);
  });

  it('recusa do servidor relê e libera o botão', async () => {
    const { clicar, confirmacoes, fichasApi, alteradas, atualizar } = await montar();
    fichasApi.aumentarNivelVantagem.mockImplementation(() => throwError(() => new Error('recusa')));
    await clicar(/Combate Ofensivo/);
    await clicar('Subir para o nível 2 (2 pts)');
    confirmacoes[0].accept!();
    await atualizar();
    expect(fichasApi.listVantagens).toHaveBeenCalledTimes(2);
    expect(botao('Subir para o nível 2 (2 pts)').disabled).toBe(false);
    expect(alteradas).not.toHaveBeenCalled();
  });

  it('comprar no diálogo avisa o pai e relê', async () => {
    const { fixture, clicar, fichasApi, alteradas, atualizar } = await montar();
    await clicar('Comprar vantagem');
    const passo = fixture.debugElement.query((el) => el.componentInstance instanceof VantagensFalsas);
    (passo.componentInstance as VantagensFalsas).pontosAtualizados.emit(0);
    await atualizar();
    expect(alteradas).toHaveBeenCalled();
    expect(fichasApi.listVantagens).toHaveBeenCalledTimes(2);
  });

  it('os grupos alinham com o saldo: sem recuo nas bordas em tela larga', async () => {
    await montar();
    const grade = screen.getByText('Treinamento').closest('section')!.parentElement!;
    expect(grade.classList).toContain('lg:-mx-2');
  });

  describe('dado da vantagem', () => {
    const dado = (extra: Record<string, unknown> = {}) => ({
      nome: 'Dano ofensivo', dado: '1D4', proximoDado: '1D6', proximoNivel: 3,
      proximaVantagem: 'Combate Ofensivo', ...extra,
    });
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');

    it('mostra o dado, o nome e quando sobe', async () => {
      await montar({ compradas: [minha(1, 'Combate Ofensivo', { dados: [dado()] })] });
      expect(texto()).toContain('1D4 · Dano ofensivo');
      expect(texto()).toContain('no nível 3 vira 1D6');
    });

    it('quando quem sobe o dado é outra vantagem, diz qual', async () => {
      await montar({
        compradas: [minha(1, 'Combate Ofensivo', {
          dados: [dado({ proximoDado: '1D5', proximoNivel: 2, proximaVantagem: 'Domínio de Força' })],
        })],
      });
      expect(texto()).toContain('com Domínio de Força nível 2 vira 1D5');
    });

    it('no último dado não promete outro', async () => {
      await montar({
        compradas: [minha(1, 'Combate Ofensivo', {
          dados: [dado({ proximoDado: null, proximoNivel: null, proximaVantagem: null })],
        })],
      });
      expect(texto()).toContain('1D4 · Dano ofensivo');
      expect(texto()).not.toContain('vira');
    });

    it('vantagem sem dado não ganha a linha', async () => {
      await montar({ compradas: [minha(1, 'Combate Ofensivo', { dados: [] })] });
      expect(screen.queryByTestId('dado')).toBeNull();
    });
  });
});

describe('FichaVantagensTabComponent: desvantagens', () => {
  const des = (id: number, nome: string, extra: Record<string, unknown> = {}) =>
    config(id, nome, {
      tipoVantagem: 'DESVANTAGEM',
      pontosDevolvidos: 2,
      permiteEscolhaJogador: false,
      efeitos: [{ id, tipoEfeito: 'BONUS_ATRIBUTO', atributoAlvoNome: 'Força', valorFixo: -1 }],
      ...extra,
    });
  const tida = (id: number, nome: string, extra: Record<string, unknown> = {}) =>
    minha(id, nome, { tipoVantagem: 'DESVANTAGEM', origem: 'MESTRE', custoPago: 0, pontosDevolvidos: 2, ...extra });
  const texto = () => document.body.textContent!.replace(/\s+/g, ' ');

  it('fica num grupo próprio, com etiqueta, efeito em vermelho e os pontos devolvidos', async () => {
    await montar({ compradas: [tida(5, 'Manco')], configs: [des(5, 'Manco')], disponiveis: [situacao(5)] });

    expect(screen.getByRole('heading', { name: 'Desvantagens' })).toBeTruthy();
    expect(texto()).toContain('Desvantagem');
    expect(screen.getByText('−1 Força').style.color).toBe('var(--app-perda)');
    expect(texto()).toContain('Devolveu 2 pontos');
  });

  it('o jogador não vê "Dar desvantagem"', async () => {
    await montar({ configs: [des(5, 'Manco')] });
    expect(screen.queryByRole('button', { name: 'Dar desvantagem' })).toBeNull();
  });

  it('Dar desvantagem: vê uma a uma antes de escolher, e a escolhida depois', async () => {
    const t = await montar({ mestre: true, compradas: [], configs: [des(5, 'Manco'), des(6, 'Míope')], disponiveis: [] });
    const comp = t.comp as unknown as { escolhida: { set(v: number): void; (): number | null } };
    const abriu = (nome: string) => vi.waitFor(() => { t.fixture.detectChanges(); expect(gavetaAberta.titulo()).toBe(nome); });
    await t.clicar('Dar desvantagem');
    await t.clicar('Ver as desvantagens');
    await abriu('Manco');
    gavetaAberta.tocar('Próximo');
    await abriu('Míope');
    expect(comp.escolhida()).toBeNull();
    gavetaAberta.tocar('Fechar');
    await t.atualizar();

    comp.escolhida.set(6);
    await t.atualizar();
    await t.clicar('Ver detalhes');
    await abriu('Míope');
    expect(comp.escolhida()).toBe(6);
  });

  it('o Mestre dá pela compra e a lista é relida', async () => {
    const t = await montar({ mestre: true, compradas: [], configs: [des(5, 'Manco')], disponiveis: [situacao(5)] });
    await t.clicar('Dar desvantagem');
    (t.comp as unknown as { escolhida: { set(v: number): void } }).escolhida.set(5);
    await t.atualizar();
    await t.clicar('Dar');

    expect(t.fichasApi.comprarVantagem).toHaveBeenCalledWith(42, { vantagemConfigId: 5 });
    expect(t.fichasApi.listVantagens).toHaveBeenCalledTimes(2);
    expect(t.alteradas).toHaveBeenCalled();
  });

  it('resposta de um diálogo já fechado não fecha o que está aberto', async () => {
    const t = await montar({ mestre: true, compradas: [], configs: [des(5, 'Manco')], disponiveis: [situacao(5)] });
    const resposta = new Subject<FichaVantagemResponse>();
    t.fichasApi.comprarVantagem.mockReturnValueOnce(resposta);
    const comp = t.comp as unknown as {
      escolhida: { set(v: number): void };
      abrirDesvantagem(): void;
      fecharDesvantagem(): void;
      darDesvantagem(): void;
      dandoAberto(): boolean;
    };
    comp.abrirDesvantagem();
    comp.escolhida.set(5);
    comp.darDesvantagem();
    comp.fecharDesvantagem();
    comp.abrirDesvantagem();

    resposta.next(tida(5, 'Manco'));

    expect(comp.dandoAberto()).toBe(true);
  });

  it('retirar e subir pedem confirmação', async () => {
    const t = await montar({
      mestre: true,
      compradas: [tida(5, 'Manco', { nivelAtual: 1, nivelMaximo: 2 })],
      configs: [des(5, 'Manco', { nivelMaximo: 2 })],
      disponiveis: [situacao(5, { custoProximoNivel: 0 })],
    });
    await t.clicar(/Manco/);
    await t.clicar('Subir para o nível 2');
    expect(t.confirmacoes.at(-1)?.header).toBe('Subir desvantagem');
    await t.clicar('Retirar');
    expect(t.confirmacoes.at(-1)?.header).toBe('Retirar desvantagem');
    t.confirmacoes.at(-1)?.accept?.();
    await t.atualizar();
    expect(t.fichasApi.revogarVantagem).toHaveBeenCalledWith(42, 105);
  });

  it('o jogador retira no rascunho a que escolheu, e não a do Mestre', async () => {
    const t = await montar({
      status: 'RASCUNHO',
      compradas: [tida(5, 'Manco', { origem: 'JOGADOR' })],
      configs: [des(5, 'Manco')],
      disponiveis: [situacao(5)],
    });
    await t.clicar(/Manco/);
    await t.clicar('Retirar');
    expect(t.confirmacoes).toHaveLength(0);
    expect(t.fichasApi.revogarVantagem).toHaveBeenCalledWith(42, 105);
  });

  it('a do Mestre não tem "Retirar" para o jogador', async () => {
    const t = await montar({ status: 'RASCUNHO', compradas: [tida(5, 'Manco')], configs: [des(5, 'Manco')], disponiveis: [situacao(5)] });
    await t.clicar(/Manco/);
    await t.atualizar();
    expect(screen.queryByRole('button', { name: 'Retirar' })).toBeNull();
  });

  it('a que o jogador assumiu é "Escolhida na criação", não "Comprada"', async () => {
    const t = await montar({ compradas: [tida(5, 'Manco', { origem: 'JOGADOR' })], configs: [des(5, 'Manco')], disponiveis: [situacao(5)] });
    await t.clicar(/Manco/);
    expect(texto()).toContain('Escolhida na criação');
    expect(texto()).not.toContain('Comprada');
  });

  it('sem pontos devolvidos, o detalhe não diz "Devolveu 0"', async () => {
    const t = await montar({ compradas: [tida(5, 'Manco', { pontosDevolvidos: 0 })], configs: [des(5, 'Manco')], disponiveis: [situacao(5)] });
    await t.clicar(/Manco/);
    expect(texto()).not.toContain('Devolveu');
  });

  it('subir diz quantos pontos devolve', async () => {
    const t = await montar({
      mestre: true,
      compradas: [tida(5, 'Manco', { nivelMaximo: 2 })],
      configs: [des(5, 'Manco', { nivelMaximo: 2 })],
      disponiveis: [situacao(5, { custoProximoNivel: 0 })],
    });
    await t.clicar(/Manco/);
    await t.clicar('Subir para o nível 2');
    expect(t.confirmacoes.at(-1)?.message).toBe('Subir Manco para o nível 2? Devolve mais 2 pontos.');
  });

  it('retirar sem saldo para devolver avisa que o saldo fica negativo', async () => {
    const t = await montar({ mestre: true, compradas: [tida(5, 'Manco', { pontosDevolvidos: 99 })], configs: [des(5, 'Manco')], disponiveis: [situacao(5)] });
    await t.clicar(/Manco/);
    await t.clicar('Retirar');
    expect(t.confirmacoes.at(-1)?.message).toContain('O saldo de pontos de vantagem ficará negativo.');
  });

  it.each([
    ['repete a conta', '-1 de Força', false],
    ['diz outra coisa', 'Não levanta peso', true],
  ])('descrição do efeito que %s', async (_caso, descricaoEfeito, aparece) => {
    const t = await montar({
      compradas: [tida(5, 'Manco')],
      configs: [des(5, 'Manco', { descricao: null, descricaoEfeito })],
      disponiveis: [situacao(5)],
    });
    expect(texto().includes(descricaoEfeito)).toBe(aparece);
    await t.clicar(/Manco/);
    expect(texto().includes(descricaoEfeito)).toBe(aparece);
    expect(texto().includes('O que dá')).toBe(aparece);
  });
});

describe('FichaVantagensTabComponent: modo de custo', () => {
  it('a ajuda do custo acompanha o modo do jogo', async () => {
    localStorage.setItem('regras:7', JSON.stringify({ desligadas: [], afetaVida: true, porNivel: true }));
    const t = await montar();
    const comp = t.fixture.componentInstance as unknown as { chaveDoCusto: () => string };
    expect(comp.chaveDoCusto()).toBe('vantagens.custoPorNivel');
    localStorage.clear();
  });
});

describe('título fora das vantagens', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('o título dado à ficha não aparece entre as vantagens', async () => {
    await montar({
      compradas: [minha(1, 'Combate Ofensivo'), minha(2, 'o Teimoso', { tipoVantagem: 'TITULO', custoPago: 0 })],
      configs: [config(1, 'Combate Ofensivo'), config(2, 'o Teimoso', { tipoVantagem: 'TITULO' })],
    });
    expect(document.body.textContent).toContain('Combate Ofensivo');
    expect(document.body.textContent).not.toContain('o Teimoso');
  });
});

describe('FichaVantagensTabComponent: de quem veio', () => {
  it.each([
    [{ daRaca: [1] }, 'Da raça Atlas'],
    [{}, 'Da classe ou raça'],
  ])('com %o, o detalhe diz "%s"', async (doadores, texto) => {
    const t = await montar({ compradas: [minha(1, 'Combate Ofensivo', { origem: 'SISTEMA' })], ...doadores });
    await t.clicar(/Combate Ofensivo/);
    expect(document.body.textContent).toContain(texto);
  });

  it('o que o servidor diz vale sobre as duas listas', async () => {
    const t = await montar({
      compradas: [minha(1, 'Combate Ofensivo', { origem: 'SISTEMA', concedidaPor: 'CLASSE' })],
      daRaca: [1],
      daClasse: [1],
    });
    await t.clicar(/Combate Ofensivo/);
    expect(document.body.textContent).toContain('Da classe Guerreiro');
    expect(document.body.textContent).not.toContain('Da raça Atlas');
  });

  it('insólita que veio da raça não diz que o Mestre deu', async () => {
    const t = await montar({
      compradas: [minha(9, 'Visão no escuro', { tipoVantagem: 'INSOLITUS', custoPago: 0, origem: 'SISTEMA' })],
      configs: [config(9, 'Visão no escuro', { tipoVantagem: 'INSOLITUS' })],
      daRaca: [9],
      disponiveis: [],
    });
    expect(screen.getByText('Da raça Atlas')).toBeTruthy();
    await t.clicar(/Visão no escuro/);
    expect(document.body.textContent).not.toContain('Dado pelo Mestre');
  });
});

describe('FichaVantagensTabComponent: criação livre', () => {
  const uma = (extra: Record<string, unknown> = {}) => [minha(1, 'Combate Ofensivo', { origem: 'JOGADOR', nivelAtual: 2, ...extra })];
  const abrir = async (cenario: Cenario) => {
    const t = await montar(cenario);
    await t.clicar(/Combate Ofensivo/);
    return t;
  };

  it('no rascunho subir, baixar e retirar agem no toque, sem toast', async () => {
    const t = await abrir({ status: 'RASCUNHO', compradas: uma() });

    await t.clicar('Subir Combate Ofensivo para o nível 3');
    expect(t.fichasApi.aumentarNivelVantagem).toHaveBeenCalledWith(42, 101);
    await t.clicar('Baixar Combate Ofensivo para o nível 1');
    expect(t.fichasApi.baixarNivelVantagem).toHaveBeenCalledWith(42, 101);
    await t.clicar('Retirar');
    expect(t.fichasApi.revogarVantagem).toHaveBeenCalledWith(42, 101);

    expect(t.confirmacoes).toHaveLength(0);
    expect(t.toast.success).not.toHaveBeenCalled();
    expect(t.alteradas).toHaveBeenCalledTimes(3);
  });

  it('o Mestre baixa em ficha pronta, com confirmação', async () => {
    const t = await abrir({ mestre: true, compradas: uma() });
    await t.clicar('Baixar Combate Ofensivo para o nível 1');

    expect(t.confirmacoes.at(-1)?.message).toBe('Baixar Combate Ofensivo para o nível 1? Devolve os pontos desse nível.');
    expect(t.fichasApi.baixarNivelVantagem).not.toHaveBeenCalled();
    t.confirmacoes.at(-1)?.accept?.();
    await t.atualizar();
    expect(t.fichasApi.baixarNivelVantagem).toHaveBeenCalledWith(42, 101);
  });

  const manco = (extra: Record<string, unknown> = {}) =>
    [minha(5, 'Manco', { tipoVantagem: 'DESVANTAGEM', origem: 'MESTRE', nivelAtual: 2, custoPago: 0, pontosDevolvidos: 4, ...extra })];
  const desManco = [config(5, 'Manco', { tipoVantagem: 'DESVANTAGEM', pontosDevolvidos: 2, efeitos: [] })];

  it.each([
    [4, {}, 'Baixar Manco para o nível 1? Saem 2 pontos.'],
    [1, {}, 'Baixar Manco para o nível 1? Saem 2 pontos. O saldo de pontos de vantagem ficará negativo.'],
    [0, { origem: 'SISTEMA', pontosDevolvidos: 0 }, 'Baixar Manco para o nível 1?'],
  ])('o Mestre baixando desvantagem com saldo %i sabe o que sai', async (saldo, extra, mensagem) => {
    const t = await montar({ mestre: true, saldo, compradas: manco(extra), configs: desManco, disponiveis: [situacao(5)] });
    await t.clicar(/Manco/);
    await t.clicar('Baixar Manco para o nível 1');
    expect(t.confirmacoes.at(-1)?.message).toBe(mensagem);
  });

  it('no rascunho o Mestre só é perguntado quando o saldo vai ficar negativo', async () => {
    const t = await montar({ mestre: true, status: 'RASCUNHO', saldo: 0, compradas: manco(), configs: desManco, disponiveis: [situacao(5)] });
    await t.clicar(/Manco/);
    await t.clicar('Baixar Manco para o nível 1');
    expect(t.fichasApi.baixarNivelVantagem).not.toHaveBeenCalled();
    expect(t.confirmacoes.at(-1)?.message).toContain('ficará negativo');
  });

  it('a desvantagem da classe ou raça não tem [−] para o jogador, e no nível 1 ele lê só "Baixar"', async () => {
    await abrir({ status: 'RASCUNHO', compradas: uma({ nivelAtual: 1 }) });
    expect((screen.getByRole('button', { name: 'Baixar Combate Ofensivo' }) as HTMLButtonElement).disabled).toBe(true);
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    const t = await montar({ status: 'RASCUNHO', compradas: manco({ origem: 'SISTEMA', pontosDevolvidos: 0 }), configs: desManco, disponiveis: [situacao(5)] });
    await t.clicar(/Manco/);
    expect(screen.queryByRole('button', { name: /^Baixar/ })).toBeNull();
  });

  it('o jogador em ficha pronta não tem [−] nem "Retirar"', async () => {
    await abrir({ compradas: uma() });
    expect(screen.queryByRole('button', { name: /^Baixar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retirar' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Subir para o nível 3 (2 pts)' })).toBeTruthy();
  });

  it('a dada pelo Mestre não tem [−] nem "Retirar" para o jogador no rascunho', async () => {
    await abrir({ status: 'RASCUNHO', compradas: uma({ origem: 'MESTRE' }) });
    expect(screen.queryByRole('button', { name: /^Baixar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retirar' })).toBeNull();
  });
});

describe('(FE-189) vantagem que vem de item', () => {
  const doItem = (extra: Record<string, unknown> = {}) =>
    ({ ...minha(1, 'Força Bruta'), id: -12, vantagemConfigId: 12, custoPago: 0, nivelAtual: 2, pelosItens: ['Anel da Força'],
      nivelComprado: null, ...extra }) as FichaVantagemResponse;
  const cenario = (compradas: FichaVantagemResponse[], extra: Cenario = {}): Cenario => ({
    compradas, configs: [config(12, 'Força Bruta'), config(1, 'Reflexos')], disponiveis: [situacao(12), situacao(1)],
    saldo: 9, ...extra,
  });
  const elevada = () => ({ ...minha(1, 'Reflexos'), nivelAtual: 3, nivelComprado: 1, custoPago: 1, pelosItens: ['Botas Leves'],
    origem: 'JOGADOR' }) as FichaVantagemResponse;
  const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');

  it.each([false, true])('a só do item diz de onde vem e não tem subir, baixar nem revogar (mestre: %s)', async (mestre) => {
    const t = await montar(cenario([doItem()], { mestre }));
    expect(screen.getByText('Pelo item: Anel da Força')).toBeTruthy();
    expect(texto()).not.toContain('gastou');
    await t.clicar(/Força Bruta/);
    await vi.waitFor(() => expect(texto()).toContain('Sai da ficha quando o item for desequipado.'));
    for (const nome of [/^Subir/, /^Baixar/, /^Revogar$/, /^Retirar$/]) {
      expect(screen.queryByRole('button', { name: nome })).toBeNull();
    }
    const pedido = vi.fn();
    t.comp.verItem.subscribe(pedido);
    await t.clicar('Ver o item');
    expect(pedido).toHaveBeenCalled();
  });

  it('a elevada mostra o nível que vale e sobe a partir do comprado', async () => {
    const t = await montar(cenario([elevada()]));
    expect(texto()).toContain('Nível 3 de 5, pelo item');
    expect(screen.getByText('Pelo item: Botas Leves. Você comprou o nível 1.')).toBeTruthy();
    await t.clicar(/Reflexos/);
    await vi.waitFor(() => expect(botao('Subir para o nível 2 (2 pts)').disabled).toBe(false));
    await t.clicar('Subir para o nível 2 (2 pts)');
    expect(t.confirmacoes[0].message).toContain('Subir Reflexos');
  });

  it('para o Mestre a elevada diz o comprado, e o nível 1 comprado não baixa', async () => {
    const t = await montar(cenario([elevada()], { mestre: true }));
    expect(screen.getByText('Pelo item: Botas Leves. Comprado: nível 1.')).toBeTruthy();
    await t.clicar(/Reflexos/);
    await vi.waitFor(() => expect((screen.getByRole('button', { name: 'Baixar Reflexos' }) as HTMLButtonElement).disabled).toBe(true));
    expect(screen.getByRole('button', { name: /^Revogar$/ })).toBeTruthy();
  });

  it('(FE-248) o detalhe da elevada diz que subir não muda nada agora', async () => {
    const efeitos = [{ tipoEfeito: 'BONUS_DERIVADO', bonusAlvoId: 10, bonusAlvoNome: 'Bloqueio', valorPorNivel: 1 }];
    const t = await montar({
      compradas: [minha(1, 'Combate Ofensivo', { nivelAtual: 3, nivelComprado: 1, pelosItens: ['Botas Leves'] })],
      configs: [config(1, 'Combate Ofensivo', { efeitos })],
    });
    await t.clicar(/Combate Ofensivo/);
    await vi.waitFor(() => expect(document.body.textContent).toContain(
      'Não muda nada agora: Botas Leves já dá o nível 3. Vale quando o item sair.'));
  });

  it('o Insólitus que só o item empresta ainda pode ser concedido', async () => {
    const t = await montar(cenario([doItem()], { mestre: true, configs: [config(12, 'Força Bruta', { tipoVantagem: 'INSOLITUS' })] }));
    expect(t.comp['paraConceder']().map((v) => v.id)).toEqual([12]);
  });
});
