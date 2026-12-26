import { ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CenaApiService } from '@core/services/api/cena-api.service';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { GrupoNpcDialogComponent } from './grupo-npc-dialog.component';
import { ListaNpcsComponent } from './lista-npcs.component';
import { cena, grupo, npc, por } from './testing';

registrarInputs(ListaNpcsComponent, ['npcs', 'marcados', 'prefixo']);
registrarOutputs(ListaNpcsComponent, ['marcadosChange']);

async function montar(o: { editar?: boolean; repetido?: boolean } = {}) {
  const resposta = () => (o.repetido
    ? throwError(() => ({ status: 409, error: { message: 'Já existe um grupo com o nome “Feras”.' } }))
    : of(cena()));
  const api = { criarGrupo: vi.fn(resposta), editarGrupo: vi.fn(resposta), apagarGrupo: vi.fn(resposta) };
  const view = await render(GrupoNpcDialogComponent, {
    detectChangesOnRender: false,
    providers: [provideNoopAnimations(), { provide: CenaApiService, useValue: api }],
  });
  const comp = view.fixture.componentInstance;
  por(comp, 'jogoId', 10, SIGNAL);
  por(comp, 'npcs', [npc(1, 'Orc'), npc(2, 'Lobo')], SIGNAL);
  if (o.editar) por(comp, 'grupo', grupo(5, 'Feras', [1]), SIGNAL);
  por(comp, 'coresEmUso', ['#D32F2F'], SIGNAL);
  const fechar = vi.fn();
  comp.fechar.subscribe(fechar);
  const atualizar = async () => {
    view.fixture.detectChanges();
    await view.fixture.whenStable();
    view.fixture.detectChanges();
  };
  await atualizar();
  const clicar = async (nome: string) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await atualizar();
  };
  const escrever = async (nome: string) => {
    fireEvent.input(screen.getByLabelText('Nome *'), { target: { value: nome } });
    await atualizar();
  };
  return { comp, api, fechar, atualizar, clicar, escrever };
}

describe('GrupoNpcDialogComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('cria com uma cor que ainda não está em uso', async () => {
    const t = await montar();
    await t.escrever(' Guardas ');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lobo' }));
    await t.atualizar();
    await t.clicar('Salvar');
    expect(t.api.criarGrupo).toHaveBeenCalledWith(10, { nome: 'Guardas', cor: '#1976D2', fichaIds: [2] });
    expect(t.fechar).toHaveBeenCalledOnce();
  });

  it('edita mantendo cor e NPCs', async () => {
    const t = await montar({ editar: true });
    await t.clicar('Salvar');
    expect(t.api.editarGrupo).toHaveBeenCalledWith(10, 5, { nome: 'Feras', cor: '#D32F2F', fichaIds: [1] });
  });

  it('nome repetido fica no diálogo, com o que foi marcado', async () => {
    const t = await montar({ repetido: true });
    await t.escrever('Feras');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Orc' }));
    await t.atualizar();
    await t.clicar('Salvar');
    expect(document.body.textContent).toContain('Já existe um grupo com o nome');
    expect([...t.comp.marcados()]).toEqual([1]);
    expect(t.fechar).not.toHaveBeenCalled();
  });

  it('apagar pede confirmação e diz que os NPCs ficam', async () => {
    const t = await montar({ editar: true });
    await t.clicar('Apagar grupo');
    expect(t.api.apagarGrupo).not.toHaveBeenCalled();
    const confirmacao = document.querySelector<HTMLElement>('.p-confirmdialog')!;
    expect(confirmacao.textContent).toContain('Os NPCs continuam no jogo e em cena.');
    fireEvent.click(within(confirmacao).getByRole('button', { name: 'Apagar grupo' }));
    await t.atualizar();
    expect(t.api.apagarGrupo).toHaveBeenCalledWith(10, 5);
  });
});
