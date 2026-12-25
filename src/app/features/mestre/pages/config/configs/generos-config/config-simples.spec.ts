/**
 * Telas de configuração simples (gêneros, índoles, presenças e prospecção).
 *
 * NOTA JIT: a tabela e a ajuda usam input() por signal, que o JIT não liga.
 * Elas saem dos imports e o resto do template é o de verdade.
 */
import { NO_ERRORS_SCHEMA, Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { render } from '@testing-library/angular';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';

import { GenerosConfigComponent } from './generos-config.component';
import { IndolesConfigComponent } from '../indoles-config/indoles-config.component';
import { PresencasConfigComponent } from '../presencas-config/presencas-config.component';
import { ProspeccaoConfigComponent } from '../prospeccao-config/prospeccao-config.component';
import {
  GeneroConfigService,
  IndoleConfigService,
  PresencaConfigService,
  ProspeccaoConfigService,
} from '@core/services/business/config';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ToastService } from '@services/toast.service';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { CampoOrdemComponent } from '@shared/components/config-dialogo/dialogo.components';

const itens = [
  { id: 1, jogoId: 10, nome: 'Primeiro', descricao: 'um', ordemExibicao: 1, numeroFaces: 6 },
  { id: 2, jogoId: 10, nome: 'Segundo', descricao: null, ordemExibicao: 4, numeroFaces: 12 },
];

const TELAS = [
  {
    tela: GenerosConfigComponent,
    servico: GeneroConfigService,
    reordenar: 'reordenarGeneros',
    ajuda: 'config.genero.tela',
    criado: 'Gênero criado com sucesso',
    extra: {},
  },
  {
    tela: IndolesConfigComponent,
    servico: IndoleConfigService,
    reordenar: 'reordenarIndoles',
    ajuda: 'config.indole.tela',
    criado: 'Índole criada com sucesso',
    extra: {},
  },
  {
    tela: PresencasConfigComponent,
    servico: PresencaConfigService,
    reordenar: 'reordenarPresencas',
    ajuda: 'config.presenca.tela',
    criado: 'Presença criada com sucesso',
    extra: {},
  },
  {
    tela: ProspeccaoConfigComponent,
    servico: ProspeccaoConfigService,
    reordenar: 'reordenarDadosProspeccao',
    ajuda: 'config.prospeccao.tela',
    criado: 'Dado de Prospecção criado com sucesso',
    extra: { numeroFaces: 20 },
  },
];

async function montar(tela: Type<unknown>, servico: unknown, temJogo = true) {
  let proximoId = 100;
  const service = {
    loadItems: vi.fn(() => of(itens.map((i) => ({ ...i })))),
    createItem: vi.fn((d: Record<string, unknown>) => of({ ...d, id: proximoId++ })),
    updateItem: vi.fn(() => of(itens[0])),
    deleteItem: vi.fn(() => of(undefined)),
    currentGameId: signal(temJogo ? 10 : null),
    hasCurrentGame: () => temJogo,
    currentGame: () => (temJogo ? { id: 10, nome: 'Campanha' } : null),
  };
  const api = {
    reordenarGeneros: vi.fn(() => of(undefined)),
    reordenarIndoles: vi.fn(() => of(undefined)),
    reordenarPresencas: vi.fn(() => of(undefined)),
    reordenarDadosProspeccao: vi.fn(() => of(undefined)),
  };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };

  const result = await render(tela, {
    configureTestBed: (tb) => {
      tb.overrideComponent(tela, {
        remove: { imports: [BaseConfigTableComponent, AjudaComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
      tb.overrideComponent(CampoOrdemComponent, {
        remove: { imports: [AjudaComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      { provide: servico as Type<unknown>, useValue: service },
      { provide: ConfigApiService, useValue: api },
      { provide: CurrentGameService, useValue: service },
      { provide: ToastService, useValue: toast },
      MessageService,
      ConfirmationService,
    ],
  });
  const comp = result.fixture.componentInstance as any;
  const atualizar = async () => {
    result.fixture.detectChanges();
    await result.fixture.whenStable();
  };
  return { ...result, comp, service, api, toast, atualizar };
}

const botao = (rotulo: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === rotulo);

describe.each(TELAS)('$reordenar: tela simples', ({ tela, servico, reordenar, ajuda, criado, extra }) => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('não tem o campo Ativo, que o servidor descarta', async () => {
    const { comp } = await montar(tela, servico);
    expect(comp.form.contains('ativo')).toBe(false);
  });

  it('não repete o cabeçalho de página nem mostra descrição como coluna', async () => {
    const { comp, container } = await montar(tela, servico);
    expect(container.querySelector('app-page-header')).toBeNull();
    expect(comp.columns.map((c: { field: string }) => c.field)).not.toContain('descricao');
  });

  it('liga a ajuda da tela', async () => {
    const { container } = await montar(tela, servico);
    expect(container.querySelector('app-base-config-table')?.getAttribute('ajuda')).toBe(ajuda);
  });

  it('item novo já vem com a próxima ordem', async () => {
    const { comp } = await montar(tela, servico);
    comp.openDrawer();
    expect(comp.form.value.ordemExibicao).toBe(5);
  });

  it('os botões ficam no rodapé do diálogo, com a ordem recolhida em Mais opções', async () => {
    const { comp, atualizar } = await montar(tela, servico);
    comp.openDrawer();
    await atualizar();

    const rodape = document.querySelector('.p-dialog-footer');
    expect(rodape?.textContent).toContain('Cancelar');
    expect(rodape?.textContent).toContain('Criar e abrir outro');
    expect(document.querySelector('.p-fieldset')?.textContent).toContain('Mais opções');
  });

  it('"Criar e abrir outro" não aparece na edição', async () => {
    const { comp, atualizar } = await montar(tela, servico);
    comp.openDrawer(itens[0]);
    await atualizar();
    expect(botao('Criar e abrir outro')).toBeUndefined();
  });

  it('"Criar e abrir outro" grava, limpa, avança a ordem e mantém o diálogo', async () => {
    const { comp, service, toast, atualizar } = await montar(tela, servico);
    service.loadItems.mockReturnValueOnce(new Subject());
    comp.openDrawer();
    comp.form.patchValue({ nome: 'Novo', ...extra });
    await atualizar();

    botao('Criar e abrir outro')!.click();
    await atualizar();

    expect(service.createItem).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith(criado, 'Sucesso');
    expect(comp.drawerVisible()).toBe(true);
    expect(comp.form.value.nome).toBe('');
    expect(comp.form.value.ordemExibicao).toBe(6);
  });

  it('o segundo toque enquanto grava não cria dois', async () => {
    const { comp, service } = await montar(tela, servico);
    service.createItem.mockReturnValue(new Subject());
    comp.openDrawer();
    comp.form.patchValue({ nome: 'Novo', ...extra });
    comp.save();
    comp.save();
    expect(service.createItem).toHaveBeenCalledTimes(1);
  });

  it('erro ao salvar mantém o diálogo e libera o botão', async () => {
    const { comp, service } = await montar(tela, servico);
    service.createItem.mockReturnValue(throwError(() => ({ status: 409 })));
    comp.openDrawer();
    comp.form.patchValue({ nome: 'Novo', ...extra });
    comp.save();
    expect(comp.drawerVisible()).toBe(true);
    expect(comp.saving()).toBe(false);
  });

  it('não aceita descrição maior que os 200 caracteres do servidor', async () => {
    const { comp } = await montar(tela, servico);
    comp.openDrawer();
    comp.form.patchValue({ descricao: 'a'.repeat(201) });
    expect(comp.form.get('descricao').valid).toBe(false);
  });

  it('formulário recusado manda conferir os campos marcados', async () => {
    const { comp, toast } = await montar(tela, servico);
    comp.openDrawer();
    comp.form.patchValue({ descricao: 'a'.repeat(201) });
    comp.save();
    expect(toast.warning).toHaveBeenCalledWith('Confira os campos marcados', 'Atenção');
  });

  it('recarrega depois de reordenar, com sucesso ou recusa', async () => {
    const { comp, service, api, toast } = await montar(tela, servico);
    const pedido = [{ itemId: 2, novaOrdem: 1 }];

    comp.handleReorder(pedido);
    expect(service.loadItems).toHaveBeenCalledTimes(2);

    (api as any)[reordenar].mockReturnValue(throwError(() => ({ status: 500 })));
    comp.handleReorder(pedido);
    expect(service.loadItems).toHaveBeenCalledTimes(3);
    // Quem avisa é o interceptor, com o texto do servidor
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('Prospecção: faces do dado', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([[1, true], [20, true], [100, true], [0, false], [101, false]])(
    '%i faces é válido: %s',
    async (faces, valido) => {
      const { comp } = await montar(ProspeccaoConfigComponent, ProspeccaoConfigService);
      comp.openDrawer();
      comp.form.patchValue({ numeroFaces: faces });
      expect(comp.form.get('numeroFaces').valid).toBe(valido);
    },
  );

  it('a lista resume o dado como d6 e o nome segue o limite do servidor', async () => {
    const { comp } = await montar(ProspeccaoConfigComponent, ProspeccaoConfigService);
    expect(comp.linhas()[0].dado).toBe('d6');
    comp.openDrawer();
    comp.form.patchValue({ nome: 'a'.repeat(21) });
    expect(comp.form.get('nome').valid).toBe(false);
  });
});
