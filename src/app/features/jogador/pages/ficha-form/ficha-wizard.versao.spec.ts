import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, NavigationError, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FichaWizardComponent } from './ficha-wizard.component';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { RECARREGAR, VersaoNovaService } from '@core/services/versao-nova.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';

const PASSO1 = {
  nome: 'Lia', generoId: 1, racaId: 1, classeId: 1, indoleId: 1, presencaId: 1,
  isNpc: false, descricao: null,
};

describe('FichaWizardComponent: versão nova publicada no meio da criação', () => {
  const recarregar = vi.fn();
  const api = { createFicha: vi.fn(), updateFicha: vi.fn(), atualizarAtributos: vi.fn() };

  function montar(): FichaWizardComponent {
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: {}, paramMap: convertToParamMap({}), queryParamMap: convertToParamMap({}) } },
        },
        { provide: RECARREGAR, useValue: recarregar },
        { provide: FichasApiService, useValue: api },
        { provide: ConfigApiService, useValue: {} },
        { provide: CurrentGameService, useValue: { currentGame: () => null, currentGameId: () => 10 } },
        { provide: AuthService, useValue: { isMestre: () => false } },
        { provide: ToastService, useValue: {} },
      ],
    });
    return TestBed.runInInjectionContext(() => new FichaWizardComponent());
  }

  const faltaPedaco = () => TestBed.inject(VersaoNovaService).aoFalhar(new NavigationError(
    1, '/jogador/fichas', new TypeError('Failed to fetch dynamically imported module')));

  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
  });

  it('grava o passo na tela e só recarrega depois da resposta', async () => {
    const comp = montar();
    const resposta = new Subject<unknown>();
    api.updateFicha.mockReturnValue(resposta);
    comp.fichaId.set(7);
    comp.passoAtual.set(2);
    comp.onFormPasso2Changed('uma história');

    const falha = faltaPedaco();
    expect(api.updateFicha).toHaveBeenCalledWith(7, { descricao: 'uma história' });
    expect(recarregar).not.toHaveBeenCalled();

    resposta.next({});
    resposta.complete();
    await falha;

    expect(recarregar).toHaveBeenCalledExactlyOnceWith('/jogador/fichas');
  });

  it('gravação recusada pelo servidor: não recarrega', async () => {
    const comp = montar();
    api.atualizarAtributos.mockReturnValue(throwError(() => new Error('400')));
    comp.fichaId.set(7);
    comp.passoAtual.set(3);
    comp.onFormPasso3Changed([{ atributoConfigId: 1, atributoNome: 'Força', atributoAbreviacao: 'FOR', base: 3, outros: 0 }]);

    await faltaPedaco();

    expect(recarregar).not.toHaveBeenCalled();
    expect(TestBed.inject(VersaoNovaService).erro()).toBe('gravacao');
  });

  it('passo 1 pela metade não dá para gravar: não recarrega', async () => {
    const comp = montar();
    comp.onFormPasso1Changed({ ...PASSO1, classeId: null });

    await faltaPedaco();

    expect(recarregar).not.toHaveBeenCalled();
    expect(api.createFicha).not.toHaveBeenCalled();
  });

  it('passo 1 completo vira rascunho antes de recarregar', async () => {
    const comp = montar();
    api.createFicha.mockReturnValue(of({ id: 42 }));
    comp.onFormPasso1Changed(PASSO1);

    await faltaPedaco();

    expect(api.createFicha).toHaveBeenCalledTimes(1);
    expect(comp.fichaId()).toBe(42);
    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it('nada preenchido: recarrega sem gravar', async () => {
    montar();

    await faltaPedaco();

    expect(api.createFicha).not.toHaveBeenCalled();
    expect(recarregar).toHaveBeenCalledTimes(1);
  });
});
