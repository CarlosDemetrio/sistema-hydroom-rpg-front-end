/**
 * Tela de Raças com o template real (sem a tabela e o filho, que têm spec próprio).
 */
import { render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService } from 'primeng/api';

import { RacasConfigComponent } from './racas-config.component';
import { PontosNivelComponent } from '../classes-config/pontos-nivel/pontos-nivel.component';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { RacaConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';

const raca = {
  id: 1, jogoId: 10, nome: 'Elfo', descricao: '', ordemExibicao: 1,
  bonusAtributos: [{ id: 30, atributoId: 3, atributoNome: 'Vigor', bonus: -1 }],
  classesPermitidas: [{ id: 40, classeId: 7, classeNome: 'Mago' }],
  dataCriacao: '', dataUltimaAtualizacao: '',
};

// O p-tabs observa o próprio tamanho, e o jsdom não tem ResizeObserver
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

async function montar() {
  const service = {
    loadItems: vi.fn().mockReturnValue(of([raca])),
    currentGameId: () => 10,
    hasCurrentGame: () => true,
    currentGame: () => ({ id: 10, nome: 'Campanha' }),
  };
  const api = {
    listAtributos: vi.fn().mockReturnValue(of([{ id: 5, nome: 'Força' }])),
    listClasses: vi.fn().mockReturnValue(of([])),
    listVantagens: vi.fn().mockReturnValue(of([])),
    listRacaPontosConfig: vi.fn().mockReturnValue(of([])),
    listRacaVantagensPreDefinidas: vi.fn().mockReturnValue(of([])),
    removeRacaBonusAtributo: vi.fn().mockReturnValue(of(void 0)),
    removeRacaClassePermitida: vi.fn().mockReturnValue(of(void 0)),
    getRaca: vi.fn().mockReturnValue(of(raca)),
    addRacaBonusAtributo: vi.fn().mockReturnValue(of({})),
  };

  const result = await render(RacasConfigComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(RacasConfigComponent, {
        remove: { imports: [BaseConfigTableComponent, PontosNivelComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      provideRouter([]),
      { provide: RacaConfigService, useValue: service },
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } },
    ],
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comp = result.fixture.componentInstance as any;
  const confirmacao = result.fixture.componentRef.injector.get(ConfirmationService);
  const atualizar = async () => {
    result.fixture.detectChanges();
    await result.fixture.whenStable();
    result.fixture.detectChanges();
  };
  const abrir = async (aba: string) => {
    comp.openDrawer(raca);
    comp.onTabChange(aba);
    await atualizar();
  };
  return { ...result, comp, api, confirmacao, abrir, atualizar };
}

const texto = () => document.body.textContent ?? '';

describe('Tela de Raças', () => {
  it('a aba escolhida pelo usuário é lembrada e zera ao reabrir (FM-81)', async () => {
    const { abrir, comp, atualizar } = await montar();
    await abrir('dados');
    const aba = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) =>
      t.textContent?.includes('Classes'),
    )!;

    aba.click();
    await atualizar();
    expect(comp.activeTab()).toBe('classes-permitidas');

    comp.closeDrawer();
    comp.openDrawer();
    expect(comp.activeTab()).toBe('dados');
  });

  it('não tem o campo Ativo', async () => {
    const { abrir, comp } = await montar();
    await abrir('dados');

    expect(screen.queryByLabelText('Ativo')).toBeNull();
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('penalidade é digitada com botões: o teclado do iOS não tem sinal de menos', async () => {
    const { abrir } = await montar();
    await abrir('bonus-atributos');

    expect(document.querySelector('.p-inputnumber-horizontal')).toBeTruthy();
  });

  it('diz o que falta cadastrar e leva até lá', async () => {
    const { abrir } = await montar();
    await abrir('classes-permitidas');

    expect(texto()).toContain('Este jogo ainda não tem classes');
    expect(screen.getByRole('link', { name: 'Cadastrar classes' }).getAttribute('href')).toBe(
      '/mestre/config/classes',
    );
  });

  it.each([
    ['removeRacaBonus', 'removeRacaBonusAtributo', 30],
    ['removeRacaClasse', 'removeRacaClassePermitida', 40],
  ])('%s pergunta antes de remover', async (metodo, chamada, id) => {
    const { abrir, comp, api, confirmacao } = await montar();
    await abrir('bonus-atributos');
    const pergunta = vi.spyOn(confirmacao, 'confirm').mockReturnValue(confirmacao);
    const remover = api[chamada as 'removeRacaBonusAtributo'];

    comp[metodo](id);

    expect(remover).not.toHaveBeenCalled();
    pergunta.mock.calls[0][0].accept!();
    expect(remover).toHaveBeenCalledWith(1, id);
  });

  it('valor de atributo apagado não pode ser adicionado', async () => {
    const { abrir, comp, api, atualizar } = await montar();
    await abrir('bonus-atributos');
    comp.selectedAtributoId.set(5);
    comp.bonusValor.set(null);
    await atualizar();

    const painel = document.getElementById('atributo-bonus')!.closest('.grid')!;
    const botoes = painel.querySelectorAll<HTMLButtonElement>('p-button button');
    expect(botoes[botoes.length - 1].disabled).toBe(true);
    comp.addRacaBonus();
    expect(api.addRacaBonusAtributo).not.toHaveBeenCalled();
  });
});
