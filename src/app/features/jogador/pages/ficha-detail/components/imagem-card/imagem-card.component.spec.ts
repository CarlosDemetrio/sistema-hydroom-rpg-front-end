import { TestBed } from '@angular/core/testing';
import { ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { vi, describe, it, expect } from 'vitest';
import { ImagemCardComponent } from './imagem-card.component';
import { FichaImagem } from '@core/models/ficha-imagem.model';

function setSignalInput<T>(component: unknown, nome: string, valor: T): void {
  const fn = (component as Record<string, unknown>)[nome] as Record<symbol, unknown>;
  const node = fn[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: T) => void };
  node.applyValueToInputSignal(node, valor);
}

const URL = '/api/v1/fichas/42/imagens/1/arquivo';
const imagem: FichaImagem = {
  id: 1,
  fichaId: 42,
  url: URL,
  urlMiniatura: `${URL}?tamanho=miniatura`,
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
  it('marca a imagem que os jogadores não veem', () => {
    const { el, fixture, c } = montar();
    expect(el.textContent).not.toContain('Só para o Mestre');

    setSignalInput(c, 'imagem', { ...imagem, soDoMestre: true });
    fixture.detectChanges();

    expect(el.textContent).toContain('Só para o Mestre');
  });

  it('a lista mostra a miniatura, pelo endereco que veio do servidor', () => {
    const img = montar().el.querySelector('img')!;

    expect(img.getAttribute('src')).toBe(`${URL}?tamanho=miniatura`);
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('width')).toBe('400');
    expect(img.getAttribute('height')).toBe('400');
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
