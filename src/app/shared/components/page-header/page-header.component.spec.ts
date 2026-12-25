import { render, screen } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA, ɵSIGNAL as SIGNAL_SYM, Component, Input } from '@angular/core';
import { Router } from '@angular/router';
import { Location } from '@angular/common';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { By } from '@angular/platform-browser';
import { PageHeaderComponent } from './page-header.component';
import { AjudaComponent } from '../../ajuda/ajuda.component';

// Em JIT o input() do filho não recebe binding: o stub confere o que o pai passa
@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaStub {
  @Input() chave = '';
  @Input() valores: Record<string, unknown> = {};
}

// Helper para setar o valor de um signal input em modo JIT
// (input() API não é registrado no ɵcmp.inputs em JIT, então setInput() falha)
function setSignalInput<T>(component: unknown, inputName: string, value: T): void {
  const signalFn = (component as Record<string, unknown>)[inputName];
  if (signalFn && (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol]) {
    const node = (signalFn as Record<symbol, unknown>)[SIGNAL_SYM as symbol] as {
      applyValueToInputSignal: (node: unknown, v: T) => void;
    };
    node.applyValueToInputSignal(node, value);
  }
}

// Mock mínimo de Location para não conflitar com provideRouter
const locationMock = {
  back: vi.fn(),
  subscribe: vi.fn(),
  prepareExternalUrl: vi.fn(() => ''),
  path: vi.fn(() => ''),
  isCurrentPathEqualTo: vi.fn(() => false),
  normalize: vi.fn(() => ''),
  getState: vi.fn(),
  historyGo: vi.fn(),
  onUrlChange: vi.fn(),
  go: vi.fn(),
  replaceState: vi.fn(),
  pushState: vi.fn(),
  forward: vi.fn(),
};

describe('PageHeaderComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve renderizar o título via signal input', async () => {
    const { fixture } = await render(PageHeaderComponent, {
      providers: [provideRouter([])],
      schemas: [NO_ERRORS_SCHEMA],
      detectChangesOnRender: false,
    });

    setSignalInput(fixture.componentInstance, 'title', 'Meus Jogos');
    fixture.detectChanges();

    expect(screen.getByText('Meus Jogos')).toBeTruthy();
  });

  it('deve renderizar o botão de voltar com ícone', async () => {
    const { fixture } = await render(PageHeaderComponent, {
      providers: [provideRouter([])],
      schemas: [NO_ERRORS_SCHEMA],
      detectChangesOnRender: false,
    });

    setSignalInput(fixture.componentInstance, 'title', 'Detalhes');
    fixture.detectChanges();

    // O botão existe no DOM (p-button renderizado com text/rounded)
    const buttons = fixture.nativeElement.querySelectorAll('p-button');
    expect(buttons.length).toBeGreaterThan(0);
  });

  it('deve chamar location.back() quando backRoute é null', async () => {
    const { fixture } = await render(PageHeaderComponent, {
      providers: [
        provideRouter([]),
        { provide: Location, useValue: locationMock },
      ],
      schemas: [NO_ERRORS_SCHEMA],
      detectChangesOnRender: false,
    });

    setSignalInput(fixture.componentInstance, 'title', 'Página');
    setSignalInput(fixture.componentInstance, 'backRoute', null);
    fixture.detectChanges();

    // Chama diretamente o método público (evita dependência de aria-label no DOM PrimeNG)
    fixture.componentInstance.voltar();

    expect(locationMock.back).toHaveBeenCalledOnce();
  });

  it('deve chamar location.back() quando backRoute não é fornecido (default null)', async () => {
    const { fixture } = await render(PageHeaderComponent, {
      providers: [
        provideRouter([]),
        { provide: Location, useValue: locationMock },
      ],
      schemas: [NO_ERRORS_SCHEMA],
      detectChangesOnRender: false,
    });

    setSignalInput(fixture.componentInstance, 'title', 'Página');
    // backRoute não é setado — default é null
    fixture.detectChanges();

    fixture.componentInstance.voltar();

    expect(locationMock.back).toHaveBeenCalledOnce();
  });

  it('deve navegar para backRoute quando fornecido como string', async () => {
    const navigateSpy = vi.fn().mockResolvedValue(true);

    const { fixture } = await render(PageHeaderComponent, {
      providers: [
        provideRouter([]),
        { provide: Location, useValue: locationMock },
        {
          provide: Router,
          useValue: {
            navigate: navigateSpy,
            events: { pipe: vi.fn(() => ({ subscribe: vi.fn() })) },
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
      detectChangesOnRender: false,
    });

    setSignalInput(fixture.componentInstance, 'title', 'Editar Jogo');
    setSignalInput(fixture.componentInstance, 'backRoute', '/mestre/jogos');
    fixture.detectChanges();

    fixture.componentInstance.voltar();

    expect(navigateSpy).toHaveBeenCalledWith(['/mestre/jogos']);
  });

  it('deve atualizar o título ao alterar o signal input', async () => {
    const { fixture } = await render(PageHeaderComponent, {
      providers: [provideRouter([])],
      schemas: [NO_ERRORS_SCHEMA],
      detectChangesOnRender: false,
    });

    setSignalInput(fixture.componentInstance, 'title', 'Título Inicial');
    fixture.detectChanges();
    expect(screen.getByText('Título Inicial')).toBeTruthy();

    setSignalInput(fixture.componentInstance, 'title', 'Título Atualizado');
    fixture.detectChanges();
    expect(screen.getByText('Título Atualizado')).toBeTruthy();
  });

  it('FM-48/QA-08: o botão voltar tem tooltip e aria-label', async () => {
    const { fixture } = await render(PageHeaderComponent, {
      providers: [provideRouter([])],
      detectChangesOnRender: false,
    });
    setSignalInput(fixture.componentInstance, 'title', 'Jogos');
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement.querySelector('p-button');
    expect(host.querySelector('button')?.getAttribute('aria-label')).toBe('Voltar');
    const tooltip = fixture.debugElement
      .query((d) => d.name === 'p-button')
      .injector.get(Tooltip, null);
    expect(tooltip?.content).toBe('Voltar');
  });

  it('mostra o subtítulo quando informado', async () => {
    const { fixture } = await render(PageHeaderComponent, {
      providers: [provideRouter([])],
      detectChangesOnRender: false,
    });
    setSignalInput(fixture.componentInstance, 'title', 'Jogos');
    setSignalInput(fixture.componentInstance, 'subtitle', 'Suas mesas');
    fixture.detectChanges();

    expect(screen.getByText('Suas mesas')).toBeTruthy();
  });

  it('projeta as ações marcadas com [acoes]', async () => {
    const { container } = await render('<app-page-header><button acoes>Novo jogo</button></app-page-header>', {
      imports: [PageHeaderComponent],
      providers: [provideRouter([])],
      detectChangesOnRender: false,
    });

    expect(container.querySelector('app-page-header [acoes]')?.textContent).toBe('Novo jogo');
  });

  describe('ajuda', () => {
    async function montar(ajuda: string | null) {
      const { fixture } = await render(PageHeaderComponent, {
        providers: [provideRouter([])],
        detectChangesOnRender: false,
        configureTestBed: (tb) =>
          tb.overrideComponent(PageHeaderComponent, {
            remove: { imports: [AjudaComponent] },
            add: { imports: [AjudaStub] },
          }),
      });
      setSignalInput(fixture.componentInstance, 'title', 'Atributos');
      setSignalInput(fixture.componentInstance, 'ajuda', ajuda);
      setSignalInput(fixture.componentInstance, 'ajudaValores', { atributo: 'Vigor' });
      fixture.detectChanges();
      return fixture;
    }

    it('sem chave, não há "?"', async () => {
      const fixture = await montar(null);

      expect(fixture.debugElement.query(By.directive(AjudaStub))).toBeNull();
    });

    it('com chave, o "?" fica ao lado do título e recebe os valores', async () => {
      const fixture = await montar('config.atributo.formulaImpeto');

      const stub = fixture.debugElement.query(By.directive(AjudaStub));
      expect(stub.componentInstance.chave).toBe('config.atributo.formulaImpeto');
      expect(stub.componentInstance.valores).toEqual({ atributo: 'Vigor' });
      expect(stub.nativeElement.previousElementSibling.tagName).toBe('H1');
    });
  });
});
