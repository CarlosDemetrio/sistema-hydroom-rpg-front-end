import { signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import type { Jogada, JogadaAVista } from '@core/models/mesa.model';
import { LinhaDaJogadaComponent } from './linha-da-jogada.component';
import { MesaStore } from './mesa.store';

const base: JogadaAVista = {
  id: '1', quem: 'Bia', titulo: 'Furtividade', tipo: 'APTIDAO', dados: [{ faces: 20, valor: 17 }], bonus: 6, ajuste: -2,
  total: 21, em: '2026-12-28T10:00:00', fisico: false, sorte: false, minha: false, anulada: false,
};

/** Em JIT o `setInput` não acha as entradas de sinal */
function por(comp: object, nome: string, valor: unknown): void {
  const no = (comp as Record<string, { [SIGNAL]: { applyValueToInputSignal(n: unknown, v: unknown): void } }>)[nome][SIGNAL];
  no.applyValueToInputSignal(no, valor);
}

function linha(jogada: Jogada, mestre = false) {
  TestBed.resetTestingModule();
  const fixture = TestBed.createComponent(LinhaDaJogadaComponent);
  por(fixture.componentInstance, 'jogada', jogada);
  por(fixture.componentInstance, 'mestre', mestre);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const texto = (seletor: string) => el.querySelector(seletor)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  return { el, titulo: texto('.titulo'), conta: texto('.conta'), total: texto('.total') };
}

describe('LinhaDaJogadaComponent', () => {
  it('(FE-217D) enquanto o dado não para, só diz quem está rolando', () => {
    TestBed.resetTestingModule();
    const rolando = signal(new Set([base.id]));
    TestBed.configureTestingModule({ providers: [{ provide: MesaStore, useValue: { rolando } }] });
    const fixture = TestBed.createComponent(LinhaDaJogadaComponent);
    por(fixture.componentInstance, 'jogada', { ...base, fisico: false, sorte: true });
    fixture.detectChanges();
    const texto = () => (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ').trim();
    expect(texto()).toBe('Bia está rolando…');

    rolando.set(new Set());
    fixture.detectChanges();
    expect(texto()).toContain('21');
    expect(texto()).toContain('d20 17');
  });

  it('quem, teste, conta e total', () => {
    const l = linha(base);
    expect(l.titulo).toBe('Bia · Furtividade');
    expect(l.conta).toBe('d20 17 + 6 − 2');
    expect(l.total).toBe('21');
  });

  it('dado físico, e bônus e ajuste zerados não aparecem', () => {
    expect(linha({ ...base, fisico: true }).conta).toBe('d20 17 + 6 − 2 · dado físico');
    expect(linha({ ...base, bonus: 0, ajuste: 0 }).conta).toBe('d20 17');
    expect(linha({ ...base, bonus: -3, ajuste: 1 }).conta).toBe('d20 17 − 3 + 1');
  });

  it('segundo dado com nome', () => {
    const dados = [{ faces: 20, valor: 17 }, { faces: 6, valor: 4, nome: 'Dado da ascensão' }];
    expect(linha({ ...base, dados, ajuste: 0 }).conta).toBe('d20 17 + d6 4 (Dado da ascensão) + 6');
  });

  it('dado com o nome do próprio tipo não repete', () => {
    const dados = [{ faces: 20, valor: 17 }, { faces: 10, valor: 9, nome: 'd10' }, { faces: 6, valor: 4, nome: ' D6 ' }];
    const conta = linha({ ...base, tipo: 'LIVRE' as const, bonus: 0, ajuste: 0, dados }).conta!;
    expect(conta).toContain('d20 17 + d10 9 + d6 4');
    expect(conta).not.toContain('(');
  });

  it('d100 e d1000 em dados livres: o número inteiro', () => {
    const livre = { ...base, tipo: 'LIVRE' as const, bonus: 0, ajuste: 0 };
    expect(linha({ ...livre, dados: [{ faces: 100, valor: 47 }] }).conta).toBe('d100 47');
    expect(linha({ ...livre, dados: [{ faces: 1000, valor: 503 }] }).conta).toBe('d1000 503');
  });

  it('natural 20 e 1 só em teste e no primeiro d20; número da sorte', () => {
    const com = (valor: number) => ({ ...base, bonus: 0, ajuste: 0, dados: [{ faces: 20, valor }] });
    expect(linha(com(20)).conta).toBe('d20 20 · 20 natural');
    expect(linha(com(1)).conta).toBe('d20 1 · 1 natural');
    expect(linha({ ...com(20), tipo: 'BONUS' }).conta).toBe('d20 20 · 20 natural');
    expect(linha({ ...com(20), tipo: 'LIVRE' }).conta).toBe('d20 20');
    expect(linha({ ...com(7), sorte: true }).conta).toBe('d20 7 · Número da sorte!');
  });

  it('só o total: quem e o total, sem segunda linha', () => {
    const l = linha({ id: '2', quem: 'Mestre', total: 27, em: base.em, soTotal: true, anulada: false });
    expect([l.titulo, l.conta, l.total]).toEqual(['Mestre', null, '27']);
  });

  it('anulada: riscada, com o motivo, e o leitor de tela ouve antes do total', () => {
    const l = linha({ ...base, anulada: true, motivo: 'errei o teste' });
    for (const seletor of ['.titulo', '.conta', '.total']) {
      expect(l.el.querySelector(seletor)!.classList).toContain('line-through');
    }
    expect(l.el.textContent).toContain('Anulada: errei o teste');
    expect(l.el.querySelector('.total')!.previousElementSibling!.textContent).toBe('Anulada');
    expect(linha(base).el.textContent).not.toContain('Anulada');
  });

  it('para o Mestre, diz o que os jogadores veem', () => {
    expect(linha({ ...base, visibilidade: 'ESCONDIDA' }, true).el.textContent).toContain('Só você vê');
    expect(linha({ ...base, visibilidade: 'SO_TOTAL' }, true).el.textContent).toContain('Os jogadores veem só o total');
    expect(linha({ ...base, visibilidade: 'ABERTA' }, true).el.textContent).not.toMatch(/Só você|só o total/);
    expect(linha({ ...base, visibilidade: 'ESCONDIDA' }).el.textContent).not.toContain('Só você');
  });
});
