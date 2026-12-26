import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { DetalheCadastroComponent } from './detalhe-cadastro.component';

const imagem = (n: number) => ({ url: `/img/${n}`, urlMiniatura: `/img/${n}/mini` });

function montar(entradas: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(DetalheCadastroComponent);
  const definir = (valores: Record<string, unknown>) => {
    for (const [nome, valor] of Object.entries(valores)) setInput(fixture.componentInstance, nome, valor);
    fixture.detectChanges();
  };
  definir({ nome: 'Elfo', ...entradas });
  const el = fixture.nativeElement as HTMLElement;
  return { el, definir, img: () => el.querySelector('img') };
}

describe('DetalheCadastroComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('mostra a imagem, com o nome como texto alternativo, e a descrição', () => {
    const { el, img } = montar({ imagem: imagem(1), descricao: 'Vive nas florestas' });
    expect(img()!.getAttribute('src')).toBe('/img/1');
    expect(img()!.getAttribute('alt')).toBe('Elfo');
    expect(img()!.getAttribute('loading')).toBe('lazy');
    expect(el.textContent).toContain('Vive nas florestas');
    expect(el.style.display).toBe('');
  });

  it('sem imagem não há <img>', () => {
    const { el, img } = montar({ descricao: 'Só texto' });
    expect(img()).toBeNull();
    expect(el.textContent).toContain('Só texto');
  });

  it('sem imagem e sem descrição não desenha nada nem ocupa espaço', () => {
    const { el } = montar({ imagem: null, descricao: '' });
    expect(el.children.length).toBe(0);
    expect(el.textContent!.trim()).toBe('');
    expect(el.style.display).toBe('none');
  });

  it('erro de carga esconde a imagem; imagem nova volta a mostrar', () => {
    const { el, definir, img } = montar({ imagem: imagem(1) });
    img()!.dispatchEvent(new Event('error'));
    definir({});
    expect(img()).toBeNull();
    expect(el.style.display).toBe('none');
    definir({ imagem: imagem(2) });
    expect(img()!.getAttribute('src')).toBe('/img/2');
  });
});

describe('DetalheCadastroComponent: descrição longa (FE-203)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('longa recolhe e abre', () => {
    const { el, definir } = montar({ descricao: 'a'.repeat(301) });
    const botao = () => el.querySelector('button')!;
    expect(el.querySelector('p')!.classList).toContain('recolhida');
    expect(botao().textContent).toContain('Ler tudo');
    botao().click();
    definir({});
    expect(el.querySelector('p')!.classList).not.toContain('recolhida');
    expect(botao().textContent).toContain('Ler menos');
  });

  it('curta não tem botão', () => {
    const { el } = montar({ descricao: 'a'.repeat(300) });
    expect(el.querySelector('button')).toBeNull();
    expect(el.querySelector('p')!.classList).not.toContain('recolhida');
  });
});
