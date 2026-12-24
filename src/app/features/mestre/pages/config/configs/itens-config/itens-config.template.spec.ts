/** Template de verdade: o spec principal usa um stub e não enxerga a tela. */
import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ItensConfigComponent } from './itens-config.component';
import { ItemConfigService } from '@core/services/business/config/item-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { AJUDA } from '@shared/ajuda/ajuda.textos';
import { prepararAjuda, tocarNaAjuda } from '@shared/ajuda/ajuda.testing';

const item = {
  id: 7, jogoId: 10, nome: 'Espada', raridadeId: 1, tipoId: 2, peso: 1.5, valor: 50,
  duracaoPadrao: 10, nivelMinimo: 3, propriedades: 'versátil', descricao: 'Ferro', ordemExibicao: 4,
  efeitos: [], requisitos: [],
};

async function abrir(loadItems = vi.fn().mockReturnValue(of([])), raridades: unknown[] = []) {
  const vazio = vi.fn().mockReturnValue(of([]));
  const updateItem = vi.fn().mockReturnValue(of({}));
  const r = await render(ItensConfigComponent, {
    providers: [
      provideRouter([]),
      {
        provide: ItemConfigService,
        useValue: {
          loadItems,
          createItem: vi.fn().mockReturnValue(of({})),
          updateItem,
          getItem: vi.fn().mockReturnValue(of(item)),
          currentGameId: () => 10,
          hasCurrentGame: () => true,
          currentGame: () => ({ nome: 'Campanha' }),
        },
      },
      {
        provide: ConfigApiService,
        useValue: {
          listRaridadesItem: vi.fn().mockReturnValue(of(raridades)),
          listTiposItem: vazio,
          listAtributos: vazio,
          listAptidoes: vazio,
          listBonus: vazio,
        },
      },
      { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
    ],
  });
  const atualizar = async () => {
    r.fixture.detectChanges();
    await r.fixture.whenStable();
    r.fixture.detectChanges();
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comp = r.fixture.componentInstance as any;
  return { ...r, comp, atualizar, loadItems, updateItem };
}

const link = (nome: string) => screen.getAllByRole('link', { name: new RegExp(nome) })[0].getAttribute('href');

describe('ItensConfigComponent — tela', () => {
  beforeAll(() => {
    // O jsdom não tem ResizeObserver, que as abas do PrimeNG usam
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  beforeAll(prepararAjuda);
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => vi.unstubAllGlobals());

  it('o "?" da tela abre o texto pelo toque', async () => {
    const { atualizar } = await abrir();

    expect(await tocarNaAjuda('config.item.tela', atualizar)).toContain(AJUDA['config.item.tela'].texto);
  });

  it.each(['config.item.peso', 'config.item.durabilidade', 'config.item.efeitos'] as const)(
    'o "?" %s abre o texto pelo toque',
    async (chave) => {
      const { comp, atualizar } = await abrir();
      comp.editItem(item);
      await atualizar();
      if (chave === 'config.item.efeitos') {
        comp.activeTab.set('efeitos');
        await atualizar();
      }

      expect(await tocarNaAjuda(chave, atualizar)).toContain(AJUDA[chave].texto);
    },
  );

  it('valor, durabilidade e nível mínimo só aceitam inteiro', async () => {
    const { comp, atualizar } = await abrir();
    comp.openDialog();
    await atualizar();

    for (const id of ['item-valor', 'item-duracaoPadrao', 'item-nivelMinimo']) {
      const campo = document.getElementById(id) as HTMLInputElement;
      campo.focus();
      fireEvent.keyPress(campo, { key: ',', code: 'Comma', which: 44, charCode: 44 });
      fireEvent.input(campo, { target: { value: '2,5' } });
      fireEvent.blur(campo);
      expect(campo.value).not.toContain(',');
    }
  });

  it('a aba volta a "Dados" ao abrir outro item (FM-81)', async () => {
    const { comp, atualizar } = await abrir();
    comp.editItem(item);
    await atualizar();
    const aba = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) =>
      t.textContent?.includes('Efeitos'),
    )!;
    aba.click();
    await atualizar();
    expect(comp.activeTab()).toBe('efeitos');

    comp.closeDialog();
    comp.openDialog();
    expect(comp.activeTab()).toBe('dados');
  });

  it('escolher a raridade no select mostra a cor dela (FM-08)', async () => {
    const { comp, atualizar } = await abrir(undefined, [{ id: 1, nome: 'Comum', cor: '#9d9d9d' }]);
    comp.openDialog();
    await atualizar();

    fireEvent.click(document.querySelector('#item-raridade')!.closest('p-select')!);
    await atualizar();
    fireEvent.click(screen.getByRole('option', { name: 'Comum', hidden: true }));
    await atualizar();

    expect(comp.raridadeSelecionadaCor()).toBe('#9d9d9d');
    expect(comp.form.value.raridadeId).toBe(1);
  });

  it('editar um item envia todos os campos, com o id dele', async () => {
    const { comp, atualizar, updateItem } = await abrir();
    comp.editItem(item);
    await atualizar();

    comp.save();

    const fora = ['id', 'jogoId', 'efeitos', 'requisitos'];
    const campos = Object.fromEntries(Object.entries(item).filter(([nome]) => !fora.includes(nome)));
    expect(updateItem).toHaveBeenCalledWith(item.id, campos);
  });

  it('jogo vazio diz o que falta e leva até lá', async () => {
    await abrir();

    expect(screen.getByText('Nenhum item cadastrado')).toBeTruthy();
    expect(link('Raridades')).toBe('/mestre/config/raridades-item');
    expect(link('Tipos de Item')).toBe('/mestre/config/tipos-item');
  });

  it('erro de carga oferece tentar de novo e não parece lista vazia', async () => {
    const carga = vi.fn().mockReturnValueOnce(throwError(() => new Error('x'))).mockReturnValue(of([]));
    const { fixture } = await abrir(carga);

    expect(screen.queryByText('Nenhum item cadastrado')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    fixture.detectChanges();

    expect(carga).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Nenhum item cadastrado')).toBeTruthy();
  });

  it('o diálogo tem os botões no rodapé e o rótulo de durabilidade sem "null"', async () => {
    const { fixture } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: /Novo Item/ }));
    fixture.detectChanges();
    await fixture.whenStable();

    const rodape = document.querySelector('.p-dialog-footer')!;
    expect(rodape.textContent).toContain('Criar Item');
    expect(rodape.textContent).toContain('Cancelar');
    expect(document.body.textContent).toContain('deixe vazio para indestrutível');
    expect(document.body.textContent).not.toContain('null =');
  });

  it('Valor Fixo do efeito aceita negativo pelo toque: botões dos lados', async () => {
    const { comp, atualizar } = await abrir();
    comp.editItem(item);
    await atualizar();
    comp.activeTab.set('efeitos');
    comp.novoEfeitoTipo.set('BONUS_VIDA');
    await atualizar();

    const campo = document.querySelector('.p-inputnumber-horizontal');
    expect(campo).toBeTruthy();
    fireEvent.mouseDown(campo!.querySelector('.p-inputnumber-decrement-button')!);
    fireEvent.mouseUp(campo!.querySelector('.p-inputnumber-decrement-button')!);
    await atualizar();

    expect(comp.novoEfeitoValorFixo()).toBeLessThan(0);
  });
});
