/** Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não liga input() pelo template. */
import { digitarPorCima } from '@shared/digitar-numero.testing';

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { FichaAjuste } from '@core/models/ficha.model';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { FichaAjustesComponent } from './ficha-ajustes.component';

const URL = '/api/v1/fichas/7/ajustes';

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, Record<symbol, any>>)[nome];
  const no = sinal[SIGNAL as symbol];
  no.applyValueToInputSignal(no, valor);
}

const ALVOS = {
  atributos: [{ id: 3, nome: 'Vigor' }],
  aptidoes: [{ id: 5, nome: 'Furtividade' }],
  bonus: [],
  essencia: true,
  ameaca: false,
};

const ajuste = (p: Partial<FichaAjuste> = {}): FichaAjuste => ({
  id: 1, alvo: 'ATRIBUTO', alvoConfigId: 3, alvoNome: 'Vigor', valor: -2, nome: 'Veneno',
  categoria: 'OUTROS', criadoPor: 'm@x', criadoEm: '2026-12-24T10:00:00', ...p,
});

async function montar(o: { mestre?: boolean; lista?: FichaAjuste[]; encerrada?: boolean; falha?: boolean; alvos?: unknown; gloria?: object; etapa?: object; painel?: boolean } = {}) {
  const view = await render(FichaAjustesComponent, {
    detectChangesOnRender: false,
    providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting()],
  });
  const comp = view.fixture.componentInstance as any;
  setSignalInput(comp, 'fichaId', 7);
  setSignalInput(comp, 'isMestre', o.mestre ?? false);
  setSignalInput(comp, 'alvos', o.alvos ?? ALVOS);
  setSignalInput(comp, 'encerrada', o.encerrada ?? false);
  if (o.gloria) setSignalInput(comp, 'gloria', o.gloria);
  if (o.etapa) setSignalInput(comp, 'etapa', o.etapa);
  if (o.painel) setSignalInput(comp, 'painelGloria', true);
  const alterados = vi.fn();
  comp.ajustesAlterados.subscribe(alterados);
  const http = TestBed.inject(HttpTestingController);
  const atualizar = async () => {
    view.fixture.detectChanges();
    await view.fixture.whenStable();
    view.fixture.detectChanges();
  };
  await atualizar();
  if (o.falha) http.expectOne(URL).flush({}, { status: 500, statusText: 'x' });
  else http.expectOne(URL).flush(o.lista ?? []);
  await atualizar();
  const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
  const clicar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await atualizar();
  };
  return { ...view, comp, http, atualizar, texto, clicar, alterados };
}

describe('FichaAjustesComponent', () => {
  beforeAll(prepararAjuda);
  afterEach(() => TestBed.resetTestingModule());

  it('jogador lê os ajustes e não vê nenhum botão', async () => {
    const { texto, container } = await montar({ lista: [ajuste({ categoria: 'GLORIA', valor: 1 })] });
    expect(texto()).toContain('Glória');
    expect(texto()).toContain('Veneno');
    expect(texto()).toContain('Vigor');
    expect(texto()).toContain('+1');
    // o único botão é o "?" de ajuda da Glória
    expect(container.querySelector('button:not(.ajuda-gatilho)')).toBeNull();
  });

  it('jogador sem ajuste não vê o cartão', async () => {
    const { texto } = await montar();
    expect(texto()).not.toContain('Ajustes do Mestre');
  });

  it('Mestre sem ajuste vê para que serve', async () => {
    const { texto } = await montar({ mestre: true });
    expect(texto()).toContain('Nenhum ajuste. Use para prêmios e castigos sem criar vantagem.');
    expect(screen.getByRole('button', { name: 'Dar ajuste' })).toBeTruthy();
  });

  it('em ficha encerrada o Mestre só lê', async () => {
    const { texto, container } = await montar({ mestre: true, encerrada: true, lista: [ajuste()] });
    expect(texto()).toContain('não recebe ajustes');
    expect(container.querySelector('button')).toBeNull();
  });

  it('Mestre dá −2 em Vigor com o payload exato e a lista mostra "−2"', async () => {
    const { comp, http, clicar, atualizar, texto, alterados } = await montar({ mestre: true });
    await clicar('Dar ajuste');
    comp.mudar({ alvo: 'ATRIBUTO' });
    comp.mudar({ alvoConfigId: 3 });
    comp.mudar({ valor: -2 });
    comp.mudar({ nome: ' Veneno ' });
    await atualizar();
    await clicar('Salvar ajuste');

    const pedido = http.expectOne(URL);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      alvo: 'ATRIBUTO', alvoConfigId: 3, valor: -2, nome: 'Veneno', categoria: 'OUTROS',
    });
    pedido.flush(ajuste());
    await atualizar();
    http.expectOne(URL).flush([ajuste()]);
    await atualizar();

    expect(texto()).toContain('−2');
    expect(alterados).toHaveBeenCalledOnce();
  });

  it('salvar fica desabilitado e diz o que falta', async () => {
    const { comp, clicar, atualizar, texto } = await montar({ mestre: true });
    const salvar = () => screen.getByRole('button', { name: 'Salvar ajuste' }) as HTMLButtonElement;
    await clicar('Dar ajuste');
    expect(salvar().disabled).toBe(true);
    expect(texto()).toContain('Escolha em quê');
    comp.mudar({ alvo: 'VIDA' });
    await atualizar();
    expect(texto()).toContain('Informe um valor diferente de zero');
    comp.mudar({ valor: 3 });
    await atualizar();
    expect(texto()).toContain('Escreva o motivo');
    comp.mudar({ nome: 'Bênção' });
    await atualizar();
    expect(salvar().disabled).toBe(false);
  });

  it('o erro do servidor fica no diálogo e o que foi digitado fica', async () => {
    const { comp, http, clicar, atualizar, texto, alterados } = await montar({ mestre: true });
    await clicar('Dar ajuste');
    comp.mudar({ alvo: 'VIDA', valor: 3, nome: 'Bênção' });
    await atualizar();
    await clicar('Salvar ajuste');
    http.expectOne(URL).flush(
      { message: 'Esta ficha está encerrada e não recebe ajustes.' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await atualizar();

    expect(texto()).toContain('Esta ficha está encerrada e não recebe ajustes.');
    expect(comp.aberto()).toBe(true);
    expect(comp.form().nome).toBe('Bênção');
    expect(alterados).not.toHaveBeenCalled();
  });

  it('resposta atrasada não mexe no diálogo aberto depois', async () => {
    const { comp, http, clicar, atualizar } = await montar({ mestre: true, lista: [ajuste()] });
    await clicar('Dar ajuste');
    comp.mudar({ alvo: 'VIDA', valor: 3, nome: 'Bênção' });
    await atualizar();
    await clicar('Salvar ajuste');
    const antigo = http.expectOne(URL);
    comp.fechar();
    await clicar(/Editar/);
    antigo.flush(ajuste({ id: 2 }));
    await atualizar();
    http.expectOne(URL).flush([ajuste()]);

    expect(comp.aberto()).toBe(true);
    expect(comp.form().nome).toBe('Veneno');
    expect(comp.salvando()).toBe(false);
  });

  it('editar grava por cima do mesmo ajuste', async () => {
    const { comp, http, clicar, atualizar } = await montar({ mestre: true, lista: [ajuste()] });
    await clicar('Editar Veneno');
    comp.mudar({ valor: -3 });
    await atualizar();
    await clicar('Salvar ajuste');
    const pedido = http.expectOne(`${URL}/1`);
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body.valor).toBe(-3);
  });

  it('retirar confirma dizendo o que volta', async () => {
    const { http, clicar, atualizar, fixture, alterados } = await montar({ mestre: true, lista: [ajuste()] });
    let pedida: Confirmation | undefined;
    const servico = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(servico, 'confirm').mockImplementation((c) => {
      pedida = c;
      return servico;
    });
    await clicar('Retirar Veneno');
    expect(pedida?.message).toContain('Vigor recupera 2');

    pedida!.accept!();
    const pedido = http.expectOne(`${URL}/1`);
    expect(pedido.request.method).toBe('DELETE');
    pedido.flush(null);
    await atualizar();
    http.expectOne(URL).flush([]);
    expect(alterados).toHaveBeenCalledOnce();
  });

  it('falha na primeira leitura mostra tentar de novo, não o vazio', async () => {
    const { texto } = await montar({ mestre: true, falha: true });
    expect(texto()).toContain('Não foi possível carregar os ajustes');
    expect(texto()).not.toContain('Nenhum ajuste');
  });

  it('falha na releitura mantém o que está na tela', async () => {
    const { comp, http, atualizar, texto } = await montar({ mestre: true, lista: [ajuste()] });
    comp.carregar();
    http.expectOne(URL).flush({}, { status: 500, statusText: 'x' });
    await atualizar();
    expect(texto()).toContain('Veneno');
  });

  it('fora da faixa, o número à vista continua o digitado ao perder o foco', async () => {
    const { comp, clicar, atualizar } = await montar({ mestre: true });
    await clicar('Dar ajuste');
    comp.mudar({ alvo: 'VIDA', valor: 5000, nome: 'x' });
    await atualizar();
    const campo = document.querySelector<HTMLInputElement>('#ajuste-valor')!;
    fireEvent.blur(campo);
    await atualizar();

    expect(campo.value.replace(/\D/g, '')).toBe('5000');
    expect(comp.form().valor).toBe(5000);
    expect((screen.getByRole('button', { name: 'Salvar ajuste' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('"-100" selecionado, digitar "-50" dá −50', async () => {
    const { comp, clicar, atualizar: assentar } = await montar({ mestre: true });
    await clicar('Dar ajuste');
    comp.mudar({ valor: -100 });
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('#ajuste-valor')!;
    await digitarPorCima(campo, '-50', assentar);

    expect(campo.value).toBe('-50');
    expect(comp.form().valor).toBe(-50);
  });

  it('só o "-" e sair do campo: fica vazio e não salva o valor antigo', async () => {
    const { comp, clicar, atualizar } = await montar({ mestre: true });
    await clicar('Dar ajuste');
    comp.mudar({ valor: -100 });
    await atualizar();
    const campo = document.querySelector<HTMLInputElement>('#ajuste-valor')!;
    await digitarPorCima(campo, '-', atualizar);

    campo.blur();
    await atualizar();

    expect(campo.value).toBe('');
    expect(comp.form().valor).toBeNull();
  });
});

const COM_BONUS = { ...ALVOS, bonus: [{ id: 9, nome: 'B.B.A' }] };
const gloria = (p: Partial<FichaAjuste> = {}): FichaAjuste => ajuste({
  id: 2, alvo: 'BONUS', alvoConfigId: 9, alvoNome: 'B.B.A', valor: 2, nome: 'Dragão', categoria: 'GLORIA', ...p,
});

describe('FichaAjustesComponent: Glória', () => {
  beforeAll(prepararAjuda);
  afterEach(() => TestBed.resetTestingModule());

  const cartoes = (raiz: Element) => [...raiz.querySelectorAll('p-card')].map((c) => ({
    titulo: c.querySelector('h3')?.textContent?.trim(),
    texto: (c.textContent ?? '').replace(/\s+/g, ' '),
  }));

  it('Mestre anota a Glória com o payload exato', async () => {
    const { comp, http, clicar, atualizar, texto } = await montar({ mestre: true, alvos: COM_BONUS });
    await clicar('Anotar Glória');
    expect(document.querySelector('#ajuste-alvo')).toBeNull();
    expect(document.querySelector('#ajuste-tipo')).toBeNull();
    expect(texto()).not.toContain('Negativo tira');
    expect(document.querySelector<HTMLInputElement>('#ajuste-nome')!.placeholder).toBe('Ex.: venceu o dragão');
    expect(texto()).toContain('Escolha o bônus.');
    comp.mudar({ alvoConfigId: 9 });
    await atualizar();
    expect(texto()).toContain('Escreva o motivo.');
    comp.mudar({ valor: 2 });
    comp.mudar({ nome: 'Dragão' });
    await atualizar();
    await clicar('Salvar Glória');

    const pedido = http.expectOne(URL);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      alvo: 'BONUS', alvoConfigId: 9, valor: 2, nome: 'Dragão', categoria: 'GLORIA',
    });
  });

  it('Glória vem antes, em cartão próprio, separada dos ajustes', async () => {
    const { container, texto } = await montar({ mestre: true, alvos: COM_BONUS, lista: [ajuste(), gloria()] });
    const [primeiro, segundo] = cartoes(container);
    expect(primeiro.titulo).toBe('Glória');
    expect(primeiro.texto).toContain('Dragão');
    expect(primeiro.texto).not.toContain('Veneno');
    expect(segundo.titulo).toBe('Ajustes do Mestre');
    expect(segundo.texto).toContain('Veneno');
    expect(segundo.texto).not.toContain('Dragão');
    expect(texto()).not.toContain('· Glória');
    expect(container.querySelector('app-ajuda')).not.toBeNull();
  });

  it('Mestre sem Glória vê só o cartão de ajustes', async () => {
    const { container } = await montar({ mestre: true, alvos: COM_BONUS, lista: [ajuste()] });
    expect(cartoes(container).map((c) => c.titulo)).toEqual(['Ajustes do Mestre']);
  });

  it('jogador com Glória e sem ajuste vê só "Glória", sem botões de mexer', async () => {
    const { container } = await montar({ alvos: COM_BONUS, lista: [gloria()] });
    expect(cartoes(container).map((c) => c.titulo)).toEqual(['Glória']);
    for (const nome of [/Editar/, /Retirar/, 'Anotar Glória', 'Dar ajuste']) {
      expect(screen.queryByRole('button', { name: nome })).toBeNull();
    }
  });

  it('jogador sem nada não vê cartão', async () => {
    const { container } = await montar({ alvos: COM_BONUS });
    expect(cartoes(container)).toEqual([]);
  });

  it.each([
    [false, true],
    [true, false],
  ])('sem feito no ciclo, mestre=%s: diz quem registra só ao jogador=%s', async (mestre, diz) => {
    const t = await montar({ mestre, painel: true, alvos: COM_BONUS, gloria: { noCiclo: 0, maximo: 10, total: 0 } });

    expect(t.texto()).toContain('Nenhum feito neste ciclo.');
    expect(t.texto().includes('O Mestre registra os feitos.')).toBe(diz);
  });

  it('com erro na leitura, não há cartão de Glória', async () => {
    const { container } = await montar({ mestre: true, alvos: COM_BONUS, falha: true });
    expect(cartoes(container).map((c) => c.titulo)).toEqual(['Ajustes do Mestre']);
    expect(screen.queryByRole('button', { name: 'Anotar Glória' })).toBeNull();
  });

  it.each([0, -1, 1000])('valor %i não salva a Glória', async (valor) => {
    const { comp, http, clicar, atualizar, texto } = await montar({ mestre: true, alvos: COM_BONUS });
    await clicar('Anotar Glória');
    comp.mudar({ alvoConfigId: 9, valor, nome: 'x' });
    await atualizar();
    expect(texto()).toContain('Informe um valor de 1 a 999.');
    expect((screen.getByRole('button', { name: 'Salvar Glória' }) as HTMLButtonElement).disabled).toBe(true);
    comp.salvar();
    http.expectNone(URL);
  });

  it('editar Glória de bônus mantém a categoria', async () => {
    const { comp, http, clicar, atualizar, texto } = await montar({ mestre: true, alvos: COM_BONUS, lista: [gloria()] });
    await clicar('Editar Dragão');
    expect(texto()).toContain('Editar Glória');
    comp.mudar({ valor: 3 });
    await atualizar();
    await clicar('Salvar Glória');
    const pedido = http.expectOne(`${URL}/2`);
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body).toEqual({
      alvo: 'BONUS', alvoConfigId: 9, valor: 3, nome: 'Dragão', categoria: 'GLORIA',
    });
  });

  it.each([
    ['em Vigor', gloria({ alvo: 'ATRIBUTO', alvoConfigId: 3, alvoNome: 'Vigor' })],
    ['negativa', gloria({ valor: -1 })],
  ])('Glória %s abre o diálogo completo', async (_, antiga) => {
    const { clicar, texto } = await montar({ mestre: true, alvos: COM_BONUS, lista: [antiga] });
    await clicar('Editar Dragão');
    expect(texto()).toContain('Editar ajuste');
    expect(document.querySelector('#ajuste-alvo')).not.toBeNull();
    expect(document.querySelector('#ajuste-tipo')).not.toBeNull();
  });

  it('retirar diz que é Glória e o que volta', async () => {
    const { clicar, fixture } = await montar({ mestre: true, alvos: COM_BONUS, lista: [gloria()] });
    let pedida: Confirmation | undefined;
    const servico = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(servico, 'confirm').mockImplementation((c) => {
      pedida = c;
      return servico;
    });
    await clicar('Retirar Dragão');
    expect(pedida?.header).toBe('Retirar Glória');
    expect(pedida?.acceptButtonProps?.label).toBe('Retirar Glória');
    expect(pedida?.message).toBe('Retirar "Dragão"? B.B.A perde 2.');
  });

  it('em ficha encerrada a Glória só é lida', async () => {
    const { container, texto } = await montar({ mestre: true, encerrada: true, alvos: COM_BONUS, lista: [gloria()] });
    expect(texto()).toContain('Dragão');
    for (const nome of [/Editar/, /Retirar/, 'Anotar Glória', 'Dar ajuste']) {
      expect(screen.queryByRole('button', { name: nome })).toBeNull();
    }
    expect(cartoes(container)).toHaveLength(2);
  });

  it('jogo sem bônus não tem o botão', async () => {
    await montar({ mestre: true });
    expect(screen.queryByRole('button', { name: 'Anotar Glória' })).toBeNull();
  });

  it('erro do servidor fica no diálogo da Glória', async () => {
    const { comp, http, clicar, atualizar, texto } = await montar({ mestre: true, alvos: COM_BONUS });
    await clicar('Anotar Glória');
    comp.mudar({ alvoConfigId: 9, nome: 'Dragão' });
    await atualizar();
    await clicar('Salvar Glória');
    http.expectOne(URL).flush({ message: 'Ficha encerrada.' }, { status: 422, statusText: 'x' });
    await atualizar();
    expect(texto()).toContain('Ficha encerrada.');
    expect(comp.aberto()).toBe(true);
    expect(comp.form().nome).toBe('Dragão');
  });
});

const ciclo = (noCiclo: number, p: object = {}) => ({ noCiclo, maximo: 10, paraAscender: 10, total: noCiclo, ...p });
const etapa = (renascimentos: number, ascensoes: number, p: object = {}) =>
  ({ renascimentos, ascensoes, limiteRenascimentos: 5, limiteAscensoes: 5, ...p });

describe('FichaAjustesComponent: Glória do ciclo', () => {
  beforeAll(prepararAjuda);
  afterEach(() => TestBed.resetTestingModule());

  const salvar = () => screen.getByRole('button', { name: /^Salvar (Glória|ajuste)$/ }) as HTMLButtonElement;
  const caixa = () => document.querySelector<HTMLInputElement>('#ajuste-passar');

  async function anotando(valor: number, noCiclo = 8) {
    const t = await montar({ mestre: true, alvos: COM_BONUS, gloria: ciclo(noCiclo), etapa: etapa(2, 0) });
    await t.clicar('Anotar Glória');
    t.comp.mudar({ alvoConfigId: 9, nome: 'Dragão' });
    t.comp.mudar({ valor });
    await t.atualizar();
    return t;
  }

  it('passar do máximo desliga o salvar até marcar, e envia passarPorCima', async () => {
    const t = await anotando(3);
    expect(t.texto()).toContain('Este ciclo vai a 11 de 10.');
    expect(salvar().disabled).toBe(true);
    t.comp.salvar();
    t.http.expectNone(URL);

    fireEvent.click(caixa()!);
    await t.atualizar();
    await t.clicar('Salvar Glória');

    expect(t.http.expectOne(URL).request.body).toEqual({
      alvo: 'BONUS', alvoConfigId: 9, valor: 3, nome: 'Dragão', categoria: 'GLORIA', passarPorCima: true,
    });
  });

  it('dentro do máximo salva direto, sem o campo', async () => {
    const t = await anotando(2);
    expect(t.texto()).toContain('Este ciclo tem 8 de 10.');
    expect(caixa()).toBeNull();
    await t.clicar('Salvar Glória');

    expect(t.http.expectOne(URL).request.body).not.toHaveProperty('passarPorCima');
  });

  it('mudar o valor desmarca a caixa', async () => {
    const t = await anotando(3);
    fireEvent.click(caixa()!);
    await t.atualizar();
    t.comp.mudar({ valor: 4 });
    await t.atualizar();

    expect(t.comp.passarPorCima()).toBe(false);
    expect(salvar().disabled).toBe(true);
  });

  it.each([
    ['com total diferente', ciclo(4, { total: 14 }), etapa(2, 0), '4 de 10 neste ciclo · 14 no total'],
    ['com ascensão', ciclo(0), etapa(5, 1), '0 de 10 neste ciclo. Faltam 10 para a próxima ascensão.'],
    ['fechada', ciclo(10), etapa(5, 1), '10 de 10. Pode passar para a próxima ascensão.'],
  ])('frase %s', async (_, gloriaDoCiclo, daFicha, frase) => {
    const t = await montar({ gloria: gloriaDoCiclo, etapa: daFicha, lista: [gloria()] });

    expect(t.texto()).toContain(frase);
  });

  it('na última ascensão não fala da próxima', async () => {
    const t = await montar({ gloria: ciclo(4), etapa: etapa(5, 5) });

    expect(t.texto()).toContain('4 de 10 neste ciclo');
    expect(t.texto()).not.toContain('próxima');
  });

  it('com ascensão, o cartão aparece sem nenhuma Glória; o jogador só lê', async () => {
    const t = await montar({ gloria: ciclo(0), etapa: etapa(5, 1) });

    expect(t.texto()).toContain('Faltam 10 para a próxima ascensão.');
    expect(t.container.querySelector('button:not(.ajuda-gatilho)')).toBeNull();
  });

  it.each([
    ['sem ascensão', ciclo(0), etapa(2, 0)],
    ['sem exigência', ciclo(0, { paraAscender: 0 }), etapa(5, 1)],
  ])('%s e sem Glória não há cartão', async (_, gloriaDoCiclo, daFicha) => {
    const t = await montar({ gloria: gloriaDoCiclo, etapa: daFicha });

    expect(t.container.querySelector('p-card')).toBeNull();
  });

  it.each([
    ['2º renascimento', { cicloRenascimentos: 2, cicloAscensoes: 0 }, 'B.B.A · 2º renascimento'],
    ['1ª ascensão', { cicloRenascimentos: 5, cicloAscensoes: 1 }, 'B.B.A · 1ª ascensão'],
  ])('etiqueta do ciclo: %s', async (_, doCiclo, etiqueta) => {
    const t = await montar({ gloria: ciclo(2), etapa: etapa(2, 0), lista: [gloria(doCiclo)] });

    expect(t.texto()).toContain(etiqueta);
  });

  async function editando(doCiclo: object, valor: number, noCiclo = 9) {
    const t = await montar({
      mestre: true, alvos: COM_BONUS, gloria: ciclo(noCiclo), etapa: etapa(2, 0), lista: [gloria(doCiclo)],
    });
    await t.clicar('Editar Dragão');
    t.comp.mudar({ valor });
    await t.atualizar();
    return t;
  }
  const ATUAL = { cicloRenascimentos: 2, cicloAscensoes: 0 };

  it('editar para mais conta a diferença', async () => {
    const t = await editando(ATUAL, 4);

    expect(t.texto()).toContain('Este ciclo vai a 11 de 10.');
    expect(salvar().disabled).toBe(true);
  });

  it('editar para menos nunca avisa', async () => {
    await editando(ATUAL, 1, 12);

    expect(caixa()).toBeNull();
    expect(salvar().disabled).toBe(false);
  });

  it('editar Glória de ciclo passado salva direto', async () => {
    const t = await editando({ cicloRenascimentos: 1, cicloAscensoes: 0 }, 50);

    expect(t.texto()).not.toContain('Este ciclo');
    expect(salvar().disabled).toBe(false);
  });

  it('"Dar ajuste" com Tipo Glória tem a mesma caixa', async () => {
    const t = await montar({ mestre: true, alvos: COM_BONUS, gloria: ciclo(8), etapa: etapa(2, 0) });
    await t.clicar('Dar ajuste');
    t.comp.mudar({ alvo: 'VIDA', valor: 3, nome: 'x', categoria: 'GLORIA' });
    await t.atualizar();

    expect(t.texto()).toContain('Este ciclo vai a 11 de 10.');
    expect(caixa()).not.toBeNull();
  });

  it('recusa do máximo mostra a mensagem e a caixa', async () => {
    const t = await anotando(2);
    await t.clicar('Salvar Glória');
    t.http.expectOne(URL).flush(
      { message: 'Este ciclo já tem 10 de 10 de Glória.' }, { status: 422, statusText: 'x' });
    await t.atualizar();

    expect(t.texto()).toContain('Este ciclo já tem 10 de 10 de Glória.');
    expect(salvar().disabled).toBe(true);
    fireEvent.click(caixa()!);
    await t.atualizar();
    await t.clicar('Salvar Glória');
    expect(t.http.expectOne(URL).request.body.passarPorCima).toBe(true);
  });

  it('falha que não é do ciclo desmarca a caixa', async () => {
    const t = await anotando(3);
    fireEvent.click(caixa()!);
    await t.atualizar();
    await t.clicar('Salvar Glória');
    t.http.expectOne(URL).error(new ProgressEvent('error'));
    await t.atualizar();

    expect(t.comp.passarPorCima()).toBe(false);
    expect(salvar().disabled).toBe(true);
  });

  it('depois da recusa do ciclo não mostra a conta velha e pede o resumo de novo', async () => {
    const t = await anotando(2);
    const releu = vi.fn();
    t.comp.ajustesAlterados.subscribe(releu);
    await t.clicar('Salvar Glória');
    t.http.expectOne(URL).flush(
      { message: 'Este ciclo já tem 10 de 10 de Glória.' }, { status: 422, statusText: 'x' });
    await t.atualizar();

    expect(t.texto()).not.toContain('Este ciclo tem 8 de 10.');
    expect(releu).toHaveBeenCalled();
  });

  it('outra recusa não ganha a caixa', async () => {
    const t = await anotando(2);
    await t.clicar('Salvar Glória');
    t.http.expectOne(URL).flush({ message: 'Ficha encerrada.' }, { status: 422, statusText: 'x' });
    await t.atualizar();

    expect(caixa()).toBeNull();
  });
});

describe('FichaAjustesComponent: companheiro (FE-169)', () => {
  beforeAll(prepararAjuda);
  afterEach(() => TestBed.resetTestingModule());

  it('não oferece Glória', async () => {
    const t = await montar({ mestre: true, alvos: { ...ALVOS, bonus: [{ id: 1, nome: 'B.B.A' }] } });
    expect(t.texto()).toContain('Anotar Glória');

    setSignalInput(t.comp, 'companheiro', true);
    await t.atualizar();

    expect(t.texto()).not.toContain('Anotar Glória');
    expect(t.comp.categorias().map((c: { id: string }) => c.id)).not.toContain('GLORIA');
  });
});

describe('FichaAjustesComponent: feitos pelo alto da ficha (FE-199)', () => {
  beforeAll(prepararAjuda);
  afterEach(() => TestBed.resetTestingModule());

  const gloria = { noCiclo: 7, maximo: 10, paraAscender: 0, total: 9 };
  const etapa = { renascimentos: 2, ascensoes: 0, limiteRenascimentos: 5, limiteAscensoes: 5 };
  const alvos = { ...ALVOS, bonus: [{ id: 9, nome: 'Bloqueio' }] };
  const feito = (p: Partial<FichaAjuste>) => ajuste({
    categoria: 'GLORIA', alvo: 'BONUS', alvoConfigId: 9, alvoNome: 'Bloqueio',
    cicloRenascimentos: 2, cicloAscensoes: 0, ...p,
  });
  const lista = [
    feito({ id: 1, nome: 'Venceu o dragão', valor: 2 }),
    feito({ id: 2, nome: 'Feito antigo', valor: 2, cicloRenascimentos: 1 }),
    ajuste({ id: 3 }),
  ];

  it('lista só os feitos do ciclo, com quanto, em que bônus e quando; sem os cartões', async () => {
    const t = await montar({ painel: true, lista, gloria, etapa, alvos });
    expect(t.texto()).toContain('7 de 10 neste ciclo');
    expect(t.texto()).toContain('Venceu o dragão');
    expect(t.texto()).toContain('Bloqueio · 24/12/2026');
    expect(t.texto()).toContain('+2');
    expect(t.texto()).not.toContain('Feito antigo');
    expect(t.texto()).not.toContain('Veneno');
    expect(t.texto()).not.toContain('Ajustes do Mestre');
    expect(screen.queryByRole('button', { name: 'Anotar Glória' })).toBeNull();
  });

  it('ciclo sem feito diz que não há', async () => {
    const t = await montar({ painel: true, gloria: { ...gloria, noCiclo: 0 }, etapa });
    expect(t.texto()).toContain('Nenhum feito neste ciclo.');
  });

  it('Mestre anota ali mesmo; cancelar volta à lista, sem um diálogo sobre o outro', async () => {
    const t = await montar({ painel: true, mestre: true, lista, gloria, etapa, alvos });
    await t.clicar('Anotar Glória');
    expect(t.comp.aberto()).toBe(true);
    expect(t.comp.listaVisivel()).toBe(false);
    await t.clicar('Cancelar');
    expect(t.comp.listaVisivel()).toBe(true);
  });

  it('salvar volta à lista com o feito novo e avisa a ficha; fechar a lista avisa quem abriu', async () => {
    const t = await montar({ painel: true, mestre: true, gloria, etapa, alvos });
    const fechado = vi.fn();
    t.comp.painelFechado.subscribe(fechado);
    await t.clicar('Anotar Glória');
    t.comp.mudar({ alvoConfigId: 9, nome: 'Salvou a vila' });
    await t.atualizar();
    await t.clicar('Salvar Glória');
    t.http.expectOne(URL).flush(feito({ id: 4, nome: 'Salvou a vila', valor: 1 }));
    await t.atualizar();
    t.http.expectOne(URL).flush([feito({ id: 4, nome: 'Salvou a vila', valor: 1 })]);
    await t.atualizar();

    expect(t.alterados).toHaveBeenCalledOnce();
    expect(t.comp.listaVisivel()).toBe(true);
    expect(t.texto()).toContain('Salvou a vila');
    expect(fechado).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('.p-dialog-close-button')!);
    await t.atualizar();
    expect(fechado).toHaveBeenCalledOnce();
  });

  it('ficha encerrada só lê', async () => {
    await montar({ painel: true, mestre: true, encerrada: true, lista, gloria, etapa, alvos });
    expect(screen.queryByRole('button', { name: 'Anotar Glória' })).toBeNull();
  });

  it('erro na leitura oferece tentar de novo', async () => {
    const t = await montar({ painel: true, falha: true, gloria, etapa });
    expect(t.texto()).toContain('Não foi possível carregar os feitos.');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
  });

  describe('aberto já preenchido, vindo de fora (FE-225)', () => {
    async function abrirPedido(pedido: object) {
      const view = await render(FichaAjustesComponent, {
        detectChangesOnRender: false,
        providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting()],
      });
      const comp = view.fixture.componentInstance as any;
      setSignalInput(comp, 'fichaId', 7);
      setSignalInput(comp, 'isMestre', true);
      setSignalInput(comp, 'alvos', ALVOS);
      setSignalInput(comp, 'pedido', pedido);
      const fechado = vi.fn();
      const alterados = vi.fn();
      comp.painelFechado.subscribe(fechado);
      comp.ajustesAlterados.subscribe(alterados);
      const atualizar = async () => {
        view.fixture.detectChanges();
        await view.fixture.whenStable();
        view.fixture.detectChanges();
      };
      await atualizar();
      return { comp, fechado, alterados, atualizar, http: TestBed.inject(HttpTestingController) };
    }

    it('só o diálogo, com a Vida escolhida, e salvar avisa e fecha', async () => {
      const t = await abrirPedido({ alvo: 'VIDA' });
      expect(screen.getByRole('dialog').textContent).toContain('Dar ajuste');
      expect(screen.queryByText('Ajustes do Mestre')).toBeNull();
      expect(t.comp.form().alvo).toBe('VIDA');
      t.http.expectNone(URL);

      t.comp.mudar({ valor: 3, nome: 'Bênção' });
      t.comp.salvar();
      const pedido = t.http.expectOne(URL);
      expect(pedido.request.body).toMatchObject({ alvo: 'VIDA', alvoConfigId: null, valor: 3 });
      pedido.flush({});
      await t.atualizar();
      expect(t.alterados).toHaveBeenCalled();
      expect(t.fechado).toHaveBeenCalled();
      t.http.expectNone(URL);
    });

    it('leva o atributo escolhido, e Cancelar fecha', async () => {
      const t = await abrirPedido({ alvo: 'ATRIBUTO', alvoConfigId: 3 });
      expect(t.comp.form()).toMatchObject({ alvo: 'ATRIBUTO', alvoConfigId: 3 });
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
      expect(t.fechado).toHaveBeenCalled();
    });
  });
});
