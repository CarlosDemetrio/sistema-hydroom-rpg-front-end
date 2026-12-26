import { Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';
import { AdminLayoutComponent } from './admin-layout.component';
import { HeaderComponent } from './header.component';
import { ContextService } from '@core/services/context.service';

@Component({ selector: 'app-header', template: '' })
class CabecalhoStub {
  // Decorator: o Vitest compila em JIT e não reconhece input().
  @Input() mostrarMenu = true;
}

// As abas observam o próprio tamanho, e o jsdom não tem ResizeObserver
globalThis.ResizeObserver ??= class {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
};

describe('AdminLayoutComponent', () => {
  async function abrir(temJogo: boolean) {
    const contexto = { temJogoParaVoltar: signal(temJogo), voltarAoJogo: vi.fn() };
    TestBed.overrideComponent(AdminLayoutComponent, {
      remove: { imports: [HeaderComponent] },
      add: { imports: [CabecalhoStub] },
    });
    await render(AdminLayoutComponent, {
      providers: [provideRouter([]), { provide: ContextService, useValue: contexto }],
    });
    return contexto;
  }

  it('identifica a área de administração', async () => {
    await abrir(true);

    const faixa = screen.getByRole('banner', { name: 'Área de administração' });
    expect(faixa.textContent).toContain('Painel de Administração');
    // sem a segunda etiqueta: o topo já diz que é administrador
    expect(faixa.querySelector('p-tag')).toBeNull();
  });

  it.each([[true, 'Voltar ao jogo'], [false, 'Ver jogos']])(
    'tem saída visível em qualquer largura (com jogo: %s)', async (temJogo, texto) => {
      const contexto = await abrir(temJogo);
      const botao = screen.getByRole('button', { name: texto });
      for (let e: HTMLElement | null = botao; e; e = e.parentElement) {
        expect(e.classList.contains('hidden')).toBe(false);
      }

      fireEvent.click(botao);

      expect(contexto.voltarAoJogo).toHaveBeenCalledOnce();
    });

  it('leva às telas da administração pelas abas', async () => {
    await abrir(true);
    expect(screen.getAllByRole('tab').map((aba) => aba.textContent?.trim())).toEqual(['Usuários', 'Conexões de IA']);
  });
});
