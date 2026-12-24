/**
 * Aba Sessão. Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não
 * liga input() pelo template; pelo mesmo motivo a barra do celular vira um dublê.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Input, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FichaEstadoCombate, FichaResumo } from '@core/models/ficha.model';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { FichaSessaoTabComponent } from './ficha-sessao-tab.component';

const URL_FICHA = '/api/v1/fichas/7';
const URL_ESTADO = `${URL_FICHA}/estado-combate`;
const URL_VIDA = `${URL_FICHA}/vida`;
const URL_REGRAS = '/api/v1/jogos/1/regras';

@Component({
  selector: 'app-barra-acoes',
  standalone: true,
  template: `
    <div data-testid="barra">
      <ng-content select="[estado]" />
      <button type="button" (click)="principal.executar()">{{ principal.rotulo }}</button>
      <button type="button" (click)="secundaria?.executar()">{{ secundaria?.rotulo }}</button>
      @for (acao of mais; track acao.id) {
        <button type="button" [disabled]="!!acao.desabilitada" (click)="acao.executar()">{{ acao.rotulo }}</button>
      }
    </div>
  `,
})
class BarraDubleComponent {
  @Input() principal!: AcaoBarra;
  @Input() secundaria: AcaoBarra | null = null;
  @Input() mais: AcaoBarra[] = [];
}

@Component({ selector: 'app-ajuda', standalone: true, template: '' })
class AjudaDubleComponent {
  @Input() chave = '';
  @Input() valores: unknown;
}

function setSignalInput(component: unknown, nome: string, valor: unknown): void {
  const sinal = (component as Record<string, Record<symbol, unknown>>)[nome];
  const node = sinal[SIGNAL_SYM as symbol] as { applyValueToInputSignal: (n: unknown, v: unknown) => void };
  node.applyValueToInputSignal(node, valor);
}

function armazenamento(): Storage {
  const dados = new Map<string, string>();
  return {
    get length() { return dados.size; },
    key: (i: number) => [...dados.keys()][i] ?? null,
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, String(v)),
    removeItem: (k: string) => void dados.delete(k),
    clear: () => dados.clear(),
  };
}

const RESUMO = {
  id: 7, nome: 'Aria', nivel: 2, xp: 0, vidaTotal: 18, vidaAtual: 18, essenciaTotal: 4, essenciaAtual: 4,
  atributosTotais: {}, bonusTotais: { BBA: 6, Defesa: 2 },
} as unknown as FichaResumo;

function estado(p: Partial<FichaEstadoCombate> = {}, danoBraco = 0): FichaEstadoCombate {
  return {
    vidaAtual: 18, vidaTotal: 18, essenciaAtual: 4, essenciaTotal: 4,
    membros: [{ membroCorpoConfigId: 2, nome: 'Braço direito', vida: 9, danoRecebido: danoBraco, vidaRestante: 9 - danoBraco }],
    ...p,
  };
}

interface Opcoes {
  inicial?: FichaEstadoCombate | null;
  isMestre?: boolean;
  celular?: boolean;
  status?: string;
  regras?: object;
}

describe('FichaSessaoTabComponent', () => {
  let http: HttpTestingController;
  const toast = { info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  const atributos = vi.fn();
  const alterado = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', armazenamento());
    vi.clearAllMocks();
    atributos.mockReturnValue(of([{ id: 1, atributoNome: 'Força', atributoAbreviacao: 'FOR', impeto: 2.5 }]));
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    visibilidade('visible');
  });

  function visibilidade(valor: 'visible' | 'hidden'): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => valor });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  async function montar(opcoes: Opcoes = {}) {
    const { inicial = estado(), isMestre = false, celular = false, status = 'ATIVA', regras } = opcoes;
    const view = await render(FichaSessaoTabComponent, {
      detectChangesOnRender: false,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal({ id: 3 }), expirarSessao: vi.fn() } },
        { provide: ToastService, useValue: toast },
        { provide: FichasApiService, useValue: { getAtributos: atributos } },
        { provide: FichaBusinessService, useValue: { canEdit: () => true } },
        { provide: ConfigStore, useValue: { atributos: signal([{ abreviacao: 'VIG', nome: 'Vigor' }]) } },
        { provide: TelaCelular, useValue: { celular: signal(celular), deitado: signal(false) } },
      ],
      configureTestBed: (tb) => {
        tb.overrideComponent(FichaSessaoTabComponent, {
          remove: { imports: [BarraAcoesComponent, AjudaComponent] },
          add: { imports: [BarraDubleComponent, AjudaDubleComponent] },
        });
      },
    });
    const component = view.fixture.componentInstance;
    setSignalInput(component, 'fichaId', 7);
    setSignalInput(component, 'resumo', RESUMO);
    setSignalInput(component, 'isMestre', isMestre);
    component.estadoAlterado.subscribe(alterado);
    http = TestBed.inject(HttpTestingController);
    const atualizar = () => view.fixture.detectChanges();
    atualizar();

    http.expectOne(URL_FICHA).flush({ id: 7, jogoId: 1, status, jogadorId: 3 });
    if (regras) http.expectOne(URL_REGRAS).flush(regras);
    else http.expectOne(URL_REGRAS).flush({}, { status: 404, statusText: 'Not Found' });
    if (inicial) http.expectOne(URL_ESTADO).flush(inicial);
    atualizar();

    const passar = (ms = 800) => { vi.advanceTimersByTime(ms); atualizar(); };
    const clicar = (nome: string | RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: nome }));
      atualizar();
    };
    const ler = (e: FichaEstadoCombate) => { http.expectOne(URL_ESTADO).flush(e); atualizar(); };
    const texto = () => (view.container.textContent ?? '').replace(/\s+/g, ' ');
    return { ...view, component, atualizar, passar, clicar, ler, texto };
  }

  it('mostra vida e essência, sem "Salvar estado"', async () => {
    const t = await montar();
    expect(t.texto()).toContain('18 / 18');
    expect(t.texto()).toContain('4 / 4');
    expect(t.texto()).not.toContain('Salvar estado');
  });

  it('dez toques em −1 geram um PUT, sem toast, e avisam o cabeçalho', async () => {
    const t = await montar();
    for (let i = 0; i < 10; i++) t.clicar('Perder 1 de vida');
    expect(t.texto()).toContain('8 / 18');
    t.passar();
    t.ler(estado());
    const put = http.expectOne(URL_VIDA);
    expect(put.request.body).toEqual({ vidaAtual: 8 });
    put.flush({});
    t.atualizar();
    expect(t.texto()).toContain('Salvo às');
    expect(alterado).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('o "Desfazer" diz o que volta e volta', async () => {
    const t = await montar();
    t.clicar('Perder 5 de vida');
    t.clicar('Desfazer −5 de vida');
    expect(t.texto()).toContain('18 / 18');
  });

  it('(8) dano igual à vida do membro mostra "Perdido" na linha e no cartão de vida', async () => {
    const t = await montar({ inicial: estado({}, 4) });
    t.clicar(/^Braço direito/);
    t.component['aplicarNoMembro'](5);
    t.atualizar();
    expect(t.texto()).toContain('Perdido: Braço direito');
    expect(t.texto()).toContain('Braço direito perdido.');
    expect(t.container.querySelector('.membro.perdido')?.textContent).toContain('Perdido');
  });

  it('(10) dano por membro desligado: só vida e essência, sem "Onde?", PUT sem membros', async () => {
    const t = await montar({ regras: { usaDanoPorMembro: false }, inicial: estado({}, 9) });
    expect(t.texto().toLowerCase()).not.toContain('membro');
    expect(t.texto()).not.toContain('Perdido');
    t.clicar('Outro valor de vida');
    expect(document.body.textContent).not.toContain('Onde?');
    t.component['valor'].set(3);
    t.component['confirmarValor'](false);
    t.passar();
    t.ler(estado({}, 9));
    expect(http.expectOne(URL_VIDA).request.body).toEqual({ vidaAtual: 15 });
  });

  it('(10b) desligar com a gaveta aberta a fecha na próxima leitura', async () => {
    const t = await montar();
    t.clicar(/^Braço direito/);
    expect(t.component['membroNaGaveta']()?.nome).toBe('Braço direito');
    t.passar(30_000);
    http.expectOne(URL_REGRAS).flush({ usaDanoPorMembro: false });
    t.ler(estado());
    expect(t.component['membroNaGaveta']()).toBeNull();
  });

  it('erro na primeira leitura: não mostra zero, oferece tentar e o ciclo continua (MB-40)', async () => {
    const t = await montar({ inicial: null });
    http.expectOne(URL_ESTADO).error(new ProgressEvent('error'), { status: 0 });
    t.atualizar();
    expect(t.texto()).toContain('Não foi possível carregar vida e essência.');
    expect(t.texto()).not.toContain('0 / 0');
    t.passar(30_000);
    http.expectOne(URL_REGRAS).flush({});
    t.ler(estado());
    expect(t.texto()).toContain('18 / 18');
  });

  it('tela oculta não lê; ao voltar lê na hora (MB-41)', async () => {
    const t = await montar();
    visibilidade('hidden');
    t.passar(90_000);
    http.expectNone(URL_ESTADO);
    visibilidade('visible');
    http.expectOne(URL_ESTADO);
  });

  it('sem rede conta as mudanças guardadas', async () => {
    const t = await montar();
    for (let i = 0; i < 3; i++) t.clicar('Perder 1 de vida');
    t.passar();
    http.expectOne(URL_ESTADO).error(new ProgressEvent('error'), { status: 0 });
    t.atualizar();
    expect(t.texto()).toContain('Sem conexão. 3 mudanças guardadas neste aparelho.');
  });

  it('conflito mostra o valor do servidor com "Aplicar" e "Descartar"', async () => {
    const t = await montar();
    t.clicar('Perder 5 de vida');
    t.passar();
    t.ler(estado());
    http.expectOne(URL_VIDA).error(new ProgressEvent('error'), { status: 0 });
    t.passar(2000);
    t.ler(estado({ vidaAtual: 12 }));
    expect(t.texto()).toContain('A vida mudou no servidor: agora é 12.');
    t.clicar('Aplicar −5');
    t.ler(estado({ vidaAtual: 12 }));
    expect(http.expectOne(URL_VIDA).request.body).toEqual({ vidaAtual: 7 });
  });

  it('avisa quando o Mestre muda a vida', async () => {
    const t = await montar();
    t.passar(30_000);
    http.expectOne(URL_REGRAS).flush({});
    t.ler(estado({ vidaAtual: 12 }));
    expect(toast.info).toHaveBeenCalledTimes(1);
    expect(toast.info.mock.calls[0][0]).toBe('O Mestre mudou sua vida: 18 → 12.');
  });

  it('QA-63: restaurar pede confirmação; cancelar não chama a API', async () => {
    const t = await montar({ isMestre: true, inicial: estado({ vidaAtual: 5 }) });
    const servico = t.fixture.debugElement.injector.get(ConfirmationService);
    let pergunta!: Confirmation;
    vi.spyOn(servico, 'confirm').mockImplementation((c) => { pergunta = c; return servico; });

    t.clicar('Restaurar tudo');
    expect(pergunta.message).toBe('Restaurar vida, essência e membros de Aria ao máximo?');
    http.expectNone(`${URL_FICHA}/resetar-estado`);
    pergunta.accept!();
    http.expectOne(`${URL_FICHA}/resetar-estado`).flush({});
  });

  it('jogador não vê "Restaurar tudo"', async () => {
    await montar();
    expect(screen.queryByRole('button', { name: 'Restaurar tudo' })).toBeNull();
  });

  it('ficha morta: números sem botões e sem barra', async () => {
    const t = await montar({ status: 'MORTA', celular: true });
    expect(t.texto()).toContain('18 / 18');
    expect(screen.queryByRole('button', { name: 'Perder 1 de vida' })).toBeNull();
    expect(screen.queryByTestId('barra')).toBeNull();
  });

  it('no celular a barra leva dano, cura e essência; o "Outro" da vida sai do cartão', async () => {
    const t = await montar({ celular: true, isMestre: true });
    for (const nome of ['Aplicar dano', 'Curar', 'Gastar essência', 'Recuperar essência', 'Restaurar tudo']) {
      expect(screen.getByRole('button', { name: nome })).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: 'Outro valor de vida' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Outro valor de essência' })).toBeTruthy();
    t.clicar('Aplicar dano');
    expect(t.component['dialogo']()).toEqual({ recurso: 'vida', modo: 'tirar' });
    expect(document.body.textContent).toContain('Onde?');
  });

  it('números de combate abrem recolhidos e buscam o ímpeto só ao abrir', async () => {
    const t = await montar();
    expect(atributos).not.toHaveBeenCalled();
    t.clicar(/Números de combate/);
    expect(atributos).toHaveBeenCalledTimes(1);
    expect(t.texto()).toContain('Força (FOR)');
    expect(t.texto()).toContain('2,5');
  });
});
