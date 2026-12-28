/** Dificuldades de NPC: o corpo gravado, os atributos que mudam por fora e o que impede salvar. */
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { NpcDificuldadeConfigService } from '@core/services/business/config';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { botao, montarTela, principal, texto } from '@shared/components/config-dialogo/tela.spec-helper';
import { NpcDificuldadesConfigComponent } from './npc-dificuldades-config.component';

const FOR = { id: 1, nome: 'Força', abreviacao: 'FOR', ordemExibicao: 1 };
const VIG = { id: 2, nome: 'Vigor', abreviacao: 'VIG', ordemExibicao: 2 };

const valor = (atributo: typeof FOR, valorBase: number) => ({
  atributoId: atributo.id, atributoNome: atributo.nome, atributoAbreviacao: atributo.abreviacao, valorBase,
});

const elite = (mudanca: object = {}) => ({
  id: 5, jogoId: 10, nome: 'Elite', descricao: null, foco: 'MAGICO', ordemExibicao: 3,
  valoresAtributo: [valor(FOR, 7)], dataUltimaAtualizacao: '2026-12-01T10:00:00', ...mudanca,
});

async function montar({ itens = [] as unknown[], atributos = [FOR, VIG] as unknown[] } = {}) {
  const api = {
    listAtributos: vi.fn(() => of(atributos)),
    createNpcDificuldade: vi.fn((dto: object, _ctx?: HttpContext): Observable<unknown> => of({ id: 9, ...dto })),
    updateNpcDificuldade: vi.fn((id: number, dto: object, _ctx?: HttpContext): Observable<unknown> => of({ id, ...dto })),
  };
  return { ...(await montarTela(NpcDificuldadesConfigComponent, NpcDificuldadeConfigService, { itens, api })), api };
}

describe('NpcDificuldadesConfigComponent', () => {
  it('cria "Elite" com FOR 5 levando os 2 atributos e o jogo atual', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.form.patchValue({ nome: '  Elite  ', valores: { 1: 5 } });
    principal()!.click();

    expect(t.api.createNpcDificuldade).toHaveBeenCalledExactlyOnceWith({
      jogoId: 10, nome: 'Elite', descricao: '', foco: 'FISICO', ordemExibicao: 1, percentual: 0,
      valoresAtributo: [{ atributoId: 1, valorBase: 5 }, { atributoId: 2, valorBase: 0 }],
    }, expect.any(HttpContext));
  });

  it('na edição, atributo sem valor aparece com 0 e vai no PUT', async () => {
    const t = await montar({ itens: [elite()] });
    await t.abrir(elite());

    expect(document.querySelector<HTMLInputElement>('#valor-2')!.value).toBe('0');
    t.comp.save();
    expect(t.api.updateNpcDificuldade).toHaveBeenCalledExactlyOnceWith(5, {
      nome: 'Elite', descricao: '', foco: 'MAGICO', ordemExibicao: 3, percentual: 0,
      valoresAtributo: [{ atributoId: 1, valorBase: 7 }, { atributoId: 2, valorBase: 0 }],
    }, expect.any(HttpContext));
  });

  it('valor de atributo excluído aparece como "(excluído)" e não vai no PUT', async () => {
    const antigo = { atributoId: 77, atributoNome: 'Sorte', atributoAbreviacao: 'SOR', valorBase: 4 };
    const item = elite({ valoresAtributo: [valor(FOR, 7), antigo] });
    const t = await montar({ itens: [item] });
    await t.abrir(item);

    expect(texto()).toContain('Sorte (excluído)');
    expect(texto()).toContain('será retirado ao salvar');
    t.comp.save();
    expect(t.api.updateNpcDificuldade.mock.calls[0][1]).toMatchObject({
      valoresAtributo: [{ atributoId: 1, valorBase: 7 }, { atributoId: 2, valorBase: 0 }],
    });
  });

  it('digitar e dar Enter sem sair do campo grava o que foi digitado', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.form.patchValue({ nome: 'Chefe' });
    t.comp.aoDigitar(2, 12);
    t.comp.save();

    expect(t.api.createNpcDificuldade.mock.calls[0][0]).toMatchObject({
      valoresAtributo: [{ atributoId: 1, valorBase: 0 }, { atributoId: 2, valorBase: 12 }],
    });
  });

  it('jogo sem atributos avisa com o link e o diálogo não abre', async () => {
    const t = await montar({ atributos: [] });
    await t.abrir();

    expect(texto()).toContain('Os atributos vêm antes');
    expect(document.querySelector('a[href="/mestre/config/atributos"]')).not.toBeNull();
    expect(t.comp.drawerVisible()).toBe(false);
    expect(document.querySelector('.p-dialog')).toBeNull();
  });

  it('nome repetido (409) mostra a mensagem do servidor e mantém o diálogo', async () => {
    const t = await montar();
    t.api.createNpcDificuldade.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { message: 'Já existe uma dificuldade com este nome' },
    })));
    await t.abrir();
    t.comp.form.patchValue({ nome: 'Elite' });
    principal()!.click();
    await t.atualizar();

    expect(texto()).toContain('Já existe uma dificuldade com este nome');
    expect(t.comp.drawerVisible()).toBe(true);
    expect(t.comp.saving()).toBe(false);
  });

  it('resume os atributos na ordem do jogo e traduz o foco', async () => {
    const t = await montar({ itens: [elite({ valoresAtributo: [valor(VIG, 4), valor(FOR, 5)] })] });
    await t.atualizar();

    expect(t.comp.linhas()[0]).toMatchObject({ focoNome: 'Mágico', atributos: 'FOR 5, VIG 4' });
  });

  describe('o que toda tela de cadastro tem', () => {
    it('o "?" do título tem texto próprio', async () => {
      await montar();

      expect(document.querySelector('app-base-config-table')!.getAttribute('ajuda')).toBe('config.npcDificuldade.tela');
    });

    it('a busca acha por nome', async () => {
      const t = await montar({ itens: [elite(), elite({ id: 6, nome: 'Chefe' })] });
      t.comp.searchQuery.set('che');

      expect(t.comp.linhas().map((l: { nome: string }) => l.nome)).toEqual(['Chefe']);
    });
  });

  describe('segue a tabela por nível (FE-179)', () => {
    it('ligado abre com 100% e grava a porcentagem; o apoio dos atributos muda', async () => {
      const t = await montar();
      await t.abrir();
      expect(texto()).toContain('O NPC recebe estes valores em qualquer nível.');
      t.comp.form.patchValue({ nome: 'Chefe', segueTabela: true });
      await t.atualizar();

      expect(texto()).toContain('Os números dizem como os pontos se dividem e são o mínimo do NPC.');
      expect(document.querySelector<HTMLInputElement>('#percentual')!.value).toBe('100%');
      t.comp.save();
      expect(t.api.createNpcDificuldade.mock.calls[0][0]).toMatchObject({ percentual: 100 });
    });

    it('na edição vem ligado com a porcentagem gravada, limitada a 10 e 1000', async () => {
      const t = await montar({ itens: [elite({ percentual: 160 })] });
      await t.abrir(elite({ percentual: 160 }));
      expect(t.comp.form.value).toMatchObject({ segueTabela: true, percentual: 160 });

      t.comp.aoDigitarPercentual(5);
      t.comp.save();

      expect(t.api.updateNpcDificuldade.mock.calls[0][1]).toMatchObject({ percentual: 10 });
    });

    it('a lista diz a porcentagem ou "Valores fixos"', async () => {
      const t = await montar({ itens: [elite({ percentual: 200 }), elite({ id: 6, percentual: 0 })] });
      await t.atualizar();

      expect(t.comp.linhas().map((l: { tabela: string }) => l.tabela)).toEqual(['200% da tabela', 'Valores fixos']);
    });
  });

  describe('regras mudadas em outro lugar', () => {
    const avisar = async (t: Awaited<ReturnType<typeof montar>>) => {
      const tempo = TestBed.inject(TempoRealService) as unknown as { eventos: { next(e: object): void } };
      tempo.eventos.next({ tipo: 'regras', jogoId: 10 });
      await new Promise((pronto) => setTimeout(pronto, 400));
      await t.atualizar();
    };

    it('sem formulário aberto, relê a lista', async () => {
      const t = await montar({ itens: [elite()] });
      await avisar(t);

      expect(t.service.loadItems).toHaveBeenCalledTimes(2);
    });

    it('com o formulário aberto, avisa sem mexer no que foi digitado, e "Atualizar" relê', async () => {
      const t = await montar({ itens: [elite()] });
      await t.abrir(elite());
      t.comp.form.patchValue({ nome: 'Meu texto' });
      t.service.loadItems.mockReturnValue(of([elite({ nome: 'Lenda', dataUltimaAtualizacao: '2026-12-02T10:00:00' })]));
      await avisar(t);

      expect(t.comp.mudouFora()).toBe(true);
      expect(t.comp.form.value.nome).toBe('Meu texto');
      t.comp.atualizarDeFora();
      await t.atualizar();
      expect(t.comp.form.value.nome).toBe('Lenda');
      expect(t.comp.mudouFora()).toBe(false);
    });

    it('o eco da própria gravação não vira aviso', async () => {
      const t = await montar({ itens: [elite()] });
      await t.abrir(elite());
      await avisar(t);

      expect(t.comp.mudouFora()).toBe(false);
    });
  });

  it('o rodapé diz o que cria', async () => {
    const t = await montar();
    await t.abrir();

    expect(botao('Criar dificuldade')).toBeDefined();
  });
});

describe('Fechar a dificuldade de NPC', () => {
  it('editando sem mexer fecha direto; com valor mudado pergunta antes', async () => {
    const t = await montar({ itens: [elite()] });
    const pergunta = vi.spyOn(t.confirmacao, 'confirm');
    await t.abrir(elite());
    t.comp.cancelar();
    expect(pergunta).not.toHaveBeenCalled();

    await t.abrir(elite());
    t.comp.form.patchValue({ valores: { 1: 9 } });
    t.comp.cancelar();
    expect(pergunta).toHaveBeenCalledTimes(1);
    expect(t.comp.drawerVisible()).toBe(true);
  });
});
