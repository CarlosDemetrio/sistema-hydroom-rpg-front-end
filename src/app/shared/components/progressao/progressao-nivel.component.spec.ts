import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { VantagemConfig } from '@core/models/vantagem-config.model';
import { setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { ProgressaoNivelComponent } from './progressao-nivel.component';
import { registrarProgressao } from './progressao.testing';

registrarProgressao();

const config = (extra: Partial<VantagemConfig> = {}) => ({
  id: 1, nome: 'Golpe', nivelMaximo: 3, formulaCusto: '4', tipoVantagem: 'VANTAGEM',
  efeitos: [{ tipoEfeito: 'BONUS_DERIVADO', bonusAlvoId: 10, bonusAlvoNome: 'B.B.A', valorPorNivel: 1 }],
  ...extra,
}) as VantagemConfig;

async function montar(entradas: Record<string, unknown>) {
  const { fixture } = await render(ProgressaoNivelComponent, { detectChangesOnRender: false });
  const todas = {
    config: config(), nivelAtual: 0, custoProximo: 4, modo: 'POR_NIVEL',
    dadosDoJogo: { dadosProspeccao: [], ligada: () => true }, ...entradas,
  };
  for (const [nome, valor] of Object.entries(todas)) setInput(fixture.componentInstance, nome as never, valor as never);
  fixture.detectChanges();
  return () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
}

describe('ProgressaoNivelComponent', () => {
  it('quem não tem vê o que ganha ao comprar; sem a ficha lida, só o que soma', async () => {
    const texto = await montar({});
    expect(texto()).toContain('Ao comprar · 4 pontos');
    expect(screen.getByText('B.B.A, +1')).toBeTruthy();
    expect(texto()).not.toContain('Todos os níveis');
  });

  it('a escada marca onde está, tira o custo dos de trás e soma o que falta', async () => {
    const texto = await montar({ nivelAtual: 2, comEscada: true, custoProximo: 4 });
    expect(texto()).toContain('Nível 2 → 3 · 4 pontos');
    expect(texto()).toContain('Nível 2 · você está aqui');
    expect(texto()).toContain('Nível 3 · 4 pontos');
    expect(texto()).toContain('Do seu nível ao máximo: 4 pontos');
    expect(texto()).not.toContain('Nível 1 · ');
  });

  it('no máximo não mostra número; efeito que não muda é dito', async () => {
    const maximo = await montar({ nivelAtual: 3 });
    expect(maximo()).toContain('Nível máximo');
    expect(maximo()).not.toContain('B.B.A');
  });

  it('nível que não mexe em número nenhum', async () => {
    const meio = config({ efeitos: [{ tipoEfeito: 'BONUS_DERIVADO', bonusAlvoNome: 'B.B.A', valorPorNivel: 0.5 }] as never });
    const texto = await montar({ config: meio, nivelAtual: 1 });
    expect(texto()).toContain('Este nível não muda nenhum número da ficha.');
  });

  it('desvantagem diz o que devolve; Insólitus só o que dá hoje', async () => {
    const texto = await montar({ config: config({ tipoVantagem: 'DESVANTAGEM', pontosDevolvidos: 2 }) });
    expect(texto()).toContain('Ao comprar · Devolve 2 pontos');
  });

  it('desvantagem da classe ou raça não promete ponto em lugar nenhum', async () => {
    const texto = await montar({
      config: config({ tipoVantagem: 'DESVANTAGEM', pontosDevolvidos: 2 }),
      nivelAtual: 1, comEscada: true, origem: 'SISTEMA',
    });
    expect(texto()).toContain('Nível 1 → 2');
    expect(texto()).toContain('Todos os níveis');
    expect(texto()).not.toMatch(/devolve/i);
    expect(texto()).not.toContain('Do seu nível ao máximo');
  });

  it('Insólitus não tem próximo nível nem escada', async () => {
    const texto = await montar({ config: config({ tipoVantagem: 'INSOLITUS' }), nivelAtual: 1, comEscada: true });
    expect(texto()).toContain('Hoje dá');
    expect(texto()).toContain('+1 B.B.A');
    expect(texto()).not.toContain('Todos os níveis');
  });

  it('(FE-248) item que já dá um nível igual ou maior: diz que não muda nada, sem os números', async () => {
    const texto = await montar({ nivelAtual: 1, outras: [{ config: config(), nivel: 3, itens: ['Botas do Andarilho'] }] });
    expect(texto()).toContain('Nível 1 → 2 · 4 pontos');
    expect(texto()).toContain('Não muda nada agora: Botas do Andarilho já dá o nível 3. Vale quando o item sair.');
    expect(texto()).not.toContain('B.B.A');
  });

  it('(FE-248) quem só tem pelo item e ia comprar o mesmo nível: vários itens, todos os nomes', async () => {
    const texto = await montar({ outras: [{ config: config(), nivel: 1, itens: ['Botas', 'Anel', 'Capa'] }] });
    expect(texto()).toContain('Não muda nada agora: Botas, Anel e Capa já dão o nível 1. Vale quando os itens saírem.');
  });

  it('(FE-248) comprado no nível do item ou acima: a compra volta a somar', async () => {
    const texto = await montar({ nivelAtual: 2, outras: [{ config: config(), nivel: 2 }] });
    expect(texto()).not.toContain('Não muda nada agora');
    expect(texto()).toContain('B.B.A, +1');
  });
});
