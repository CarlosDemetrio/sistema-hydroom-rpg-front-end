import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, map, of, timer } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CurrentGameService } from '@core/services/current-game.service';
import { type EfeitoParte, PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { FaixasCargaComponent } from './faixas-carga.component';
import { RegrasConfigComponent } from './regras-config.component';

const TUDO = {
  danoMembroAfetaVidaTotal: true,
  partes: { ESSENCIA: true, DANO_MEMBRO: true, AMEACA: true, NOVA_DO_SERVIDOR: true },
};

@Component({ selector: 'app-faixas-carga', standalone: true, template: '<div data-testid="faixas"></div>' })
class FaixasDuble {}

describe('RegrasConfigComponent', () => {
  async function abrir(personagens = 0, salvar = vi.fn((_id: number, m: object) => of({ ...TUDO, ...m })), extras = {}) {
    const partes = {
      ler: vi.fn(() => of({ ...TUDO, partes: { ...TUDO.partes, ...extras } })),
      salvar,
      efeito: vi.fn(() => of({ parte: 'ESSENCIA', personagens, mensagem: `${personagens} personagens usam.` })),
    };
    const toast = { error: vi.fn() };
    const { fixture } = await render(RegrasConfigComponent, {
      providers: [
        { provide: PartesJogoService, useValue: partes },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const chave = (nome: string) => screen.getByRole('switch', { name: new RegExp(`^${nome}`) }) as HTMLInputElement;
    const assentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await assentar();
    const componente = fixture.componentInstance as unknown as Record<'trocar', (item: object, ligar: boolean) => void>;
    return { partes, toast, chave, assentar, componente };
  }

  it('custo das vantagens: escolher grava só o modo, com o exemplo de cada um', async () => {
    prepararAjuda();
    const salvar = vi.fn((_id: number, m: object) => of({ ...TUDO, ...m }));
    const partes = { ler: vi.fn(() => of({ ...TUDO, modoCustoVantagem: 'TOTAL' })), salvar, efeito: vi.fn() };
    const { fixture } = await render(RegrasConfigComponent, {
      providers: [
        { provide: PartesJogoService, useValue: partes },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const total = screen.getByRole('radio', { name: /O número é o custo total/ }) as HTMLInputElement;
    expect(total.checked).toBe(true);
    expect(document.body.textContent).toContain('Fórmula 4, três níveis: 4 pontos.');
    expect(document.body.textContent).toContain('Fórmula 4, três níveis: 12 pontos.');

    fireEvent.click(screen.getByRole('radio', { name: /Cada nível é pago à parte/ }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(salvar).toHaveBeenCalledExactlyOnceWith(7, { modoCustoVantagem: 'POR_NIVEL' });
  });

  it('mostra só o que o servidor devolve e o catálogo conhece', async () => {
    await abrir();
    expect(screen.getAllByRole('switch')).toHaveLength(4); // três partes e a sub-opção
    expect(screen.queryByText('Aptidões')).toBeNull();
  });

  it('desligar parte em uso pergunta, e "Manter ligada" não grava', async () => {
    const { partes, chave, assentar } = await abrir(3);

    fireEvent.click(chave('Essência'));
    await assentar();
    expect(await screen.findByText('Desligar Essência?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Manter ligada' }));
    await assentar();

    expect(partes.salvar).not.toHaveBeenCalled();
    expect(chave('Essência').checked).toBe(true);
  });

  it('confirmando, grava', async () => {
    const { partes, chave, assentar } = await abrir(3);

    fireEvent.click(chave('Essência'));
    await assentar();
    fireEvent.click(await screen.findByRole('button', { name: 'Desligar' }));
    await assentar();

    expect(partes.salvar).toHaveBeenCalledWith(7, { partes: { ESSENCIA: false } });
    expect(chave('Essência').checked).toBe(false);
  });

  it('sem ninguém usando, desliga direto; ligar nunca pergunta', async () => {
    const { partes, chave, assentar } = await abrir(0);

    fireEvent.click(chave('Essência'));
    await assentar();
    expect(partes.salvar).toHaveBeenCalledWith(7, { partes: { ESSENCIA: false } });

    partes.efeito.mockClear();
    fireEvent.click(chave('Essência'));
    await assentar();
    expect(partes.efeito).not.toHaveBeenCalled();
    expect(partes.salvar).toHaveBeenLastCalledWith(7, { partes: { ESSENCIA: true } });
  });

  it('erro ao gravar volta a chave e diz por quê', async () => {
    // Como no HTTP, o erro chega depois de a tela já ter virado a chave
    const falha = vi.fn(() => timer(5).pipe(map(() => {
      throw { error: { message: 'Só o Mestre pode.' } };
    })));
    const { toast, chave, assentar } = await abrir(0, falha as never);

    fireEvent.click(chave('Essência'));
    await assentar();
    await new Promise((r) => setTimeout(r, 20));
    await assentar();

    expect(chave('Essência').checked).toBe(true);
    expect(toast.error).toHaveBeenCalledWith('Só o Mestre pode.');
  });

  it('com um desligar esperando o efeito, não começa outro', async () => {
    const t = await abrir();
    const respostas: Subject<EfeitoParte>[] = [];
    t.partes.efeito.mockImplementation(() => {
      respostas.push(new Subject<EfeitoParte>());
      return respostas.at(-1)!;
    });

    fireEvent.click(t.chave('Essência'));
    await t.assentar();
    expect(t.chave('Ameaça').disabled).toBe(true);
    // O navegador não deixa tocar; o método também recusa
    t.componente['trocar']({ chave: 'AMEACA', nome: 'Ameaça' }, false);
    await t.assentar();
    expect(respostas).toHaveLength(1);
    expect(t.chave('Ameaça').checked).toBe(true);

    respostas[0].next({ parte: 'ESSENCIA', personagens: 0, mensagem: '' });
    await t.assentar();
    expect(t.chave('Ameaça').disabled).toBe(false);
    fireEvent.click(t.chave('Ameaça'));
    await t.assentar();
    expect(respostas).toHaveLength(2);
  });

  it('as faixas de peso ficam sob "Peso e carga" e somem com ela desligada', async () => {
    TestBed.overrideComponent(RegrasConfigComponent, {
      remove: { imports: [FaixasCargaComponent] },
      add: { imports: [FaixasDuble] },
    });
    const { chave, assentar } = await abrir(0, undefined, { PESO_CARGA: true });
    expect(screen.getByTestId('faixas')).toBeTruthy();

    fireEvent.click(chave('Peso e carga'));
    await assentar();

    expect(screen.queryByTestId('faixas')).toBeNull();
  });

  it('a sub-opção some com o dano por membro desligado', async () => {
    const { chave, assentar } = await abrir();

    fireEvent.click(chave('Dano por membro'));
    await assentar();

    expect(screen.queryByRole('switch', { name: /também tira da vida/ })).toBeNull();
  });
});
