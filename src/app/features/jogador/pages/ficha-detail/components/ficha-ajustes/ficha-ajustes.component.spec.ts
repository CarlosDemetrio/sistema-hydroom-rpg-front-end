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

async function montar(o: { mestre?: boolean; lista?: FichaAjuste[]; encerrada?: boolean; falha?: boolean; alvos?: unknown } = {}) {
  const view = await render(FichaAjustesComponent, {
    detectChangesOnRender: false,
    providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting()],
  });
  const comp = view.fixture.componentInstance as any;
  setSignalInput(comp, 'fichaId', 7);
  setSignalInput(comp, 'isMestre', o.mestre ?? false);
  setSignalInput(comp, 'alvos', o.alvos ?? ALVOS);
  setSignalInput(comp, 'encerrada', o.encerrada ?? false);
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
