import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';

import { PontosDaFicha } from '@core/models/ficha.model';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { registrarInputs, setInput } from '../distribuidor-pontos/signal-inputs.testing';
import { linhasAMais, PontosNpcComponent } from './pontos-npc.component';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);

const saldo = (gastos: number, doJogador: number | null) =>
  ({ total: doJogador ?? 0, gastos, saldo: 0, doJogador, aMais: null });
const pontos = (extra: Partial<PontosDaFicha> = {}): PontosDaFicha =>
  ({ atributo: saldo(353, 300), aptidao: saldo(10, 30), vantagem: saldo(9, 9), bonusAMais: [], ...extra });

async function montar(entradas: Record<string, unknown>) {
  const { fixture } = await render(PontosNpcComponent, { detectChangesOnRender: false });
  for (const [nome, valor] of Object.entries({ semLimite: false, nivel: 15, ...entradas })) {
    setInput(fixture.componentInstance, nome, valor);
  }
  fixture.detectChanges();
  return { fixture, texto: () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ') };
}

describe('PontosNpcComponent', () => {
  it('uma linha por tipo de ponto: a mais, a menos e igual', async () => {
    const { texto } = await montar({ linhas: linhasAMais(pontos()) });
    expect(texto()).toContain('Um jogador de nível 15 teria 300 pontos de atributo. Este NPC tem 353: 53 a mais.');
    expect(texto()).toContain('Um jogador de nível 15 teria 30 pontos de aptidão. Este NPC tem 10: 20 a menos.');
    expect(texto()).toContain('Um jogador de nível 15 teria 9 pontos de vantagem. Este NPC tem 9: igual.');
  });

  it('o que está na tela vale mais que o gravado', () => {
    expect(linhasAMais(pontos(), { atributo: 310 })[0]).toEqual({ tipo: 'atributo', doJogador: 300, gastos: 310 });
  });

  it('sem a comparação (o jogador nunca recebe) ou com a parte desligada, a linha não existe', () => {
    expect(linhasAMais(null)).toEqual([]);
    expect(linhasAMais(pontos({ atributo: saldo(5, null), aptidao: null })).map((l) => l.tipo)).toEqual(['vantagem']);
  });

  it('os bônus da dificuldade entram à parte, com a origem', async () => {
    const { texto } = await montar({
      linhas: linhasAMais(pontos()),
      bonusAMais: [
        { bonusConfigId: 1, atributoConfigId: null, nome: 'B.B.A', valor: 5, origem: 'DIFICULDADE' },
        { bonusConfigId: 2, atributoConfigId: null, nome: 'B.B.M', valor: 3, origem: 'RENASCIMENTOS' },
      ],
    });
    expect(texto()).toContain('Fora dos pontos: B.B.A +5 da dificuldade; B.B.M +3 dos renascimentos.');
  });

  it('o interruptor avisa quem hospeda', async () => {
    const { fixture } = await montar({});
    const mudou = vi.fn();
    fixture.componentInstance.semLimiteMudou.subscribe(mudou);
    fireEvent.click(screen.getByRole('switch', { name: 'Sem limite de pontos' }));
    expect(mudou).toHaveBeenCalledWith(true);
  });
});
