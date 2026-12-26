import { Input, Output } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';

import { FichaResumo } from '@core/models/ficha.model';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { BonusDaFichaComponent, LeituraDasVantagens, NumeroAberto, VantagemDaLinha } from './bonus-da-ficha.component';
import { NumeroDeTesteComponent } from './numero-de-teste.component';
import { VantagensDaFichaComponent } from './vantagens-da-ficha.component';

// O Vitest daqui não compila input() e output(): o registro é feito à mão
for (const nome of ['resumo', 'jogoId', 'vantagens']) Input({ isSignal: true, alias: nome } as Input)(BonusDaFichaComponent.prototype, nome);
for (const nome of ['nome', 'valor', 'dado', 'compacto']) Input({ isSignal: true, alias: nome } as Input)(NumeroDeTesteComponent.prototype, nome);
for (const nome of ['lista']) Input({ isSignal: true, alias: nome } as Input)(VantagensDaFichaComponent.prototype, nome);
Output()(NumeroDeTesteComponent.prototype, 'abrir');

const origem = { origem: 'CLASSE' as const, nome: 'Guerreiro', valor: 5, insolitus: false, formula: null, atributos: null };
const numero = (nome: string, total: number) => ({ id: 1, configId: 1, nome, total, origens: total ? [origem] : [] });
const resumo = {
  bonusTotais: { Bloqueio: 5, Reflexo: -2, Percepção: 0 },
  origens: {
    atributos: [],
    bonus: [numero('Bloqueio', 5)],
    aptidoes: [numero('Atletismo', 3), numero('Furtividade', 0)],
  },
} as unknown as FichaResumo;

const vantagem = (id: number, extra: Partial<VantagemDaLinha> = {}): VantagemDaLinha =>
  ({ id, nome: `Vantagem ${id}`, nivel: 1, nivelMaximo: 1, tipo: 'VANTAGEM', descricao: null, ...extra });
const lidas = (lista: VantagemDaLinha[]): LeituraDasVantagens => ({ estado: 'ok', lista });
const muitas = Array.from({ length: 25 }, (_, i) => vantagem(i + 1));

async function montar({
  dado = 20 as number | null,
  aptidoes = true,
  dados = resumo,
  vantagens = null as LeituraDasVantagens | null,
} = {}) {
  const partes = {
    ligada: vi.fn((parte: string) => parte !== 'APTIDOES' || aptidoes),
    dadoDosTestes: vi.fn(() => dado),
  };
  const abrir = vi.fn<(n: NumeroAberto) => void>();
  const lerVantagens = vi.fn();
  const tela = await render(BonusDaFichaComponent, {
    inputs: { resumo: dados, jogoId: 7, vantagens },
    on: { abrir, lerVantagens },
    providers: [{ provide: PartesJogoService, useValue: partes }],
  });
  return { abrir, lerVantagens, partes, tela };
}

const nomes = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent!.trim());
const botao = (name: string | RegExp) => screen.getByRole('button', { name });
const tocar = (name: string | RegExp) => fireEvent.click(botao(name));

describe('BonusDaFichaComponent', () => {
  it('só os bônus à vista, na ordem do jogo; aptidões e vantagens fechadas', async () => {
    const { partes } = await montar({ vantagens: lidas(muitas) });
    expect(nomes()).toEqual([
      'Bloqueio: +5. Ver com o dado',
      'Reflexo: −2. Ver com o dado',
      'Percepção: 0. Ver com o dado',
      'Aptidões (2)',
      'Vantagens (25)',
    ]);
    expect(partes.dadoDosTestes).toHaveBeenCalledWith(7);
  });

  it('abrir uma fecha a outra', async () => {
    await montar({ vantagens: lidas([vantagem(1)]) });
    tocar('Aptidões (2)');
    expect(botao('Aptidões (2)').getAttribute('aria-expanded')).toBe('true');
    expect(botao(/^Atletismo/)).toBeTruthy();
    tocar('Vantagens (1)');
    expect(screen.queryByRole('button', { name: /^Atletismo/ })).toBeNull();
    expect(screen.getByText('Vantagem 1')).toBeTruthy();
  });

  it('até 8 aptidões aparecem todas, sem botão', async () => {
    await montar();
    tocar('Aptidões (2)');
    expect(botao('Furtividade: 0. Ver com o dado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Ver as/ })).toBeNull();
  });

  it('mais de 8: as que somam, e "Ver as 9 aptidões" traz as zeradas', async () => {
    const aptidoes = Array.from({ length: 9 }, (_, i) => numero(`Aptidão ${i + 1}`, i ? 0 : 3));
    await montar({ dados: { ...resumo, origens: { ...resumo.origens!, aptidoes } } });
    tocar('Aptidões (9)');
    expect(screen.queryByRole('button', { name: /^Aptidão 2:/ })).toBeNull();
    tocar('Ver as 9 aptidões');
    expect(botao('Aptidão 2: 0. Ver com o dado')).toBeTruthy();
    expect(botao('Mostrar só as que somam').getAttribute('aria-expanded')).toBe('true');
  });

  it('nenhuma aptidão soma: abre com todas, sem o botão de ver', async () => {
    const dados = { bonusTotais: {}, origens: { atributos: [], aptidoes: [numero('Furtividade', 0)] } } as unknown as FichaResumo;
    await montar({ dados });
    expect(screen.getByText('Este jogo ainda não tem bônus configurados.')).toBeTruthy();
    tocar('Aptidões (1)');
    expect(nomes()).toEqual(['Aptidões (1)', 'Furtividade: 0. Ver com o dado']);
  });

  it('tocar entrega nome, total e origens', async () => {
    const { abrir } = await montar();
    tocar(/^Bloqueio/);
    tocar(/^Reflexo/);
    tocar('Aptidões (2)');
    tocar(/^Atletismo/);
    expect(abrir.mock.calls).toEqual([
      [{ tipo: 'BONUS', nome: 'Bloqueio', total: 5, origens: [origem] }],
      [{ tipo: 'BONUS', nome: 'Reflexo', total: -2, origens: [] }],
      [{ tipo: 'APTIDAO', nome: 'Atletismo', total: 3, origens: [origem] }],
    ]);
  });

  it('aptidões desligadas somem; dado desligado mantém os números, pontilhados', async () => {
    await montar({ aptidoes: false, dado: null });
    expect(nomes()).toEqual([
      'Bloqueio: +5. Ver de onde vem',
      'Reflexo: −2. Ver de onde vem',
      'Percepção: 0. Ver de onde vem',
    ]);
  });

  it('vantagens: erro com nova tentativa, lendo e nenhuma', async () => {
    const { tela, lerVantagens } = await montar({ vantagens: { estado: 'erro', lista: [] } });
    expect(screen.getByText('Vantagens não carregaram')).toBeTruthy();
    tocar('Tentar de novo');
    expect(lerVantagens).toHaveBeenCalledOnce();
    await tela.rerender({ inputs: { vantagens: { estado: 'lendo', lista: [] } }, partialUpdate: true });
    expect((botao('Vantagens') as HTMLButtonElement).disabled).toBe(true);
    await tela.rerender({ inputs: { vantagens: lidas([]) }, partialUpdate: true });
    expect(screen.getByText('Nenhuma vantagem')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Vantagens/ })).toBeNull();
  });

  it('25 vantagens mostram 8; a busca sem acento acha a 20ª', async () => {
    const lista = muitas.map((v) => (v.id === 20 ? { ...v, nome: 'Visão Noturna' } : v));
    await montar({ vantagens: lidas(lista) });
    tocar('Vantagens (25)');
    expect(screen.getAllByRole('listitem')).toHaveLength(3 + 8);
    expect(botao('Ver as 25 vantagens')).toBeTruthy();
    const busca = screen.getByRole('searchbox', { name: 'Buscar vantagem' });
    fireEvent.input(busca, { target: { value: 'visao' } });
    expect(screen.getByText('Visão Noturna')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(3 + 1);
    fireEvent.input(busca, { target: { value: 'x' } });
    expect(screen.getByText('Nenhuma vantagem com “x”')).toBeTruthy();
  });

  it('lista que cai para 8 perde o campo e a busca junto', async () => {
    const { tela } = await montar({ vantagens: lidas(muitas.slice(0, 9)) });
    tocar('Vantagens (9)');
    fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar vantagem' }), { target: { value: 'Vantagem 9' } });
    expect(screen.getAllByRole('listitem')).toHaveLength(3 + 1);
    await tela.rerender({ inputs: { vantagens: lidas(muitas.slice(0, 8)) }, partialUpdate: true });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(3 + 8);
  });

  it('Insólitus em texto; a descrição abre inteira e leitura nova não fecha', async () => {
    const dom = vantagem(1, { tipo: 'INSOLITUS', nivel: 2, nivelMaximo: 5, descricao: 'Enxerga no escuro.\nAté 30 m.' });
    const { tela } = await montar({ vantagens: lidas([dom]) });
    tocar('Vantagens (1)');
    const item = botao(/^Vantagem 1/);
    expect(item.textContent).toContain('Nível 2 de 5 · Insólitus · Enxerga no escuro.');
    expect(item.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(item);
    expect(item.getAttribute('aria-expanded')).toBe('true');
    expect(item.textContent).not.toContain('Enxerga');
    await tela.rerender({ inputs: { vantagens: lidas([{ ...dom, nivel: 3 }]) }, partialUpdate: true });
    expect(screen.getByText(/Até 30 m\./).textContent).toContain('Enxerga no escuro.\nAté 30 m.');
    expect(botao(/^Vantagem 1/).getAttribute('aria-expanded')).toBe('true');
  });
});
