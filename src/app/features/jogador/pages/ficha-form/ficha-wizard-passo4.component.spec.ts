/**
 * Passo de vantagens dentro da casca. O passo em si tem os testes dele; aqui ficam
 * só as regras da casca: montar com o saldo na mão e não sair no meio de uma compra.
 */
import { AuthService } from '@services/auth.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { FichaWizardComponent } from './ficha-wizard.component';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { ToastService } from '@services/toast.service';

function montar() {
  const vazio = () => of([]);
  const resumo = vi.fn(() => of({ nivel: 1, pontosVantagemDisponiveis: 4 }));
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: { navigate: () => undefined } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { data: {}, paramMap: convertToParamMap({ id: '7' }), queryParamMap: convertToParamMap({ passo: '2' }) } },
      },
      {
        provide: FichasApiService,
        useValue: {
          getFicha: () =>
            of({ id: 7, nome: 'Aria', racaId: 1, classeId: 1, generoId: 1, indoleId: 1, presencaId: 1, nivel: 1, status: 'RASCUNHO' }),
          getAparencia: () => of({ altura: 170, idade: 20, olhos: 'verdes', cabelo: 'preto' }),
          getFichaResumo: resumo,
          getAtributos: vazio,
          getAptidoes: vazio,
          listVantagens: vazio,
          previewFicha: () => of(null),
          getKitInicial: () => of({ temKit: false }),
        },
      },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined) } },
      { provide: CurrentGameService, useValue: { currentGame: () => null, currentGameId: () => 10, hasCurrentGame: () => true } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false } },
      { provide: ToastService, useValue: {} },
      { provide: AuthService, useValue: { currentUser: () => null } },
    ],
  });
  const c = TestBed.runInInjectionContext(() => new FichaWizardComponent());
  c.ngOnInit();
  return Object.assign(c, { resumo });
}

describe('Casca: passo de vantagens', () => {
  it('monta com o saldo do servidor', () => {
    const c = montar();
    expect(c.saldoPronto()).toBe(false);

    c.irPara(4);

    expect(c.saldoPronto()).toBe(true);
    expect(c.pontosVantagem()).toBe(4);
  });

  it('com compra em andamento não troca de passo por caminho nenhum', () => {
    const c = montar();
    c.irPara(4);

    c.comprando.set(true);
    c.voltar();
    c.irPara(1);
    c.avancar();
    c.sair();
    const stepper = { value: { set: vi.fn() } };
    c.tocarNoPasso(2, stepper);

    expect(c.passo()).toBe(4);
    expect(stepper.value.set).toHaveBeenCalledWith(4);
    expect(c.secundaria()?.desabilitada).toBe('Aguarde a compra terminar.');
    expect(c.principal().desabilitada).toBe('Aguarde a compra terminar.');

    c.comprando.set(false);
    c.avancar();
    expect(c.passo()).toBe(5);
  });

  it('passo destruído no meio da compra: solta a trava e relê o saldo', () => {
    const c = montar();
    c.irPara(4);
    TestBed.tick();
    c.comprando.set(true);
    TestBed.tick();
    c.resumo.mockClear();
    c.resumo.mockReturnValue(of({ nivel: 1, pontosVantagemDisponiveis: 1 }));

    c.passo.set(2);
    TestBed.tick();

    expect(c.comprando()).toBe(false);
    expect(c.resumo).toHaveBeenCalledOnce();
    expect(c.pontosVantagem()).toBe(1);
  });
});
