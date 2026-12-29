import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';

import { MembroEstado, PosicaoNoCorpo } from '@core/models/ficha.model';
import { CorpoComponent } from './corpo.component';

const parte = (id: number, nome: string, posicao: PosicaoNoCorpo, vida = 10, dano = 0): MembroEstado =>
  ({ membroCorpoConfigId: id, nome, posicao, vida, danoRecebido: dano, vidaRestante: Math.max(0, vida - dano) });

const MEMBROS = [
  parte(1, 'Cabeça', 'CABECA', 75),
  parte(2, 'Tronco', 'TRONCO', 35, 13),
  parte(3, 'Braço direito', 'BRACO_DIREITO', 10, 100),
  parte(4, 'Perna direita', 'PERNA_DIREITA', 10, 6),
  parte(5, 'Asa', 'FORA', 8),
  parte(6, 'Segunda cabeça', 'CABECA', 20),
];

async function montar(entradas: Partial<CorpoComponent> = {}) {
  const escolher = vi.fn();
  const tela = await render(CorpoComponent, {
    componentInputs: { membros: MEMBROS, ...entradas }, on: { escolher },
  });
  const desenhadas = () => Array.from(tela.container.querySelectorAll('g.parte'));
  const lista = () => tela.container.querySelector('[role=radiogroup]')!.textContent!.replace(/\s+/g, ' ');
  const radio = (nome: RegExp) => screen.getByRole('radio', { name: nome }) as HTMLInputElement;
  return { tela, escolher, desenhadas, lista, radio };
}

describe('CorpoComponent', () => {
  it('cada gravidade vai com a palavra na lista, e o dano antigo não passa de zero', async () => {
    const { lista, desenhadas } = await montar();
    expect(lista()).toContain('75 de 75');
    expect(lista()).not.toContain('75 de 75 ·');
    expect(lista()).toContain('22 de 35 · Ferido');
    expect(lista()).toContain('0 de 10 · Perdido');
    expect(lista()).toContain('4 de 10 · Grave');
    expect(desenhadas().map((g) => g.getAttribute('class'))).toEqual(
      ['parte inteira', 'parte ferida', 'parte perdida', 'parte grave']);
  });

  it('FORA e posição repetida ficam só na lista, na ordem do jogo', async () => {
    const { lista, desenhadas, radio } = await montar();
    expect(desenhadas()).toHaveLength(4);
    expect(radio(/Segunda cabeça/)).toBeTruthy();
    expect(radio(/Asa/)).toBeTruthy();
    expect(lista().indexOf('Corpo todo')).toBeLessThan(lista().indexOf('Cabeça'));
  });

  it('toque no desenho e escolha na lista emitem o mesmo', async () => {
    const { escolher, desenhadas, radio } = await montar();
    fireEvent.click(desenhadas()[1]);
    fireEvent.click(radio(/^Tronco/));
    expect(escolher.mock.calls).toEqual([[2], [2]]);
  });

  it('"Corpo todo" emite nulo e some sem comCorpoTodo', async () => {
    const t = await montar({ escolhido: 2 });
    fireEvent.click(t.radio(/Corpo todo/));
    expect(t.escolher).toHaveBeenCalledWith(null);
    t.tela.fixture.componentRef.setInput('comCorpoTodo', false);
    t.tela.fixture.detectChanges();
    expect(screen.queryByRole('radio', { name: /Corpo todo/ })).toBeNull();
  });

  it('braço sem mão vai até o fim; com mão, não', async () => {
    const braco = parte(3, 'Braço direito', 'BRACO_DIREITO');
    const t = await montar({ membros: [braco] });
    const inteiro = t.desenhadas()[0].querySelector('.forma')!.getAttribute('d');
    t.tela.fixture.componentRef.setInput('membros', [braco, parte(7, 'Mão direita', 'MAO_DIREITA')]);
    t.tela.fixture.detectChanges();
    expect(t.desenhadas()[0].querySelector('.forma')!.getAttribute('d')).not.toBe(inteiro);
    expect(t.desenhadas()).toHaveLength(2);
  });

  it('sem parte desenhável não há desenho', async () => {
    const t = await montar({ membros: [parte(5, 'Asa', 'FORA')] });
    expect(t.tela.container.querySelector('svg')).toBeNull();
  });

  it('duas instâncias não dividem o pattern', async () => {
    const t = await montar();
    const primeira = Array.from(t.tela.container.querySelectorAll('pattern')).map((p) => p.id);
    const segunda = TestBed.createComponent(CorpoComponent);
    segunda.componentRef.setInput('membros', MEMBROS);
    segunda.detectChanges();
    const outra = Array.from((segunda.nativeElement as Element).querySelectorAll('pattern')).map((p) => p.id);
    const ids = [...primeira, ...outra];
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(ids.length);
  });

  const COM_SEM_VIDA = [
    parte(1, 'Cabeça', 'CABECA', 0),
    parte(2, 'Tronco', 'TRONCO', 3),
    parte(3, 'Braço direito', 'BRACO_DIREITO', 0),
  ];

  it('(FE-239) parte sem vida própria sai das opções e vira uma linha; tocar no desenho não escolhe', async () => {
    const { tela, lista, desenhadas, escolher } = await montar({ membros: COM_SEM_VIDA });
    expect(lista()).not.toContain('0 de 0');
    expect(screen.queryByRole('radio', { name: /Cabeça/ })).toBeNull();
    expect(tela.container.textContent).toContain('Sem vida própria neste nível: Cabeça, Braço direito');
    fireEvent.click(desenhadas()[0]);
    expect(escolher).not.toHaveBeenCalled();
    fireEvent.click(desenhadas()[1]);
    expect(escolher).toHaveBeenCalledWith(2);
  });

  it('(FE-239) a escolhida continua na lista mesmo sem vida', async () => {
    const { tela, radio } = await montar({ membros: COM_SEM_VIDA, escolhido: 1 });
    expect(radio(/Cabeça/)).toBeTruthy();
    expect(tela.container.textContent).toContain('Sem vida própria neste nível: Braço direito');
  });

  it('(FE-239) todas sem vida: só a linha e "Corpo todo"', async () => {
    const { tela } = await montar({ membros: [COM_SEM_VIDA[0], COM_SEM_VIDA[2]] });
    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(tela.container.textContent).toContain('Sem vida própria neste nível: Cabeça, Braço direito');
  });

  it('travado: nada responde e os botões ficam desabilitados', async () => {
    const t = await montar({ travado: true });
    fireEvent.click(t.desenhadas()[0]);
    expect(t.radio(/^Tronco/).disabled).toBe(true);
    fireEvent.click(t.radio(/^Tronco/));
    expect(t.escolher).not.toHaveBeenCalled();
  });
});
