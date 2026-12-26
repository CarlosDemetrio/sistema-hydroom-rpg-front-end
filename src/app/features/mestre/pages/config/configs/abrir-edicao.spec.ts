import { Type } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';

import {
  ItemConfigService,
  PresencaConfigService,
  RaridadeItemConfigService,
  TipoItemConfigService,
} from '@core/services/business/config';
import { MoedaConfigService } from '@core/services/business/config/moeda-config.service';
import { montarTela } from '@shared/components/config-dialogo/tela.spec-helper';
import { ItensConfigComponent } from './itens-config/itens-config.component';
import { MoedasConfigComponent } from './moedas-config/moedas-config.component';
import { PresencasConfigComponent } from './presencas-config/presencas-config.component';
import { RaridadesItemConfigComponent } from './raridades-item-config/raridades-item-config.component';
import { TiposItemConfigComponent } from './tipos-item-config/tipos-item-config.component';
import { registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

const api = new Proxy({} as Record<string, unknown>, {
  get: (_, nome) => (nome === 'then' || nome === 'ngOnDestroy' ? undefined : vi.fn(() => of([]))),
});

const ITEM = { id: 7, nome: 'Aço', cor: '#111111', ordemExibicao: 1, efeitos: [], requisitos: [], tags: [] };

/** A base cobre quem abre por ela; estas quatro abrem por conta própria. */
const TELAS: [string, Type<unknown>, Type<unknown>][] = [
  ['Presenças (pela base)', PresencasConfigComponent, PresencaConfigService],
  ['Moedas', MoedasConfigComponent, MoedaConfigService],
  ['Tipos de item', TiposItemConfigComponent, TipoItemConfigService],
  ['Raridades', RaridadesItemConfigComponent, RaridadeItemConfigService],
  ['Itens', ItensConfigComponent, ItemConfigService],
];

describe.each(TELAS)('Abrir para editar: %s', (nome, tela, servico) => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterAll(() => vi.unstubAllGlobals());

  it('guarda o registro como foi aberto', async () => {
    const t = await montarTela(tela, servico, { api });
    Object.assign(t.service, { getItem: vi.fn(() => of(ITEM)) });

    if (nome === 'Itens') t.comp.editItem(ITEM);
    else t.comp.openDialog(ITEM);

    expect(t.service.abrirEdicao).toHaveBeenLastCalledWith(expect.objectContaining({ id: 7 }));
  });
});
