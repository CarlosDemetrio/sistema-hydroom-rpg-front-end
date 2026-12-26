import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, of, throwError } from 'rxjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ItemConflito, ListaConflitos } from '@core/models/conflito.model';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { conflito, tela } from './conflito.testing';
import { ConflitosComponent } from './conflitos.component';

const item = (id: number, extra: Partial<ItemConflito> = {}): ItemConflito => ({ ...conflito(), id, ...extra });
const lista = (itens: ItemConflito[], total = itens.length, pagina = 0): ListaConflitos => ({ itens, total, pagina });
const passar = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('ConflitosComponent', () => {
  const api = { listar: vi.fn(), buscar: vi.fn(), lutar: vi.fn() };
  const jogoId = signal(7);

  beforeAll(() => prepararAjuda());
  beforeEach(() => {
    vi.resetAllMocks();
    jogoId.set(7);
    api.listar.mockReturnValue(of(lista([item(9), item(8, { estado: 'APLICADO' }), item(7, { estado: 'DESFEITO' })])));
  });

  async function montar() {
    const view = await render(ConflitosComponent, {
      providers: [
        provideRouter([]),
        { provide: ConflitoApiService, useValue: api },
        { provide: CurrentGameService, useValue: { currentGameId: jogoId } },
        { provide: TelaCelular, useValue: tela },
      ],
    });
    const assentar = async (ms = 0) => {
      await passar(ms);
      view.fixture.detectChanges();
      await view.fixture.whenStable();
    };
    await assentar(10);
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const linhas = () => screen.queryAllByRole('link').map((a) => a.getAttribute('href'));
    return { view, assentar, texto, linhas };
  }

  it('mantém a ordem do servidor, com resumo e etiqueta só em quem foi aplicado ou desfeito', async () => {
    const t = await montar();
    expect(t.linhas()).toEqual(['/mestre/conflitos/9', '/mestre/conflitos/8', '/mestre/conflitos/7']);
    expect(t.texto()).toContain('Goblins x Guardas');
    expect(t.texto()).toContain('Goblins venceram · 4 rodadas · 26/12 às 16:04');
    expect(screen.getAllByText('Aplicado')).toHaveLength(1);
    expect(screen.getAllByText('Desfeito')).toHaveLength(1);
  });

  it('refaz a luta da linha com os mesmos lados e abre a nova', async () => {
    const antiga = conflito({ id: 8 });
    api.buscar.mockReturnValue(of(antiga));
    api.lutar.mockReturnValue(of(conflito({ id: 20 })));
    const t = await montar();
    const ir = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fireEvent.click(screen.getAllByRole('button', { name: /^Refazer/ })[1]);
    await t.assentar(20);

    const ids = (lado: string) => antiga.participantes.filter((p) => p.lado === lado).map((p) => p.fichaId);
    expect(api.buscar).toHaveBeenCalledWith(7, 8);
    expect(api.lutar).toHaveBeenCalledWith(7, {
      ladoA: { nome: antiga.nomeA, fichaIds: ids('A') }, ladoB: { nome: antiga.nomeB, fichaIds: ids('B') },
    });
    expect(ir).toHaveBeenCalledWith(['/mestre/conflitos', 20]);
  });

  it('avisa quando não dá para refazer', async () => {
    api.buscar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const t = await montar();
    fireEvent.click(screen.getAllByRole('button', { name: /^Refazer/ })[0]);
    await t.assentar();
    expect(t.texto()).toContain('Sem resposta do servidor');
    expect(api.lutar).not.toHaveBeenCalled();
  });

  it('busca depois de 300 ms e a resposta atrasada não vale', async () => {
    const primeira = new Subject<ListaConflitos>();
    const t = await montar();
    api.listar.mockReturnValueOnce(primeira).mockReturnValue(of(lista([])));
    const campo = screen.getByRole('textbox', { name: 'Grupo ou NPC' });
    fireEvent.input(campo, { target: { value: 'gru' } });
    await t.assentar(320);
    fireEvent.input(campo, { target: { value: 'xyz' } });
    await t.assentar(320);
    primeira.next(lista([item(1)]));
    await t.assentar();

    expect(api.listar.mock.calls.map((c) => c[1])).toEqual(['', 'gru', 'xyz']);
    expect(t.linhas()).toEqual([]);
    expect(t.texto()).toContain('Nenhum conflito com “xyz”');
    expect(screen.getByRole('button', { name: 'Limpar busca' })).toBeTruthy();
  });

  it('"Mostrar mais" soma a próxima página sem repetir', async () => {
    api.listar.mockReturnValueOnce(of(lista([item(3), item(2)], 3)))
      .mockReturnValueOnce(of(lista([item(2), item(1)], 3, 1)));
    const t = await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar mais' }));
    await t.assentar(10);

    expect(api.listar).toHaveBeenLastCalledWith(7, '', 1);
    expect(t.linhas()).toEqual(['/mestre/conflitos/3', '/mestre/conflitos/2', '/mestre/conflitos/1']);
    expect(screen.queryByRole('button', { name: 'Mostrar mais' })).toBeNull();
  });

  it('sem conflito explica e oferece criar; com erro, tentar de novo', async () => {
    api.listar.mockReturnValue(throwError(() => new Error('rede')));
    const t = await montar();
    expect(t.texto()).toContain('Não foi possível carregar os conflitos');
    api.listar.mockReturnValue(of(lista([])));
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await t.assentar(10);
    expect(t.texto()).toContain('Nenhum conflito ainda');
    expect(t.texto()).toContain('Escolha dois grupos de NPCs e veja quem vence.');
  });

  it('trocar de jogo relê e não deixa nada do anterior', async () => {
    const t = await montar();
    const resposta = new Subject<ListaConflitos>();
    api.listar.mockReturnValue(resposta);
    jogoId.set(8);
    await t.assentar(10);
    expect(t.linhas()).toEqual([]);
    expect(api.listar).toHaveBeenLastCalledWith(8, '', 0);
  });
});
