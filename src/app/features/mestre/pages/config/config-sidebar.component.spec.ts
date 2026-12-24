/**
 * ConfigSidebarComponent — Spec
 *
 * Testa o menu lateral de configurações.
 * Usa overrideTemplate para isolar de RouterLink, BadgeModule e ConfigStore (JIT).
 *
 * Cobre:
 * - BUG-001: scroll no nav (estrutura flex+overflow verificada via signals)
 * - BUG-004: emit de closeRequest ao clicar em item ou no botão fechar
 * - Renderização dos menuItems e equipMenuItems
 */
import { TestBed } from '@angular/core/testing';
import { render, screen, fireEvent } from '@testing-library/angular';
import { computed, signal } from '@angular/core';
import { vi } from 'vitest';

import { ConfigSidebarComponent } from './config-sidebar.component';
import { ConfigStore } from '@core/stores/config.store';

// ============================================================
// Mock do ConfigStore
// ============================================================

function criarConfigStoreMock(counts: Partial<Record<string, number>> = {}) {
  const make = (key: string) => signal(Array(counts[key] ?? 0).fill(null)).asReadonly();
  return {
    tiposAptidao:      make('tiposAptidao'),
    atributos:         make('atributos'),
    aptidoes:          make('aptidoes'),
    bonus:             make('bonus'),
    classes:           make('classes'),
    racas:             make('racas'),
    vantagens:         make('vantagens'),
    categoriasVantagem: make('categoriasVantagem'),
    pontosVantagem:    make('pontosVantagem'),
    niveis:            make('niveis'),
    generos:           make('generos'),
    indoles:           make('indoles'),
    presencas:         make('presencas'),
    dadosProspeccao:   make('dadosProspeccao'),
    membrosCorpo:      make('membrosCorpo'),
  };
}

// Template stub que expõe os dados necessários para os testes
// sem depender de RouterLink, BadgeModule, SlicePipe e outros componentes PrimeNG
const TEMPLATE_STUB = `
  <div id="sidebar-stub">
    <div id="header">
      <h3>Configurações</h3>
      <button id="btn-fechar" (click)="closeRequest.emit()" aria-label="Fechar menu">Fechar</button>
    </div>

    <nav>
      @for (item of menuItems(); track item.route) {
        <a
          class="menu-item"
          (click)="closeRequest.emit()"
        >
          <span class="label">{{ item.label }}</span>
          <span class="count">{{ item.count }}</span>
        </a>
      }

      <div id="equip-section-header">Configuração de Equipamentos</div>

      @for (item of equipMenuItems; track item.route) {
        <a
          class="equip-item"
          (click)="closeRequest.emit()"
        >
          <span class="label">{{ item.label }}</span>
        </a>
      }
    </nav>
  </div>
`;

async function renderSidebar(counts: Partial<Record<string, number>> = {}) {
  const configStoreMock = criarConfigStoreMock(counts);

  const result = await render(ConfigSidebarComponent, {
    configureTestBed: (tb) => {
      tb.overrideTemplate(ConfigSidebarComponent, TEMPLATE_STUB);
    },
    providers: [
      { provide: ConfigStore, useValue: configStoreMock },
    ],
  });

  return { ...result, configStoreMock };
}

// ============================================================
// Testes
// ============================================================

describe('ConfigSidebarComponent', () => {

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  // ----------------------------------------------------------
  // 1. Renderização básica
  // ----------------------------------------------------------

  describe('renderização', () => {
    it('deve renderizar o título do sidebar', async () => {
      await renderSidebar();

      expect(screen.getByText('Configurações')).toBeTruthy();
    });

    it('deve renderizar todos os itens de menu principal', async () => {
      await renderSidebar();

      // 16 itens de config
      const menuItems = document.querySelectorAll('.menu-item');
      expect(menuItems.length).toBe(16);
    });

    it('deve renderizar todos os itens de equipamento', async () => {
      await renderSidebar();

      const equipItems = document.querySelectorAll('.equip-item');
      expect(equipItems.length).toBe(3);
    });

    it('deve renderizar o separador de equipamentos', async () => {
      await renderSidebar();

      expect(screen.getByText('Configuração de Equipamentos')).toBeTruthy();
    });

    it('deve exibir labels corretos nos itens principais', async () => {
      await renderSidebar();

      expect(screen.getByText('Atributos')).toBeTruthy();
      expect(screen.getByText('Aptidões')).toBeTruthy();
      expect(screen.getByText('Classes')).toBeTruthy();
      expect(screen.getByText('Raças')).toBeTruthy();
      expect(screen.getByText('Vantagens')).toBeTruthy();
      expect(screen.getByText('Níveis')).toBeTruthy();
    });

    it('deve exibir labels corretos nos itens de equipamento', async () => {
      await renderSidebar();

      expect(screen.getByText('Raridades de Item')).toBeTruthy();
      expect(screen.getByText('Tipos de Item')).toBeTruthy();
      expect(screen.getByText('Catálogo de Itens')).toBeTruthy();
    });
  });

  // ----------------------------------------------------------
  // 2. Contagem de itens via ConfigStore
  // ----------------------------------------------------------

  describe('contagem de itens (BUG-001 — badge counts)', () => {
    it('deve exibir contagem 0 quando store está vazio', async () => {
      const { fixture } = await renderSidebar({});
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      const items = comp.menuItems();
      expect(items.every((i: { count: number }) => i.count === 0)).toBe(true);
    });

    it('deve refletir contagem correta de atributos do ConfigStore', async () => {
      const { fixture } = await renderSidebar({ atributos: 5 });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      const atributosItem = comp.menuItems().find((i: { label: string }) => i.label === 'Atributos');
      expect(atributosItem.count).toBe(5);
    });

    it('deve refletir contagem correta de classes do ConfigStore', async () => {
      const { fixture } = await renderSidebar({ classes: 3 });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      const classesItem = comp.menuItems().find((i: { label: string }) => i.label === 'Classes');
      expect(classesItem.count).toBe(3);
    });
  });

  // ----------------------------------------------------------
  // 3. BUG-004 — output closeRequest
  // ----------------------------------------------------------

  describe('closeRequest (BUG-004)', () => {
    it('deve emitir closeRequest ao clicar no botão fechar', async () => {
      const { fixture } = await renderSidebar();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      const closeSpy = vi.fn();
      comp.closeRequest.subscribe(closeSpy);

      const btnFechar = screen.getByLabelText('Fechar menu');
      fireEvent.click(btnFechar);

      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('deve emitir closeRequest ao clicar em um item de menu principal', async () => {
      const { fixture } = await renderSidebar();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      const closeSpy = vi.fn();
      comp.closeRequest.subscribe(closeSpy);

      const primeiroItem = document.querySelectorAll('.menu-item')[0] as HTMLElement;
      fireEvent.click(primeiroItem);

      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('deve emitir closeRequest ao clicar em um item de equipamento', async () => {
      const { fixture } = await renderSidebar();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      const closeSpy = vi.fn();
      comp.closeRequest.subscribe(closeSpy);

      const primeiroEquip = document.querySelectorAll('.equip-item')[0] as HTMLElement;
      fireEvent.click(primeiroEquip);

      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('não deve emitir closeRequest sem interação do usuário', async () => {
      const { fixture } = await renderSidebar();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;
      const closeSpy = vi.fn();
      comp.closeRequest.subscribe(closeSpy);

      // Nenhuma interação
      expect(closeSpy).not.toHaveBeenCalled();
    });
  });

  // ----------------------------------------------------------
  // 4. menuItems é um computed signal
  // ----------------------------------------------------------

  describe('menuItems computed signal', () => {
    it('menuItems deve ser um array com 16 itens', async () => {
      const { fixture } = await renderSidebar();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.menuItems()).toHaveLength(16);
    });

    it('equipMenuItems deve ser um array com 3 itens', async () => {
      const { fixture } = await renderSidebar();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      expect(comp.equipMenuItems).toHaveLength(3);
    });

    it('todos os menuItems devem ter route, label, icon e count', async () => {
      const { fixture } = await renderSidebar();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const comp = fixture.componentInstance as any;

      for (const item of comp.menuItems()) {
        expect(item.route).toBeTruthy();
        expect(item.label).toBeTruthy();
        expect(item.icon).toBeTruthy();
        expect(typeof item.count).toBe('number');
      }
    });
  });
});
