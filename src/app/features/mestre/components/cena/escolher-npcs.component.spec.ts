import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';

import { CenaApiService } from '@core/services/api/cena-api.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EscolherNpcsComponent } from './escolher-npcs.component';
import { ListaNpcsComponent } from './lista-npcs.component';
import { cena, grupo, npc, por } from './testing';

registrarInputs(ListaNpcsComponent, ['npcs', 'marcados', 'prefixo']);
registrarOutputs(ListaNpcsComponent, ['marcadosChange']);

const npcs = [npc(1, 'Orc'), npc(2, 'Lobo'), npc(3, 'Ancião', ['Clã do Norte'])];

async function montar(o: { falha?: boolean; aba?: string } = {}) {
  const api = {
    porNpcs: vi.fn((_j: number, _ids: number[], _entra: boolean) =>
      o.falha ? throwError(() => ({ error: { message: 'Escolha só NPCs deste jogo.' } })) : of(cena([2, 3]))),
    porGrupo: vi.fn(() =>
      o.falha ? throwError(() => ({ error: { message: 'Este grupo não tem NPCs.' } })) : of(cena([1]))),
  };
  const view = await render(EscolherNpcsComponent, {
    detectChangesOnRender: false,
    providers: [
      provideNoopAnimations(),
      { provide: CenaApiService, useValue: api },
      { provide: TelaCelular, useValue: { celular: signal(true) } },
    ],
  });
  const comp = view.fixture.componentInstance;
  por(comp, 'jogoId', 10, SIGNAL);
  por(comp, 'npcs', npcs, SIGNAL);
  por(comp, 'cena', cena([1], [grupo(5, 'Feras', [1, 2])]), SIGNAL);
  if (o.aba) por(comp, 'abaInicial', o.aba, SIGNAL);
  const mudou = vi.fn();
  const fechar = vi.fn();
  comp.mudou.subscribe(mudou);
  comp.fechar.subscribe(fechar);
  const atualizar = async () => {
    view.fixture.detectChanges();
    await view.fixture.whenStable();
    view.fixture.detectChanges();
  };
  await atualizar();
  const clicar = async (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await atualizar();
  };
  const marcar = async (nome: string) => {
    fireEvent.click(screen.getByRole('checkbox', { name: nome }));
    await atualizar();
  };
  return { comp, api, mudou, fechar, atualizar, clicar, marcar, texto: () => document.body.textContent! };
}

describe('EscolherNpcsComponent', () => {
  beforeAll(prepararAjuda);
  afterEach(() => TestBed.resetTestingModule());

  it('já vem marcado quem está em cena; salvar manda só a diferença, primeiro quem entra', async () => {
    const t = await montar();
    expect((screen.getByRole('checkbox', { name: 'Orc' }) as HTMLInputElement).checked).toBe(true);
    await t.marcar('Orc');
    await t.marcar('Lobo');
    await t.clicar('Salvar (1 em cena)');
    expect(t.api.porNpcs.mock.calls).toEqual([[10, [2], true], [10, [1], false]]);
    expect(t.fechar).toHaveBeenCalledOnce();
  });

  it('busca por nome ou tag sem acento, e marca os achados', async () => {
    const t = await montar();
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'cla do norte' } });
    await t.atualizar();
    expect(screen.queryByRole('checkbox', { name: 'Lobo' })).toBeNull();
    await t.clicar('Marcar os achados');
    expect([...t.comp.marcados()]).toEqual([1, 3]);
  });

  it('erro do servidor aparece na gaveta e as marcas ficam', async () => {
    const t = await montar({ falha: true });
    await t.marcar('Lobo');
    await t.clicar('Salvar (2 em cena)');
    expect(t.texto()).toContain('Escolha só NPCs deste jogo.');
    expect([...t.comp.marcados()]).toEqual([1, 2]);
    expect(t.fechar).not.toHaveBeenCalled();
  });

  it('o interruptor do grupo grava no toque', async () => {
    const t = await montar({ aba: 'GRUPOS' });
    expect(t.texto()).toContain('2 NPCs');
    fireEvent.click(screen.getByRole('switch', { name: 'Feras em cena' }));
    await t.atualizar();
    expect(t.api.porGrupo).toHaveBeenCalledWith(10, 5, true);
    expect(t.mudou).toHaveBeenCalledOnce();
  });

  it('grupo recusado mostra o motivo e o interruptor volta', async () => {
    const t = await montar({ aba: 'GRUPOS' });
    const resposta = new Subject<never>();
    t.api.porGrupo.mockReturnValue(resposta);
    fireEvent.click(screen.getByRole('switch', { name: 'Feras em cena' }));
    await t.atualizar();
    resposta.error({ error: { message: 'Este grupo não tem NPCs.' } });
    await t.atualizar();
    expect(t.texto()).toContain('Este grupo não tem NPCs.');
    expect((screen.getByRole('switch', { name: 'Feras em cena' }) as HTMLInputElement).checked).toBe(false);
  });
});
