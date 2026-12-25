import { TestBed } from '@angular/core/testing';

import { setInput } from '../distribuidor-pontos/signal-inputs.testing';
import { FotoUsuarioComponent } from './foto-usuario.component';

describe('Foto do usuário', () => {
  const montar = (foto?: string | null) => {
    const tela = TestBed.createComponent(FotoUsuarioComponent);
    setInput(tela.componentInstance, 'nome', 'Maria da Silva');
    setInput(tela.componentInstance, 'foto', foto);
    tela.detectChanges();
    const raiz = tela.nativeElement as HTMLElement;
    const img = () => raiz.querySelector('img');
    const texto = () => raiz.textContent!.trim();
    const fundo = () => (raiz.querySelector('p-avatar') as HTMLElement).style.backgroundColor;
    return { tela, img, texto, fundo };
  };

  it('mostra a foto quando há, sem iniciais por cima', () => {
    const t = montar('https://exemplo.test/a.png');
    expect(t.img()?.getAttribute('src')).toBe('https://exemplo.test/a.png');
    expect(t.texto()).toBe('');
    expect(t.fundo()).toBe('transparent');
  });

  it('sem foto, mostra duas iniciais sobre fundo próprio', () => {
    const t = montar(null);
    expect(t.img()).toBeNull();
    expect(t.texto()).toBe('MD');
    expect(t.fundo()).toBe('var(--app-apoio)');
  });

  it('foto que não carrega dá lugar às iniciais, e uma foto nova é tentada', () => {
    const t = montar('https://exemplo.test/quebrada.png');
    t.img()!.dispatchEvent(new Event('error'));
    t.tela.detectChanges();
    expect(t.img()).toBeNull();
    expect(t.texto()).toBe('MD');
    expect(t.fundo()).toBe('var(--app-apoio)');

    setInput(t.tela.componentInstance, 'foto', 'https://exemplo.test/outra.png');
    t.tela.detectChanges();
    expect(t.img()?.getAttribute('src')).toBe('https://exemplo.test/outra.png');
  });

  it.each([['Ana', 'A'], ['Carlos Alberto Rocha', 'CA']])('iniciais de "%s": %s', (nome, esperado) => {
    const t = montar(null);
    setInput(t.tela.componentInstance, 'nome', nome);
    t.tela.detectChanges();
    expect(t.texto()).toBe(esperado);
  });
});
