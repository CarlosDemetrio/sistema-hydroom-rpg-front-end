import { TestBed } from '@angular/core/testing';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { vi, describe, it, expect } from 'vitest';
import { ImagemCardComponent } from './imagem-card.component';
import { urlAmpliada, urlMiniatura } from './imagem-url';
import { FichaImagem } from '@core/models/ficha-imagem.model';

function setSignalInput<T>(component: unknown, nome: string, valor: T): void {
  const fn = (component as Record<string, unknown>)[nome] as Record<symbol, unknown>;
  const node = fn[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: T) => void };
  node.applyValueToInputSignal(node, valor);
}

const URL = 'https://res.cloudinary.com/demo/image/upload/v1/retrato.jpg';
const imagem: FichaImagem = {
  id: 1,
  fichaId: 42,
  urlCloudinary: URL,
  publicId: 'p',
  titulo: 'Aldric',
  tipoImagem: 'GALERIA',
  ordemExibicao: 0,
  dataCriacao: '',
  dataUltimaAtualizacao: '',
};

function montar() {
  const fixture = TestBed.createComponent(ImagemCardComponent);
  setSignalInput(fixture.componentInstance, 'imagem', imagem);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, c: fixture.componentInstance };
}

describe('ImagemCardComponent', () => {
  it('a miniatura usa a URL transformada do Cloudinary', () => {
    const img = montar().el.querySelector('img')!;

    expect(img.getAttribute('src')).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_fill,w_400,h_400/v1/retrato.jpg',
    );
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('width')).toBe('400');
    expect(img.getAttribute('height')).toBe('400');
  });

  it('a ampliada limita a largura; outro host nao muda', () => {
    expect(urlAmpliada(URL)).toContain('/upload/f_auto,q_auto,w_1200/v1/');
    expect(urlMiniatura('https://exemplo.com/upload/a.jpg')).toBe('https://exemplo.com/upload/a.jpg');
    expect(urlMiniatura('nao-e-url')).toBe('nao-e-url');
  });

  it('a imagem inteira e um botao que abre; nao ha excluir por cima', () => {
    const { el, c } = montar();
    const abrir = vi.fn();
    c.expandir.subscribe(abrir);

    const botoes = el.querySelectorAll('button');
    expect(botoes.length).toBe(1);
    botoes[0].click();

    expect(abrir).toHaveBeenCalledWith(imagem);
  });

  it('imagem que nao carrega vira aviso em texto', () => {
    const { el, fixture } = montar();

    el.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(el.textContent).toContain('Imagem indisponível');
  });
});
