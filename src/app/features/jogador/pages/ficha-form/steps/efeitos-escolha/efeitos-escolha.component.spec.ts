import { TestBed } from '@angular/core/testing';
import { render } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EfeitosEscolhaComponent } from './efeitos-escolha.component';

const raca = {
  id: 1,
  nome: 'Elfo',
  bonusAtributos: [
    { atributoNome: 'Força', bonus: -1 },
    { atributoNome: 'Agilidade', bonus: 2 },
  ],
  classesPermitidas: [{ classeId: 2, classeNome: 'Arqueiro' }],
};

const classe = {
  id: 2,
  nome: 'Guerreiro',
  bonusConfig: [{ bonusNome: 'B.B.A', valorPorNivel: 2 }],
  aptidaoBonus: [{ aptidaoNome: 'Atletismo', bonus: 1 }],
};

function api(extra: Record<string, unknown> = {}) {
  return {
    listRacaPontosConfig: vi.fn(() => of([])),
    listRacaVantagensPreDefinidas: vi.fn(() => of([])),
    listClassePontosConfig: vi.fn(() =>
      of([
        { nivel: 1, pontosAtributo: 0, pontosVantagem: 2 },
        { nivel: 5, pontosAtributo: 3, pontosVantagem: 4 },
      ]),
    ),
    listClasseVantagensPreDefinidas: vi.fn(() =>
      of([
        { nivel: 1, vantagemConfigNome: 'Ambidestria' },
        { nivel: 9, vantagemConfigNome: 'Lenda' },
      ]),
    ),
    listVantagens: vi.fn(() => of([])),
    ...extra,
  };
}

async function montar(inputs: Record<string, unknown>, servico = api()) {
  const r = await render(EfeitosEscolhaComponent, {
    detectChangesOnRender: false,
    providers: [{ provide: ConfigApiService, useValue: servico }],
  });
  for (const [nome, valor] of Object.entries(inputs)) setInput(r.fixture.componentInstance, nome, valor);
  r.fixture.detectChanges();
  await r.fixture.whenStable();
  r.fixture.detectChanges();
  return () => r.fixture.nativeElement.textContent.replace(/\s+/g, ' ') as string;
}

describe('EfeitosEscolhaComponent', () => {
  it('a ordem das etiquetas não muda com a ordem que o servidor manda', async () => {
    const cheia = {
      id: 2, nome: 'Guerreiro',
      bonusConfig: [{ bonusNome: 'B.B.M', valorPorNivel: -1 }, { bonusNome: 'B.B.A', valorPorNivel: 2 }],
      aptidaoBonus: [{ aptidaoNome: 'Escalada', bonus: 1 }, { aptidaoNome: 'Atletismo', bonus: 1 }, { aptidaoNome: 'Aparar', bonus: 8 }],
    };
    const inversa = { ...cheia, bonusConfig: [...cheia.bonusConfig].reverse(), aptidaoBonus: [...cheia.aptidaoBonus].reverse() };
    const vantagens = [{ nivel: 1, vantagemConfigNome: 'Riqueza' }, { nivel: 1, vantagemConfigNome: 'Ambidestria' }];
    const esperado = '+2 B.B.A por nível|Penalidade: \u22121 B.B.M por nível|+8 Aparar|+1 Atletismo|+1 Escalada|'
      + '2 pontos de vantagem|começa com Ambidestria|começa com Riqueza';

    for (const [escolhida, lista] of [[cheia, vantagens], [inversa, [...vantagens].reverse()]] as const) {
      const texto = await montar({ classe: escolhida },
        api({ listClasseVantagensPreDefinidas: vi.fn(() => of(lista)) }));
      const posicoes = esperado.split('|').map((t) => texto().indexOf(t));

      expect(posicoes.every((p) => p >= 0)).toBe(true);
      expect(posicoes).toEqual([...posicoes].sort((a, b) => a - b));
      TestBed.resetTestingModule();
    }
  });

  it('mostra o que a classe dá até o nível da ficha', async () => {
    const texto = await montar({ classe });

    expect(texto()).toContain('Guerreiro dá:');
    expect(texto()).toContain('+2 B.B.A por nível');
    expect(texto()).toContain('+1 Atletismo');
    expect(texto()).toContain('2 pontos de vantagem');
    expect(texto()).toContain('começa com Ambidestria');
    expect(texto()).not.toContain('Lenda');
    expect(texto()).not.toContain('pontos de atributo');
  });

  it('soma os pontos dos níveis que a ficha já tem', async () => {
    const texto = await montar({ classe, nivelFicha: 5 });

    expect(texto()).toContain('6 pontos de vantagem');
    expect(texto()).toContain('3 pontos de atributo');
  });

  it('mostra bônus negativo e as classes permitidas da raça', async () => {
    const texto = await montar({ raca });

    expect(texto()).toContain('−1 Força');
    expect(texto()).toContain('+2 Agilidade');
    expect(texto()).toContain('Classes permitidas: Arqueiro');
  });

  it('sem efeito diz que não altera valores', async () => {
    const texto = await montar({ raca: { id: 3, nome: 'Humano', bonusAtributos: [], classesPermitidas: [] } });

    expect(texto()).toContain('Humano não altera valores.');
  });

  it('se a busca falha, avisa e não diz que não altera nada', async () => {
    const servico = api({ listClassePontosConfig: vi.fn(() => throwError(() => new Error('x'))) });
    const texto = await montar({ classe: { id: 4, nome: 'Mago', bonusConfig: [], aptidaoBonus: [] } }, servico);

    expect(texto()).toContain('Não deu para ver tudo o que Mago dá.');
    expect(texto()).not.toContain('não altera valores');
  });

  it('raça que só restringe classes não "dá" nada: as permitidas vêm em linha própria', async () => {
    const soRestringe = { id: 5, nome: 'Anão', bonusAtributos: [], classesPermitidas: [{ classeId: 2, classeNome: 'Ferreiro' }] };
    const texto = await montar({ raca: soRestringe });

    expect(texto()).toContain('Anão não altera valores.');
    expect(texto()).not.toContain('Anão dá:');
    expect(texto()).toContain('Classes permitidas: Ferreiro');
  });

  it('decimal em pt-BR e a mesma vantagem inicial uma vez só', async () => {
    const servico = api({
      listClasseVantagensPreDefinidas: vi.fn(() =>
        of([
          { nivel: 1, vantagemConfigNome: 'Fúria' },
          { nivel: 1, vantagemConfigNome: 'Fúria' },
        ]),
      ),
    });
    const texto = await montar(
      { classe: { ...classe, bonusConfig: [{ bonusNome: 'Defesa', valorPorNivel: 0.5 }] } },
      servico,
    );

    expect(texto()).toContain('+0,5 Defesa por nível');
    expect(texto().match(/começa com Fúria/g)).toHaveLength(1);
  });

  it('vantagem inicial que é título diz "começa com o título"', async () => {
    const servico = api({
      listClasseVantagensPreDefinidas: vi.fn(() =>
        of([
          { nivel: 1, vantagemConfigId: 7, vantagemConfigNome: 'o Teimoso' },
          { nivel: 1, vantagemConfigId: 8, vantagemConfigNome: 'Ambidestria' },
        ]),
      ),
      listVantagens: vi.fn(() =>
        of([{ id: 7, tipoVantagem: 'TITULO' }, { id: 8, tipoVantagem: 'VANTAGEM' }]),
      ),
    });
    const texto = await montar({ classe: { ...classe, jogoId: 3 } }, servico);

    expect(servico.listVantagens).toHaveBeenCalledWith(3, undefined, expect.anything());
    expect(texto()).toContain('começa com o título o Teimoso');
    expect(texto()).toContain('começa com Ambidestria');
  });

  it('penalidade se distingue do bônus', async () => {
    const r = await render(EfeitosEscolhaComponent, {
      detectChangesOnRender: false,
      providers: [{ provide: ConfigApiService, useValue: api() }],
    });
    setInput(r.fixture.componentInstance, 'raca', raca);
    r.fixture.detectChanges();
    const severidade = (rotulo: string) =>
      [...r.fixture.nativeElement.querySelectorAll('.p-tag')]
        .find((tag) => (tag as HTMLElement).textContent?.includes(rotulo)) as HTMLElement;

    expect(severidade('Penalidade: −1 Força').className).toContain('p-tag-danger');
    expect(severidade('+2 Agilidade').className).toContain('p-tag-secondary');
  });

  it.each(['raca', 'classe'])('busca de %s que falha não solta um aviso por chamada', async (tipo) => {
    const servico = api();
    await montar(tipo === 'raca' ? { raca } : { classe }, servico);
    const chamadas =
      tipo === 'raca'
        ? [servico.listRacaPontosConfig, servico.listRacaVantagensPreDefinidas]
        : [servico.listClassePontosConfig, servico.listClasseVantagensPreDefinidas];

    for (const chamada of chamadas) {
      const [, contexto] = chamada.mock.calls[0] as unknown as [number, { get(t: unknown): boolean }];
      expect(contexto.get(SKIP_ERROR_INTERCEPTOR)).toBe(true);
    }
  });
});
