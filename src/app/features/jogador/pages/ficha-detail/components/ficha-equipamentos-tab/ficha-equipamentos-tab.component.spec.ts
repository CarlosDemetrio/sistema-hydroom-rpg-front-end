/**
 * FichaEquipamentosTabComponent — Spec: a mochila inteira, com os filhos reais.
 *
 * NOTA JIT: o Vitest não enxerga input()/output()/model(); os decoradores abaixo os ligam.
 */
import { ChangeDetectorRef } from '@angular/core';
import '@shared/ajuda/ajuda.testing';
import { ɵSIGNAL as SIGNAL_SYM, Input, Output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent } from '@testing-library/angular';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FichaItemResponse, FichaInventarioResponse } from '@core/models/ficha-item.model';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { ConfigStore } from '@core/stores/config.store';
import { ToastService } from '@services/toast.service';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';
import { FichaEquipamentosTabComponent } from './ficha-equipamentos-tab.component';
import { FichaItemAcaoComponent, FichaItemCardComponent } from './ficha-item-card/ficha-item-card.component';
import { FichaItemDetalheDrawerComponent } from './ficha-item-detalhe-drawer/ficha-item-detalhe-drawer.component';

const ligar = (classe: { prototype: object }, entradas: string[], saidas: string[] = []) => {
  for (const nome of entradas) Input({ isSignal: true, alias: nome } as Input)(classe.prototype, nome);
  for (const nome of saidas) Output(nome)(classe.prototype, nome);
};
ligar(FichaItemCardComponent, ['item', 'podeEditar', 'ocupado'], ['equipar', 'desequipar', 'verDetalhes']);
ligar(
  FichaItemDetalheDrawerComponent,
  ['visivel', 'item', 'podeEditar', 'isMestre', 'ocupado'],
  ['equipar', 'desequipar', 'remover', 'alterarDurabilidade'],
);
// A saída do model() é o próprio signal
Output('visivelChange')(FichaItemDetalheDrawerComponent.prototype, 'visivel');
ligar(FichaItemAcaoComponent, ['item', 'podeEditar', 'ocupado'], ['equipar', 'desequipar']);
ligar(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel'], ['action']);
ligar(AvisoCargaComponent, ['carga', 'comLinha']);
ligar(BarraAcoesComponent, ['principal', 'secundaria', 'mais', 'rotulo']);

const item = (extra: Partial<FichaItemResponse> = {}): FichaItemResponse => ({
  id: 1,
  fichaId: 10,
  itemConfigId: 5,
  nome: 'Corda',
  equipado: false,
  duracaoAtual: null,
  duracaoPadrao: null,
  quantidade: 1,
  peso: 0,
  pesoEfetivo: 2,
  notas: null,
  adicionadoPor: 'Ana',
  raridadeId: null,
  raridadeNome: null,
  raridadeCor: null,
  dataCriacao: '2024-01-01T00:00:00',
  ...extra,
});

const inventario = (extra: Partial<FichaInventarioResponse> = {}): FichaInventarioResponse => ({
  equipados: [],
  inventario: [item()],
  pesoTotal: 12,
  capacidadeCarga: 30,
  sobrecarregado: false,
  ...extra,
});

const celular = signal(false);
let api: Record<'listarInventario' | 'equipar' | 'desequipar' | 'remover' | 'alterarDurabilidade', ReturnType<typeof vi.fn>>;
let toast: { success: ReturnType<typeof vi.fn> };

function definir(componente: unknown, nome: string, valor: unknown): void {
  const no = (componente as any)[nome][SIGNAL_SYM];
  no.applyValueToInputSignal(no, valor);
}

async function montar({ podeEditar = true, isMestre = false, ativa = true } = {}) {
  const fixture = TestBed.createComponent(FichaEquipamentosTabComponent);
  const alterado = vi.fn();
  for (const [nome, valor] of Object.entries({ fichaId: 10, jogoId: 1, podeEditar, isMestre, ativa })) {
    definir(fixture.componentInstance, nome, valor);
  }
  fixture.componentInstance.inventarioAlterado.subscribe(alterado);
  document.body.appendChild(fixture.nativeElement);
  const atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
  const raiz = fixture.nativeElement as HTMLElement;
  return { fixture, raiz, atualizar, alterado };
}

const textoDe = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
const botoes = (nome: string) =>
  [...document.querySelectorAll('button')].filter(
    (b) => (b.getAttribute('aria-label') ?? textoDe(b).trim()) === nome,
  );
const botao = (nome: string) => botoes(nome)[0];

describe('FichaEquipamentosTabComponent', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as any;
    celular.set(false);
    api = {
      listarInventario: vi.fn(() => of(inventario())),
      equipar: vi.fn(() => of(item({ equipado: true }))),
      desequipar: vi.fn(),
      remover: vi.fn(() => of(undefined)),
      alterarDurabilidade: vi.fn(),
    };
    toast = { success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        { provide: FichaItemService, useValue: api },
        { provide: ConfigApiService, useValue: {} },
        { provide: ConfigStore, useValue: { atributos: () => [{ abreviacao: 'FOR', nome: 'Força' }] } },
        { provide: ToastService, useValue: toast },
        { provide: TelaCelular, useValue: { celular, deitado: signal(false) } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('equipar relê peso e capacidade e avisa a ficha', async () => {
    const t = await montar();
    api.listarInventario.mockReturnValue(
      of(inventario({ equipados: [item({ equipado: true })], inventario: [], pesoTotal: 14, capacidadeCarga: 45 })),
    );
    fireEvent.click(botao('Equipar Corda'));
    await t.atualizar();

    expect(textoDe(t.raiz)).toContain('14 de 45 kg');
    expect(textoDe(t.raiz)).toContain('Equipados (1)');
    expect(t.alterado).toHaveBeenCalledTimes(1);
  });

  it('com limite 0 mostra só o peso, sem barra', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ capacidadeCarga: 0 })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Peso');
    expect(textoDe(t.raiz)).toContain('12 kg');
    expect(textoDe(t.raiz)).not.toContain('de 0');
    expect(t.raiz.querySelector('p-progressbar')).toBeNull();
    expect(textoDe(t.raiz)).not.toContain('FOR x 3');
  });

  it('o aviso de excesso segue a API, e não um percentual fixo (J50)', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ pesoTotal: 25 })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Perto do limite');
    expect(textoDe(t.raiz)).not.toContain('mais que o limite');
  });

  it('com penalidade, o aviso diz o que caiu e quanto aliviar, uma vez só', async () => {
    api.listarInventario.mockReturnValue(of(inventario({
      pesoTotal: 42, capacidadeCarga: 32, sobrecarregado: true,
      carga: {
        peso: 42, limite: 32, temFaixas: true, aliviar: 10,
        faixa: { aPartirDe: 100, penalidades: [{ alvo: 'ATRIBUTO', alvoConfigId: 3, alvoNome: 'Agilidade', valor: 2 }] },
      },
    })));
    const t = await montar();

    expect(textoDe(t.raiz)).toContain('Peso 42 de 32 kg. Agilidade −2. Alivie 10 kg para voltar ao normal.');
    expect(textoDe(t.raiz)).not.toContain('mais que o limite');
  });

  it('acima do limite avisa em texto', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ pesoTotal: 31, sobrecarregado: true })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Você está carregando mais que o limite.');
    expect(textoDe(t.raiz)).not.toContain('Perto do limite');
  });

  it('para quem não é o dono o aviso de peso fala da ficha', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ pesoTotal: 31, sobrecarregado: true })));
    const t = await montar();
    definir(t.fixture.componentInstance, 'ehDono', false);
    t.fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    t.fixture.detectChanges();
    expect(textoDe(t.raiz)).toContain('Carregando mais que o limite.');
    expect(textoDe(t.raiz)).not.toContain('Você está');
    expect(textoDe(t.raiz)).not.toContain('Perto do limite');
  });

  it('mochila vazia tem um botão só de adicionar', async () => {
    api.listarInventario.mockReturnValue(of(inventario({ inventario: [], pesoTotal: 0 })));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('A mochila está vazia.');
    expect(botoes('Adicionar item')).toHaveLength(1);
  });

  it('no celular o "Adicionar item" vai para a barra, uma vez só', async () => {
    celular.set(true);
    const t = await montar();
    expect(t.raiz.querySelector('app-barra-acoes')).toBeTruthy();
    expect(botoes('Adicionar item')).toHaveLength(1);
  });

  it('sem barra com a aba escondida ou só para leitura', async () => {
    celular.set(true);
    const fora = await montar({ ativa: false });
    expect(fora.raiz.querySelector('app-barra-acoes')).toBeNull();
    fora.raiz.remove();
    const leitura = await montar({ podeEditar: false });
    expect(leitura.raiz.querySelector('app-barra-acoes')).toBeNull();
  });

  it('tabela no computador e linhas no celular', async () => {
    const computador = await montar();
    expect(computador.raiz.querySelector('p-table')).toBeTruthy();
    computador.raiz.remove();
    celular.set(true);
    const telefone = await montar();
    expect(telefone.raiz.querySelector('p-table')).toBeNull();
    expect(telefone.raiz.querySelector('app-ficha-item-card')).toBeTruthy();
  });

  it('erro ao carregar oferece tentar de novo', async () => {
    api.listarInventario.mockReturnValueOnce(throwError(() => new Error('x')));
    const t = await montar();
    expect(textoDe(t.raiz)).toContain('Não foi possível carregar a mochila.');
    fireEvent.click(botao('Tentar novamente'));
    await t.atualizar();
    expect(textoDe(t.raiz)).toContain('Corda');
  });

  async function pedirRemocao() {
    const t = await montar();
    const confirmacao = t.fixture.debugElement.injector.get(ConfirmationService);
    const confirmar = vi.spyOn(confirmacao, 'confirm');
    fireEvent.click(botao('Ver detalhes de Corda'));
    await t.atualizar();
    fireEvent.click(botao('Remover'));
    await t.atualizar();
    return { t, pedido: confirmar.mock.calls[0][0] };
  }

  it('remover pede confirmação e só comemora depois da resposta (J49)', async () => {
    const { t, pedido } = await pedirRemocao();
    expect(api.remover).not.toHaveBeenCalled();
    pedido.accept!();
    await t.atualizar();
    expect(api.remover).toHaveBeenCalledWith(10, 1);
    expect(toast.success).toHaveBeenCalledWith('"Corda" removido da mochila.');
    expect(t.alterado).toHaveBeenCalled();
  });

  it('remoção que falha não diz que removeu (J49)', async () => {
    api.remover.mockReturnValue(throwError(() => new Error('x')));
    const { t, pedido } = await pedirRemocao();
    pedido.accept!();
    await t.atualizar();
    expect(toast.success).not.toHaveBeenCalled();
    expect(t.alterado).not.toHaveBeenCalled();
  });
});
