/** Fórmula do bônus e tipo excluído da aptidão. */
import { Component, ContentChild, Input, NO_ERRORS_SCHEMA, TemplateRef } from '@angular/core';
import { vi } from 'vitest';
import { NgTemplateOutlet } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { render } from '@testing-library/angular';
import { provideRouter } from '@angular/router';

import { AptidoesConfigComponent } from '@features/mestre/pages/config/configs/aptidoes-config/aptidoes-config.component';
import { BonusConfigComponent } from '@features/mestre/pages/config/configs/bonus-config/bonus-config.component';
import { AptidaoConfigService, BonusConfigService } from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { FormulaEditorComponent } from '@shared/components/formula-editor/formula-editor.component';
import { CampoOrdemComponent } from './dialogo.components';
import { montarTela, texto } from './tela.spec-helper';

const forca = { id: 1, jogoId: 10, nome: 'Força', abreviacao: 'FOR' };
const bonus = { id: 1, jogoId: 10, nome: 'Ataque', sigla: 'BBA', formulaBase: 'XYZ + 1', ordemExibicao: 1 };

afterEach(() => {
  TestBed.resetTestingModule();
  document.body.innerHTML = '';
});

describe('Bônus', () => {
  const montar = (atributos = of([forca]) as unknown) =>
    montarTela(BonusConfigComponent, BonusConfigService, { api: { listAtributos: () => atributos } });

  it('a fórmula pode usar o nível do personagem', async () => {
    const createBonus = vi.fn(() => of({ id: 2 }));
    const t = await montarTela(BonusConfigComponent, BonusConfigService, {
      api: { listAtributos: () => of([forca]), createBonus },
    });
    await t.abrir();
    t.comp.form.patchValue({ nome: 'Esquiva', sigla: 'ESQ', formulaBase: 'FOR + nivel' });
    t.comp.save();

    expect(t.comp.erroFormula()).toBeNull();
    expect(createBonus).toHaveBeenCalled();
  });

  it('enquanto os atributos carregam, a sigla não é acusada e a fórmula continua editável', async () => {
    const t = await montar(new Subject());
    await t.abrir(bonus);

    expect(document.querySelector('app-formula-editor')).toBeNull();
    expect((document.getElementById('formulaBase') as HTMLInputElement).value).toBe('XYZ + 1');
    expect(texto()).toContain('Carregando os atributos');
  });

  it('na lista, o bônus com problema mostra a fórmula e a etiqueta', async () => {
    @Component({
      selector: 'app-base-config-table',
      imports: [NgTemplateOutlet],
      template: `@for (item of items; track item.id) {
        <ng-container *ngTemplateOutlet="celula; context: { $implicit: item, col: { field: 'formulaBase' } }" />
      }`,
    })
    class TabelaDeTeste {
      @Input() items: { id: number }[] = [];
      @ContentChild('customCell') celula!: TemplateRef<unknown>;
    }
    const service = {
      loadItems: () => of([bonus]),
      currentGameId: () => 10,
      hasCurrentGame: () => true,
      currentGame: () => ({ id: 10, nome: 'Campanha' }),
    };
    const { container } = await render(BonusConfigComponent, {
      configureTestBed: (tb) => {
        tb.overrideComponent(BonusConfigComponent, {
          remove: { imports: [BaseConfigTableComponent, AjudaComponent, FormulaEditorComponent] },
          add: { imports: [TabelaDeTeste], schemas: [NO_ERRORS_SCHEMA] },
        });
        tb.overrideComponent(CampoOrdemComponent, {
          remove: { imports: [AjudaComponent] },
          add: { schemas: [NO_ERRORS_SCHEMA] },
        });
      },
      providers: [
        provideRouter([]),
        { provide: BonusConfigService, useValue: service },
        { provide: ConfigApiService, useValue: { listAtributos: () => of([forca]) } },
        { provide: ToastService, useValue: {} },
      ],
    });

    expect(container.textContent).toContain('XYZ + 1');
    expect(container.textContent).toContain('Revisar fórmula');
  });
});

describe('Aptidão com tipo excluído', () => {
  const item = { id: 1, jogoId: 10, nome: 'Escalar', tipoAptidaoId: 99, descricao: '', ordemExibicao: 1 };
  const montar = () =>
    montarTela(AptidoesConfigComponent, AptidaoConfigService, {
      api: {
        listTiposAptidao: () => of([{ id: 1, nome: 'Física' }]),
        listAtributos: () => of([]), listVantagens: () => of([]), listRacas: () => of([]), listClasses: () => of([]), listNiveis: () => of([]),
      },
    });

  it('o select mostra "(excluído)" e pede outro tipo', async () => {
    const t = await montar();
    await t.abrir(item);

    expect(document.querySelector('.p-select')?.textContent).toContain('(excluído)');
    expect(texto()).toContain('Escolha outro');
    t.comp.save();
    expect(t.service.updateItem).not.toHaveBeenCalled();
  });

  it('com outro tipo escolhido, salva', async () => {
    const t = await montar();
    await t.abrir(item);
    t.comp.form.patchValue({ tipoAptidaoId: 1 });
    await t.atualizar();
    t.comp.save();

    expect(texto()).not.toContain('Escolha outro');
    expect(t.service.updateItem).toHaveBeenCalled();
  });
});
