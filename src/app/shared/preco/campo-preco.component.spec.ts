import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Component } from '@angular/core';
import { fireEvent } from '@testing-library/angular';
import { afterEach, describe, expect, it } from 'vitest';
import { MoedaConfig } from '@core/models/moeda-config.model';
import { CampoPrecoComponent } from './campo-preco.component';
import { doJogo, moeda, registrarPreco } from './moedas.testing';

registrarPreco();

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, CampoPrecoComponent],
  template: `<app-campo-preco inputId="valor" rotulo="Valor" [moedas]="moedas" [formControl]="controle" />`,
})
class Tela {
  moedas: MoedaConfig[] = [];
  controle = new FormControl<number | null>(null);
}

async function abrir(valor: number | null, moedas: MoedaConfig[]) {
  const fixture = TestBed.createComponent(Tela);
  fixture.componentInstance.moedas = moedas;
  fixture.componentInstance.controle.setValue(valor);
  const atualizar = async () => {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
  const el = fixture.nativeElement as HTMLElement;
  const campos = () =>
    Object.fromEntries(
      [...el.querySelectorAll('input')].map((i) => [
        el.querySelector(`label[for="${i.id}"]`)!.textContent!.trim(),
        i.value,
      ]),
    );
  const digitar = async (rotulo: string, texto: string) => {
    const id = [...el.querySelectorAll('label')].find((l) => l.textContent!.trim() === rotulo)!.htmlFor;
    fireEvent.input(el.querySelector(`#${id}`)!, { target: { value: texto } });
    await atualizar();
  };
  const erro = () => el.querySelector('[role="alert"]')?.textContent?.trim() ?? '';
  return { el, tela: fixture.componentInstance, controle: fixture.componentInstance.controle, campos, digitar, erro, atualizar };
}

describe('CampoPrecoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([
    ['Bronze', 12_505_003, { Joia: '1', Ouro: '250', Prata: '50', Bronze: '3' }],
    ['Prata', 1250, { Joia: '', Ouro: '12', Prata: '50' }],
    ['Ouro', 5250, { Joia: '5', Ouro: '250' }],
  ])('jogo com preço em %s: um campo por moeda, sem as menores que a do catálogo', async (marcada, valor, esperado) => {
    const { campos, controle } = await abrir(valor, doJogo(marcada));
    expect(campos()).toEqual(esperado);
    expect(Object.keys(campos())).toEqual(Object.keys(esperado));
    expect(controle.value).toBe(valor);
    expect(controle.dirty).toBe(false);
  });

  it.each(['Bronze', 'Prata', 'Ouro'])('em %s, redigitar o que está na tela dá o mesmo número', async (marcada) => {
    for (const valor of [0, 1, 99, 100, 101, 1250, 999_999, 50_000_001, 2_147_483_647]) {
      const { campos, digitar, controle } = await abrir(valor, doJogo(marcada));
      for (const [rotulo, texto] of Object.entries(campos())) await digitar(rotulo, texto);
      expect(controle.value).toBe(valor);
      expect(controle.valid).toBe(true);
    }
  });

  it('tudo vazio é sem preço; zero digitado é preço zero', async () => {
    const { digitar, controle } = await abrir(50, doJogo('Prata'));
    await digitar('Prata', '');
    expect(controle.value).toBeNull();
    await digitar('Prata', '0');
    expect(controle.value).toBe(0);
  });

  it('preço zero gravado aparece como 0 na moeda do catálogo', async () => {
    expect((await abrir(0, doJogo('Prata'))).campos()).toEqual({ Joia: '', Ouro: '', Prata: '0' });
  });

  it('250 Prata vale 2 Ouro e 50 Prata, sem erro e sem mexer no que foi digitado', async () => {
    const { digitar, controle, campos, erro } = await abrir(null, doJogo('Bronze'));
    await digitar('Prata', '250');
    expect(controle.value).toBe(25_000);
    expect(campos()).toEqual({ Joia: '', Ouro: '', Prata: '250', Bronze: '' });
    expect(erro()).toBe('');
  });

  it('acima do limite avisa em moedas e deixa o formulário inválido; voltar atrás limpa', async () => {
    const { digitar, controle, erro } = await abrir(null, doJogo('Bronze'));
    await digitar('Joia', '215');
    expect(erro()).toBe('O preço máximo é 214 Joia, 748 Ouro, 36 Prata e 47 Bronze.');
    expect(controle.invalid).toBe(true);
    await digitar('Joia', '99999999999999999999');
    expect(erro()).toContain('O preço máximo é');
    await digitar('Joia', '214');
    expect(erro()).toBe('');
    expect(controle.value).toBe(2_140_000_000);
    expect(controle.valid).toBe(true);
  });

  it('número quebrado é recusado, marca só o campo errado e fica na tela', async () => {
    const { el, digitar, controle, campos, erro } = await abrir(1250, doJogo('Prata'));
    await digitar('Ouro', '2,5');
    expect(erro()).toContain('Use número inteiro, sem vírgula');
    expect(controle.invalid).toBe(true);
    expect(campos()['Ouro']).toBe('2,5');
    expect([...el.querySelectorAll('[aria-invalid="true"]')]).toHaveLength(1);
  });

  it('campo único sem moeda marcada, ou quando ela não tem valor fixo', async () => {
    expect((await abrir(1250, doJogo('nenhuma'))).campos()).toEqual({ Valor: '1.250' });
    expect((await abrir(1250, [moeda(1, 'Ficha', null, true), moeda(2, 'Ouro', 100)])).campos()).toEqual({ 'Valor (Ficha)': '1.250' });
  });

  it('a maior moeda é a do catálogo: um campo só, com o nome dela', async () => {
    expect((await abrir(3, doJogo('Joia'))).campos()).toEqual({ 'Valor (Joia)': '3' });
  });

  it('nomes trocados, e a moeda sem valor fixo fica de fora', async () => {
    const { campos } = await abrir(203, [moeda(1, 'Tostão', 1, true), moeda(2, 'Real do Rei', 100), moeda(3, 'Favor', null)]);
    expect(campos()).toEqual({ 'Real do Rei': '2', Tostão: '3' });
  });

  it('as moedas chegam depois do item: o número se divide e não muda', async () => {
    const { tela, controle, campos, atualizar } = await abrir(1250, []);
    expect(campos()).toEqual({ Valor: '1.250' });
    tela.moedas = doJogo('Prata');
    await atualizar();
    expect(campos()).toEqual({ Joia: '', Ouro: '12', Prata: '50' });
    expect(controle.value).toBe(1250);
    expect(controle.dirty).toBe(false);
  });

  it('outro item no mesmo campo limpa o erro do anterior', async () => {
    const { digitar, controle, campos, erro, atualizar } = await abrir(50, doJogo('Prata'));
    await digitar('Prata', '1,5');
    controle.setValue(50);
    await atualizar();
    expect(campos()['Prata']).toBe('50');
    expect(erro()).toBe('');
    expect(controle.valid).toBe(true);
  });

  describe('moedas relidas com o formulário aberto', () => {
    /** 1 Ouro passa de 100 para 1000 Prata */
    const antes = () => [moeda(1, 'Prata', 1, true), moeda(2, 'Ouro', 100)];
    const depois = () => [moeda(1, 'Prata', 1, true), moeda(2, 'Ouro', 1000)];

    it('o que já foi digitado fica e vale pela relação nova', async () => {
      const { tela, controle, campos, digitar, atualizar } = await abrir(null, antes());
      await digitar('Ouro', '2');
      tela.moedas = depois();
      await atualizar();
      expect(campos()).toEqual({ Ouro: '2', Prata: '' });
      expect(controle.value).toBe(2000);
    });

    it('texto recusado continua na tela e o formulário, inválido', async () => {
      const { tela, controle, campos, digitar, atualizar } = await abrir(50, antes());
      await digitar('Ouro', '1,5');
      tela.moedas = depois();
      await atualizar();
      expect(campos()['Ouro']).toBe('1,5');
      expect(controle.invalid).toBe(true);
    });

    it('sem ter digitado, o preço gravado é o mesmo número', async () => {
      const { tela, controle, campos, atualizar } = await abrir(1250, antes());
      tela.moedas = depois();
      await atualizar();
      expect(campos()).toEqual({ Ouro: '1', Prata: '250' });
      expect(controle.value).toBe(1250);
      expect(controle.dirty).toBe(false);
    });
  });

  it('teclado numérico em todos os campos, num grupo com nome', async () => {
    const { el } = await abrir(null, doJogo('Bronze'));
    expect([...el.querySelectorAll('input')].map((i) => i.inputMode || i.getAttribute('inputmode'))).toEqual(Array(4).fill('numeric'));
    const grupo = el.querySelector('[role="group"]')!;
    expect(el.querySelector(`#${grupo.getAttribute('aria-labelledby')}`)!.textContent!.trim()).toBe('Valor');
  });
});
