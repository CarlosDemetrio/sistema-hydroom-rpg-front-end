import { TestBed } from '@angular/core/testing';
import { render, screen, fireEvent } from '@testing-library/angular';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { JogosListComponent } from './jogos-list.component';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { ToastService } from '@services/toast.service';
import { JogoResumo } from '@core/models/jogo.model';

const jogo: JogoResumo = {
  id: 1,
  nome: 'Klayrah',
  descricao: 'Campanha principal',
  totalParticipantes: 1,
  ativo: true,
  meuRole: 'MESTRE',
};

async function renderizar(jogos: JogoResumo[] = [jogo], carga = of(jogos)) {
  const facade = {
    jogos: signal(jogos).asReadonly(),
    loading: signal(false).asReadonly(),
    loadJogos: vi.fn().mockReturnValue(carga),
    deleteJogo: vi.fn().mockReturnValue(of(undefined)),
  };
  const toast = { success: vi.fn(), error: vi.fn() };
  const result = await render(JogosListComponent, {
    providers: [
      provideRouter([]),
      { provide: JogoManagementFacadeService, useValue: facade },
      { provide: ToastService, useValue: toast },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { ...result, facade, toast, navigate };
}

describe('JogosListComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('usa o singular para um jogador', async () => {
    await renderizar();
    expect(screen.getByText('1 jogador')).toBeTruthy();
  });

  it('abre o jogo pela linha', async () => {
    const { navigate } = await renderizar();
    fireEvent.click(screen.getByRole('button', { name: /^Klayrah/ }));
    expect(navigate).toHaveBeenCalledWith(['/mestre/jogos', 1]);
  });

  it('busca por nome e diz quando nada é encontrado', async () => {
    const { fixture } = await renderizar();
    fixture.componentInstance.searchTerm.set('zzz');
    fixture.detectChanges();
    expect(screen.queryByText('Klayrah')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull();
  });

  it('erro de carga não parece lista vazia e permite tentar de novo', async () => {
    const { fixture, facade } = await renderizar([], throwError(() => new Error('500')));
    expect(fixture.nativeElement.querySelector('app-empty-state')).toBeNull();

    facade.loadJogos.mockReturnValue(of([]));
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));

    expect(facade.loadJogos).toHaveBeenCalledTimes(2);
  });

  it('mostra carregando, e não lista vazia, enquanto a resposta não chega', async () => {
    const { fixture } = await renderizar([], new Subject<JogoResumo[]>());
    expect(fixture.nativeElement.querySelector('app-loading-spinner')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-empty-state')).toBeNull();
  });

  it('não lista o jogo em que o Mestre é só jogador', async () => {
    await renderizar([jogo, { ...jogo, id: 2, nome: 'Mesa do amigo', meuRole: 'JOGADOR' }]);
    expect(screen.getByText('Klayrah')).toBeTruthy();
    expect(screen.queryByText('Mesa do amigo')).toBeNull();
  });

  it('quem só joga vê a lista vazia do Mestre, sem busca', async () => {
    const { fixture } = await renderizar([{ ...jogo, meuRole: 'JOGADOR' }]);
    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[type="search"]')).toBeNull();
  });

  it('não repete em toast o erro de excluir', async () => {
    const { fixture, facade, toast } = await renderizar();
    facade.deleteJogo.mockReturnValue(throwError(() => new Error('409')));
    fixture.componentInstance.excluirJogo(1);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
