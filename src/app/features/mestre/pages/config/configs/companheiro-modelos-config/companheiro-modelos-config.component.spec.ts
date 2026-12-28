/** Modelos de companheiro (FE-144): o Mestre cadastra "Lobo" uma vez. */
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { EdicaoAtrasada, mudouPorOutro } from '@core/services/business/config/edicao-atrasada';
import { CompanheiroModeloConfigService } from '@core/services/business/config';
import { botao, montarTela, principal, texto } from '@shared/components/config-dialogo/tela.spec-helper';
import { CompanheiroModelosConfigComponent } from './companheiro-modelos-config.component';

const FOR = { id: 1, nome: 'Força', abreviacao: 'FOR', ordemExibicao: 1 };
const VIG = { id: 2, nome: 'Vigor', abreviacao: 'VIG', ordemExibicao: 2 };

const valor = (atributo: typeof FOR, valorBase: number, porNivel: number) => ({
  atributoId: atributo.id, atributoNome: atributo.nome, atributoAbreviacao: atributo.abreviacao, valorBase, porNivel,
});

const lobo = (mudanca: object = {}) => ({
  id: 5, jogoId: 10, nome: 'Lobo', descricao: null, ordemExibicao: 3,
  valoresAtributo: [valor(FOR, 6, 2)], dataUltimaAtualizacao: '2026-12-01T10:00:00', ...mudanca,
});

async function montar({ itens = [] as unknown[], atributos = [FOR, VIG] as unknown[] } = {}) {
  const api = {
    listAtributos: vi.fn(() => of(atributos)),
    createCompanheiroModelo: vi.fn((dto: object, _ctx?: HttpContext): Observable<unknown> => of({ id: 9, ...dto })),
    updateCompanheiroModelo: vi.fn((id: number, dto: object, _ctx?: HttpContext): Observable<unknown> => of({ id, ...dto })),
  };
  const tela = await montarTela(CompanheiroModelosConfigComponent, CompanheiroModeloConfigService, { itens, api });
  // O dublê do serviço confere como o de verdade: compara o aberto, o de agora e o que vai no envio
  const agora = { modelo: null as object | null };
  let aberto: object | null = null;
  Object.assign(tela.service, {
    abrirEdicao: (modelo: object) => (aberto = modelo),
    conferindo: (_id: number, dados: object, gravar: () => Observable<unknown>) =>
      agora.modelo && mudouPorOutro(aberto!, agora.modelo, dados)
        ? throwError(() => new EdicaoAtrasada('mudou'))
        : gravar(),
  });
  return { ...tela, api, agora };
}

describe('CompanheiroModelosConfigComponent', () => {
  it('cria "Lobo" levando cada atributo com o valor e o que cresce por nível', async () => {
    const t = await montar();
    await t.abrir();
    t.comp.form.patchValue({ nome: '  Lobo  ', valores: { 1: { valorBase: 6, porNivel: 2 } } });
    principal()!.click();

    expect(t.api.createCompanheiroModelo).toHaveBeenCalledExactlyOnceWith({
      jogoId: 10, nome: 'Lobo', descricao: '', ordemExibicao: 1,
      valoresAtributo: [{ atributoId: 1, valorBase: 6, porNivel: 2 }, { atributoId: 2, valorBase: 0, porNivel: 0 }],
    }, expect.any(HttpContext));
  });

  it('mostra como fica no nível 5, já enquanto se digita', async () => {
    const t = await montar();
    await t.abrir();
    expect(texto()).not.toContain('No nível 5');

    t.comp.aoDigitar(1, 'valorBase', 6);
    t.comp.aoDigitar(1, 'porNivel', 2);
    t.comp.aoDigitar(2, 'valorBase', 9);
    await t.atualizar();

    expect(texto()).toContain('No nível 5: Força 14, Vigor 9.');
  });

  it('edita: avisa que só muda os próximos e grava o modelo inteiro', async () => {
    const t = await montar({ itens: [lobo()] });
    await t.abrir(lobo());

    expect(texto()).toContain('Muda os próximos. Quem já está em jogo fica como está.');
    t.comp.save();
    expect(t.api.updateCompanheiroModelo).toHaveBeenCalledExactlyOnceWith(5, {
      nome: 'Lobo', descricao: '', ordemExibicao: 3,
      valoresAtributo: [{ atributoId: 1, valorBase: 6, porNivel: 2 }, { atributoId: 2, valorBase: 0, porNivel: 0 }],
    }, expect.any(HttpContext));
  });

  it('na criação não há o aviso de edição', async () => {
    const t = await montar();
    await t.abrir();

    expect(texto()).not.toContain('Muda os próximos');
  });

  it('exclui depois de confirmar, dizendo que quem já existe fica', async () => {
    const t = await montar({ itens: [lobo()] });
    const confirm = vi.spyOn(t.confirmacao, 'confirm');
    t.comp.confirmDelete(5);
    const pergunta = confirm.mock.calls[0][0];
    expect(pergunta.message).toContain('excluir o modelo Lobo? Quem já está em jogo fica como está.');

    pergunta.accept!();
    expect(t.service.deleteItem).toHaveBeenCalledWith(5);
  });

  it('nome repetido: o motivo do servidor aparece no diálogo, que fica aberto', async () => {
    const t = await montar();
    const motivo = "Já existe um modelo de companheiro com o nome 'Lobo' neste jogo";
    t.api.createCompanheiroModelo.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { message: motivo } })));
    await t.abrir();
    t.comp.form.patchValue({ nome: 'Lobo' });
    t.comp.save();
    await t.atualizar();

    expect(texto()).toContain(motivo);
    expect(t.comp.drawerVisible()).toBe(true);
  });

  it('lista os atributos com o crescimento', async () => {
    const t = await montar({ itens: [lobo({ valoresAtributo: [valor(VIG, 5, 0), valor(FOR, 6, 2)] })] });

    expect(t.comp.linhas()[0].atributos).toBe('FOR 6 (+2), VIG 5');
  });

  it('(FE-171) a lista mostra só os diferentes de zero; todos zero, "Sem atributos"', async () => {
    const t = await montar({ itens: [
      lobo({ valoresAtributo: [valor(FOR, 0, 0), valor(VIG, 0, 1)] }),
      lobo({ id: 6, nome: 'Pombo', valoresAtributo: [valor(FOR, 0, 0), valor(VIG, 0, 0)] }),
    ] });

    expect(t.comp.linhas().map((l: { atributos: string }) => l.atributos)).toEqual(['VIG 0 (+1)', 'Sem atributos']);
  });

  it('jogo sem atributos avisa com o link e o diálogo não abre', async () => {
    const t = await montar({ atributos: [] });
    await t.abrir();

    expect(texto()).toContain('Os atributos vêm antes');
    expect(t.comp.drawerVisible()).toBe(false);
    expect(botao('Criar modelo')).toBeUndefined();
  });

  describe('dois Mestres', () => {
    const aberto = lobo({ valoresAtributo: [valor(FOR, 6, 2), valor(VIG, 3, 0)] });

    async function salvando(noServidor: object) {
      const t = await montar({ itens: [aberto] });
      await t.abrir(aberto);
      t.agora.modelo = noServidor;
      t.comp.form.patchValue({ nome: 'Lobo cinzento' });
      principal()!.click();
      await t.atualizar();
      return t;
    }

    it('outro mudou um atributo: não envia e guarda o digitado, sem erro de gravação', async () => {
      const t = await salvando(lobo({ valoresAtributo: [valor(FOR, 9, 2), valor(VIG, 3, 0)] }));

      expect(t.api.updateCompanheiroModelo).not.toHaveBeenCalled();
      expect(t.comp.drawerVisible()).toBe(true);
      expect(t.comp.form.value.nome).toBe('Lobo cinzento');
      expect(texto()).not.toContain('Não foi possível salvar o modelo');
    });

    it('nada mudou: envia uma vez', async () => {
      const t = await salvando(aberto);

      expect(t.api.updateCompanheiroModelo).toHaveBeenCalledTimes(1);
    });

    it('só a ordem dos atributos e um zerado a mais: envia', async () => {
      const AST = { id: 3, nome: 'Astúcia', abreviacao: 'AST', ordemExibicao: 3 };
      const t = await salvando(lobo({ valoresAtributo: [valor(AST, 0, 0), valor(VIG, 3, 0), valor(FOR, 6, 2)] }));

      expect(t.api.updateCompanheiroModelo).toHaveBeenCalledTimes(1);
    });
  });
});

describe('Fechar o modelo de companheiro', () => {
  it('sem mexer fecha direto; com atributo digitado pergunta antes', async () => {
    const t = await montar();
    const pergunta = vi.spyOn(t.confirmacao, 'confirm');
    await t.abrir();
    t.comp.cancelar();
    expect(pergunta).not.toHaveBeenCalled();

    await t.abrir();
    t.comp.aoDigitar(1, 'valorBase', 6);
    t.comp.cancelar();
    expect(pergunta).toHaveBeenCalledTimes(1);
    expect(t.comp.drawerVisible()).toBe(true);
  });
});
