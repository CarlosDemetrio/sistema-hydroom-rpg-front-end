import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { InfluenciaApiService } from '@core/services/api/influencia-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { MinhaInfluenciaComponent } from '../../../jogador/pages/ficha-detail/components/minha-influencia.component';
import { InfluenciaNaMesaComponent } from './influencia-na-mesa.component';

const nivel = { fichaId: 1, nome: 'Aldo', nivel: 8, faixa: 'Alta', significado: 'O mundo colabora.', privilegios: [] };

async function montar(componente: any, ligada: boolean, api: object, entradas: Record<string, number>) {
  TestBed.resetTestingModule();
  const view = await render(componente, {
    detectChangesOnRender: false,
    providers: [
      provideRouter([]),
      { provide: InfluenciaApiService, useValue: api },
      { provide: PartesJogoService, useValue: { ligada: () => ligada } },
    ],
  });
  Object.assign(view.fixture.componentInstance as object, entradas);
  const atualizar = async () => {
    view.fixture.detectChanges();
    await view.fixture.whenStable();
    view.fixture.detectChanges();
  };
  await atualizar();
  const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
  return { atualizar, texto };
}

describe('Influência fora da tela própria', () => {
  it('na mesa, um toque mostra o nível de cada um; só lê ao abrir', async () => {
    const api = { painel: vi.fn(() => of({ personagens: [nivel] })) };
    const t = await montar(InfluenciaNaMesaComponent, true, api, { jogoId: 10 });
    expect(api.painel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Influência' }));
    await t.atualizar();
    expect(t.texto()).toContain('Aldo');
    expect(screen.getByLabelText('Nível 8')).toBeTruthy();
  });

  it('com a parte desligada, a mesa não tem o botão', async () => {
    await montar(InfluenciaNaMesaComponent, false, { painel: vi.fn() }, { jogoId: 10 });
    expect(screen.queryByRole('button', { name: 'Influência' })).toBeNull();
  });

  it('o jogador vê o nível só quando o servidor manda', async () => {
    const com = await montar(MinhaInfluenciaComponent, true, { minha: () => of([nivel]) }, { fichaId: 1, jogoId: 10 });
    expect(com.texto()).toContain('Influência 8');

    const sem = await montar(MinhaInfluenciaComponent, true, { minha: () => of([]) }, { fichaId: 1, jogoId: 10 });
    expect(sem.texto()).not.toContain('Influência');
  });

  it('com a parte desligada, o jogador nem pergunta', async () => {
    const api = { minha: vi.fn(() => of([nivel])) };
    await montar(MinhaInfluenciaComponent, false, api, { fichaId: 1, jogoId: 10 });
    expect(api.minha).not.toHaveBeenCalled();
  });
});
