import { signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, map, of, timer } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CurrentGameService } from '@core/services/current-game.service';
import { type EfeitoParte, PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { RegrasConfigComponent } from './regras-config.component';

const TUDO = {
  danoMembroAfetaVidaTotal: true,
  partes: { ESSENCIA: true, DANO_MEMBRO: true, AMEACA: true, NOVA_DO_SERVIDOR: true },
};

describe('RegrasConfigComponent', () => {
  async function abrir(personagens = 0, salvar = vi.fn((_id: number, m: object) => of({ ...TUDO, ...m }))) {
    const partes = {
      ler: vi.fn(() => of(TUDO)),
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

  it('a sub-opção some com o dano por membro desligado', async () => {
    const { chave, assentar } = await abrir();

    fireEvent.click(chave('Dano por membro'));
    await assentar();

    expect(screen.queryByRole('switch', { name: /também tira da vida/ })).toBeNull();
  });
});
