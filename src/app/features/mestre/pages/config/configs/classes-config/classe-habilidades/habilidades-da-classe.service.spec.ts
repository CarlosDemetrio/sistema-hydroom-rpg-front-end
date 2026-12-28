/**
 * As regras das habilidades dentro da classe (portadas do componente que as desenhava).
 * O que é tela (lista, formulário) está em classes-config.tela.spec.ts.
 */
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Confirmation, ConfirmationService } from 'primeng/api';

import { HabilidadesDaClasse } from './habilidades-da-classe.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';

const h = (id: number, nome: string, extra: Partial<HabilidadeConfig> = {}) =>
  ({
    id, jogoId: 10, nome, descricao: null, danoEfeito: null, ordemExibicao: id, classeIds: [1],
    nivelMinimo: null, custoEssencia: null, ...extra,
  }) as HabilidadeConfig;

const classes = [{ id: 1, nome: 'Guerreiro' }, { id: 2, nome: 'Tyler' }, { id: 3, nome: 'Lignus' }];

const base = [
  h(1, 'Firme', { nivelMinimo: 3, custoEssencia: 2 }),
  h(2, 'Quebra', { nivelMinimo: 8, evoluiDeId: 1 }),
  h(3, 'Dividida', { nivelMinimo: 5, classeIds: [1, 2, 3] }),
  h(4, 'Alheia', { nivelMinimo: 2, classeIds: [2] }),
  h(5, 'Livre', { classeIds: [] }),
];

function montar(habilidades = base, classeId: number | null = 1) {
  const api = {
    listHabilidades: vi.fn().mockReturnValue(of(habilidades)),
    updateHabilidade: vi.fn().mockReturnValue(of({})),
    deleteHabilidade: vi.fn().mockReturnValue(of(void 0)),
  };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
  const confirmacao = { confirm: vi.fn() };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      HabilidadesDaClasse,
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: toast },
      { provide: ConfirmationService, useValue: confirmacao },
    ],
  });
  const c = TestBed.inject(HabilidadesDaClasse);
  c.definirClasses(classes);
  c.abrir(classeId, 10);
  const pergunta = () => confirmacao.confirm.mock.lastCall![0] as Confirmation;
  return { c, api, toast, confirmacao, pergunta };
}

const de = (lista: HabilidadeConfig[], nome: string) => lista.find((x) => x.nome === nome)!;

describe('habilidades na edição da classe', () => {
  it('lista por nível as da classe e conta as de qualquer classe', () => {
    const t = montar();

    expect(t.c.ganhos().map((g) => [g.nivel, g.nome])).toEqual([[3, 'Firme'], [5, 'Dividida'], [8, 'Quebra']]);
    expect(t.c.ganhos()[0].apoio).toBe('Habilidade · 2 de essência');
    expect(t.c.deTodas()).toBe('1 habilidade vale para qualquer classe.');
  });

  it('classe ainda não salva não busca nada', () => {
    const t = montar(base, null);

    expect(t.api.listHabilidades).not.toHaveBeenCalled();
  });

  it('falhou a leitura: diz e deixa tentar de novo', () => {
    const t = montar();
    t.api.listHabilidades.mockReturnValueOnce(throwError(() => new Error('x')));
    t.c.carregar();
    expect(t.c.erro()).toBe(true);

    t.c.carregar();
    expect(t.c.erro()).toBe(false);
  });

  it('a única classe: tirar pergunta se apaga, usa o DELETE e nunca manda PUT', () => {
    const t = montar();
    t.c.tirar(1);

    expect(t.pergunta().message).toContain('Só esta classe usa. Apagar a habilidade do jogo?');
    expect(t.pergunta().message).toContain('Quebra evolui desta');
    expect(t.api.deleteHabilidade).not.toHaveBeenCalled();
    t.pergunta().accept!();
    expect(t.api.deleteHabilidade).toHaveBeenCalledWith(10, 1);
    expect(t.api.updateHabilidade).not.toHaveBeenCalled();
  });

  it('usada por outras: tirar só desliga desta classe, mantendo o resto', () => {
    const t = montar();
    t.c.tirar(3);
    t.pergunta().accept!();

    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 3, expect.objectContaining({
      classeIds: [2, 3], nivelMinimo: 5, custoEssencia: null,
    }));
    expect(t.api.deleteHabilidade).not.toHaveBeenCalled();
  });

  it('mudar o nível de uma dividida avisa as outras classes antes de gravar', () => {
    const t = montar();
    t.c.mudarNivel(de(base, 'Dividida').id, 6);

    expect(t.pergunta().message).toContain('Muda também para Tyler e Lignus.');
    expect(t.api.updateHabilidade).not.toHaveBeenCalled();
    t.pergunta().accept!();
    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 3, expect.objectContaining({
      nivelMinimo: 6, classeIds: [1, 2, 3],
    }));
  });

  it('mudar o nível de quem tem evolução avisa qual', () => {
    const t = montar();
    t.c.mudarNivel(1, 4);

    expect(t.pergunta().message).toContain('Quebra evolui desta');
    t.pergunta().accept!();
    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 1, expect.objectContaining({
      nivelMinimo: 4, custoEssencia: 2,
    }));
  });

  it('a evolução não fica abaixo da anterior: recusa sem gravar', () => {
    const t = montar();
    t.c.mudarNivel(2, 2);

    expect(t.c.recusa()).toContain('evolui de Firme');
    expect(t.api.updateHabilidade).not.toHaveBeenCalled();
    expect(t.confirmacao.confirm).not.toHaveBeenCalled();
  });

  it('sem ninguém junto, muda o nível direto e relê a lista', () => {
    const t = montar([h(9, 'Só', { nivelMinimo: 1, custoEssencia: 4 })]);
    const depois = vi.fn();
    t.c.mudarNivel(9, 2, depois);

    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 9, expect.objectContaining({ nivelMinimo: 2, custoEssencia: 4 }));
    expect(t.api.listHabilidades).toHaveBeenCalledTimes(2);
    expect(depois).toHaveBeenCalled();
  });

  it('só oferece para adicionar as que a classe não tem, sem as de qualquer classe', () => {
    const t = montar();

    expect(t.c.paraAdicionar().map((x: HabilidadeConfig) => x.nome)).toEqual(['Alheia']);
  });

  it('adicionar junta a classe e leva o nível escolhido, avisando quem mais muda', () => {
    const t = montar();
    const depois = vi.fn();
    t.c.adicionar(4, 3, depois);

    expect(t.pergunta().message).toContain('Muda também para Tyler.');
    expect(depois).not.toHaveBeenCalled();
    t.pergunta().accept!();
    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 4, expect.objectContaining({ classeIds: [2, 1], nivelMinimo: 3 }));
    expect(depois).toHaveBeenCalled();
  });

  it('"Criar nova" abre o formulário com a classe e o nível', () => {
    const t = montar();
    t.c.criarNova(7);

    expect(t.c.criando()).toEqual({ classeId: 1, nivel: 7 });
    t.c.criou();
    expect(t.c.criando()).toBeNull();
    expect(t.api.listHabilidades).toHaveBeenCalledTimes(2);
  });
});
