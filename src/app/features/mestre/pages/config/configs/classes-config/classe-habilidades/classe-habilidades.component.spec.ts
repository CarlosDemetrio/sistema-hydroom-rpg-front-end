import { render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Confirmation, ConfirmationService } from 'primeng/api';

import { ClasseHabilidadesComponent } from './classe-habilidades.component';
import { HabilidadesConfigComponent } from '../../habilidades-config/habilidades-config.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { ToastService } from '@services/toast.service';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { registrarInputs, registrarOutputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

registrarInputs(HabilidadesConfigComponent, ['novaNaClasse']);
registrarOutputs(HabilidadesConfigComponent, ['concluiu']);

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

async function montar(habilidades = base, classeId: number | null = 1) {
  const api = {
    listHabilidades: vi.fn().mockReturnValue(of(habilidades)),
    updateHabilidade: vi.fn().mockReturnValue(of({})),
    deleteHabilidade: vi.fn().mockReturnValue(of(void 0)),
  };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
  const confirmacao = { confirm: vi.fn() };
  const result = await render(ClasseHabilidadesComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(ClasseHabilidadesComponent, {
        remove: { imports: [HabilidadesConfigComponent] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      });
    },
    providers: [
      { provide: ConfigApiService, useValue: api },
      { provide: ToastService, useValue: toast },
      { provide: ConfirmationService, useValue: confirmacao },
    ],
    detectChangesOnRender: false,
  });
  const comp = result.fixture.componentInstance;
  setInput(comp, 'classeId', classeId);
  setInput(comp, 'jogoId', 10);
  setInput(comp, 'classes', classes);
  const atualizar = async () => {
    result.fixture.detectChanges();
    await result.fixture.whenStable();
    result.fixture.detectChanges();
  };
  await atualizar();
  const c = comp as any;
  const pergunta = () => confirmacao.confirm.mock.lastCall![0] as Confirmation;
  const texto = () => (result.container.textContent ?? '').replace(/\s+/g, ' ');
  return { ...result, c, api, toast, confirmacao, pergunta, texto, atualizar };
}

const tirar = (nome: string) => (screen.getByRole('button', { name: `Tirar ${nome}` }) as HTMLElement).click();
const de = (lista: HabilidadeConfig[], nome: string) => lista.find((x) => x.nome === nome)!;

describe('habilidades na edição da classe', () => {
  it('lista por nível as da classe e conta as de qualquer classe', async () => {
    const t = await montar();

    expect(t.texto()).toContain('Nível 3');
    expect(t.texto()).toContain('Dividida');
    expect(t.texto()).not.toContain('Alheia');
    expect(t.texto()).toContain('1 habilidade vale para qualquer classe.');
    expect(t.texto()).toContain('Quem já tem continua com ela');
  });

  it('classe ainda não salva pede para salvar e não busca nada', async () => {
    const t = await montar(base, null);

    expect(t.texto()).toContain('Salve a classe primeiro');
    expect(t.api.listHabilidades).not.toHaveBeenCalled();
  });

  it('falhou a leitura: diz e deixa tentar de novo', async () => {
    const t = await montar();
    t.api.listHabilidades.mockReturnValue(throwError(() => new Error('x')));
    t.c.carregar();
    await t.atualizar();

    expect(screen.getByRole('button', { name: /Tentar novamente/ })).toBeTruthy();
  });

  it('a única classe: tirar pergunta se apaga, usa o DELETE e nunca manda PUT', async () => {
    const t = await montar();
    tirar('Firme');

    expect(t.pergunta().message).toContain('Só esta classe usa. Apagar a habilidade do jogo?');
    expect(t.pergunta().message).toContain('Quebra evolui desta');
    expect(t.api.deleteHabilidade).not.toHaveBeenCalled();
    t.pergunta().accept!();
    expect(t.api.deleteHabilidade).toHaveBeenCalledWith(10, 1);
    expect(t.api.updateHabilidade).not.toHaveBeenCalled();
  });

  it('usada por outras: tirar só desliga desta classe, mantendo o resto', async () => {
    const t = await montar();
    tirar('Dividida');
    t.pergunta().accept!();

    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 3, expect.objectContaining({
      classeIds: [2, 3], nivelMinimo: 5, custoEssencia: null,
    }));
    expect(t.api.deleteHabilidade).not.toHaveBeenCalled();
  });

  it('mudar o nível de uma dividida avisa as outras classes antes de gravar', async () => {
    const t = await montar();
    t.c.rascunhar(de(base, 'Dividida'), 6);
    t.c.mudarNivel(de(base, 'Dividida'));

    expect(t.pergunta().message).toContain('Muda também para Tyler e Lignus.');
    expect(t.api.updateHabilidade).not.toHaveBeenCalled();
    t.pergunta().accept!();
    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 3, expect.objectContaining({
      nivelMinimo: 6, classeIds: [1, 2, 3],
    }));
  });

  it('mudar o nível de quem tem evolução avisa qual', async () => {
    const t = await montar();
    t.c.rascunhar(de(base, 'Firme'), 4);
    t.c.mudarNivel(de(base, 'Firme'));

    expect(t.pergunta().message).toContain('Quebra evolui desta');
    t.pergunta().accept!();
    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 1, expect.objectContaining({
      nivelMinimo: 4, custoEssencia: 2,
    }));
  });

  it('a evolução não fica abaixo da anterior: recusa sem gravar', async () => {
    const t = await montar();
    t.c.rascunhar(de(base, 'Quebra'), 2);
    t.c.mudarNivel(de(base, 'Quebra'));
    await t.atualizar();

    expect(t.texto()).toContain('evolui de Firme');
    expect(t.api.updateHabilidade).not.toHaveBeenCalled();
    expect(t.confirmacao.confirm).not.toHaveBeenCalled();
  });

  it('sem ninguém junto, muda o nível direto e relê a lista', async () => {
    const t = await montar([h(9, 'Só', { nivelMinimo: 1, custoEssencia: 4 })]);
    t.c.rascunhar(t.c.todas()[0], 2);
    t.c.mudarNivel(t.c.todas()[0]);

    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 9, expect.objectContaining({ nivelMinimo: 2, custoEssencia: 4 }));
    expect(t.api.listHabilidades).toHaveBeenCalledTimes(2);
  });

  it('só oferece para adicionar as que a classe não tem, sem as de qualquer classe', async () => {
    const t = await montar();

    expect(t.c.paraAdicionar().map((x: HabilidadeConfig) => x.nome)).toEqual(['Alheia']);
  });

  it('adicionar junta a classe e leva o nível escolhido, avisando quem mais muda', async () => {
    const t = await montar();
    t.c.escolher(4);
    expect(t.c.nivelNovo()).toBe(2);
    t.c.nivelNovo.set(3);
    expect(t.c.temPendencia()).toBe(true);
    t.c.adicionar();

    expect(t.pergunta().message).toContain('Muda também para Tyler.');
    t.pergunta().accept!();
    expect(t.api.updateHabilidade).toHaveBeenCalledWith(10, 4, expect.objectContaining({ classeIds: [2, 1], nivelMinimo: 3 }));
    expect(t.c.temPendencia()).toBe(false);
  });

  it('"Criar nova" abre o formulário com a classe e o nível', async () => {
    const t = await montar();
    t.c.nivelNovo.set(7);
    t.c.criarNova();

    expect(t.c.criando()).toEqual({ classeId: 1, nivel: 7 });
    t.c.criou();
    expect(t.c.criando()).toBeNull();
    expect(t.api.listHabilidades).toHaveBeenCalledTimes(2);
  });
});
