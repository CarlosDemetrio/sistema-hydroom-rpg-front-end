import { TestBed } from '@angular/core/testing';
import { render, screen, fireEvent } from '@testing-library/angular';
import { Component, Input, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { JogosListComponent } from './jogos-list.component';
import { JogoManagementFacadeService } from '@features/mestre/services/jogo-management-facade.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { ToastService } from '@services/toast.service';
import { JogoResumo } from '@core/models/jogo.model';

@Component({ selector: 'app-barra-acoes', standalone: true, template: '{{ principal.rotulo }}' })
class BarraStub {
  @Input() principal!: AcaoBarra;
}

const jogo: JogoResumo = {
  id: 1,
  nome: 'Klayrah',
  descricao: 'Campanha principal',
  totalParticipantes: 1,
  ativo: true,
  meuRole: 'MESTRE',
};

interface Cenario {
  atual?: number | null;
  celular?: boolean;
}

const varios = (total: number): JogoResumo[] =>
  Array.from({ length: total }, (_, i) => ({ ...jogo, id: i + 1, nome: `Jogo ${i + 1}` }));

async function renderizar(
  jogos: JogoResumo[] = [jogo],
  carga = of(jogos),
  { atual = null, celular = false }: Cenario = {},
) {
  const facade = {
    jogos: signal(jogos).asReadonly(),
    loading: signal(false).asReadonly(),
    loadJogos: vi.fn().mockReturnValue(carga),
    deleteJogo: vi.fn().mockReturnValue(of(undefined)),
  };
  const toast = { success: vi.fn(), error: vi.fn() };
  const result = await render(JogosListComponent, {
    // O JIT não liga input() do filho: a barra vira um dublê
    configureTestBed: (tb) =>
      tb.overrideComponent(JogosListComponent, {
        remove: { imports: [BarraAcoesComponent] },
        add: { imports: [BarraStub] },
      }),
    providers: [
      provideRouter([]),
      { provide: JogoManagementFacadeService, useValue: facade },
      { provide: ToastService, useValue: toast },
      { provide: CurrentGameService, useValue: { currentGameId: signal(atual) } },
      { provide: TelaCelular, useValue: { celular: signal(celular), deitado: signal(false) } },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { ...result, facade, toast, navigate };
}

describe('JogosListComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('conta os jogadores, com singular e sem zero', async () => {
    const { fixture } = await renderizar([
      jogo,
      { ...jogo, id: 2, nome: 'Vigia', totalParticipantes: 2 },
      { ...jogo, id: 3, nome: 'Mesa nova', totalParticipantes: 0 },
    ]);
    const textos = [...fixture.nativeElement.querySelectorAll('.gente')].map((p: Element) =>
      p.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(textos).toEqual(['1 jogador', '2 jogadores', 'Nenhum jogador ainda']);
  });

  it('abre o jogo pelo link do nome', async () => {
    await renderizar();
    expect(screen.getByRole('link', { name: 'Klayrah' }).getAttribute('href')).toBe('/mestre/jogos/1');
  });

  it('põe o jogo atual primeiro e os demais em "Outros jogos"', async () => {
    const { fixture } = await renderizar(varios(3), undefined, { atual: 2 });
    expect(screen.getAllByText('Jogo atual')).toHaveLength(1);
    expect(screen.getByText('Outros jogos')).toBeTruthy();
    const nomes = [...fixture.nativeElement.querySelectorAll('h3 a')].map((a: Element) => a.textContent);
    expect(nomes).toEqual(['Jogo 2', 'Jogo 1', 'Jogo 3']);
  });

  it('sem jogo atual, lista todos sem destaque', async () => {
    await renderizar(varios(3));
    expect(screen.queryByText('Jogo atual')).toBeNull();
    expect(screen.queryByText('Outros jogos')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('guarda Excluir em "Ações" e só exclui depois de confirmar', async () => {
    const { facade } = await renderizar();
    expect(screen.queryByText('Excluir')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ações de Klayrah' }));
    expect(await screen.findByText('Editar')).toBeTruthy();
    fireEvent.click(await screen.findByText('Excluir'));

    expect(await screen.findByText('Excluir jogo')).toBeTruthy();
    expect(facade.deleteJogo).not.toHaveBeenCalled();
  });

  it('só mostra a busca com mais de 8 jogos', async () => {
    const poucos = await renderizar(varios(8));
    expect(poucos.fixture.nativeElement.querySelector('input[type="search"]')).toBeNull();
    TestBed.resetTestingModule();
    const muitos = await renderizar(varios(9));
    expect(muitos.fixture.nativeElement.querySelector('input[type="search"]')).not.toBeNull();
  });

  it('no celular, a ação principal fica só na barra', async () => {
    await renderizar([jogo], undefined, { celular: true });
    expect(screen.getAllByText('Novo jogo')).toHaveLength(1);
    TestBed.resetTestingModule();
    const vazia = await renderizar([], undefined, { celular: true });
    expect(screen.getAllByText('Criar jogo')).toHaveLength(1);
    expect(vazia.fixture.nativeElement.querySelector('app-empty-state button')).toBeNull();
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
    expect(fixture.nativeElement.querySelector('[role="alert"] app-empty-state')).not.toBeNull();

    facade.loadJogos.mockReturnValue(of([]));
    fixture.debugElement.query(By.css('[role="alert"] app-empty-state')).triggerEventHandler('action');

    expect(facade.loadJogos).toHaveBeenCalledTimes(2);
  });

  it('mostra carregando, e não lista vazia, enquanto a resposta não chega', async () => {
    const { fixture } = await renderizar([], new Subject<JogoResumo[]>());
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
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
