/** Criar e editar companheiro (FE-141): um diálogo só, sem o assistente. */
import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CompanheiroDialogoComponent } from './companheiro-dialogo.component';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { Ficha } from '@models/ficha.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const CONFIGS = [
  { id: 1, nome: 'Força', abreviacao: 'FOR' },
  { id: 3, nome: 'Vigor', abreviacao: 'VIG' },
];
const DA_FICHA = [
  { atributoConfigId: 1, atributoNome: 'Força', atributoAbreviacao: 'FOR', base: 0 },
  { atributoConfigId: 3, atributoNome: 'Vigor', atributoAbreviacao: 'VIG', base: 4 },
];
const APTIDOES = [
  { aptidaoConfigId: 5, aptidaoNome: 'Furtividade', base: 2 },
  { aptidaoConfigId: 6, aptidaoNome: 'Voo', base: 0 },
];
const IRIS = {
  id: 9, jogoId: 10, nome: 'Íris', tipoCompanheiro: 'Águia', descricao: 'Olhos amarelos',
  donoFichaId: 1, racaId: null,
} as unknown as Ficha;

interface Opcoes {
  ficha?: Ficha | null;
  mestre?: boolean;
  aptidoesLigadas?: boolean;
  limite?: number;
  companheiros?: unknown[];
}

async function montar(o: Opcoes = {}) {
  const api = {
    criarCompanheiro: vi.fn(() => of({ id: 9, nome: 'Íris' })),
    updateFicha: vi.fn(() => of({})),
    atualizarAtributos: vi.fn(() => of([])),
    getAtributos: vi.fn(() => of(DA_FICHA)),
    getAptidoes: vi.fn(() => of(APTIDOES)),
    atualizarAptidoes: vi.fn(() => of([])),
    listCompanheiros: vi.fn(() => of(o.companheiros ?? [] as unknown[])),
  };
  const config = { listAtributos: vi.fn(() => of(CONFIGS)) };
  TestBed.configureTestingModule({
    imports: [CompanheiroDialogoComponent],
    providers: [
      { provide: FichasApiService, useValue: api },
      { provide: ConfigApiService, useValue: config },
      { provide: PartesJogoService, useValue: { ligada: () => o.aptidoesLigadas ?? true, limiteCompanheiros: () => o.limite ?? null } },
      { provide: AuthService, useValue: { expirarSessao: vi.fn() } },
      { provide: ToastService, useValue: { success: vi.fn(), info: vi.fn() } },
      { provide: Router, useValue: { navigate: vi.fn(), url: '/mestre/fichas/1' } },
    ],
  });
  const fixture = TestBed.createComponent(CompanheiroDialogoComponent);
  const tela = fixture.componentInstance;
  Object.assign(tela, {
    jogoId: 10, donoId: 1, donoNome: 'Kael', nivel: 3,
    ficha: o.ficha ?? null, mestre: o.mestre ?? true,
  });
  const criado = vi.fn();
  const salvo = vi.fn();
  const fechou = vi.fn();
  tela.criado.subscribe(criado);
  tela.salvo.subscribe(salvo);
  tela.fechou.subscribe(fechou);
  const assentar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await assentar();

  const corpo = () => document.body;
  const escrever = async (id: string, valor: string) => {
    const campo = corpo().querySelector<HTMLInputElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await assentar();
  };
  const atributo = (id: number, valor: number) => tela['atributos'].controls[id].setValue(valor);
  const aptidao = (id: number, valor: number) => tela['aptidoes'].controls[id].setValue(valor);
  const botao = (rotulo: string) => Array.from(corpo().querySelectorAll('button'))
    .find((b) => b.textContent?.trim() === rotulo);
  const tocar = async (rotulo: string) => {
    botao(rotulo)!.click();
    await assentar();
  };
  return { fixture, tela, api, config, criado, salvo, fechou, assentar, corpo, escrever, atributo, aptidao, tocar, botao };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('CompanheiroDialogo — criar', () => {
  it('Íris, Águia e Vigor 4 enviam um POST só com o atributo diferente de zero', async () => {
    const t = await montar();
    await t.escrever('companheiro-nome', 'Íris');
    await t.escrever('companheiro-tipo', 'Águia');
    t.atributo(3, 4);
    await t.tocar('Criar companheiro');

    expect(t.api.criarCompanheiro).toHaveBeenCalledTimes(1);
    expect(t.api.criarCompanheiro).toHaveBeenCalledWith(
      1, { nome: 'Íris', tipo: 'Águia', atributos: [{ atributoConfigId: 3, base: 4 }] }, expect.any(HttpContext));
    expect(t.criado).toHaveBeenCalledWith(9);
  });

  it('mostra os atributos do jogo com nome e sigla e diz como ele nasce', async () => {
    const t = await montar();
    expect(t.config.listAtributos).toHaveBeenCalledWith(10);
    expect(t.corpo().textContent).toContain('Força (FOR)');
    expect(t.corpo().textContent).toContain('Vigor (VIG)');
    expect(t.corpo().textContent).toContain('Nasce no nível 3, o mesmo de Kael, com a vida cheia.');
    expect(t.corpo().textContent).toContain('O que ele é. Ex.: Águia, Lobo, Cavalo');
  });

  it('sem nome ou tipo não envia e diz o que falta no campo', async () => {
    const t = await montar();
    await t.escrever('companheiro-nome', '   ');
    await t.tocar('Criar companheiro');
    expect(t.api.criarCompanheiro).not.toHaveBeenCalled();
    expect(t.corpo().textContent).toContain('Informe o nome.');
    expect(t.corpo().textContent).toContain('Informe o tipo.');
  });

  it('toque duplo cria um só', async () => {
    const t = await montar();
    t.api.criarCompanheiro.mockReturnValue(new Subject() as never);
    await t.escrever('companheiro-nome', 'Íris');
    await t.escrever('companheiro-tipo', 'Águia');
    t.tela['enviar']();
    t.tela['enviar']();
    expect(t.api.criarCompanheiro).toHaveBeenCalledTimes(1);
  });

  it('a recusa do servidor aparece no diálogo e o que foi digitado fica', async () => {
    const t = await montar();
    t.api.criarCompanheiro.mockReturnValue(throwError(() => ({
      status: 422, error: { message: 'Só um personagem em jogo recebe companheiro.' },
    })));
    await t.escrever('companheiro-nome', 'Íris');
    await t.escrever('companheiro-tipo', 'Águia');
    await t.tocar('Criar companheiro');
    expect(t.corpo().textContent).toContain('Só um personagem em jogo recebe companheiro.');
    expect(t.corpo().querySelector<HTMLInputElement>('#companheiro-nome')!.value).toBe('Íris');
    expect(t.criado).not.toHaveBeenCalled();
  });

  it('erro de campo do servidor fica embaixo do campo', async () => {
    const t = await montar();
    t.api.criarCompanheiro.mockReturnValue(throwError(() => ({
      status: 400, error: { message: 'Dados inválidos', errors: { tipo: 'O tipo deve ter até 40 caracteres' } },
    })));
    await t.escrever('companheiro-nome', 'Íris');
    await t.escrever('companheiro-tipo', 'Águia');
    await t.tocar('Criar companheiro');
    expect(t.corpo().querySelector('#companheiro-tipo-erro')?.textContent).toContain('até 40');
  });

  it('sem resposta não repete sozinho, avisa e relê a lista', async () => {
    const t = await montar();
    t.api.criarCompanheiro.mockReturnValue(throwError(() => ({ status: 0 })));
    t.api.listCompanheiros.mockReturnValue(of([{ id: 9, nome: 'Íris', tipoCompanheiro: 'Águia' }]));
    await t.escrever('companheiro-nome', 'Íris');
    await t.escrever('companheiro-tipo', 'Águia');
    await t.tocar('Criar companheiro');
    expect(t.api.criarCompanheiro).toHaveBeenCalledTimes(1);
    expect(t.api.listCompanheiros).toHaveBeenCalledWith(10, 1);
    expect(t.corpo().textContent).toContain('Sem resposta. Confira se ele já foi criado.');
    expect(t.corpo().textContent).toContain('Íris · Águia');
  });
});

describe('CompanheiroDialogo — editar', () => {
  it('o jogador dono muda nome, tipo e descrição, sem ver atributos', async () => {
    const t = await montar({ ficha: IRIS, mestre: false });
    expect(t.corpo().textContent).not.toContain('Vigor');
    expect(t.api.getAtributos).not.toHaveBeenCalled();
    await t.escrever('companheiro-nome', 'Íris II');
    await t.tocar('Salvar');
    expect(t.api.updateFicha).toHaveBeenCalledWith(
      9, { nome: 'Íris II', tipoCompanheiro: 'Águia', descricao: 'Olhos amarelos' }, expect.any(HttpContext));
    expect(t.api.atualizarAtributos).not.toHaveBeenCalled();
    expect(t.salvo).toHaveBeenCalled();
  });

  it('o PUT nunca leva raça, classe, gênero, índole nem presença', async () => {
    const t = await montar({ ficha: IRIS });
    await t.tocar('Salvar');
    const [, corpo] = t.api.updateFicha.mock.calls[0] as unknown as [number, object];
    expect(Object.keys(corpo).sort()).toEqual(['descricao', 'nome', 'tipoCompanheiro']);
    // atributos sem mudança não são enviados
    expect(t.api.atualizarAtributos).not.toHaveBeenCalled();
  });

  it('o Mestre muda um atributo e só ele vai', async () => {
    const t = await montar({ ficha: IRIS });
    expect(t.tela['atributos'].controls[3].value).toBe(4);
    t.atributo(3, 6);
    await t.tocar('Salvar');
    expect(t.api.atualizarAtributos).toHaveBeenCalledWith(
      9, [{ atributoConfigId: 3, base: 6 }], expect.any(HttpContext));
  });

  it('se o segundo pedido falha, diz o que foi salvo e repete só os atributos', async () => {
    const t = await montar({ ficha: IRIS });
    t.api.atualizarAtributos.mockReturnValueOnce(throwError(() => ({ status: 500, error: { message: 'Falhou.' } })));
    t.atributo(3, 6);
    await t.tocar('Salvar');
    expect(t.corpo().textContent).toContain('Nome, tipo e descrição foram salvos. Os atributos não.');
    expect(t.salvo).not.toHaveBeenCalled();

    await t.tocar('Salvar');
    expect(t.api.updateFicha).toHaveBeenCalledTimes(1);
    expect(t.api.atualizarAtributos).toHaveBeenCalledTimes(2);
    expect(t.salvo).toHaveBeenCalled();
  });

  it('fechar depois de salvar pela metade avisa quem abriu para reler', async () => {
    const t = await montar({ ficha: IRIS });
    t.api.atualizarAtributos.mockReturnValue(throwError(() => ({ status: 500 })));
    t.atributo(3, 6);
    await t.tocar('Salvar');
    await t.tocar('Cancelar');
    expect(t.salvo).toHaveBeenCalled();
  });
});

describe('CompanheiroDialogo — aptidões (só o Mestre, na edição)', () => {
  it('mostra as aptidões dele e envia só a que mudou', async () => {
    const t = await montar({ ficha: IRIS });
    expect(t.corpo().textContent).toContain('Furtividade');
    expect(t.tela['aptidoes'].controls[5].value).toBe(2);
    t.aptidao(6, 3);
    await t.tocar('Salvar');
    expect(t.api.atualizarAptidoes).toHaveBeenCalledWith(9, [{ aptidaoConfigId: 6, base: 3 }], expect.any(HttpContext));
    expect(t.api.atualizarAtributos).not.toHaveBeenCalled();
    expect(t.salvo).toHaveBeenCalled();
  });

  it.each([
    ['o jogador dono', { ficha: IRIS, mestre: false }],
    ['na criação', {}],
    ['com aptidões desligadas no jogo', { ficha: IRIS, aptidoesLigadas: false }],
  ])('não pede nem mostra: %s', async (_caso, opcoes) => {
    const t = await montar(opcoes);
    expect(t.api.getAptidoes).not.toHaveBeenCalled();
    expect(t.corpo().textContent).not.toContain('Furtividade');
  });

  it('se só as aptidões falham, diz o que foi salvo e repete só elas', async () => {
    const t = await montar({ ficha: IRIS });
    t.api.atualizarAptidoes.mockReturnValueOnce(throwError(() => ({ status: 500, error: { message: 'Falhou.' } })));
    t.atributo(3, 6);
    t.aptidao(6, 3);
    await t.tocar('Salvar');
    expect(t.corpo().textContent).toContain('Nome, tipo, descrição e atributos foram salvos. As aptidões não.');

    await t.tocar('Salvar');
    expect(t.api.updateFicha).toHaveBeenCalledTimes(1);
    expect(t.api.atualizarAtributos).toHaveBeenCalledTimes(1);
    expect(t.api.atualizarAptidoes).toHaveBeenCalledTimes(2);
    expect(t.salvo).toHaveBeenCalled();
  });

  it('se os atributos falham, as aptidões ainda não foram e vão na repetição', async () => {
    const t = await montar({ ficha: IRIS });
    t.api.atualizarAtributos.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    t.atributo(3, 6);
    t.aptidao(6, 3);
    await t.tocar('Salvar');
    expect(t.corpo().textContent).toContain('Nome, tipo e descrição foram salvos. Os atributos e as aptidões não.');
    expect(t.api.atualizarAptidoes).not.toHaveBeenCalled();
    await t.tocar('Salvar');
    expect(t.api.atualizarAptidoes).toHaveBeenCalledTimes(1);
    expect(t.salvo).toHaveBeenCalled();
  });
});

describe('CompanheiroDialogoComponent: limite (FE-143)', () => {
  const vivo = { nome: 'Fenrir', status: 'ATIVA' };
  const morto = { nome: 'Bruma', status: 'MORTA' };

  it('no limite, a janela diz e não mostra o formulário', async () => {
    const t = await montar({ limite: 2, companheiros: [vivo, { ...vivo, status: 'RASCUNHO' }] });
    expect(t.corpo().textContent).toContain('Kael já tem o máximo de companheiros (2).');
    expect(t.corpo().querySelector('#companheiro-nome')).toBeNull();
    expect(t.corpo().textContent).not.toContain('Salvar');
    expect(t.corpo().textContent).not.toContain('Criar');
  });

  it('mortos não contam: o formulário aparece', async () => {
    const t = await montar({ limite: 2, companheiros: [vivo, morto] });
    expect(t.corpo().querySelector('#companheiro-nome')).not.toBeNull();
    expect(t.corpo().textContent).not.toContain('máximo');
  });

  it('sem limite, não pede a lista', async () => {
    const t = await montar();
    expect(t.api.listCompanheiros).not.toHaveBeenCalled();
  });
});
