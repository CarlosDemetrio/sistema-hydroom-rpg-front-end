import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { PADRAO_DA_LUTA, RegrasConflitoComponent } from './regras-conflito.component';

const passar = () => new Promise((r) => setTimeout(r, 10));

describe('RegrasConflitoComponent', () => {
  const api = { regras: vi.fn(), salvarRegras: vi.fn() };
  const toast = { success: vi.fn() };
  const config = { listBonus: vi.fn(), listAtributos: vi.fn() };

  beforeAll(() => prepararAjuda());
  beforeEach(() => {
    vi.resetAllMocks();
    config.listBonus.mockReturnValue(of(['INI', 'BBA', 'BBM', 'BLO', 'REF'].map((sigla) => ({ sigla, nome: sigla }))));
    config.listAtributos.mockReturnValue(of([{ abreviacao: 'VIG', nome: 'Vigor' }, { abreviacao: 'SAB', nome: 'Sabedoria' }]));
    api.regras.mockReturnValue(of({ config: PADRAO_DA_LUTA, faltando: [] }));
    api.salvarRegras.mockImplementation((_: number, c: object) => of({ config: c, faltando: [] }));
  });

  async function montar(abrir = true) {
    const view = await render(RegrasConflitoComponent, {
      providers: [
        { provide: ConflitoApiService, useValue: api },
        { provide: ConfigApiService, useValue: config },
        { provide: ToastService, useValue: toast },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
      ],
    });
    const assentar = async () => {
      await passar();
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    const clicar = async (nome: string | RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: nome }));
      await assentar();
    };
    await assentar();
    if (abrir) await clicar('Ajustar as regras da luta');
    const tocar = view.fixture.componentInstance as unknown as {
      escolher(campo: string, sigla: string): void; mudar(parte: object): void;
    };
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    return { assentar, clicar, tocar, texto };
  }

  it('vem recolhido e já preenchido com o padrão', async () => {
    const t = await montar(false);
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
    await t.clicar('Ajustar as regras da luta');
    for (const nome of ['Iniciativa', 'Ataque físico', 'Ataque mágico', 'Defesa', 'Redução no físico', 'Força da magia']) {
      expect(t.texto()).toContain(nome);
    }
    expect((screen.getByRole('switch', { name: '20 é super sucesso' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('spinbutton', { name: 'Limite de rodadas' }) as HTMLInputElement).value).toBe('100');
    expect(t.texto()).toContain('D10');
  });

  it('salva só ao tocar em Salvar; "Não usar" vai nulo e a força da magia 0', async () => {
    const t = await montar();
    t.tocar.escolher('ataqueMagico', '');
    t.tocar.mudar({ preparoMagia: 2, dadoMagia: 0 });
    await t.assentar();
    expect(api.salvarRegras).not.toHaveBeenCalled();
    await t.clicar('Salvar');
    expect(api.salvarRegras).toHaveBeenCalledWith(7,
      { ...PADRAO_DA_LUTA, ataqueMagico: null, preparoMagia: 2, dadoMagia: 0 });
    expect(toast.success).toHaveBeenCalled();
  });

  it('campo faltando abre sozinho, com o aviso no campo', async () => {
    api.regras.mockReturnValue(of({ config: PADRAO_DA_LUTA, faltando: ['iniciativa'] }));
    const t = await montar(false);
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeTruthy();
    expect(t.texto()).toContain('Este bônus foi apagado. Escolha outro.');
    t.tocar.escolher('iniciativa', 'BLO');
    await t.assentar();
    expect(t.texto()).not.toContain('Este bônus foi apagado.');
  });

  it('voltar ao padrão repõe; recusa do servidor fica na tela com as escolhas', async () => {
    api.regras.mockReturnValue(of({ config: { ...PADRAO_DA_LUTA, rodadas: 20 }, faltando: [] }));
    api.salvarRegras.mockReturnValue(throwError(() => new HttpErrorResponse(
      { status: 400, error: { message: 'Escolha de 1 a 5 defesas.' } })));
    const t = await montar();
    await t.clicar('Voltar ao padrão');
    await t.clicar('Salvar');
    expect(api.salvarRegras).toHaveBeenCalledWith(7, PADRAO_DA_LUTA);
    expect(t.texto()).toContain('Escolha de 1 a 5 defesas.');
  });

  const limitar = () => screen.queryByRole('switch', { name: 'Limitar a diferença entre ataque e defesa' });

  it('desligar o limite manda 0 e religar manda o último número', async () => {
    const t = await montar();
    expect((screen.getByRole('spinbutton', { name: 'Diferença máxima' }) as HTMLInputElement).value).toBe('10');
    fireEvent.click(limitar()!);
    await t.assentar();
    expect(screen.queryByRole('spinbutton', { name: 'Diferença máxima' })).toBeNull();
    await t.clicar('Salvar');
    expect(api.salvarRegras).toHaveBeenLastCalledWith(7, { ...PADRAO_DA_LUTA, limiteDiferenca: 0 });
    fireEvent.click(limitar()!);
    await t.assentar();
    await t.clicar('Salvar');
    expect(api.salvarRegras).toHaveBeenLastCalledWith(7, { ...PADRAO_DA_LUTA, limiteDiferenca: 10 });
  });

  it('gravado desligado, ligar manda 10', async () => {
    api.regras.mockReturnValue(of({ config: { ...PADRAO_DA_LUTA, limiteDiferenca: 0 }, faltando: [] }));
    const t = await montar();
    fireEvent.click(limitar()!);
    await t.assentar();
    await t.clicar('Salvar');
    expect(api.salvarRegras).toHaveBeenCalledWith(7, { ...PADRAO_DA_LUTA, limiteDiferenca: 10 });
  });

  it('servidor sem o limite não mostra o interruptor, nem depois de voltar ao padrão', async () => {
    const antigo = { ...PADRAO_DA_LUTA };
    delete antigo.limiteDiferenca;
    api.regras.mockReturnValue(of({ config: antigo, faltando: [] }));
    const t = await montar();
    expect(limitar()).toBeNull();
    await t.clicar('Voltar ao padrão');
    expect(limitar()).toBeNull();
    await t.clicar('Salvar');
    expect(api.salvarRegras).toHaveBeenCalledWith(7, antigo);
  });
});
