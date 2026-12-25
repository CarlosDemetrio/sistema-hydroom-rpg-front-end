import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Optimus } from '@openng/optimus-ui/config';
import { DrawerModule } from '@openng/optimus-ui/drawer';
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest';
import { appConfig, configurarApp } from './app.config';
import { temaPorId } from './theme/temas';
import { ServidorService } from '@core/services/servidor.service';
import { RECARREGAR, SERVIDOR_RESPONDE } from '@core/services/versao-nova.service';
import { Router } from '@angular/router';
import { InstalarService } from '@core/services/instalar.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DrawerModule],
  template: `<p-drawer [visible]="aberta()" (visibleChange)="aberta.set($event)">menu</p-drawer>`,
})
class TelaComGaveta {
  readonly aberta = signal(false);
}

describe('appConfig', () => {
  // Sem o dublê, a leitura que confere o servidor vira um pedido de verdade e o app nunca estabiliza
  const iniciar = vi.fn();
  const ouvirInstalacao = vi.fn();
  const recarregar = vi.fn();

  beforeEach(() => {
    iniciar.mockClear();
    ouvirInstalacao.mockClear();
    recarregar.mockClear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        appConfig.providers,
        { provide: ServidorService, useValue: { iniciar } },
        { provide: InstalarService, useValue: { iniciar: ouvirInstalacao } },
        { provide: RECARREGAR, useValue: recarregar },
        { provide: SERVIDOR_RESPONDE, useValue: () => Promise.resolve(true) },
      ],
    });
  });

  it('lê o servidor na abertura', () => {
    TestBed.inject(LOCALE_ID);

    expect(iniciar).toHaveBeenCalledTimes(1);
  });

  // Sem isto o Android nunca convida: o navegador oferece uma vez, logo na abertura
  it('ouve a oferta de instalação na abertura', () => {
    TestBed.inject(LOCALE_ID);

    expect(ouvirInstalacao).toHaveBeenCalledTimes(1);
  });

  it('pedaço que não vem numa troca de tela recarrega no destino', async () => {
    const router = TestBed.inject(Router);
    router.resetConfig([{
      path: 'nova',
      loadComponent: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')),
    }]);

    await router.navigateByUrl('/nova').catch(() => {});

    await vi.waitFor(() => expect(recarregar).toHaveBeenCalledExactlyOnceWith('/nova'));
  });

  it('o PrimeNG já nasce com o tema baixado na abertura, sem passar pela Escama', async () => {
    const { preset } = await temaPorId('runa').carregar();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        configurarApp({ id: 'runa', preset }).providers,
        { provide: ServidorService, useValue: { iniciar } },
        { provide: InstalarService, useValue: { iniciar: ouvirInstalacao } },
      ],
    });

    expect((TestBed.inject(Optimus).theme() as { preset: unknown }).preset).toBe(preset);
  });

  it('usa pt-BR como locale padrão', () => {
    expect(TestBed.inject(LOCALE_ID)).toBe('pt-BR');
  });

  it('registra os dados de pt-BR, para o DecimalPipe não falhar', () => {
    const pipe = new DecimalPipe(TestBed.inject(LOCALE_ID));

    expect(pipe.transform(12345, '1.0-0', 'pt-BR')).toBe('12.345');
    expect(pipe.transform(1234.5, '1.1-1')).toBe('1.234,5');
  });

  it('traduz os textos padrão do PrimeNG', () => {
    const config = TestBed.inject(Optimus);

    expect(config.getTranslation('emptyMessage')).toBe('Nenhum item disponível');
    expect(config.getTranslation('emptyFilterMessage')).toBe('Nenhum resultado encontrado');
    expect(config.getTranslation('accept')).toBe('Sim');
    expect(config.getTranslation('reject')).toBe('Não');
    expect(config.getTranslation('aria').close).toBe('Fechar');
  });

  it('não deixa nenhum texto padrão em inglês', () => {
    const traduzido = TestBed.inject(Optimus).translation as Record<string, unknown>;
    const original = TestBed.runInInjectionContext(() => new Optimus()).translation as Record<string, unknown>;
    const iguaisPorNatureza = ['am', 'pm', 'fileSizeTypes', 'firstDayOfWeek'];

    const naoTraduzidos = Object.keys(original).filter(
      chave => !iguaisPorNatureza.includes(chave)
        && JSON.stringify(traduzido[chave]) === JSON.stringify(original[chave]),
    );

    expect(naoTraduzidos).toEqual([]);
    expect(Object.keys(traduzido['aria'] as object).sort())
      .toEqual(Object.keys(original['aria'] as object).sort());
  });

  describe('gaveta fechada pelo app', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    });
    afterEach(() => vi.unstubAllGlobals());

    // Com provideAnimations(), a máscara só saía na detecção de mudanças seguinte, que podia
    // nunca vir: ficava invisível por cima de tudo e o app parava de responder ao toque.
    it('tira a máscara assim que a animação dela acaba', async () => {
      const fixture = TestBed.createComponent(TelaComGaveta);
      const mascara = () => document.querySelector('.p-drawer-mask');
      await fixture.whenStable();
      fixture.componentInstance.aberta.set(true);
      await vi.waitFor(() => expect(mascara()).toBeTruthy());

      fixture.componentInstance.aberta.set(false);
      await vi.waitFor(() => expect(mascara()!.classList).toContain('p-overlay-mask-leave-active'));
      await fixture.whenStable();
      mascara()!.dispatchEvent(new Event('animationend'));

      expect(mascara()).toBeNull();
    });
  });
});
