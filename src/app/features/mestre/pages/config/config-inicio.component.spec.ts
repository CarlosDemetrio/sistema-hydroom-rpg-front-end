import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigInicioComponent } from './config-inicio.component';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { CurrentGameService } from '@core/services/current-game.service';

@Component({ selector: 'app-config-sidebar', template: 'lista das telas' })
class MenuStub {}

describe('ConfigInicioComponent', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function abrir(larga: boolean) {
    const consulta = Object.assign(new EventTarget(), { matches: larga });
    vi.stubGlobal('matchMedia', () => consulta);
    TestBed.overrideComponent(ConfigInicioComponent, {
      remove: { imports: [ConfigSidebarComponent] },
      add: { imports: [MenuStub] },
    });
    const navegar = vi.spyOn(Router.prototype, 'navigate').mockResolvedValue(true);
    const irPara = vi.spyOn(Router.prototype, 'navigateByUrl').mockResolvedValue(true);
    const { fixture } = await render(ConfigInicioComponent, {
      providers: [
        provideRouter([]),
        { provide: CurrentGameService, useValue: { currentGameId: signal(7), currentGame: signal({ nome: 'Mesa de Sexta' }) } },
      ],
    });
    const girar = (matches: boolean) => {
      consulta.dispatchEvent(Object.assign(new Event('change'), { matches }));
      fixture.detectChanges();
    };
    return { navegar, irPara, girar };
  }

  const PARA_REGRAS = [['/mestre/config/regras'], { replaceUrl: true }];

  afterEach(() => vi.restoreAllMocks());

  it('no celular mostra a volta, o jogo e a lista das telas', async () => {
    const { navegar, irPara } = await abrir(false);

    expect(screen.getByRole('heading', { level: 1, name: 'Configurações' }).classList).toContain('text-3xl');
    expect(screen.getByText('Mesa de Sexta')).toBeTruthy();
    expect(screen.getByText('lista das telas')).toBeTruthy();
    expect(navegar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao jogo' }));
    expect(irPara).toHaveBeenCalledWith('/mestre/dashboard');
  });

  it('no computador vai para Regras, sem montar a lista', async () => {
    const { navegar } = await abrir(true);

    expect(navegar).toHaveBeenCalledWith(...PARA_REGRAS);
    expect(screen.queryByText('lista das telas')).toBeNull();
  });

  it('girar o tablet para a largura de computador leva a Regras', async () => {
    const { navegar, girar } = await abrir(false);

    girar(true);

    expect(navegar).toHaveBeenCalledWith(...PARA_REGRAS);
  });
});
