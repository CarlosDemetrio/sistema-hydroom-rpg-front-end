/** Condições do jogo (Mestre). Tabela e ajuda saem dos imports: inputs de signal não ligam no JIT. */
import { digitarPorCima } from '@shared/digitar-numero.testing';

import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { MessageService } from '@openng/optimus-ui/api';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { CampoOrdemComponent } from '@shared/components/config-dialogo/dialogo.components';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { CondicoesConfigComponent } from './condicoes-config.component';

async function montar(lista: object[] = []) {
  const api = {
    listCondicoes: vi.fn(() => of(lista)),
    createCondicao: vi.fn((dto: object) => of({ id: 9, ...dto })),
    updateCondicao: vi.fn((id: number, dto: object) => of({ id, ...dto })),
    deleteCondicao: vi.fn(() => of(undefined)),
    criarCondicoesPadrao: vi.fn(() => of([{ id: 1, nome: 'Caído' }])),
    listAtributos: vi.fn(() => of([{ id: 3, nome: 'Vigor' }])),
    listAptidoes: vi.fn(() => of([])),
    listBonus: vi.fn(() => of([{ id: 7, nome: 'Esquiva' }])),
  };
  const view = await render(CondicoesConfigComponent, {
    schemas: [NO_ERRORS_SCHEMA],
    providers: [
      { provide: ConfigApiService, useValue: api },
      { provide: CurrentGameService, useValue: {
        currentGameId: signal(10), hasCurrentGame: () => true, currentGame: signal({ id: 10, nome: 'Klayrah' }),
      } },
      { provide: PartesJogoService, useValue: { ligada: () => true } },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } },
      { provide: MessageService, useValue: { add: vi.fn(), clear: vi.fn() } },
    ],
    configureTestBed: (tb) => {
      tb.overrideComponent(CondicoesConfigComponent, {
        remove: { imports: [BaseConfigTableComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
      tb.overrideComponent(CampoOrdemComponent, {
        remove: { imports: [AjudaComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
  });
  return { ...view, api, componente: view.fixture.componentInstance };
}

describe('CondicoesConfigComponent', () => {
  it('cria uma condição com efeito negativo, com o corpo exato', async () => {
    const t = await montar([{ id: 1, nome: 'Caído', ordemExibicao: 1, efeitos: [] }]);
    t.componente.openDrawer();
    t.componente.form.patchValue({ nome: 'Lento', cor: '#8D6E63', duracaoTipo: 'RODADAS', duracaoRodadas: 3 });
    t.componente.adicionarEfeito();
    t.componente.mudarEfeito(0, { alvo: 'BONUS', alvoConfigId: 7, valor: -2 });
    t.componente.save();

    expect(t.api.createCondicao).toHaveBeenCalledExactlyOnceWith({
      jogoId: 10, nome: 'Lento', descricao: '', cor: '#8D6E63', duracaoTipo: 'RODADAS', duracaoRodadas: 3,
      acumula: false, jogadorPodeAplicar: false, danoPorRodada: null, ordemExibicao: 2,
      efeitos: [{ alvo: 'BONUS', alvoConfigId: 7, valor: -2 }],
    });
  });

  it('efeito sem valor não deixa salvar e diz por quê', async () => {
    const t = await montar();
    t.componente.openDrawer();
    t.componente.form.patchValue({ nome: 'Lento' });
    t.componente.adicionarEfeito();
    t.componente.save();

    expect(t.api.createCondicao).not.toHaveBeenCalled();
    expect(t.componente.motivoDoEfeito()).toContain('efeito 1');
  });

  it('trocar -5 por -3 digitando grava -3, não +3', async () => {
    const condicao = {
      id: 1, nome: 'Lento', cor: '#8d6e63', descricao: '', duracaoTipo: 'ATE_RETIRAR', duracaoRodadas: null,
      acumula: false, jogadorPodeAplicar: false, danoPorRodada: null, ordemExibicao: 1,
      efeitos: [{ alvo: 'BONUS', alvoConfigId: 7, valor: -5 }],
    };
    const t = await montar([condicao]);
    const assentar = async () => { t.fixture.detectChanges(); await t.fixture.whenStable(); t.fixture.detectChanges(); };
    t.componente.openDrawer(condicao as never);
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('input[aria-label^="Quanto, efeito 1"]')!;
    campo.focus();
    campo.setSelectionRange(0, campo.value.length);
    for (const key of ['-', '3']) {
      const codigo = key.charCodeAt(0);
      campo.dispatchEvent(new KeyboardEvent('keypress',
        { key, keyCode: codigo, which: codigo, charCode: codigo, bubbles: true, cancelable: true } as KeyboardEventInit));
      await assentar();
    }
    t.componente.save();
    expect(t.api.updateCondicao).toHaveBeenCalledExactlyOnceWith(1, expect.objectContaining({
      efeitos: [{ alvo: 'BONUS', alvoConfigId: 7, valor: -3 }],
    }));
  });

  it('sem nenhuma condição oferece criar as padrão', async () => {
    const t = await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Criar as condições padrão' }));

    expect(t.api.criarCondicoesPadrao).toHaveBeenCalledExactlyOnceWith(10);
    expect(t.api.listCondicoes).toHaveBeenCalledTimes(2);
  });

  it('"-100" selecionado, digitar "-50" dá −50', async () => {
    const efeitos = [{ alvo: 'BONUS', alvoConfigId: 7, valor: -100 }];
    const t = await montar();
    const assentar = async () => { t.fixture.detectChanges(); await t.fixture.whenStable(); t.fixture.detectChanges(); };
    t.componente.openDrawer({ id: 1, nome: 'Lento', duracaoTipo: 'ATE_RETIRAR', ordemExibicao: 1, efeitos } as never);
    await assentar();
    const campo = document.querySelector<HTMLInputElement>('input[aria-label^="Quanto, efeito 1"]')!;
    await digitarPorCima(campo, '-50', assentar);

    expect(campo.value).toBe('-50');
    expect((t.componente as any).efeitos()[0].valor).toBe(-50);
  });
});
