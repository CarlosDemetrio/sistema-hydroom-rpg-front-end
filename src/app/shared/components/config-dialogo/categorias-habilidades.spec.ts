/** Categorias sem contagem falsa e exemplo de habilidade com as siglas do jogo. */
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';

import { CategoriaVantagemConfigComponent } from '@features/mestre/pages/config/configs/categorias-vantagem-config/categorias-vantagem-config.component';
import { HabilidadesConfigComponent } from '@features/mestre/pages/config/configs/habilidades-config/habilidades-config.component';
import { CategoriaVantagemConfigService } from '@core/services/business/config';
import { HabilidadeConfigService } from '@core/services/business/config/habilidade-config.service';
import { botao, montarTela } from './tela.spec-helper';

afterEach(() => {
  TestBed.resetTestingModule();
  document.body.innerHTML = '';
});

describe('Categorias: vantagens de cada uma', () => {
  const combate = { id: 1, jogoId: 10, nome: 'Combate', ordemExibicao: 1 };
  const montar = (vantagens: unknown) =>
    montarTela(CategoriaVantagemConfigComponent, CategoriaVantagemConfigService, {
      itens: [combate],
      api: { listVantagens: () => vantagens },
    });
  const perguntar = async (vantagens: unknown) => {
    const t = await montar(vantagens);
    const pergunta = vi.spyOn(t.confirmacao, 'confirm').mockReturnValue(t.confirmacao);
    t.comp.confirmDelete(1);
    return (pergunta.mock.calls[0][0] as { message: string }).message;
  };

  it('antes de as vantagens carregarem, a contagem fica vazia', async () => {
    const t = await montar(new Subject());
    expect(t.comp.linhas()[0].quantidade).toBeNull();
  });

  it('e a exclusão avisa que ainda não sabe', async () => {
    const mensagem = await perguntar(new Subject());
    expect(mensagem).toContain('não dá para saber');
    expect(mensagem).toContain('Só é possível excluir categoria sem vantagens.');
  });

  it('com vantagens, diz quantas e que não é possível excluir', async () => {
    const mensagem = await perguntar(of([{ categoriaVantagemId: 1 }]));
    expect(mensagem).toContain('1 vantagem usa esta categoria. Só é possível excluir categoria sem vantagens.');
    expect(mensagem).not.toContain('Deseja continuar');
  });
});

describe('Habilidades: exemplo de dano', () => {
  const montar = async (atributos: unknown[]) => {
    const t = await montarTela(HabilidadesConfigComponent, HabilidadeConfigService, {
      api: { listClasses: () => of([]), listAtributos: () => of(atributos) },
    });
    await t.abrir();
    return document.getElementById('danoEfeito')!.getAttribute('placeholder');
  };

  it('usa a sigla do primeiro atributo do jogo', async () => {
    expect(await montar([{ id: 1, abreviacao: 'PWR', nome: 'Poder' }])).toBe('Ex: 2D6+PWR de dano físico');
  });

  it('sem atributos, não dá exemplo', async () => {
    expect(await montar([])).toBeFalsy();
  });
});

describe.each([
  ['Categorias', CategoriaVantagemConfigComponent, CategoriaVantagemConfigService, 'createItem'],
  ['Habilidades', HabilidadesConfigComponent, HabilidadeConfigService, 'createHabilidade'],
] as const)('%s: criar outro e trocar de jogo', (_nome, tela, servico, gravacao) => {
  const montar = async () => {
    const createHabilidade = vi.fn(() => of({ id: 99, jogoId: 10, nome: 'Novo', ordemExibicao: 1 }));
    const t = await montarTela(tela as typeof HabilidadesConfigComponent, servico, {
      api: { listAtributos: () => of([]), listVantagens: () => of([]), listClasses: () => of([]), createHabilidade },
    });
    const criar = gravacao === 'createItem' ? t.service.createItem : createHabilidade;
    return { ...t, criar };
  };

  it('"Criar e abrir outro" grava, limpa e sugere a ordem seguinte', async () => {
    const t = await montar();
    t.service.loadItems.mockReturnValue(new Subject());
    await t.abrir();
    t.comp.form.patchValue({ nome: 'Novo' });

    botao('Criar e abrir outro')!.click();
    await t.atualizar();

    expect(t.criar).toHaveBeenCalledTimes(1);
    expect(t.comp.drawerVisible()).toBe(true);
    expect(t.comp.form.value.nome).toBe('');
    expect(t.comp.form.value.ordemExibicao).toBe(2);
  });

  it('trocar de jogo fecha o diálogo e recarrega a lista', async () => {
    const t = await montar();
    await t.abrir();
    const cargas = t.service.loadItems.mock.calls.length;

    t.jogo.set(11);
    await t.atualizar();

    expect(t.comp.drawerVisible()).toBe(false);
    expect(t.service.loadItems.mock.calls.length).toBe(cargas + 1);
  });
});
