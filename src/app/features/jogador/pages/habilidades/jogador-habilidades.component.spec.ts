/**
 * JogadorHabilidadesComponent: renderiza o template de verdade.
 * O "?" é trocado por um stub porque input() obrigatório não liga em JIT.
 */
import { Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { JogadorHabilidadesComponent } from './jogador-habilidades.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { HabilidadeConfig } from '@core/models/habilidade-config.model';
import { AjudaComponent } from '../../../../shared/ajuda';
import { prepararEstados } from '@shared/components/estados/estados.testing';

prepararEstados();

@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaStub {
  @Input() chave = '';
}

const golpe: HabilidadeConfig = {
  id: 1,
  jogoId: 20,
  nome: 'Golpe Giratório',
  danoEfeito: '2D6 de dano',
  descricao: 'Acerta todos ao redor',
  ordemExibicao: 1,
  dataCriacao: '2026-01-01',
  dataUltimaAtualizacao: '2026-01-01',
};

interface Opcoes {
  habilidades?: HabilidadeConfig[];
  jogo?: number | null;
  falhaInicial?: boolean;
}

async function montar(opcoes: Opcoes = {}) {
  const { habilidades = [golpe], jogo = 20 } = opcoes;
  const api = { listHabilidades: vi.fn((_jogoId: number) => of(habilidades)) };
  if (opcoes.falhaInicial) {
    api.listHabilidades.mockReturnValueOnce(throwError(() => ({ status: 500 })));
  }
  const currentGameId = signal<number | null>(jogo);
  const router = { navigate: vi.fn() };

  const resultado = await render(JogadorHabilidadesComponent, {
    configureTestBed: (tb) => {
      tb.overrideComponent(JogadorHabilidadesComponent, {
        remove: { imports: [AjudaComponent] },
        add: { imports: [AjudaStub] },
      });
    },
    providers: [
      { provide: ConfigApiService, useValue: api },
      { provide: CurrentGameService, useValue: { currentGameId } },
      { provide: Router, useValue: router },
    ],
  });
  const atualizar = () => {
    resultado.fixture.detectChanges();
    TestBed.tick();
    resultado.fixture.detectChanges();
  };
  return { ...resultado, api, currentGameId, router, atualizar };
}

describe('JogadorHabilidadesComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('mostra nome, dano e descrição', async () => {
    const tela = await montar();

    expect(tela.api.listHabilidades).toHaveBeenCalledWith(20);
    expect(screen.getByText('Golpe Giratório')).toBeTruthy();
    expect(screen.getByText('2D6 de dano')).toBeTruthy();
    expect(screen.getByText('Acerta todos ao redor')).toBeTruthy();
  });

  it('o jogador só consulta: não há criar, editar nem excluir', async () => {
    await montar();

    expect(screen.queryByRole('button', { name: /Nova|Criar|Editar|Excluir/ })).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('trocar de jogo troca a lista, sem aceitar a resposta atrasada do anterior', async () => {
    const tela = await montar();
    const antiga = new Subject<HabilidadeConfig[]>();
    tela.api.listHabilidades.mockReturnValueOnce(antiga);
    tela.currentGameId.set(21);
    tela.atualizar();
    tela.api.listHabilidades.mockReturnValueOnce(of([{ ...golpe, id: 9, nome: 'Do jogo novo' }]));
    tela.currentGameId.set(22);
    tela.atualizar();
    antiga.next([{ ...golpe, nome: 'Atrasada' }]);
    tela.atualizar();

    expect(tela.api.listHabilidades).toHaveBeenLastCalledWith(22);
    expect(screen.getByText('Do jogo novo')).toBeTruthy();
    expect(screen.queryByText('Atrasada')).toBeNull();
    expect(screen.queryByText('Golpe Giratório')).toBeNull();
  });

  it('vazio diz que o Mestre ainda não cadastrou', async () => {
    await montar({ habilidades: [] });

    expect(screen.getByText('O Mestre ainda não cadastrou habilidades.')).toBeTruthy();
  });

  it('erro não vira lista vazia e permite tentar de novo', async () => {
    const tela = await montar({ falhaInicial: true });
    expect(screen.queryByText('O Mestre ainda não cadastrou habilidades.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    tela.atualizar();

    expect(screen.getByText('Golpe Giratório')).toBeTruthy();
  });

  it('sem jogo leva à lista de jogos e não chama a API', async () => {
    const tela = await montar({ jogo: null });

    fireEvent.click(screen.getByRole('button', { name: 'Ver jogos' }));

    expect(tela.api.listHabilidades).not.toHaveBeenCalled();
    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/jogos']);
  });
});
