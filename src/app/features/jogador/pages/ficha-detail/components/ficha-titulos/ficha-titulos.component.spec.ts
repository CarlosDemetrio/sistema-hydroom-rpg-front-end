/** Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não liga input() pelo template. */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from '@openng/optimus-ui/api';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FichaTitulo } from '@core/models/ficha-titulo.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { FichaTitulosComponent } from './ficha-titulos.component';

/** A ajuda tem spec própria, e o JIT não liga o input() dela */
@Component({ selector: 'app-ajuda', template: '' })
class AjudaStub {
  @Input() chave?: string;
}

const URL = '/api/v1/fichas/7/titulos';
const CONFIGS = '/api/v1/configuracoes/vantagens?jogoId=3';

const titulo = (p: Partial<FichaTitulo> = {}): FichaTitulo => ({
  tipo: 'AVULSO', id: 1, nome: 'o Sem Sombra', descricao: 'Perdeu a sombra', exibido: false, ...p,
});

async function montar(o: { mestre?: boolean; podeEditar?: boolean; lista?: FichaTitulo[] } = {}) {
  TestBed.overrideComponent(FichaTitulosComponent, {
    remove: { imports: [AjudaComponent] },
    add: { imports: [AjudaStub] },
  });
  const view = await render(FichaTitulosComponent, {
    detectChangesOnRender: false,
    providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting()],
  });
  const comp = view.fixture.componentInstance as any;
  setInput(comp, 'fichaId', 7);
  setInput(comp, 'jogoId', 3);
  setInput(comp, 'isMestre', o.mestre ?? false);
  setInput(comp, 'podeEditar', o.podeEditar ?? true);
  const exibido = vi.fn();
  const mudaram = vi.fn();
  comp.exibidoMudou.subscribe(exibido);
  comp.titulosMudaram.subscribe(mudaram);
  const http = TestBed.inject(HttpTestingController);
  const atualizar = async () => {
    view.fixture.detectChanges();
    await view.fixture.whenStable();
    view.fixture.detectChanges();
  };
  await atualizar();
  http.expectOne(URL).flush(o.lista ?? []);
  await atualizar();
  const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
  const clicar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await atualizar();
  };
  const confirmacoes: Confirmation[] = [];
  const confirmacao = view.fixture.debugElement.injector.get(ConfirmationService);
  vi.spyOn(confirmacao, 'confirm').mockImplementation((c) => {
    confirmacoes.push(c);
    return confirmacao;
  });
  return { view, comp, http, exibido, mudaram, atualizar, texto, clicar, confirmacoes };
}

describe('FichaTitulosComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('escolher um título chama exibirTitulo e avisa o topo; "Nenhum" limpa', async () => {
    const t = await montar({ lista: [titulo(), titulo({ tipo: 'CADASTRADO', id: 1, nome: 'o Teimoso', exibido: true })] });
    expect(t.exibido).toHaveBeenLastCalledWith('o Teimoso');

    fireEvent.click(screen.getByRole('radio', { name: /o Sem Sombra/ }));
    await t.atualizar();
    const pedido = t.http.expectOne(`${URL}/exibido`);
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body).toEqual({ tipo: 'AVULSO', id: 1 });
    expect(t.exibido).toHaveBeenLastCalledWith('o Sem Sombra');
    pedido.flush(null, { status: 204, statusText: 'No Content' });
    await t.atualizar();

    fireEvent.click(screen.getByRole('radio', { name: 'Nenhum' }));
    await t.atualizar();
    expect(t.http.expectOne(`${URL}/exibido`).request.body).toEqual({});
    expect(t.exibido).toHaveBeenLastCalledWith(null);
  });

  it('se o servidor recusa a escolha, relê e o topo volta', async () => {
    const t = await montar({ lista: [titulo({ exibido: true })] });
    fireEvent.click(screen.getByRole('radio', { name: 'Nenhum' }));
    await t.atualizar();
    t.http.expectOne(`${URL}/exibido`).flush({}, { status: 422, statusText: 'x' });
    t.http.expectOne(URL).flush([titulo({ exibido: true })]);
    await t.atualizar();
    expect(t.exibido).toHaveBeenLastCalledWith('o Sem Sombra');
  });

  it('jogador não vê "Dar título" nem "Retirar"', async () => {
    await montar({ lista: [titulo()] });
    expect(screen.queryByRole('button', { name: /Dar título/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Retirar/ })).toBeNull();
  });

  it('sem título o jogador não vê o bloco; o Mestre vê "Sem títulos" e o botão', async () => {
    const jogador = await montar();
    expect(jogador.view.container.textContent!.trim()).toBe('');
    TestBed.resetTestingModule();
    document.body.innerHTML = '';

    const mestre = await montar({ mestre: true });
    expect(mestre.texto()).toContain('Sem títulos');
    expect(screen.getByRole('button', { name: 'Dar título' })).toBeTruthy();
  });

  it('quem só lê vê os títulos sem escolha', async () => {
    const t = await montar({ podeEditar: false, lista: [titulo({ exibido: true })] });
    expect(t.texto()).toContain('o Sem Sombra');
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('criar na hora envia nome e descrição; vazio não envia', async () => {
    const t = await montar({ mestre: true });
    await t.clicar('Dar título');
    t.http.expectOne(CONFIGS).flush([]);
    t.comp.modo.set('criar');
    t.comp.nome.set('   ');
    await t.atualizar();
    t.comp.dar();
    t.http.expectNone(URL);

    t.comp.nome.set(' o Matador de Dragões ');
    t.comp.descricao.set('Matou o dragão do norte');
    t.comp.dar();
    const pedido = t.http.expectOne(URL);
    expect(pedido.request.body).toEqual({ nome: 'o Matador de Dragões', descricao: 'Matou o dragão do norte' });
    pedido.flush(titulo());
    t.http.expectOne(URL).flush([titulo({ nome: 'o Matador de Dragões', exibido: true })]);
    await t.atualizar();
    expect(t.exibido).toHaveBeenLastCalledWith('o Matador de Dragões');
    expect(t.comp.aberto()).toBe(false);
  });

  it('título do jogo vai pelo endpoint de vantagem, e o que a ficha já tem não se oferece', async () => {
    const t = await montar({ mestre: true, lista: [titulo({ tipo: 'CADASTRADO', nome: 'o Teimoso' })] });
    await t.clicar('Dar título');
    t.http.expectOne(CONFIGS).flush([
      { id: 10, nome: 'o Teimoso', tipoVantagem: 'TITULO' },
      { id: 11, nome: 'o Justo', tipoVantagem: 'TITULO' },
      { id: 12, nome: 'Ataque', tipoVantagem: 'VANTAGEM' },
    ]);
    await t.atualizar();
    expect(t.comp.paraDar().map((c: { id: number }) => c.id)).toEqual([11]);

    t.comp.escolhido.set(11);
    t.comp.dar();
    const pedido = t.http.expectOne('/api/v1/fichas/7/vantagens');
    expect(pedido.request.body).toEqual({ vantagemConfigId: 11 });
    pedido.flush({});
    t.http.expectOne(URL).flush([]);
    expect(t.mudaram).toHaveBeenCalled();
  });

  it('retirar pede confirmação; cada tipo tem o seu endpoint', async () => {
    const t = await montar({
      mestre: true,
      lista: [titulo({ id: 4 }), titulo({ tipo: 'CADASTRADO', id: 9, nome: 'o Teimoso' })],
    });
    await t.clicar('Retirar o Sem Sombra');
    t.http.expectNone(`${URL}/4`);
    t.confirmacoes[0].accept!();
    t.http.expectOne(`${URL}/4`).flush(null);
    t.http.expectOne(URL).flush([titulo({ tipo: 'CADASTRADO', id: 9, nome: 'o Teimoso' })]);
    await t.atualizar();

    await t.clicar('Retirar o Teimoso');
    t.confirmacoes[1].accept!();
    expect(t.http.expectOne('/api/v1/fichas/7/vantagens/9').request.method).toBe('DELETE');
  });

  it('resposta de uma ficha anterior não entra na atual', async () => {
    const t = await montar({ lista: [titulo()] });
    setInput(t.comp, 'recarregar', 1);
    await t.atualizar();
    const velho = t.http.expectOne(URL);
    setInput(t.comp, 'fichaId', 8);
    await t.atualizar();
    t.http.expectOne('/api/v1/fichas/8/titulos').flush([titulo({ nome: 'o Novo' })]);
    velho.flush([titulo({ nome: 'o Velho' })]);
    await t.atualizar();
    expect(t.texto()).toContain('o Novo');
    expect(t.texto()).not.toContain('o Velho');
  });

  it('fechar com texto escrito pergunta antes', async () => {
    const t = await montar({ mestre: true });
    await t.clicar('Dar título');
    t.http.expectOne(CONFIGS).flush([]);
    t.comp.modo.set('criar');
    t.comp.nome.set('o Quase');
    t.comp.fechar();
    expect(t.comp.aberto()).toBe(true);
    t.confirmacoes[0].accept!();
    expect(t.comp.aberto()).toBe(false);
  });

  it('"Do jogo" sem título para dar, ou carregando, não habilita "Dar título"', async () => {
    const t = await montar({ mestre: true });
    await t.clicar('Dar título');
    const botao = () => screen.getAllByRole<HTMLButtonElement>('button', { name: 'Dar título' }).at(-1)!;
    expect(botao().disabled).toBe(true);
    t.http.expectOne(CONFIGS).flush([]);
    await t.atualizar();
    expect(botao().disabled).toBe(true);
    expect(t.texto()).toContain('Nenhum título do jogo para dar');
  });

  it('falha ao ler os títulos do jogo mostra o erro com "Tentar novamente", não vazio', async () => {
    const t = await montar({ mestre: true });
    await t.clicar('Dar título');
    t.http.expectOne(CONFIGS).flush({}, { status: 0, statusText: 'x' });
    await t.atualizar();
    expect(t.texto()).toContain('Não foi possível carregar os títulos do jogo');
    expect(t.texto()).not.toContain('Nenhum título do jogo para dar');

    await t.clicar('Tentar novamente');
    t.http.expectOne(CONFIGS).flush([{ id: 11, nome: 'o Justo', tipoVantagem: 'TITULO' }]);
    await t.atualizar();
    expect(t.comp.paraDar().length).toBe(1);
    expect(t.texto()).not.toContain('Não foi possível carregar os títulos do jogo');
  });

  it('se a escolha e a releitura falham, volta o que estava salvo', async () => {
    const t = await montar({ lista: [titulo({ exibido: true })] });
    fireEvent.click(screen.getByRole('radio', { name: 'Nenhum' }));
    await t.atualizar();
    t.http.expectOne(`${URL}/exibido`).flush({}, { status: 0, statusText: 'x' });
    t.http.expectOne(URL).flush({}, { status: 0, statusText: 'x' });
    await t.atualizar();
    expect(t.exibido).toHaveBeenLastCalledWith('o Sem Sombra');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /o Sem Sombra/ }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Nenhum' }).checked).toBe(false);
  });

  it('a confirmação de retirar quebra um nome longo sem espaço', async () => {
    const t = await montar({ mestre: true, lista: [titulo({ nome: 'o'.repeat(100) })] });
    vi.restoreAllMocks();
    await t.clicar(/^Retirar o/);
    const dialogo = document.body.querySelector<HTMLElement>('.p-confirmdialog')!;
    expect(dialogo.style.overflowWrap).toBe('anywhere');
  });

  it('nome longo quebra linha', async () => {
    const t = await montar({ lista: [titulo({ nome: 'o'.repeat(100) })] });
    expect(t.view.container.querySelector('.quebra')).not.toBeNull();
  });
});
