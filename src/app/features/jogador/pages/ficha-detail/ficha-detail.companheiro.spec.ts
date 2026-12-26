/** A ficha de um companheiro (FE-140): o que muda em relação à de um personagem. */
import { NgTemplateOutlet } from '@angular/common';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TabsModule } from 'primeng/tabs';
import { vi } from 'vitest';

import { FichaDetailComponent } from './ficha-detail.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ContextService } from '@core/services/context.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigStore } from '@core/stores/config.store';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

interface Opcoes {
  ficha?: Record<string, unknown>;
  mestre?: boolean;
  largo?: boolean;
  parte?: string;
  celular?: boolean;
  resumo?: Record<string, unknown>;
  aba?: string;
}

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

async function montar(o: Opcoes = {}) {
  const ficha = { id: 1, jogoId: 10, nome: 'Nara', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA', ...o.ficha };
  const resumo = { pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0, ...o.resumo };
  const api = { getAparencia: vi.fn(() => of({})), getFichaResumo: vi.fn(() => of(resumo)) };

  TestBed.overrideComponent(FichaDetailComponent, {
    set: { imports: [FormsModule, NgTemplateOutlet, InputNumberModule, InputTextModule, SelectButtonModule, TabsModule], schemas: [NO_ERRORS_SCHEMA] },
  });
  TestBed.configureTestingModule({
    imports: [FichaDetailComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FichasApiService, useValue: api },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), adiantar: vi.fn(), descartarAdiantado: vi.fn() } },
      { provide: ConfigStore, useValue: { jogoId: () => null, niveis: () => [] } },
      { provide: AuthService, useValue: { currentUser: signal({ id: '1' }), getUserInfo: () => of(null) } },
      { provide: ParticipanteBusinessService, useValue: { meuStatus: () => of(null) } },
      { provide: CurrentGameService, useValue: { currentGameId: () => 10, availableGames: () => [] } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => !!o.mestre, contextOptions: () => [], selecionar: vi.fn() } },
      { provide: ToastService, useValue: { levelUp: vi.fn() } },
      { provide: TelaCelular, useValue: {
        celular: signal(!!o.celular), deitado: signal(false), painelAoLado: signal(false), fichaEmColunas: signal(!!o.largo),
      } },
      { provide: Router, useValue: { navigate: vi.fn(), url: '/jogador/fichas/1' } },
      { provide: ActivatedRoute, useValue: {
        paramMap: new BehaviorSubject(convertToParamMap({ id: '1' })),
        snapshot: { queryParamMap: convertToParamMap({ aba: o.aba ?? 'ficha', ...(o.parte && { parte: o.parte }) }) },
      } },
    ],
  });

  const negocio = TestBed.inject(FichaBusinessService);
  vi.spyOn(negocio, 'ehMestreNoJogo').mockReturnValue(!!o.mestre);
  vi.spyOn(negocio, 'canEdit').mockReturnValue(true);
  vi.spyOn(negocio, 'loadFichaCompleta').mockReturnValue(of({ ficha, resumo }) as never);
  const atributos = vi.spyOn(negocio, 'loadAtributos').mockReturnValue(of([]));
  vi.spyOn(negocio, 'loadAptidoes').mockReturnValue(of([]));

  const fixture = TestBed.createComponent(FichaDetailComponent);
  const assentar = async () => {
    await Promise.resolve();
    fixture.detectChanges();
    await fixture.whenStable(); // as habilidades vêm num @defer
    fixture.detectChanges();
  };
  await assentar();
  const el = fixture.nativeElement as HTMLElement;
  const navegar = vi.mocked(TestBed.inject(Router).navigate);
  const filho = (tag: string) => el.querySelector(tag) as unknown as Record<string, unknown>;
  return { fixture, el, api, navegar, filho, atributos };
}

const iris = { nome: 'Íris', donoFichaId: 7, donoNome: 'Kael', tipoCompanheiro: 'Águia' };
const NOTA = 'Os números do companheiro são do Mestre.';

describe('Ficha de um companheiro (FE-140)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('"voltar" vai para a ficha do dono', async () => {
    const t = await montar({ ficha: iris });

    t.fixture.debugElement.query((e) => e.name === 'app-ficha-header').triggerEventHandler('voltarClick');

    expect(t.navegar).toHaveBeenCalledWith(['/jogador', 'fichas', 7]);
  });

  it('não pede a aparência; a de um personagem continua pedida', async () => {
    const t = await montar({ ficha: iris });
    expect(t.api.getAparencia).not.toHaveBeenCalled();
    TestBed.resetTestingModule();

    const personagem = await montar();
    expect(personagem.api.getAparencia).toHaveBeenCalledWith(1);
  });

  it('não há pontos a distribuir nem teto de atributo, e subir de nível não abre o diálogo', async () => {
    const t = await montar({ ficha: iris, resumo: { pontosAtributoDisponiveis: 3 } });

    expect(t.el.querySelector('p-message')).toBeNull();
    expect(t.filho('app-ficha-atributos-tab')['pontosAtributoTotal']).toBe(0);
    t.fixture.componentInstance['onLevelUp'](4, 'Íris');
    expect(t.fixture.componentInstance['levelUpDialogVisivel']()).toBe(false);
  });

  it('jogador: não compra vantagem e é avisado de quem são os números', async () => {
    const t = await montar({ ficha: iris, aba: 'vantagens' });

    expect(t.filho('app-ficha-vantagens-tab')['podeAumentarNivel']).toBe(false);
    expect(t.el.textContent).toContain(NOTA);
  });

  it('Mestre: compra vantagem, sem a frase', async () => {
    const t = await montar({ ficha: iris, aba: 'vantagens', mestre: true });

    expect(t.filho('app-ficha-vantagens-tab')['podeAumentarNivel']).toBe(true);
    expect(t.el.textContent).not.toContain(NOTA);
  });

  it('jogador, na aba Ficha, vê a frase; num personagem ela não existe', async () => {
    const t = await montar({ ficha: iris });
    expect(t.el.textContent).toContain(NOTA);
    TestBed.resetTestingModule();

    const personagem = await montar();
    expect(personagem.el.textContent).not.toContain(NOTA);
  });
});
