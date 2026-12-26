import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '@services/auth.service';
import { AparenciaDoDado, MODELOS, PADRAO, contraste, desenhoDe, numeroLegivel } from './aparencia-do-dado';

describe('aparência do dado', () => {
  const usuario = signal<{ id: number } | null>({ id: 7 });
  const servico = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { currentUser: usuario } }] });
    return TestBed.inject(AparenciaDoDado);
  };

  beforeEach(() => {
    localStorage.clear();
    usuario.set({ id: 7 });
  });

  it('sem escolha é o osso de hoje, idêntico', () => {
    expect(servico().escolha()).toEqual(PADRAO);
    expect(desenhoDe(PADRAO)).toEqual({
      corDado: '#a88652', corNumero: '#1c0f06', corBorda: '#b8965e',
      textura: 'osso', mistura: 'source-over', material: 'wood', luz: 1,
    });
  });

  it('guarda e relê por conta', () => {
    const minha = { modelo: 'minha' as const, corDado: '#112233', corNumero: '#ffffff' };
    servico().escolher(minha);
    expect(servico().escolha()).toEqual(minha);

    usuario.set({ id: 8 });
    expect(servico().escolha()).toEqual(PADRAO);
    usuario.set({ id: 7 });
    expect(servico().escolha()).toEqual(minha);
  });

  it.each([
    'não é json',
    '{"modelo":"ouro","corDado":"#000000","corNumero":"#ffffff"}',
    '{"modelo":"minha","corDado":"red","corNumero":"#ffffff"}',
    '{"modelo":"minha"}',
    'null',
  ])('valor guardado inválido volta ao osso: %s', (valor) => {
    localStorage.setItem('dados-aparencia:7', valor);
    expect(servico().escolha()).toEqual(PADRAO);
  });

  it('voltar ao padrão', () => {
    const s = servico();
    s.escolher({ modelo: 'noite', corDado: '#151a3a', corNumero: '#cfe0ff' });
    s.voltarAoPadrao();
    expect(s.escolha()).toEqual(PADRAO);
    expect(servico().escolha()).toEqual(PADRAO);
  });

  it('todo modelo tem nome e número legível', () => {
    expect(MODELOS.map((m) => m.nome)).toEqual(['Osso', 'Pedra', 'Metal', 'Madeira', 'Sangue', 'Noite', 'Esmeralda']);
    for (const m of MODELOS) expect(contraste(m.amostra, m.corNumero)).toBeGreaterThanOrEqual(3);
  });

  it('o ajuste do número escolhe claro ou escuro e sempre passa de 3:1', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 0);
    for (const cor of ['#000000', '#ffffff', '#777777', '#ff0000', '#00ff00', '#0000ff', '#a88652']) {
      expect(contraste(cor, numeroLegivel(cor))).toBeGreaterThanOrEqual(3);
    }
  });
});
