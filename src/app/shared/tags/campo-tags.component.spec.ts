import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { fireEvent, render } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';
import { CampoTagsComponent } from './campo-tags.component';
import { registrarTags } from './tags.testing';

registrarTags();

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, CampoTagsComponent],
  template: `<form (submit)="enviar($event)">
    <app-campo-tags inputId="t" [formControl]="tags" [sugestoes]="sugestoes" ajudaTexto="Só o Mestre vê." />
  </form>`,
})
class Hospedeiro {
  tags = new FormControl<string[]>([], { nonNullable: true });
  sugestoes = ['Cidade X', 'Porto'];
  enviar = vi.fn((e: Event) => e.preventDefault());
}

async function montar(valor: string[] = []) {
  const r = await render(Hospedeiro);
  const host = r.fixture.componentInstance;
  const atualizar = async () => {
    r.fixture.detectChanges();
    await r.fixture.whenStable();
    r.fixture.detectChanges();
  };
  host.tags.setValue(valor);
  await atualizar();
  const el = r.fixture.nativeElement as HTMLElement;
  const input = () => el.querySelector<HTMLInputElement>('input#t')!;
  const digitar = async (texto: string) => {
    fireEvent.focus(input());
    fireEvent.input(input(), { target: { value: texto } });
    await atualizar();
  };
  const sugestoes = () => [...el.querySelectorAll('[data-testid="sugestao"]')].map((b) => b.textContent!.trim());
  return { ...r, host, el, input, digitar, sugestoes, atualizar };
}

describe('CampoTagsComponent', () => {
  it('Enter cria a tag, limpa a caixa e não envia o formulário', async () => {
    const t = await montar();
    await t.digitar('cidade x');
    const passou = fireEvent.keyDown(t.input(), { key: 'Enter', code: 'Enter' });
    await t.atualizar();
    expect(t.host.tags.value).toEqual(['cidade x']);
    expect(t.input().value).toBe('');
    expect(passou).toBe(false);
  });

  it('vírgula cria a tag', async () => {
    const t = await montar();
    await t.digitar('porto');
    fireEvent.keyDown(t.input(), { key: ',', code: 'Comma' });
    await t.atualizar();
    expect(t.host.tags.value).toEqual(['porto']);
  });

  it('sair do campo cria a tag; vírgula que o teclado não avisou também separa', async () => {
    const t = await montar();
    await t.digitar('porto, cais');
    fireEvent.blur(t.input());
    await t.atualizar();
    expect(t.host.tags.value).toEqual(['porto', 'cais']);
  });

  it('tocar na sugestão com "cid" digitado cria só "Cidade X" e a sugestão some', async () => {
    const t = await montar();
    await t.digitar('cid');
    expect(t.sugestoes()).toEqual(['Cidade X']);
    const botao = t.el.querySelector<HTMLButtonElement>('[data-testid="sugestao"] button')!;
    expect(fireEvent.pointerDown(botao)).toBe(false);
    botao.click();
    await t.atualizar();
    expect(t.host.tags.value).toEqual(['Cidade X']);
    expect(t.input().value).toBe('');
    expect(t.sugestoes()).toEqual(['Porto']);
  });

  it('a 21ª não entra e avisa', async () => {
    const vinte = Array.from({ length: 20 }, (_, i) => `t${i}`);
    const t = await montar(vinte);
    await t.digitar('mais');
    fireEvent.keyDown(t.input(), { key: 'Enter', code: 'Enter' });
    await t.atualizar();
    expect(t.host.tags.value).toEqual(vinte);
    expect(t.el.textContent).toContain('Use no máximo 20 tags.');
    expect(t.el.textContent).toContain('Só o Mestre vê.');
  });
});
