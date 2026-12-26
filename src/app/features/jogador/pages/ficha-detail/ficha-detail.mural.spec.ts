import { Component, Input, NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TabsModule } from 'primeng/tabs';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FichaDetailComponent } from './ficha-detail.component';
import { MuralNovosService } from '@core/services/business/mural-novos.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { ContextService } from '@core/services/context.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigStore } from '@core/stores/config.store';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

@Component({ selector: 'app-mural', standalone: true, template: 'mural do jogo {{ jogoId }}' })
class MuralDuble {
  @Input() jogoId = 0;
  @Input() podeEscrever = false;
  @Input() ativo = true;
}

function montar(totalNovos: number) {
  const ficha = { id: 1, jogoId: 10, nome: 'Aldric', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA' };
  const resumo = { pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0 };
  const carregar = vi.fn();
  TestBed.overrideComponent(FichaDetailComponent, {
    set: { imports: [MuralDuble, TabsModule, SelectButtonModule, FormsModule], schemas: [NO_ERRORS_SCHEMA] },
  });
  TestBed.configureTestingModule({
    imports: [FichaDetailComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: MuralNovosService, useValue: { novos: (j: number) => (j === 10 ? totalNovos : 0), carregar, zerar: vi.fn() } },
      { provide: FichasApiService, useValue: { getAparencia: () => of({ foraDaRaca: [] }), sondarFicha: () => of(ficha) } },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), adiantar: vi.fn(), descartarAdiantado: vi.fn() } },
      { provide: ConfigStore, useValue: { jogoId: () => null, niveis: () => [] } },
      { provide: AuthService, useValue: { currentUser: signal({ id: '1' }), isMestre: () => false, getUserInfo: () => of(null) } },
      { provide: ParticipanteBusinessService, useValue: { meuStatus: () => of(null) } },
      // O jogo aberto no topo é outro: vale o da ficha
      { provide: CurrentGameService, useValue: { currentGameId: () => 99 } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false, contextOptions: () => [] } },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      { provide: TelaCelular, useValue: { celular: signal(true), deitado: signal(false), painelAoLado: signal(false), fichaEmColunas: signal(false) } },
      { provide: Router, useValue: { navigate: vi.fn(), url: '/jogador/fichas/1' } },
      {
        provide: ActivatedRoute,
        useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: '1' })), snapshot: { queryParamMap: convertToParamMap({ aba: 'diario' }) } },
      },
    ],
  });
  const negocio = TestBed.inject(FichaBusinessService);
  vi.spyOn(negocio, 'loadFichaCompleta').mockReturnValue(of({ ficha, resumo }) as never);
  vi.spyOn(negocio, 'loadAtributos').mockReturnValue(of([]) as never);
  vi.spyOn(negocio, 'loadAptidoes').mockReturnValue(of([]));
  const fixture = TestBed.createComponent(FichaDetailComponent);
  fixture.detectChanges();
  return { fixture, carregar, el: fixture.nativeElement as HTMLElement };
}

describe('Ficha: Mural dentro do Diário', () => {
  // jsdom não tem ResizeObserver, que as abas do PrimeNG usam
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('conta no jogo da ficha, avisa na aba e só monta o mural ao tocar', async () => {
    const { fixture, carregar, el } = montar(2);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(carregar).toHaveBeenCalledWith(10);
    expect(carregar).not.toHaveBeenCalledWith(99);
    expect(el.textContent).toContain('2 avisos novos no mural');
    expect(el.querySelector('app-mural')).toBeNull();

    const botao = [...el.querySelectorAll('p-selectbutton button, p-selectbutton p-togglebutton')]
      .find((b) => b.textContent?.includes('Mural (2)')) as HTMLElement;
    botao.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('app-mural')?.textContent).toContain('mural do jogo 10');
  });

  it('sem novos, nem aviso na aba nem número', () => {
    const { el } = montar(0);

    expect(el.textContent).not.toContain('no mural');
    expect(el.textContent).not.toContain('Mural (');
  });
});
