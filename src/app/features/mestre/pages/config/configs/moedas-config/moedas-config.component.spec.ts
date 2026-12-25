/** Template de verdade, sem a tabela base (os inputs dela não ligam no JIT). */
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { MoedasConfigComponent } from './moedas-config.component';
import { MoedaConfigService } from '@core/services/business/config/moeda-config.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { MoedaConfig } from '@core/models/moeda-config.model';

const moeda = (id: number, nome: string, relacao: number | null, valorBase: number | null): MoedaConfig => ({
  id, jogoId: 10, nome, cor: '#c0c0c0', ordemExibicao: id, relacao, valorBase,
  precoCatalogo: id === 2, dataCriacao: '', dataUltimaAtualizacao: '',
});

const quatro = [
  moeda(1, 'Bronze', 1, 1),
  moeda(2, 'Prata', 100, 100),
  moeda(3, 'Ouro', 100, 10000),
  moeda(4, 'Joia', 1000, 10000000),
];

async function montar(lista: MoedaConfig[] = quatro) {
  const service = {
    loadItems: vi.fn().mockReturnValue(of(lista)),
    currentGameId: () => 10,
    hasCurrentGame: () => true,
    currentGame: () => ({ id: 10, nome: 'Campanha' }),
    createItem: vi.fn().mockReturnValue(of({})),
    updateItem: vi.fn().mockReturnValue(of({})),
    deleteItem: vi.fn().mockReturnValue(of(void 0)),
  };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
  const api = {
    criarMoedasPadrao: vi.fn().mockReturnValue(of(quatro)),
    reordenarMoedas: vi.fn().mockReturnValue(of(void 0)),
  };
  const r = await render(MoedasConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(MoedasConfigComponent, {
        remove: { imports: [BaseConfigTableComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      provideRouter([]),
      { provide: MoedaConfigService, useValue: service },
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: toast },
    ],
  });
  const tela = r.fixture.componentInstance as any;
  return { ...r, tela, service, api, toast };
}

describe('MoedasConfigComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('a lista diz quanto cada moeda vale na de baixo e o total na menor', async () => {
    const { tela } = await montar();

    expect(tela.linhas().map((l: any) => [l.resumo, l.totalTexto])).toEqual([
      ['É a menor moeda', ''],
      ['1 Prata = 100 Bronze', ''],
      ['1 Ouro = 100 Prata', '10.000 Bronze'],
      ['1 Joia = 1.000 Ouro', '10.000.000 Bronze'],
    ]);
  });

  it('moeda sem valor fixo não entra na conta das outras', async () => {
    const { tela } = await montar([quatro[0], moeda(2, 'Ficha', null, null), moeda(3, 'Ouro', 50, 50)]);

    expect(tela.linhas().map((l: any) => l.resumo)).toEqual([
      'É a menor moeda', 'Sem valor fixo', '1 Ouro = 50 Bronze',
    ]);
  });

  it('moeda nova manda relacao, na ordem seguinte', async () => {
    const { tela, service } = await montar();
    tela.openDialog();
    tela.form.patchValue({ nome: 'Platina', relacao: 10 });
    tela.save();

    expect(service.createItem).toHaveBeenCalledWith(
      expect.objectContaining({ nome: 'Platina', relacao: 10, ordemExibicao: 5, precoCatalogo: false }),
    );
  });

  it('sem valor fixo a relacao vai nula, também na edição', async () => {
    const { tela, service } = await montar();
    tela.openDialog(quatro[1]);
    tela.form.patchValue({ temValor: false });
    tela.save();

    const [id, dto] = service.updateItem.mock.calls[0];
    expect(id).toBe(2);
    expect(dto).toHaveProperty('relacao', null);
    expect(dto).not.toHaveProperty('temValor');
  });

  it('editar o nome mantém a relacao', async () => {
    const { tela, service } = await montar();
    tela.openDialog(quatro[3]);
    tela.form.patchValue({ nome: 'Gema' });
    tela.save();

    expect(service.updateItem.mock.calls[0][1]).toEqual(expect.objectContaining({ relacao: 1000 }));
    // A ordem é do reordenar: a da lista pode estar velha e devolveria a moeda ao lugar antigo
    expect(service.updateItem.mock.calls[0][1]).not.toHaveProperty('ordemExibicao');
  });

  describe('a menor moeda guarda a relacao que tinha antes de mudar de lugar', () => {
    const guardada = [moeda(1, 'Prata', 100, 1), moeda(2, 'Bronze', 1, 1), moeda(3, 'Ouro', 100, 100)];

    it('a lista diz que é a menor, sem usar a relacao', async () => {
      const { tela } = await montar(guardada);

      expect(tela.linhas()[0].resumo).toBe('É a menor moeda');
    });

    it('editar manda de volta a relacao que veio', async () => {
      const { tela, service } = await montar(guardada);
      tela.openDialog(guardada[0]);
      expect(tela.abaixo()).toBeNull();
      tela.form.patchValue({ nome: 'Pratinha' });
      tela.save();

      expect(service.updateItem.mock.calls[0][1]).toHaveProperty('relacao', 100);
    });
  });

  it('quem tem valor se decide pelo valorBase', async () => {
    const { tela } = await montar([quatro[0], moeda(2, 'Ficha', 7, null), moeda(3, 'Ouro', 50, 50)]);

    expect(tela.linhas().map((l: any) => l.resumo)).toEqual([
      'É a menor moeda', 'Sem valor fixo', '1 Ouro = 50 Bronze',
    ]);
  });

  it('a primeira moeda com valor vale 1, sem perguntar', async () => {
    const { tela, service } = await montar([]);
    tela.openDialog();
    expect(tela.abaixo()).toBeNull();
    tela.form.patchValue({ nome: 'Cobre' });
    tela.save();

    expect(service.createItem).toHaveBeenCalledWith(expect.objectContaining({ relacao: 1 }));
  });

  it('com moeda abaixo, o valor é obrigatório', async () => {
    const { tela, service } = await montar();
    tela.openDialog();
    tela.form.patchValue({ nome: 'Platina' });
    tela.save();

    expect(service.createItem).not.toHaveBeenCalled();
  });

  it('o padrão só aparece com a lista vazia', async () => {
    const { api } = await montar([]);
    screen.getByRole('button', { name: 'Criar Bronze, Prata, Ouro e Joia' }).click();

    expect(screen.getByRole('button', { name: 'Nova moeda' })).toBeTruthy();
    expect(api.criarMoedasPadrao).toHaveBeenCalledWith(10);
  });

  it('com moedas o padrão não aparece', async () => {
    await montar();

    expect(screen.queryByRole('button', { name: 'Criar Bronze, Prata, Ouro e Joia' })).toBeNull();
  });

  describe('excluir ou tirar o valor diz o que muda nas outras', () => {
    const frase = 'Sem Prata, 1 Ouro passa a valer 100 Bronze (hoje 10.000), também no saldo dos personagens.';

    async function perguntar(id: number) {
      const tela = await montar();
      const confirmacao = tela.fixture.componentRef.injector.get(ConfirmationService);
      const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
      tela.tela.confirmDelete(id);
      return pergunta.mock.calls[0][0].message;
    }

    it('excluir uma do meio', async () => {
      expect(await perguntar(2)).toBe(`Tem certeza que deseja excluir esta moeda? Esta ação não pode ser desfeita. ${frase}`);
    });

    it.each([['a maior', 4], ['a menor, que não muda a proporção das outras', 1]])('excluir %s não diz nada', async (_caso, id) => {
      expect(await perguntar(id)).toBe('Tem certeza que deseja excluir esta moeda? Esta ação não pode ser desfeita.');
    });

    it('desligar "Tem valor fixo" mostra a frase no diálogo', async () => {
      const { tela, fixture } = await montar();
      tela.openDialog(quatro[1]);
      fixture.detectChanges();
      expect(document.body.textContent).not.toContain('passa a valer');

      tela.form.patchValue({ temValor: false });
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();

      expect(document.body.textContent).toContain(frase);
    });
  });

  it('reordenar grava a ordem e relê os valores', async () => {
    const { tela, api, service } = await montar();
    tela.reordenar([{ itemId: 2, novaOrdem: 1 }]);

    expect(api.reordenarMoedas).toHaveBeenCalledWith(10, { itens: [{ id: 2, ordemExibicao: 1 }] });
    expect(service.loadItems).toHaveBeenCalledTimes(2);
  });

  it('ordem recusada relê a lista sem um segundo aviso', async () => {
    const { tela, api, service, toast } = await montar();
    api.reordenarMoedas.mockReturnValue(throwError(() => ({ status: 500 })));
    tela.reordenar([{ itemId: 2, novaOrdem: 1 }]);

    expect(service.loadItems).toHaveBeenCalledTimes(2);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('quantia com vírgula na relação não é juntada nem gravada', async () => {
    const { tela, fixture, service } = await montar();
    tela.openDialog(quatro[1]);
    fixture.detectChanges();
    await fixture.whenStable();
    const campo = document.querySelector<HTMLInputElement>('#moeda-relacao')!;
    fireEvent.input(campo, { target: { value: '1,5' } });
    fixture.detectChanges();
    tela.save();
    fixture.detectChanges();

    expect(campo.value).toBe('1,5');
    expect(document.body.textContent).toContain('Use número inteiro, sem vírgula');
    expect(service.updateItem).not.toHaveBeenCalled();
  });
});
