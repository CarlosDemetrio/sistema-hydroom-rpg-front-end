import { TestBed } from '@angular/core/testing';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { vi, describe, it, expect } from 'vitest';
import { AnotacaoCardComponent } from './anotacao-card.component';
import { Anotacao } from '@models/anotacao.model';

function setSignalInput<T>(component: unknown, nome: string, valor: T): void {
  const fn = (component as Record<string, unknown>)[nome] as Record<symbol, unknown>;
  const node = fn[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: T) => void };
  node.applyValueToInputSignal(node, valor);
}

const nota: Anotacao = {
  id: 7,
  fichaId: 10,
  autorId: 42,
  autorNome: 'Bruno',
  titulo: 'Dívida com o ferreiro',
  conteudo: '<p>Devo 30 moedas</p>',
  tipoAnotacao: 'JOGADOR',
  visivelParaJogador: false,
  visivelParaTodos: true,
  pastaPaiId: null,
  dataCriacao: '2026-12-12T10:00:00',
  dataUltimaAtualizacao: '2026-12-12T10:00:00',
};

function montar(opcoes: { anotacao?: Partial<Anotacao>; userRole?: 'MESTRE' | 'JOGADOR'; userId?: number; podeDeletar?: boolean } = {}) {
  const fixture = TestBed.createComponent(AnotacaoCardComponent);
  const c = fixture.componentInstance;
  setSignalInput(c, 'anotacao', { ...nota, ...opcoes.anotacao });
  setSignalInput(c, 'userRole', opcoes.userRole ?? 'JOGADOR');
  setSignalInput(c, 'userId', opcoes.userId ?? 42);
  setSignalInput(c, 'podeDeletar', opcoes.podeDeletar ?? true);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, c, el };
}

describe('AnotacaoCardComponent', () => {
  it('mostra titulo, texto, autor e data', () => {
    const { el } = montar();

    expect(el.querySelector('h3')!.textContent).toContain('Dívida com o ferreiro');
    expect(el.textContent).toContain('Devo 30 moedas');
    expect(el.textContent).toContain('Bruno');
    expect(el.textContent).toContain('12/12');
  });

  it('tocar na anotacao pede a leitura', () => {
    const { c, el } = montar();
    const abrir = vi.fn();
    c.abrir.subscribe(abrir);

    el.querySelector<HTMLButtonElement>('button.anotacao-abrir')!.click();

    expect(abrir).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }));
  });

  it('o menu "Acoes" tem Editar e, por ultimo, Excluir', () => {
    const { c } = montar();
    const editar = vi.fn();
    const excluir = vi.fn();
    c.abrirEdicao.subscribe(editar);
    c.deletar.subscribe(excluir);

    const itens = c['acoes']();
    expect(itens.map((i) => (i.separator ? '-' : i.label))).toEqual(['Editar', '-', 'Excluir']);
    itens[0].command!({} as never);
    itens[2].command!({} as never);

    expect(editar).toHaveBeenCalled();
    expect(excluir).toHaveBeenCalledWith(7);
  });

  it('sem permissao nao ha botao de acoes', () => {
    const { el } = montar({ userId: 1, podeDeletar: false });

    expect(el.textContent).not.toContain('Ações');
  });

  it('nao promete compartilhamento: visivelParaTodos nao aparece', () => {
    const { el } = montar();

    expect(el.textContent).not.toMatch(/Compartilhad/);
  });

  it.each([
    ['MESTRE', false, 'Só Mestre'],
    ['MESTRE', true, 'Visível ao jogador'],
    ['JOGADOR', true, 'Do Mestre'],
  ] as const)('nota do Mestre vista por %s (visivel=%s) diz "%s"', (userRole, visivel, texto) => {
    const { el } = montar({ userRole, anotacao: { tipoAnotacao: 'MESTRE', visivelParaJogador: visivel } });

    expect(el.textContent).toContain(texto);
  });

  it.each([
    ['MESTRE', 42, true],
    ['MESTRE', 99, false],
    ['JOGADOR', 42, false],
  ] as const)('nota tipo Jogador vista por %s (usuario %s): aviso "o jogador nao ve" = %s', (userRole, userId, avisa) => {
    const { el } = montar({ userRole, userId });

    expect(el.textContent!.includes('O jogador não vê esta anotação')).toBe(avisa);
  });
});
