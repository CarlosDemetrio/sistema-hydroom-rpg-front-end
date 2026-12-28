import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, of, throwError } from 'rxjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PreviaConflito } from '@core/models/conflito.model';
import { ConflitoApiService } from '@core/services/api/conflito-api.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { conflito, lutador, tela } from './conflito.testing';
import { NovoConflitoComponent } from './novo-conflito.component';

const passar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const npc = (id: number, nome: string, tags: string[] = []) => ({ id, nome, nivel: 3, tags });
const previa = (extra: Partial<PreviaConflito> = {}): PreviaConflito => ({
  nomeA: 'Goblins', nomeB: 'Guardas',
  participantes: [lutador(1, 'Grub', 'A', { magico: true, magias: 3 }), lutador(3, 'Tomas', 'B')],
  deFora: [{ fichaId: 2, nome: 'Zed', lado: 'A', motivo: 'já está caído' }],
  ...extra,
});

describe('NovoConflitoComponent', () => {
  const api = { previa: vi.fn(), lutar: vi.fn(), grupos: vi.fn() };
  const fichas = { listNpcs: vi.fn() };
  const muitos = Array.from({ length: 25 }, (_, i) => 100 + i);

  // jsdom não tem matchMedia, que o select do PrimeNG usa
  beforeAll(() => prepararAjuda());
  beforeEach(() => {
    vi.resetAllMocks();
    fichas.listNpcs.mockReturnValue(of([npc(1, 'Grub'), npc(2, 'Zed'), npc(3, 'Tomas', ['guarda']),
      ...muitos.map((id) => npc(id, `Rato ${id}`))]));
    api.grupos.mockReturnValue(of([
      { id: 10, nome: 'Goblins', cor: '#00aa00', emCena: true, fichaIds: [1, 2, 999] },
      { id: 11, nome: 'Guardas', cor: '#0000aa', emCena: false, fichaIds: [3] },
      { id: 12, nome: 'Ratos', cor: '#aaaaaa', emCena: false, fichaIds: muitos },
    ]));
    api.previa.mockReturnValue(of(previa()));
  });

  async function montar() {
    const eventos = { lutou: vi.fn(), semResposta: vi.fn() };
    const view = await render(NovoConflitoComponent, {
      componentInputs: { jogoId: 7 },
      providers: [
        provideRouter([]),
        { provide: ConflitoApiService, useValue: api },
        { provide: FichasApiService, useValue: fichas },
        { provide: TelaCelular, useValue: tela },
      ],
    });
    view.fixture.componentInstance.lutou.subscribe(eventos.lutou);
    view.fixture.componentInstance.semResposta.subscribe(eventos.semResposta);
    const assentar = async (ms = 0) => {
      await passar(ms);
      view.fixture.detectChanges();
      await view.fixture.whenStable();
      view.fixture.detectChanges();
    };
    await assentar(10);
    const tocar = view.fixture.componentInstance as unknown as {
      escolherGrupo(lado: number, id: number): void; marcar(lado: number, ids: number[]): void;
    };
    const escolher = async (a: number, b: number) => {
      tocar.escolherGrupo(0, a);
      tocar.escolherGrupo(1, b);
      await assentar(330);
    };
    const texto = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
    const lutar = () => screen.getByRole('button', { name: 'Lutar' }) as HTMLButtonElement;
    return { view, assentar, escolher, tocar, texto, lutar, eventos };
  }

  it('o grupo preenche o lado e a prévia vai sozinha, com o nome do grupo', async () => {
    const t = await montar();
    expect(t.lutar().disabled).toBe(true);
    await t.escolher(10, 11);

    expect(api.previa).toHaveBeenCalledExactlyOnceWith(7,
      { ladoA: { nome: 'Goblins', fichaIds: [1, 2] }, ladoB: { nome: 'Guardas', fichaIds: [3] } });
    expect(t.texto()).toContain('1 de pé · Vida 24');
    expect(t.texto()).toContain('Ataque +7 mágico · Defesa +3 · Arma 1D6');
    expect(t.texto()).toContain('Magia de grande porte: até 3');
    expect(t.texto()).toContain('Fica de fora: já está caído');
    expect(t.lutar().disabled).toBe(false);
  });

  it('montar na hora abre a lista de NPCs, com busca por tag', async () => {
    const t = await montar();
    t.tocar.escolherGrupo(0, 0);
    await t.assentar(10);
    fireEvent.input(screen.getByRole('textbox', { name: 'Buscar NPC para o lado A' }), { target: { value: 'guarda' } });
    await t.assentar(10);
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    fireEvent.click(screen.getByRole('checkbox'));
    t.tocar.escolherGrupo(1, 10);
    await t.assentar(330);
    expect(api.previa.mock.calls[0][1].ladoA).toEqual({ nome: 'Lado A', fichaIds: [3] });
  });

  it('passou de 20: avisa quantos tirar e não chama a prévia', async () => {
    const t = await montar();
    await t.escolher(12, 11);
    expect(t.texto()).toContain('Até 20 por lado. Tire 5.');
    expect(api.previa).not.toHaveBeenCalled();
    expect(t.lutar().disabled).toBe(true);
  });

  it('prévia atrasada de outra escolha é ignorada', async () => {
    const velha = new Subject<PreviaConflito>();
    api.previa.mockReturnValueOnce(velha).mockReturnValue(new Subject<PreviaConflito>());
    const t = await montar();
    await t.escolher(10, 11);
    t.tocar.marcar(0, [1]);
    await t.assentar(330);
    velha.next(previa());
    await t.assentar();

    expect(t.texto()).not.toContain('de pé');
    expect(t.lutar().disabled).toBe(true);
  });

  it('dois toques em Lutar mandam um pedido só', async () => {
    const resposta = new Subject<ReturnType<typeof conflito>>();
    api.lutar.mockReturnValue(resposta);
    const t = await montar();
    await t.escolher(10, 11);
    fireEvent.click(t.lutar());
    fireEvent.click(t.lutar());
    await t.assentar();
    expect(api.lutar).toHaveBeenCalledTimes(1);
    resposta.next(conflito({ id: 42 }));
    expect(t.eventos.lutou).toHaveBeenCalledExactlyOnceWith(42);
  });

  it('NPC nos dois lados: a frase do servidor, sem mudar as escolhas', async () => {
    api.previa.mockReturnValue(throwError(() => new HttpErrorResponse(
      { status: 400, error: { message: 'Grub está nos dois lados. Tire de um.' } })));
    const t = await montar();
    await t.escolher(10, 10);
    expect(t.texto()).toContain('Grub está nos dois lados. Tire de um.');
    expect(screen.getAllByRole('button', { name: /Tirar ou acrescentar no lado/ })[0].textContent).toContain('(2)');
    expect(t.lutar().disabled).toBe(true);
  });

  it('regra faltando leva às Regras do jogo', async () => {
    api.previa.mockReturnValue(throwError(() => new HttpErrorResponse(
      { status: 400, error: { message: 'Escolha de novo nas Regras do jogo: Iniciativa.' } })));
    const t = await montar();
    await t.escolher(10, 11);
    expect(screen.getByRole('link', { name: 'Abrir Regras do jogo' }).getAttribute('href')).toBe('/mestre/config/regras');
  });

  it('sem resposta ao lutar: avisa e manda reler a lista', async () => {
    api.lutar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const t = await montar();
    await t.escolher(10, 11);
    fireEvent.click(t.lutar());
    await t.assentar();
    expect(t.texto()).toContain('Sem resposta do servidor. Confira a lista antes de lutar de novo.');
    expect(t.eventos.semResposta).toHaveBeenCalledTimes(1);
    expect(t.eventos.lutou).not.toHaveBeenCalled();
  });

  it('(FE-226) diz o que falta enquanto um lado está vazio', async () => {
    const t = await montar();
    expect(t.texto()).toContain('Escolha ao menos um NPC de cada lado.');
    await t.escolher(10, 11);
    expect(t.texto()).not.toContain('Escolha ao menos um NPC de cada lado.');
  });

  it('(FE-226) NPC em rascunho não pode ser marcado nem entra pelo grupo', async () => {
    fichas.listNpcs.mockReturnValue(of([npc(1, 'Grub'), { ...npc(2, 'Zed'), status: 'RASCUNHO' }, npc(3, 'Tomas')]));
    const t = await montar();
    await t.escolher(10, 11);
    expect(api.previa.mock.calls[0][1].ladoA.fichaIds).toEqual([1]);
    t.tocar.escolherGrupo(0, 0);
    await t.assentar(10);
    expect(t.texto()).toContain('Falta finalizar');
    expect(screen.getAllByRole('checkbox').filter((c) => (c as HTMLInputElement).disabled)).toHaveLength(1);
  });

  it('(FE-226) a recusa do servidor não repete "lado"', async () => {
    api.previa.mockReturnValue(throwError(() => new HttpErrorResponse(
      { status: 400, error: { message: 'O lado Lado A não tem ninguém de pé' } })));
    const t = await montar();
    await t.escolher(10, 11);
    expect(t.texto()).toContain('O Lado A não tem ninguém de pé');
  });
});
