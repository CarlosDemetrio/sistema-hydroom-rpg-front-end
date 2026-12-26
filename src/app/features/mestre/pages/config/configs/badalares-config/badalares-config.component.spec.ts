/** Badalares (Mestre). Tabela e ajuda saem dos imports: inputs de signal não ligam no JIT. */
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { readFileSync } from 'node:fs';

import { AJUDA } from '@shared/ajuda/ajuda.textos';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { BaseConfigTableComponent } from '@shared/components/base-config/base-config-table.component';
import { CampoOrdemComponent } from '@shared/components/config-dialogo/dialogo.components';
import { detalheBadalar } from '@shared/components/detalhe/detalhe-badalar';
import { detalheHabilidade } from '@shared/components/detalhe/detalhe-habilidade';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { BadalaresConfigComponent } from './badalares-config.component';

const ferro = {
  id: 1, nome: 'Ferro', tipo: 'FUNDAMENTAL', custoAtivacao: 2, custoTurno: 1, descricao: 'Endurece.',
  bonusConcedido: '+1 de defesa', ordemExibicao: 1,
};

async function montar(lista: object[] = []) {
  const api = {
    listBadalares: vi.fn(() => of(lista)),
    createBadalar: vi.fn((dto: object) => of({ id: 9, ...dto })),
    updateBadalar: vi.fn((id: number, dto: object) => of({ id, ...dto })),
    deleteBadalar: vi.fn(() => of(undefined)),
    criarBadalaresPadrao: vi.fn(() => of([ferro])),
  };
  const view = await render(BadalaresConfigComponent, {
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
      tb.overrideComponent(BadalaresConfigComponent, {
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

describe('BadalaresConfigComponent', () => {
  it('cria com o corpo exato', async () => {
    const t = await montar([ferro]);
    t.componente.openDrawer();
    t.componente.form.patchValue({ nome: ' Vento ', tipo: 'AVANCADO', custoAtivacao: 3 });
    t.componente.save();

    expect(t.api.createBadalar).toHaveBeenCalledExactlyOnceWith({
      jogoId: 10, nome: 'Vento', tipo: 'AVANCADO', custoAtivacao: 3, custoTurno: null, descricao: '', bonusUsados: '',
      bonusConcedido: '', efeitoEscala: '', contramedida: '', treino: '', ordemExibicao: 2,
    });
  });

  it('na edição, custo apagado vai 0 para limpar', async () => {
    const t = await montar([ferro]);
    t.componente.openDrawer(ferro as never);
    t.componente.form.patchValue({ custoTurno: null, descricao: '' });
    t.componente.save();

    expect(t.api.updateBadalar).toHaveBeenCalledExactlyOnceWith(1, expect.objectContaining({ custoTurno: 0, descricao: '' }));
  });

  it('traz os prontos e relê a lista', async () => {
    const t = await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Trazer os Badalares prontos' }));

    expect(t.api.criarBadalaresPadrao).toHaveBeenCalledExactlyOnceWith(10);
    expect(t.api.listBadalares).toHaveBeenCalledTimes(2);
  });

  it('a busca não exige acento', async () => {
    const t = await montar([ferro, { ...ferro, id: 2, nome: 'Ryūsei' }]);
    t.componente['searchQuery'].set('ryusei');
    expect(t.componente['linhas']().map((b) => b.nome)).toEqual(['Ryūsei']);
  });

  it('o botão de trazer os prontos fica dentro da lista, abaixo do título', async () => {
    await montar();
    const botao = screen.getByRole('button', { name: 'Trazer os Badalares prontos' });
    expect(botao.closest('app-base-config-table [filtros]')).not.toBeNull();
  });

  it('tem detalhar, ajuda e busca', () => {
    const tela = readFileSync('src/app/features/mestre/pages/config/configs/badalares-config/badalares-config.component.ts', 'utf8');
    expect(tela).toContain('tipo="badalar"');
    expect(tela).toContain('(onDetalhe)="abrirDetalhe($event)"');
    expect(tela).toContain('ajuda="config.badalar.tela"');
    expect(tela).toContain('(onSearch)="searchQuery.set($event)"');
    expect(AJUDA['config.badalar.tela'].texto).toContain('não é habilidade');

    const d = detalheBadalar(ferro as never, { ligada: () => true } as never);
    expect(d.secoes.map((s) => s.titulo)).toEqual(['Custo de essência', 'Bônus concedido']);
  });

  it('o detalhe da habilidade mostra os usados, com ligação só para o que existe', () => {
    const habilidade = { nome: 'Golpe', badalares: ['Ferro', 'Apagado'] };
    const d = detalheHabilidade(habilidade as never, { ligada: () => true, dados: { badalares: [ferro] } } as never);

    expect(d.secoes[0].linhas).toEqual([{ texto: 'Ferro', ligacao: { tipo: 'badalar', id: 1 } }, { texto: 'Apagado' }]);
    const desligada = detalheHabilidade(habilidade as never, { ligada: () => false, dados: null } as never);
    expect(desligada.secoes).toEqual([]);
  });

  it('jogador: pacote sem a chave ou com a lista vazia mostra os nomes, sem ligação', () => {
    for (const dados of [null, {}, { badalares: [] }]) {
      const d = detalheHabilidade({ nome: 'Golpe', badalares: ['Ferro'] } as never, { ligada: () => true, dados } as never);
      expect(d.secoes[0].linhas).toEqual([{ texto: 'Ferro' }]);
    }
  });
});
