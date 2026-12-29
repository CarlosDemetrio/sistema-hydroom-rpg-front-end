import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '@services/auth.service';
import { AparenciaDoDado, MODELOS, PADRAO, contraste, contrasteNaTela, desenhoDe, naTela, numeroLegivel } from './aparencia-do-dado';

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
      corDado: '#a88652', corNumero: '#000000', corBorda: '#b8965e',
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
    '{"modelo":"minha","corDado":["#112233"],"corNumero":"#ffffff"}',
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
      expect(contrasteNaTela(cor, numeroLegivel(cor))).toBeGreaterThanOrEqual(3);
    }
  });

  it('as cores dos modelos são as medidas no dado desenhado (4,5 ou mais)', () => {
    expect(MODELOS.map((m) => [m.id, m.corDado, m.corNumero, m.material])).toEqual([
      ['osso', '#a88652', '#000000', 'wood'], ['pedra', '#50555c', '#000000', 'wood'], ['metal', '#b9bec6', '#141518', 'metal'],
      ['madeira', '#2c1604', '#ffffff', 'wood'], ['sangue', '#2a0204', '#ffffff', 'wood'], ['noite', '#0c1026', '#ffffff', 'wood'],
      ['esmeralda', '#0f6b4b', '#000000', 'wood'],
    ]);
  });

  it('a conta do contraste usa a cor clareada pela luz', () => {
    expect([naTela('#000000'), naTela('#808080'), naTela('#ffffff')]).toEqual(['#393939', '#c0c0c0', '#dddddd']);
    // no papel o número claro passa de 3:1; no dado, não
    expect(contraste('#666666', '#ffffff')).toBeGreaterThan(3);
    expect(contrasteNaTela('#666666', '#ffffff')).toBeLessThan(3);
    for (const cor of ['#666666', '#8a6030', '#0f6b4b', '#1e4fa0']) expect(numeroLegivel(cor)).toBe('#000000');
    expect(numeroLegivel('#000000')).toBe('#ffffff');
  });

  it('(FE-245) a escolha da pessoa é anunciada; a que vem da conta, não', () => {
    const s = servico();
    const ouvidas: unknown[] = [];
    s.escolhida.subscribe((p) => ouvidas.push(p));
    const noite = { modelo: 'noite' as const, corDado: '#0c1026', corNumero: '#ffffff' };

    s.escolher(noite, true);
    expect(ouvidas).toEqual([]);
    expect(s.escolha()).toEqual(noite);

    s.voltarAoPadrao();
    expect(ouvidas).toEqual([{ dado: PADRAO }]);
  });
});
