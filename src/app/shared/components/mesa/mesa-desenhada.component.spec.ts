import { Component, Input, signal, ɵSIGNAL as SIGNAL } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Jogada, PessoaDaMesa } from '@core/models/mesa.model';
import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { BeiraComponent } from '@shared/components/tema/beira.component';
import { MesaDesenhadaComponent } from './mesa-desenhada.component';
import { MesaStore } from './mesa.store';

/** Em JIT o `setInput` não acha as entradas de sinal */
function por(comp: object, nome: string, valor: unknown): void {
  const no = (comp as Record<string, { [SIGNAL]: { applyValueToInputSignal(n: unknown, v: unknown): void } }>)[nome][SIGNAL];
  no.applyValueToInputSignal(no, valor);
}

/** Em JIT a ligação do pai não chega a uma entrada de sinal do filho */
@Component({ selector: 'app-foto-usuario', template: '' })
class FotoFalsaComponent {
  @Input() nome?: string;
  @Input() foto?: string;
}

@Component({ selector: 'app-beira', template: '' })
class BeiraFalsaComponent {}

const pessoa = (nome: string, extra: Partial<PessoaDaMesa> = {}): PessoaDaMesa =>
  ({ nome, mestre: false, eu: false, fora: false, ...extra });

describe('MesaDesenhadaComponent', () => {
  const atual = signal<Jogada | null>(null);
  const pousou = signal(false);
  let fixture: ComponentFixture<MesaDesenhadaComponent>;
  let el: HTMLElement;

  function montar(pessoas: PessoaDaMesa[], entradas: Record<string, unknown> = {}) {
    fixture = TestBed.createComponent(MesaDesenhadaComponent);
    el = fixture.nativeElement;
    por(fixture.componentInstance, 'pessoas', pessoas);
    for (const [nome, valor] of Object.entries(entradas)) por(fixture.componentInstance, nome, valor);
    fixture.detectChanges();
  }

  const lugar = (nome: string) =>
    [...el.querySelectorAll('li')].find((li) => li.querySelector('.nome')!.textContent!.trim() === nome)!;
  const situacao = (nome: string) => lugar(nome).querySelector('.situacao')!.textContent!.trim();
  const anel = (nome: string) => lugar(nome).classList.contains('com-anel');
  const viva = (nome: string) => lugar(nome).querySelector('.situacao')!.classList.contains('viva');

  beforeEach(() => {
    atual.set(null);
    pousou.set(false);
    TestBed.configureTestingModule({ providers: [{ provide: MesaStore, useValue: { atual, pousou } }] });
    TestBed.overrideComponent(MesaDesenhadaComponent, {
      remove: { imports: [FotoUsuarioComponent, BeiraComponent] },
      add: { imports: [FotoFalsaComponent, BeiraFalsaComponent] },
    });
  });

  it('cada pessoa no seu lugar da grade, com a imagem do personagem antes da foto da conta', () => {
    montar([
      pessoa('Mestre', { mestre: true, foto: 'conta.png' }),
      pessoa('Bia', { imagem: 'bia.png', foto: 'conta2.png' }),
      pessoa('Duda'),
      pessoa('Nema'),
    ]);
    const grade = [...el.querySelectorAll<HTMLElement>('li')].map((li) => `${[...li.classList].sort().join(' ')} ${li.style.gridRow}`);
    expect(grade).toEqual(['cabeceira lugar 1', 'lugar pe 3', 'esquerda lugar 2', 'direita lugar 2']);
    expect(el.querySelector<HTMLElement>('.lugares')!.style.gridTemplateRows).toContain('repeat(1,');
    const fotos = fixture.debugElement.queryAll(By.directive(FotoFalsaComponent))
      .map((f) => (f.componentInstance as FotoFalsaComponent).foto);
    expect(fotos).toEqual(['conta.png', 'bia.png', undefined, undefined]);
    expect(lugar('Bia').querySelector('[title="Bia"]')).not.toBeNull();
    expect(el.querySelector('ul')!.getAttribute('aria-label')).toBe('Quem está na mesa');
  });

  it('só com cabeceira e pé, os lados não ocupam lugar', () => {
    montar([pessoa('Mestre', { mestre: true }), pessoa('Bia')]);
    expect(el.querySelector('.lugares')!.classList).toContain('sem-lados');
  });

  it('rolando: só enquanto o dado não para', () => {
    atual.set({ id: 'a', quem: 'Bia' } as Jogada);
    montar([pessoa('Bia', { fora: true, querRolar: true }), pessoa('Duda')]);
    expect(situacao('Bia')).toBe('rolando…');
    expect(anel('Bia')).toBe(true);
    expect(viva('Bia')).toBe(true);
    expect(situacao('Duda')).toBe('');

    pousou.set(true);
    fixture.detectChanges();
    expect(situacao('Bia')).toBe('quer rolar');
  });

  it('esperando vale por ficha, e junto com fora guarda a imagem apagada', () => {
    montar([pessoa('Bia', { fichaId: 7, fora: true })], { esperando: new Set([7]) });
    expect(situacao('Bia')).toBe('esperando');
    expect(anel('Bia')).toBe(true);
    expect(lugar('Bia').classList).toContain('fora');
  });

  it('"sua vez" só para quem está neste aparelho', () => {
    montar([pessoa('Bia', { eu: true }), pessoa('Duda')], { minhaVez: true });
    expect(situacao('Bia')).toBe('sua vez');
    expect(anel('Bia')).toBe(true);
    expect(situacao('Duda')).toBe('');
  });

  it('quer rolar, fora agora e você: palavra sem anel', () => {
    montar([
      pessoa('Bia', { querRolar: true, fora: true }),
      pessoa('Duda', { fora: true, eu: true }),
      pessoa('Nema', { eu: true }),
    ]);
    expect([situacao('Bia'), situacao('Duda'), situacao('Nema')]).toEqual(['quer rolar', 'fora agora', 'você']);
    expect([anel('Bia'), anel('Duda'), anel('Nema')]).toEqual([false, false, false]);
    expect([viva('Bia'), viva('Duda'), viva('Nema')]).toEqual([true, false, false]);
  });

  it('tocável: botão só para quem tem ficha, e avisa a pessoa certa', () => {
    const bia = pessoa('Bia', { fichaId: 7 });
    montar([pessoa('Mestre', { mestre: true }), bia, pessoa('Duda', { fichaId: 8 })], { tocavel: true });
    const tocados: PessoaDaMesa[] = [];
    fixture.componentInstance.tocar.subscribe((t) => tocados.push(t.pessoa));

    expect(lugar('Mestre').querySelector('button')).toBeNull();
    const botao = lugar('Bia').querySelector('button')!;
    expect(botao.getAttribute('type')).toBe('button');
    expect(botao.getAttribute('aria-haspopup')).toBe('menu');
    botao.click();
    expect(tocados).toEqual([bia]);
  });

  it('não tocável não tem botão', () => {
    montar([pessoa('Bia', { fichaId: 7 })]);
    expect(el.querySelector('button')).toBeNull();
  });
});
