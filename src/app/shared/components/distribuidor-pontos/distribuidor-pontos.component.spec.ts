import { render, screen, fireEvent } from '@testing-library/angular';

import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { signal } from '@angular/core';
import { DistribuidorPontosComponent, ItemDistribuivel } from './distribuidor-pontos.component';
import { setInput } from './signal-inputs.testing';

const item = (id: number, extra: Partial<ItemDistribuivel> = {}): ItemDistribuivel => ({
  id, nome: `Item ${id}`, valor: 0, minimo: 0, fixo: 0, ...extra,
});

/** Faz o papel do pai: aplica o que foi emitido e recalcula o saldo */
async function montar(
  itens: ItemDistribuivel[],
  { total = 40, teto = 50 as number | null, semLimite = false, celular = false } = {},
) {
  const resultado = await render(DistribuidorPontosComponent, {
    detectChangesOnRender: false,
    providers: [{ provide: TelaCelular, useValue: { celular: signal(celular) } }],
  });
  const { fixture } = resultado;
  const comp = fixture.componentInstance;
  let atuais = itens;
  const aplicar = () => {
    setInput(comp, 'itens', atuais);
    setInput(comp, 'restantes', total - atuais.reduce((s, i) => s + i.valor + i.fixo, 0));
    fixture.detectChanges();
  };
  setInput(comp, 'teto', teto);
  setInput(comp, 'semLimite', semLimite);
  comp.mudou.subscribe((mudancas) => {
    atuais = atuais.map((i) => ({ ...i, valor: mudancas.find((m) => m.id === i.id)?.valor ?? i.valor }));
    aplicar();
  });
  aplicar();
  await fixture.whenStable();

  const campo = (nome: string) => screen.getByRole('spinbutton', { name: nome }) as HTMLInputElement;
  const digitar = async (nome: string, texto: string) => {
    const input = campo(nome);
    fireEvent.focus(input);
    input.value = texto;
    fireEvent.blur(input);
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const tocar = async (nome: string) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { ...resultado, comp, campo, digitar, tocar, valores: () => atuais.map((i) => i.valor) };
}

const botao = (nome: string) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;

describe('DistribuidorPontosComponent', () => {
  it('digitar 25 com 40 livres e teto 50 grava 25 de uma vez', async () => {
    const t = await montar([item(1)]);

    await t.digitar('Item 1', '25');

    expect(t.valores()).toEqual([25]);
  });

  it('digitar 90 vira 40 e mostra o máximo', async () => {
    const t = await montar([item(1)]);

    await t.digitar('Item 1', '90');

    expect(t.valores()).toEqual([40]);
    expect(t.campo('Item 1').value).toBe('40');
    expect(screen.getByText('Máximo aqui: 40')).toBeTruthy();
  });

  it('já no máximo, digitar acima volta o campo para o máximo', async () => {
    const t = await montar([item(1, { valor: 40 })]);

    await t.digitar('Item 1', '90');

    expect(t.valores()).toEqual([40]);
    expect(t.campo('Item 1').value).toBe('40');
  });

  it('com o fixo de 3 e teto 10, a base para em 7', async () => {
    const t = await montar([item(1, { fixo: 3 })], { total: 40, teto: 10 });

    await t.digitar('Item 1', '20');

    expect(t.valores()).toEqual([7]);
    expect(botao('Aumentar Item 1').disabled).toBe(true);
  });

  it('valor já acima do teto não é cortado sozinho', async () => {
    const t = await montar([item(1, { valor: 9 })], { total: 9, teto: 5 });

    await t.digitar('Item 1', '9');

    expect(t.valores()).toEqual([9]);
    expect(botao('Aumentar Item 1').disabled).toBe(true);
    expect(botao('Diminuir Item 1').disabled).toBe(false);
  });

  it('+ e − somam e tiram um, parando no saldo e no mínimo', async () => {
    const t = await montar([item(1)], { total: 1 });

    expect(botao('Diminuir Item 1').disabled).toBe(true);
    await t.tocar('Aumentar Item 1');
    expect(t.valores()).toEqual([1]);
    expect(botao('Aumentar Item 1').disabled).toBe(true);
    await t.tocar('Diminuir Item 1');
    expect(t.valores()).toEqual([0]);
  });

  it('"Dividir" reparte 10 pontos entre 7 itens zerados: 2,2,2,1,1,1,1', async () => {
    const t = await montar([1, 2, 3, 4, 5, 6, 7].map((n) => item(n)), { total: 10 });

    await t.tocar('Dividir o que sobra por igual');

    expect(t.valores()).toEqual([2, 2, 2, 1, 1, 1, 1]);
  });

  it('"Dividir" respeita o teto e "Zerar" volta ao mínimo', async () => {
    const t = await montar([item(1, { fixo: 2 }), item(2)], { total: 12, teto: 3 });

    await t.tocar('Dividir o que sobra por igual');
    expect(t.valores()).toEqual([1, 3]);

    await t.tocar('Zerar');
    expect(t.valores()).toEqual([0, 0]);
  });

  it('sem saldo, o "+" desliga e o motivo está escrito', async () => {
    const t = await montar([item(1, { valor: 10 })], { total: 10 });
    const mais = screen.getByRole('button', { name: /^Aumentar/ }) as HTMLButtonElement;

    expect(mais.disabled).toBe(true);
    const motivo = screen.getByText('Sem pontos para aumentar. Para subir um, diminua outro.');
    expect(mais.getAttribute('aria-describedby')).toContain(motivo.id);
    expect(t).toBeTruthy();
  });

  it('no teto, a linha diz o limite', async () => {
    await montar([item(1, { valor: 10 })], { total: 40, teto: 10 });

    expect((screen.getByRole('button', { name: /^Aumentar/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('No limite: 10.')).toBeTruthy();
  });

  it('quem passou do total só diminui', async () => {
    await montar([item(1, { valor: 13 })], { total: 10 });

    expect((screen.getByRole('button', { name: /^Aumentar/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /^Diminuir/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText('Passou do total: agora só dá para diminuir.')).toBeTruthy();
  });

  it('passou do total e nada pode descer: diz que é com o Mestre', async () => {
    await montar([item(1, { valor: 13, minimo: 13, soSobe: true })], { total: 10 });
    expect(screen.getByText('Neste jogo, só o Mestre tira pontos já distribuídos.')).toBeTruthy();
    expect(screen.queryByText(/só dá para diminuir/)).toBeNull();
  });

  it('sem limite (NPC) passa do saldo e do teto sem travar', async () => {
    const t = await montar([item(1)], { total: 10, teto: 10, semLimite: true });

    await t.digitar('Item 1', '80');

    expect(t.valores()).toEqual([80]);
    expect(botao('Aumentar Item 1').disabled).toBe(false);
    expect(screen.queryByText(/Máximo aqui/)).toBeNull();
  });

  it('com até 10 itens não tem busca', async () => {
    await montar([item(1)]);

    expect(screen.queryByRole('textbox', { name: 'Buscar pelo nome' })).toBeNull();
  });

  it('com mais de 10, busca sem ligar para acento e maiúscula', async () => {
    const t = await montar([item(1, { nome: 'Força' }), ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => item(n))]);
    const busca = screen.getByRole('textbox', { name: 'Buscar pelo nome' });
    fireEvent.input(busca, { target: { value: 'forca' } });
    t.fixture.detectChanges();

    expect(screen.getByText('Força')).toBeTruthy();
    expect(screen.queryByText('Item 2')).toBeNull();

    fireEvent.input(busca, { target: { value: 'zzz' } });
    t.fixture.detectChanges();
    expect(screen.getByText('Nenhum resultado com esse nome.')).toBeTruthy();
    await t.tocar('Limpar busca');
    expect(screen.getByText('Item 2')).toBeTruthy();
  });

  it('com grupos, o cabeçalho mostra quantos itens e quantos pontos usados', async () => {
    await montar([
      item(1, { grupo: 'Físicas', valor: 2 }),
      item(2, { grupo: 'Físicas', valor: 1 }),
      item(3, { grupo: 'Mentais' }),
    ]);

    expect(screen.getByText('Físicas (2)')).toBeTruthy();
    expect(screen.getByText('Mentais (1)')).toBeTruthy();
    // o leitor de tela lê o texto; o número solto do selo fica fora
    expect(screen.getByText('3 pontos usados em Físicas').classList).toContain('p-hidden-accessible');
    expect(screen.getByText('0 pontos usados em Mentais')).toBeTruthy();
    expect(document.querySelector('p-badge')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('mostra sigla e detalhe da linha', async () => {
    await montar([item(1, { nome: 'Força', sigla: 'FOR', detalhe: 'Outros bônus +5' })]);

    expect(screen.getByText('(FOR)')).toBeTruthy();
    expect(screen.getByText('Outros bônus +5')).toBeTruthy();
  });

  it('ação desabilitada diz o motivo em texto', async () => {
    await montar([item(1, { valor: 2 })], { total: 2 });
    expect(botao('Dividir o que sobra por igual').disabled).toBe(true);
    expect(screen.getByText('Não há pontos sobrando para dividir.')).toBeTruthy();
  });

  it('com todos no limite, diz que não há o que dividir nem zerar', async () => {
    await montar([item(1, { fixo: 3 })], { total: 10, teto: 3 });
    expect(botao('Dividir o que sobra por igual').disabled).toBe(true);
    expect(screen.getByText('Todos já estão no limite.')).toBeTruthy();
    expect(botao('Zerar').disabled).toBe(true);
    expect(screen.getByText('Nada para zerar.')).toBeTruthy();
  });

  it('depois de "Zerar", "Desfazer" devolve os números', async () => {
    const t = await montar([item(1, { valor: 4 }), item(2, { valor: 2 })], { total: 10 });
    const desfazer = () => screen.queryByRole('button', { name: 'Desfazer' });
    expect(desfazer()).toBeNull();

    await t.tocar('Zerar');
    await t.tocar('Desfazer');

    expect(t.valores()).toEqual([4, 2]);
    expect(desfazer()).toBeNull();
  });

  it('mexer depois de zerar retira o "Desfazer", para não apagar o que veio depois', async () => {
    const t = await montar([item(1, { valor: 4 })], { total: 10 });

    await t.tocar('Zerar');
    await t.tocar('Aumentar Item 1');

    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  });

  it('no celular, Dividir e Zerar ficam só na barra de quem hospeda', async () => {
    await montar([item(1, { valor: 2 })], { celular: true });

    expect(screen.queryByRole('button', { name: 'Dividir o que sobra por igual' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zerar' })).toBeNull();
    expect(screen.queryByText('Nada para zerar.')).toBeNull();
  });

  describe('tecla a tecla', () => {
    async function editar(valor: number) {
      const t = await montar([item(1, { valor })]);
      const campo = t.campo('Item 1');
      const atualizar = async () => {
        t.fixture.detectChanges();
        await t.fixture.whenStable();
      };
      fireEvent.focus(campo);
      // O foco seleciona tudo no quadro seguinte; aqui a pessoa já tocou no fim do número
      await new Promise((r) => setTimeout(r));
      campo.setSelectionRange(campo.value.length, campo.value.length);
      const apagar = async () => {
        fireEvent.keyDown(campo, { key: 'Backspace', code: 'Backspace', which: 8, keyCode: 8 });
        await atualizar();
      };
      const teclar = async (tecla: string) => {
        const code = tecla.charCodeAt(0);
        fireEvent.keyPress(campo, { key: tecla, which: code, keyCode: code, charCode: code });
        await atualizar();
      };
      const sair = async () => {
        fireEvent.blur(campo);
        await atualizar();
      };
      return { ...t, campo, apagar, teclar, sair };
    }

    it('apagar o 3 e digitar 5 fica 5, sem virar o máximo', async () => {
      const t = await editar(3);

      await t.apagar();
      expect(t.campo.value).toBe('');
      expect(t.valores()).toEqual([3]);
      await t.teclar('5');

      expect(t.campo.value).toBe('5');
      expect(t.valores()).toEqual([5]);
      expect(screen.queryByText(/Máximo aqui/)).toBeNull();
    });

    it('sair com o campo vazio devolve o número que valia', async () => {
      const t = await editar(3);

      await t.apagar();
      await t.sair();

      expect(t.campo.value).toBe('3');
      expect(t.valores()).toEqual([3]);
    });

    it('depois de devolvido, digitar de novo continua valendo', async () => {
      const t = await editar(3);
      await t.apagar();
      await t.sair();

      fireEvent.focus(t.campo);
      await new Promise((r) => setTimeout(r));
      await t.teclar('8');

      expect(t.valores()).toEqual([8]);
    });
  });
});

describe('DistribuidorPontosComponent com teto do item', () => {
  const travado = item(2, { teto: 0, avisos: ['Requer Agilidade 10 (tem 7).'] });

  it('não sobe por botão nem digitação, e mostra o aviso', async () => {
    const t = await montar([item(1), travado]);

    expect(botao('Aumentar Item 2').disabled).toBe(true);
    expect(botao('Aumentar Item 2').getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText('Requer Agilidade 10 (tem 7).')).toBeTruthy();
    await t.digitar('Item 2', '5');
    expect(t.valores()).toEqual([0, 0]);
  });

  it('"Dividir" dá o saldo aos outros', async () => {
    const t = await montar([item(1), travado, item(3)], { total: 6 });

    await t.tocar('Dividir o que sobra por igual');

    expect(t.valores()).toEqual([3, 0, 3]);
  });

  it('quando só sobram os travados, diz por quê', async () => {
    await montar([item(1, { valor: 2 }), travado], { teto: 2 });

    expect(screen.getByText('As que faltam têm exigência não cumprida.')).toBeTruthy();
  });
});
