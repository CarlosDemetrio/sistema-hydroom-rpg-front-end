import { Component, Input, ɵSIGNAL as SIGNAL } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';

import { FotoUsuarioComponent } from '@shared/components/foto-usuario/foto-usuario.component';
import { PessoasDaMesaComponent } from './pessoas-da-mesa.component';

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
  @Input() tamanho?: string;
}

describe('PessoasDaMesaComponent', () => {
  it('nome embaixo, imagem do personagem antes da foto da conta, e quem está fora', () => {
    TestBed.overrideComponent(PessoasDaMesaComponent, {
      remove: { imports: [FotoUsuarioComponent] },
      add: { imports: [FotoFalsaComponent] },
    });
    const fixture = TestBed.createComponent(PessoasDaMesaComponent);
    por(fixture.componentInstance, 'pessoas', [
      { nome: 'Mestre', foto: 'conta.png', mestre: true, eu: false, fora: false },
      { nome: 'Bia', imagem: 'bia.png', foto: 'conta2.png', mestre: false, eu: true, fora: true },
    ]);
    fixture.detectChanges();

    const fotos = fixture.debugElement.queryAll(By.directive(FotoFalsaComponent))
      .map((f) => (f.componentInstance as FotoFalsaComponent).foto);
    expect(fotos).toEqual(['conta.png', 'bia.png']);
    const itens = (fixture.nativeElement as HTMLElement).querySelectorAll('li');
    expect(itens[0].textContent).toContain('Mestre');
    expect(itens[0].textContent).not.toContain('fora agora');
    expect(itens[1].textContent).toContain('Bia');
    expect(itens[1].textContent).toContain('fora agora');
    expect(itens[1].querySelector('.apagada')).not.toBeNull();
  });

  it('quem quer rolar tem o aviso embaixo da foto', () => {
    TestBed.overrideComponent(PessoasDaMesaComponent, {
      remove: { imports: [FotoUsuarioComponent] },
      add: { imports: [FotoFalsaComponent] },
    });
    const fixture = TestBed.createComponent(PessoasDaMesaComponent);
    por(fixture.componentInstance, 'pessoas', [
      { nome: 'Bia', mestre: false, eu: false, fora: false, querRolar: true },
      { nome: 'Duda', mestre: false, eu: false, fora: false },
    ]);
    fixture.detectChanges();

    const itens = (fixture.nativeElement as HTMLElement).querySelectorAll('li');
    expect(itens[0].textContent).toContain('quer rolar');
    expect(itens[1].textContent).not.toContain('quer rolar');
  });
});
