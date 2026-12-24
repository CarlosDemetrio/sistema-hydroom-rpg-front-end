/**
 * Passo de vantagens dentro da casca. O passo em si tem os testes dele; aqui ficam
 * só as regras da casca: montar com o saldo na mão e não sair no meio de uma compra.
 */
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';

import { FichaWizardComponent } from './ficha-wizard.component';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ContextService } from '@core/services/context.service';
import { ToastService } from '@services/toast.service';

function montar() {
  const vazio = () => of([]);
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: { navigate: () => undefined } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { data: {}, paramMap: convertToParamMap({ id: '7' }), queryParamMap: convertToParamMap({}) } },
      },
      {
        provide: FichasApiService,
        useValue: {
          getFicha: () =>
            of({ id: 7, nome: 'Aria', racaId: 1, classeId: 1, generoId: 1, indoleId: 1, presencaId: 1, nivel: 1, status: 'RASCUNHO' }),
          getFichaResumo: () => of({ nivel: 1, pontosVantagemDisponiveis: 4 }),
          getAtributos: vazio,
          getAptidoes: vazio,
          listVantagens: vazio,
          previewFicha: () => of(null),
        },
      },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined) } },
      { provide: CurrentGameService, useValue: { currentGame: () => null, currentGameId: () => 10, hasCurrentGame: () => true } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false } },
      { provide: ToastService, useValue: {} },
    ],
  });
  const c = TestBed.runInInjectionContext(() => new FichaWizardComponent());
  c.ngOnInit();
  return c;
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

    expect(c.passo()).toBe(4);
    expect(c.secundaria()?.desabilitada).toBe('Aguarde a compra terminar.');
    expect(c.principal().desabilitada).toBe('Aguarde a compra terminar.');

    c.comprando.set(false);
    c.avancar();
    expect(c.passo()).toBe(5);
  });
});
