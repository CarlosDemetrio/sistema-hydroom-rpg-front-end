import { digitarPorCima } from '@shared/digitar-numero.testing';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { Component, Input, Output, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';

import { FichaAptidoesTabComponent } from './ficha-aptidoes-tab.component';
import { AjudaComponent } from '@shared/ajuda';
import { ConfigStore } from '@core/stores/config.store';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { TabelaDoDadoComponent } from '@shared/components/parcelas/tabela-do-dado.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { AuthService } from '@services/auth.service';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { ContaComDadoComponent } from '@shared/components/parcelas/conta-com-dado.component';
import { FichaAptidaoResponse } from '@core/models/ficha.model';

@Component({ selector: 'app-ajuda', template: '<span [attr.data-ajuda]="chave"></span>' })
class AjudaStub {
  @Input() chave = '';
}

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, unknown>)[nome] as Record<symbol, any>;
  const no = sinal[SIGNAL as symbol];
  no.applyValueToInputSignal(no, valor);
}

for (const nome of ['parcelas', 'total', 'numero', 'comLigacao']) {
  Input({ isSignal: true, alias: nome } as Input)(ParcelasComponent.prototype, nome);
}
Input({ isSignal: true, alias: 'conta' } as Input)(GavetaDaContaComponent.prototype, 'conta');
Input({ isSignal: true, alias: 'daFicha' } as Input)(GavetaDaContaComponent.prototype, 'daFicha');
Input({ isSignal: true, alias: 'dado' } as Input)(GavetaDaContaComponent.prototype, 'dado');
Input({ isSignal: true, alias: 'jogoId' } as Input)(GavetaDaContaComponent.prototype, 'jogoId');
for (const nome of ['nome', 'valor', 'dado', 'compacto']) Input({ isSignal: true, alias: nome } as Input)(NumeroDeTesteComponent.prototype, nome);
Output()(NumeroDeTesteComponent.prototype, 'abrir');
for (const nome of ['bonus', 'faces', 'daFicha', 'semFrase', 'marcada']) Input({ isSignal: true, alias: nome } as Input)(TabelaDoDadoComponent.prototype, nome);
for (const nome of ['conta', 'dado', 'de', 'daFicha', 'jogoId']) Input({ isSignal: true, alias: nome } as Input)(ContaComDadoComponent.prototype, nome);

const aptidao = (id: number, nome: string, total = 3): FichaAptidaoResponse => ({
  id, aptidaoConfigId: id, aptidaoNome: nome, base: 2, sorte: 0, classe: 1, total,
});

const atualizarAptidoes = vi.fn();

async function montar(aptidoes: FichaAptidaoResponse[], configs: unknown[] = [], sorte = false) {
  atualizarAptidoes.mockReset().mockReturnValue(of([]));
  TestBed.overrideComponent(FichaAptidoesTabComponent, {
    remove: { imports: [AjudaComponent] },
    add: { imports: [AjudaStub] },
  });
  const r = await render(FichaAptidoesTabComponent, {
    detectChangesOnRender: false,
    providers: [
      provideNoopAnimations(),
      { provide: PartesJogoService, useValue: { dadoDosTestes: (jogoId: number) => (jogoId === 10 ? 20 : null), ligada: () => true } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }), saiu: signal(false) } },
      { provide: ConfigStore, useValue: { aptidoes: signal(configs) } },
      { provide: FichasApiService, useValue: { atualizarAptidoes } },
    ],
  });
  setSignalInput(r.fixture.componentInstance, 'aptidoes', aptidoes);
  setSignalInput(r.fixture.componentInstance, 'fichaId', 42);
  setSignalInput(r.fixture.componentInstance, 'isMestre', sorte);
  setSignalInput(r.fixture.componentInstance, 'podeDarSorte', sorte);
  r.fixture.detectChanges();
  const texto = () => (r.container.textContent ?? '').replace(/\s+/g, ' ');
  const buscar = (termo: string) => {
    fireEvent.input(r.container.querySelector('input[type="search"]')!, { target: { value: termo } });
    r.fixture.detectChanges();
  };
  return { ...r, texto, buscar };
}

describe('FichaAptidoesTabComponent', () => {
  it('lista à vista, sem sanfona', async () => {
    const { container } = await montar([aptidao(1, 'Atletismo'), aptidao(2, 'Furtividade')]);
    expect(container.querySelector('p-accordion')).toBeNull();
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });

  it('mostra uma linha por aptidão agrupada pelo tipo do jogo', async () => {
    const { texto, container } = await montar(
      [aptidao(1, 'Atletismo'), aptidao(2, 'Lábia', 5)],
      [{ id: 1, tipoAptidaoNome: 'Físicas' }],
    );
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(texto()).toContain('Físicas');
    expect(texto()).toContain('Outras');
    expect(texto()).toContain('base 2 · sorte 0 · classe 1 · outros 2');
  });

  it('sem os tipos carregados não inventa grupo', async () => {
    const { texto } = await montar([aptidao(1, 'Atletismo')]);
    expect(texto()).not.toContain('Outras');
  });

  const muitas = (quantas: number) => [
    aptidao(1, 'Atletismo'), aptidao(2, 'Lábia'),
    ...Array.from({ length: quantas - 2 }, (_, i) => aptidao(i + 3, `Ofício ${i}`)),
  ];

  it('a busca ignora acento e maiúscula e avisa quando não acha', async () => {
    const { texto, buscar } = await montar(muitas(9));
    buscar('labi');
    expect(texto()).toContain('Lábia');
    expect(texto()).not.toContain('Atletismo');
    buscar('zzz');
    expect(texto()).toContain('Nenhuma aptidão com esse nome');
  });

  it('até 8 não há busca; se a lista cai para 8 com texto digitado, o filtro sai junto', async () => {
    const { container, fixture, buscar } = await montar(muitas(9));
    buscar('labi');
    setSignalInput(fixture.componentInstance, 'aptidoes', muitas(8));
    fixture.detectChanges();

    expect(container.querySelector('input[type="search"]')).toBeNull();
    expect(container.querySelectorAll('li')).toHaveLength(8);
  });

  it('sem aptidões explica o que falta', async () => {
    const { texto } = await montar([]);
    expect(texto()).toContain('Esta ficha ainda não tem aptidões');
    expect(document.querySelector('input[type="search"]')).toBeNull();
  });

  it('quem não é Mestre não vê o botão de Sorte', async () => {
    await montar([aptidao(1, 'Atletismo')]);
    expect(document.querySelector('[aria-label^="Sorte de"]')).toBeNull();
  });

  it('a Sorte manda só a aptidão e a sorte', async () => {
    const { fixture } = await montar([aptidao(1, 'Atletismo'), aptidao(2, 'Lábia')], [], true);
    const comp = fixture.componentInstance as any;
    const alteradas = vi.fn();
    comp.aptidoesAlteradas.subscribe(alteradas);
    fireEvent.click(document.querySelector('[aria-label="Sorte de Lábia"]')!);
    comp.sorte.set(-2);
    comp.gravarSorte();

    expect(atualizarAptidoes).toHaveBeenCalledWith(42, [{ aptidaoConfigId: 2, sorte: -2 }]);
    expect(alteradas).toHaveBeenCalledOnce();
    expect(comp.emEdicao()).toBeNull();
  });

  it('resposta atrasada da Sorte não fecha a que foi aberta depois', async () => {
    const { fixture } = await montar([aptidao(1, 'Atletismo'), aptidao(2, 'Lábia')], [], true);
    const comp = fixture.componentInstance as any;
    const resposta = new Subject<unknown[]>();
    atualizarAptidoes.mockReturnValue(resposta);
    fireEvent.click(document.querySelector('[aria-label="Sorte de Lábia"]')!);
    comp.gravarSorte();
    comp.fecharSorte();
    fireEvent.click(document.querySelector('[aria-label="Sorte de Atletismo"]')!);
    resposta.next([]);

    expect(comp.emEdicao()?.aptidaoNome).toBe('Atletismo');
  });

  it('Sorte fora de −999 a 999 é recusada, com o motivo, e o campo mostra o que vai', async () => {
    const { fixture } = await montar([aptidao(1, 'Atletismo')], [], true);
    const comp = fixture.componentInstance as any;
    fireEvent.click(document.querySelector('[aria-label="Sorte de Atletismo"]')!);
    comp.sorte.set(5000);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const campo = document.querySelector<HTMLInputElement>('#sorte-valor')!;
    fireEvent.blur(campo);
    fixture.detectChanges();

    const salvar = screen.getByRole('button', { name: 'Salvar sorte' }) as HTMLButtonElement;
    expect(campo.value.replace(/\D/g, '')).toBe('5000');
    expect(comp.sorte()).toBe(5000);
    expect(salvar.disabled).toBe(true);
    expect(document.body.textContent).toContain('A sorte vai de −999 a 999.');
    comp.gravarSorte();
    expect(atualizarAptidoes).not.toHaveBeenCalled();
  });

  it('com as origens, a linha é só o nome e o total; o ajuste está na conta', async () => {
    const { fixture, texto } = await montar([aptidao(1, 'Atletismo', 5)]);
    setSignalInput(fixture.componentInstance, 'origens', [{ id: 1, configId: 1, nome: 'Atletismo', total: 5, origens: [
      { origem: 'PONTOS', nome: 'Pontos', valor: 2, insolitus: false, formula: null, atributos: null },
      { origem: 'AJUSTE', nome: 'Bênção', valor: 2, insolitus: false, formula: null, atributos: null },
    ] }]);
    fixture.detectChanges();
    expect(texto()).not.toContain('classe 1');
    fireEvent.click(document.querySelector('[aria-label="Atletismo: total 5. Ver de onde vem"]')!);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('Ajuste do Mestre: Bênção');
  });

  it('"-100" selecionado, digitar "-50" dá −50', async () => {
    const r = await montar([{ ...aptidao(2, 'Lábia'), sorte: -100 }], [], true);
    const comp = r.fixture.componentInstance as any;
    const assentar = async () => { r.fixture.detectChanges(); await r.fixture.whenStable(); r.fixture.detectChanges(); };
    fireEvent.click(document.querySelector('[aria-label="Sorte de Lábia"]')!);
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('#sorte-valor')!;
    await digitarPorCima(campo, '-50', assentar);

    expect(campo.value).toBe('-50');
    expect(comp.sorte()).toBe(-50);
  });

  it('com as origens, o "Sorte" do Mestre fica na linha, antes do total', async () => {
    const { fixture, container } = await montar([aptidao(1, 'Atletismo', 5)], [], true);
    setSignalInput(fixture.componentInstance, 'origens', []);
    fixture.detectChanges();
    const botoes = [...container.querySelectorAll('li button')].map((b) => b.getAttribute('aria-label'));
    expect(botoes).toEqual(['Sorte de Atletismo', 'Atletismo: total 5. Ver de onde vem']);
    expect(container.querySelector('li .linha-secundaria')).toBeNull();
  });

  it('o "Sorte" do Mestre tem ícone, para parecer botão', async () => {
    await montar([aptidao(1, 'Atletismo')], [], true);
    const botao = document.querySelector('[aria-label="Sorte de Atletismo"]')!;
    expect(botao.querySelector('i.pi-pencil[aria-hidden="true"]')).not.toBeNull();
    expect(botao.textContent!.trim()).toBe('Sorte');
  });

  it('com o dado do jogo da ficha, o total vira botão e a gaveta traz a tabela', async () => {
    const r = await montar([aptidao(1, 'Atletismo', 5)]);
    setSignalInput(r.fixture.componentInstance, 'jogoId', 10);
    setSignalInput(r.fixture.componentInstance, 'origens', [{ configId: 1, nome: 'Atletismo', total: 5, origens: [] }]);
    r.fixture.detectChanges();
    fireEvent.click(screen.getByRole('button', { name: 'Atletismo: +5. Ver com o dado' }));
    r.fixture.detectChanges();
    expect(document.body.textContent).toContain('Ache o número do d20');
  });
});

describe('FichaAptidoesTabComponent com exigência', () => {
  const requisitos = [{ alternativas: [{ texto: 'Agilidade 10', tem: 7, atendido: false, aptidaoConfigId: null, minimo: null }] }];

  it('com pontos, diz que eles ficam', async () => {
    const { texto } = await montar([{ ...aptidao(1, 'Prestidigitação'), requisitos }]);
    expect(texto()).toContain('Requer Agilidade 10 (tem 7). Os pontos ficam, mas não dá para pôr mais.');
  });

  it('sem pontos, só o que falta', async () => {
    const { texto } = await montar([{ ...aptidao(1, 'Prestidigitação'), base: 0, requisitos }]);
    expect(texto()).toContain('Requer Agilidade 10 (tem 7).');
    expect(texto()).not.toContain('Os pontos ficam');
  });

  it('sem exigência não há linha a mais', async () => {
    const { container } = await montar([aptidao(1, 'Atletismo')]);
    expect(container.querySelector('.pi-lock')).toBeNull();
  });
});
