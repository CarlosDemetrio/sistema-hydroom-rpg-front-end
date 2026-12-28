import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { Ganho, ganhoDePontos, porNivel } from './por-nivel';
import { PorNivelComponent } from './por-nivel.component';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

registrarInputs(PorNivelComponent, ['ganhos', 'tipos', 'opcoes', 'emTodoNivel', 'rodape', 'vazio', 'carregando', 'erro', 'gravando', 'recusa', 'ajudas']);
registrarOutputs(PorNivelComponent, ['por', 'mudar', 'tirar', 'abrir', 'criarNova', 'irParaSempre', 'irPara', 'tentarNovamente', 'mexeu']);

const ganho = (tipo: Ganho['tipo'], nivel: number | null, id = 1): Ganho => ({ tipo, id, nivel, nome: tipo, apoio: '' });

describe('porNivel', () => {
  it('junta por nível, em ordem, com habilidade antes de vantagem e de pontos', () => {
    const niveis = porNivel([ganho('PONTOS', 5), ganho('VANTAGEM', 1), ganho('HABILIDADE', 5)]);

    expect(niveis.map((n) => [n.nivel, n.ganhos.map((g) => g.tipo)])).toEqual([
      [1, ['VANTAGEM']], [5, ['HABILIDADE', 'PONTOS']],
    ]);
  });

  it('o que não tem nível vai para o fim', () => {
    expect(porNivel([ganho('HABILIDADE', null), ganho('VANTAGEM', 9)]).map((n) => n.nivel)).toEqual([9, null]);
  });

  it('os pontos do nível são um ganho só, e 0 e 0 também aparece', () => {
    expect(ganhoDePontos({ id: 1, nivel: 2, pontosAtributo: 2, pontosVantagem: 1 }).nome)
      .toBe('+2 de atributo, +1 de vantagem');
    expect(ganhoDePontos({ id: 1, nivel: 2, pontosAtributo: 0, pontosVantagem: 0 }).nome).toBe('Sem pontos a mais');
  });
});

describe('app-por-nivel: formulário', () => {
  function montar() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.overrideComponent(PorNivelComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(PorNivelComponent);
    fixture.componentRef.setInput('tipos', ['PONTOS']);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const c = fixture.componentInstance as any;
    const por = vi.fn();
    fixture.componentInstance.por.subscribe(por);
    return { c, por };
  }

  it('não deixa o nível ficar menor que 1 nem envia sem nível', () => {
    const { c, por } = montar();
    c.adicionar();
    c.mudarCampo('nivel', 0);
    expect(c.form().nivel).toBe(1);

    c.mudarCampo('nivel', null);
    c.enviar();

    expect(por).not.toHaveBeenCalled();
  });

  it('só há pendência com algo mudado, e fechar limpa', () => {
    const { c } = montar();
    c.adicionar();
    expect(c.temPendencia()).toBe(false);

    c.mudarCampo('atributo', 2);
    expect(c.temPendencia()).toBe(true);

    c.fechar();
    expect(c.temPendencia()).toBe(false);
    expect(c.form()).toBeNull();
  });
});
