import { PainelLeituraService } from '../../../../../mestre/pages/dashboard/painel-leitura.service';
import { ContextService } from '@core/services/context.service';
import { MessageService } from 'primeng/api';
/**
 * Aba Sessão. Os inputs são atribuídos direto no sinal porque o Vitest (JIT) não
 * liga input() pelo template; pelo mesmo motivo a barra do celular vira um dublê.
 */
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Input, Output, inject, signal, ɵSIGNAL as SIGNAL_SYM } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Confirmation, ConfirmationService } from 'primeng/api';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FichaEstadoCombate, FichaResumo } from '@core/models/ficha.model';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { ConfigStore } from '@core/stores/config.store';
import { RolagensService } from '@core/services/rolagens.service';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { FABRICA_EVENT_SOURCE, TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import '@shared/ajuda/ajuda.testing';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';
import { ContaComDadoComponent } from '@shared/components/parcelas/conta-com-dado.component';
import { GavetaDaContaComponent } from '@shared/components/parcelas/gaveta-da-conta.component';
import { GavetaDeTestesComponent } from '@shared/components/parcelas/gaveta-de-testes.component';
import { NumeroDeTesteComponent } from '@shared/components/parcelas/numero-de-teste.component';
import { ParcelasComponent } from '@shared/components/parcelas/parcelas.component';
import { TabelaDoDadoComponent } from '@shared/components/parcelas/tabela-do-dado.component';
import { FichaSessaoTabComponent } from './ficha-sessao-tab.component';

// JIT: as peças das aptidões usam input() e output()
for (const [peca, entradas] of [
  [GavetaDeTestesComponent, ['titulo', 'resumo', 'jogoId', 'comBonus', 'aberta', 'favoritas']],
  [NumeroDeTesteComponent, ['nome', 'valor', 'dado', 'compacto']],
  [GavetaDaContaComponent, ['conta', 'dado', 'de', 'daFicha', 'jogoId']], [ContaComDadoComponent, ['conta', 'dado', 'de', 'daFicha', 'jogoId']],
  [TabelaDoDadoComponent, ['bonus', 'faces', 'daFicha', 'chave', 'semFrase', 'marcada']], [ParcelasComponent, ['parcelas', 'total']],
] as [{ prototype: object }, string[]][]) {
  for (const nome of entradas) Input({ isSignal: true, alias: nome } as Input)(peca.prototype, nome);
}
Output()(NumeroDeTesteComponent.prototype, 'abrir');
for (const nome of ['fechar', 'usou', 'favoritar']) Output()(GavetaDeTestesComponent.prototype, nome);
Output()(GavetaDaContaComponent.prototype, 'fechar');

for (const nome of ['carga', 'comLinha']) {
  Input({ isSignal: true, alias: nome } as Input)(AvisoCargaComponent.prototype, nome);
}

const URL_FICHA = '/api/v1/fichas/7';
const URL_ESTADO = `${URL_FICHA}/estado-combate`;
const URL_ACOES = `${URL_FICHA}/sessao/acoes`;
const URL_REGRAS = '/api/v1/jogos/1/regras';
const URL_ITENS = `${URL_FICHA}/itens`;

@Component({
  selector: 'app-barra-acoes',
  standalone: true,
  template: `
    <div data-testid="barra">
      <ng-content select="[estado]" />
      <button type="button" [disabled]="!!principal.desabilitada" (click)="principal.executar()">{{ principal.rotulo }}</button>
      <button type="button" [disabled]="!!secundaria?.desabilitada" (click)="secundaria?.executar()">{{ secundaria?.rotulo }}</button>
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
    vidaAtual: 18, vidaTotal: 18, essenciaAtual: 4, essenciaTotal: 4, podeEditar: true,
    membros: [{ membroCorpoConfigId: 2, nome: 'Braço direito', vida: 9, danoRecebido: danoBraco, vidaRestante: 9 - danoBraco }],
    ...p,
  };
}

interface Opcoes {
  inicial?: FichaEstadoCombate | null;
  isMestre?: boolean;
  celular?: boolean;
  deitado?: boolean;
  status?: string;
  regras?: object;
  jogoId?: number;
  /** Ids dos itens sem catálogo na mochila */
  semCatalogo?: number[];
  companheiros?: object[];
  /** A própria ficha é um companheiro */
  companheiro?: boolean;
}

describe('FichaSessaoTabComponent', () => {
  let http: HttpTestingController;
  const toast = { info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  const atributos = vi.fn();
  const alterado = vi.fn();
  const canais: EventSource[] = [];
  const rolagens = { mao: signal<unknown>(null), ultima: signal<unknown>('a de antes') };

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

  it('(FE-67) ao voltar para o app diz "Atualizando…" na vida e na essência até o servidor responder', async () => {
    const t = await montar();
    expect(t.texto()).not.toContain('Atualizando…');
    visibilidade('hidden');
    t.passar(5000);

    visibilidade('visible');
    t.passar(0);
    expect(screen.getAllByText('Atualizando…')).toHaveLength(2);

    t.ler(estado({ vidaAtual: 3 }));
    expect(t.texto()).not.toContain('Atualizando…');
  });

  it('(FE-67) F5: o último visto aparece marcado; sem rede a marca sai', async () => {
    await montar();
    TestBed.resetTestingModule();
    vi.advanceTimersByTime(5000);

    const t = await montar({ inicial: null });
    expect(t.texto()).toContain('18 / 18');
    expect(screen.getAllByText('Atualizando…')).toHaveLength(2);

    http.expectOne(URL_ESTADO).error(new ProgressEvent('error'));
    t.passar(0);
    expect(t.texto()).not.toContain('Atualizando…');
  });

  it('(FE-67) envio que o servidor não aceita: diz "Não salvou." sem "Atualizando…" junto', async () => {
    const t = await montar();
    t.clicar('Perder 1 de vida');
    t.passar();
    http.expectOne(URL_ACOES).flush({}, { status: 500, statusText: 'Erro' });
    t.atualizar();
    visibilidade('hidden');
    t.passar(100);
    visibilidade('visible');
    // Voltar ao app reenvia e lê: o servidor segue recusando os dois
    for (const pedido of http.match(URL_ACOES)) pedido.flush({}, { status: 500, statusText: 'Erro' });
    t.passar(0);

    expect(t.texto()).toContain('Não salvou.');
    expect(t.texto()).not.toContain('Atualizando…');
  });

  const habilidades = [
    { id: 1, nome: 'Golpe giratório', danoEfeito: '2D6+FOR', descricao: 'Gira a arma.', custoEssencia: 3 },
    { id: 2, nome: 'Provocar', danoEfeito: 'Atrai um inimigo', descricao: null, custoEssencia: null },
    { id: 3, nome: 'Baforada', danoEfeito: '3D6', descricao: null, custoEssencia: 12 },
  ];

  it('sem habilidades não há o cartão', async () => {
    const t = await montar({ inicial: estado({ habilidades: [] }) });
    expect(t.texto()).not.toContain('Habilidades');
  });

  it('habilidade sem custo não tem "Usar"; custo acima da essência desliga com o motivo', async () => {
    const t = await montar({ inicial: estado({ habilidades }) });
    expect(t.texto()).toContain('2D6+FOR');
    expect(screen.queryByRole('button', { name: 'Usar Provocar' })).toBeNull();
    const desligado = screen.getByRole('button', { name: 'Usar Baforada' }) as HTMLButtonElement;
    expect(desligado.disabled).toBe(true);
    expect(document.getElementById(desligado.getAttribute('aria-describedby')!)?.textContent)
      .toContain('Falta essência, você tem 4');
  });

  it('a descrição abre e fecha ao tocar no nome', async () => {
    const t = await montar({ inicial: estado({ habilidades }) });
    expect(t.texto()).not.toContain('Gira a arma.');
    t.clicar(/^Golpe giratório/);
    expect(t.texto()).toContain('Gira a arma.');
  });

  it('"Usar" manda a ação e a essência para um só uso desliga o botão', async () => {
    const t = await montar({ inicial: estado({ habilidades }) });
    t.clicar('Usar Golpe giratório');
    expect((screen.getByRole('button', { name: 'Usar Golpe giratório' }) as HTMLButtonElement).disabled).toBe(true);
    expect(t.texto()).toContain('Desfazer usar Golpe giratório (3 de essência)');
    t.passar();
    expect(t.enviado(estado({ habilidades, essenciaAtual: 1 }), [{ essencia: -3 }]))
      .toEqual([{ tipo: 'HABILIDADE', habilidadeId: 1 }]);
  });

  it('essência desligada: sem custo e sem "Usar"', async () => {
    const t = await montar({ inicial: estado({ habilidades, essenciaAtual: null, essenciaTotal: null }) });
    expect(t.texto()).not.toContain('de essência');
    expect(screen.queryByRole('button', { name: /^Usar Golpe/ })).toBeNull();
  });

  it('com o jogo conhecido pede as regras junto com a ficha, uma vez só', async () => {
    await montar({ jogoId: 1 });
    http.expectNone(URL_REGRAS);
  });

  const envenenado = {
    id: 38, condicaoId: 1, nome: 'Envenenado', cor: '#2E7D32', descricao: 'O veneno corrói o vigor.',
    duracaoTipo: 'RODADAS' as const, rodadasRestantes: 3, acumulos: 2, efeitos: [{ alvoNome: 'Vigor', valor: -5 }],
    danoPorRodada: 1, podeRemover: true,
  };
  const URL_CONDICOES = `${URL_FICHA}/condicoes`;

  it('condição: nome, quanto tira, até quando, e retirar relê o estado e avisa a ficha', async () => {
    const t = await montar({ inicial: estado({ condicoes: [envenenado], aplicaveis: [] }) });
    expect(t.texto()).toContain('Envenenado ×2');
    expect(t.texto()).toContain('Faltam 3 rodadas');
    expect(t.texto()).toContain('Vigor −5');
    expect(t.texto()).toContain('1 de dano por rodada');
    expect(screen.queryByRole('button', { name: 'Adicionar condição' })).toBeNull();
    // Antes da vida
    expect(t.texto().indexOf('Condições')).toBeLessThan(t.texto().indexOf('Vida'));

    t.clicar('Retirar Envenenado');
    const pedido = http.expectOne(`${URL_CONDICOES}/38`);
    expect(pedido.request.method).toBe('DELETE');
    pedido.flush(null);
    t.atualizar();
    t.ler(estado({ condicoes: [] }));

    expect(t.texto()).not.toContain('Envenenado');
    expect(alterado).toHaveBeenCalled();
  });

  it('erro ao aplicar aparece na tela e não repete sozinho', async () => {
    const t = await montar({ inicial: estado({ condicoes: [], aplicaveis: [{ condicaoId: 2, nome: 'Caído' }] }), celular: true });
    t.clicar('Adicionar condição');
    t.clicar('Caído');
    const pedido = http.expectOne(URL_CONDICOES);
    expect(pedido.request.body).toEqual({ condicaoId: 2 });
    pedido.flush({ message: 'Só o Mestre aplica esta condição.' }, { status: 403, statusText: 'Proibido' });
    t.passar(60_000);

    expect(document.body.textContent).toContain('Só o Mestre aplica esta condição.');
    http.expectNone(URL_CONDICOES);
  });

  const amedrontado = {
    condicaoId: 2, nome: 'Amedrontado', descricao: 'Treme diante do inimigo.', duracaoTipo: 'RODADAS' as const,
    duracaoRodadas: 3, danoPorRodada: 3, efeitos: [{ alvoNome: 'Agilidade', valor: -2 }],
  };

  async function verCondicao(celular = true) {
    const t = await montar({ celular, inicial: estado({ condicoes: [], aplicaveis: [amedrontado] }) });
    t.clicar('Adicionar condição');
    t.clicar('Amedrontado');
    const gaveta = () => document.body.querySelector('.p-drawer')!.textContent!.replace(/\s+/g, ' ');
    const escolher = (nome: string) => {
      fireEvent.click(screen.getByRole('radio', { name: nome }));
      t.atualizar();
    };
    const aplicar = () => screen.getByRole('button', { name: 'Aplicar Amedrontado' }) as HTMLButtonElement;
    return { ...t, gaveta, escolher, aplicar };
  }

  it('(FE-239) tocar no nome mostra o que a condição faz e não aplica; voltar volta à lista', async () => {
    const t = await verCondicao();
    http.expectNone(URL_CONDICOES);
    for (const texto of ['Treme diante do inimigo.', 'Agilidade −2', '3 de dano por rodada', 'Quanto dura']) {
      expect(t.gaveta()).toContain(texto);
    }
    await Promise.resolve();
    t.atualizar();
    expect((screen.getByRole('radio', { name: 'Por algumas rodadas' }) as HTMLInputElement).checked).toBe(true);
    t.clicar('Voltar às condições');
    expect(t.gaveta()).not.toContain('Quanto dura');
    expect(screen.getByRole('button', { name: 'Amedrontado' })).toBeTruthy();
    http.expectNone(URL_CONDICOES);
  });

  it('(FE-239) sem mudar a duração, o pedido leva só a condição', async () => {
    const t = await verCondicao();
    t.clicar('Aplicar Amedrontado');
    expect(http.expectOne(URL_CONDICOES).request.body).toEqual({ condicaoId: 2 });
  });

  it('(FE-239) duração trocada vai no pedido', async () => {
    const t = await verCondicao(false);
    t.escolher('Até retirar');
    t.clicar('Aplicar Amedrontado');
    expect(http.expectOne(URL_CONDICOES).request.body).toEqual({ condicaoId: 2, duracaoTipo: 'ATE_RETIRAR' });
  });

  it('(FE-239) rodadas trocadas vão no pedido; vazias ou zero o botão espera e diz por quê', async () => {
    const t = await verCondicao();
    for (const valor of [null, 0]) {
      t.component['rodadas'].set(valor);
      t.atualizar();
      expect(t.aplicar().disabled).toBe(true);
      expect(t.gaveta()).toContain('Diga por quantas rodadas.');
    }
    t.component['rodadas'].set(5);
    t.atualizar();
    expect(t.gaveta()).not.toContain('Diga por quantas rodadas.');
    t.clicar('Aplicar Amedrontado');
    expect(http.expectOne(URL_CONDICOES).request.body)
      .toEqual({ condicaoId: 2, duracaoTipo: 'RODADAS', rodadas: 5 });
  });

  it.each([false, true])('(FE-239) jogo em que só o Mestre cura tudo: o jogador não vê (celular: %s)', async (celular) => {
    await montar({ celular, inicial: estado({ podeCurarTudo: false }) });
    expect(screen.queryByRole('button', { name: 'Curar tudo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Zerar a vida' })).toBeTruthy();
  });

  it('(FE-239) o Mestre continua com "Curar tudo"', async () => {
    await montar({ isMestre: true, inicial: estado({ podeCurarTudo: false }) });
    expect(screen.getByRole('button', { name: 'Curar tudo' })).toBeTruthy();
  });

  const comDados = () => estado({
    dados: [{ nome: 'Corte de Vidro', dado: '2d6', proximoDado: null, proximoNivel: null, proximaVantagem: null }],
    habilidades,
  });

  it('(FE-239) o dano vira botão: monta a mão, apaga a rolagem de antes e abre os Dados sem rolar', async () => {
    const t = await montar({ inicial: comDados() });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(screen.getByRole('button', { name: 'Rolar 3d6, dano de Baforada' }).textContent).toContain('3D6');
    // Conta que o texto não resolve continua texto
    expect(screen.queryByRole('button', { name: /dano de Golpe giratório/ })).toBeNull();
    t.clicar('Rolar 2d6, dano de Corte de Vidro');
    expect(rolagens.mao()).toEqual({ grupos: [{ faces: 6, quantos: 2 }], soma: 0, vale: 'todos' });
    expect(rolagens.ultima()).toBeNull();
    expect(navegar).toHaveBeenCalledWith(['/dados']);
  });

  it('(FE-239) rolar no aplicativo desligado: o dano é o texto de sempre', async () => {
    const t = await montar({ inicial: comDados(), regras: { partes: { ROLAR_DADOS: false } } });
    expect(screen.queryByRole('button', { name: /^Rolar / })).toBeNull();
    expect(t.texto()).toContain('2d6');
    expect(t.texto()).toContain('3D6');
  });

  it('jogador sem nada para aplicar não vê o botão nem o cartão', async () => {
    const t = await montar({ inicial: estado({ condicoes: [], aplicaveis: [] }) });
    expect(screen.queryByRole('button', { name: 'Adicionar condição' })).toBeNull();
    expect(t.texto()).not.toContain('Condições');
  });

  const doItem = { ...envenenado, id: -4, nome: 'Enfurecido', duracaoTipo: 'ATE_RETIRAR' as const, rodadasRestantes: null,
    acumulos: 1, danoPorRodada: null, descricao: null, podeRemover: false, pelosItens: ['Anel da Força'] };

  it.each([false, true])('condição do item diz de onde vem, sem retirar nem duração (celular: %s)', async (celular) => {
    const t = await montar({ celular, inicial: estado({ condicoes: [doItem], aplicaveis: [] }) });
    expect(t.texto()).toContain('Pelo item: Anel da Força. Sai ao desequipar.');
    expect(t.texto()).not.toMatch(/até retirar/i);
    expect(t.texto()).not.toContain('Só o Mestre retira.');
    expect(screen.queryByRole('button', { name: 'Retirar Enfurecido' })).toBeNull();
  });

  it('a mesma condição posta à mão e pelo item: mantém "Retirar" e diz o item', async () => {
    const t = await montar({ inicial: estado({ condicoes: [{ ...envenenado, pelosItens: ['Anel da Força'] }], aplicaveis: [] }) });
    expect(t.texto()).toContain('Pelo item: Anel da Força');
    expect(t.texto()).not.toContain('Sai ao desequipar.');
    expect(screen.getByRole('button', { name: 'Retirar Envenenado' })).toBeTruthy();
  });

  it('habilidade do item diz de onde vem e é usada pelo id negativo', async () => {
    const soDoItem = [{ id: -6, nome: 'Punho de Pedra', danoEfeito: '2D8', descricao: null, custoEssencia: 3,
      pelosItens: ['Anel da Força'] }];
    const t = await montar({ inicial: estado({ habilidades: soDoItem }) });
    expect(t.texto()).toContain('Pelo item: Anel da Força');
    t.clicar('Usar Punho de Pedra');
    t.passar();
    expect(t.enviado(estado({ habilidades: soDoItem, essenciaAtual: 1 }), [{ essencia: -3 }]))
      .toEqual([{ tipo: 'HABILIDADE', habilidadeId: -6 }]);
  });

  it('parte desligada: a condição guardada some da Sessão', async () => {
    const t = await montar({
      inicial: estado({ condicoes: [envenenado], aplicaveis: [{ condicaoId: 2, nome: 'Caído' }] }),
      regras: { partes: { CONDICOES: false } },
    });
    expect(t.texto()).not.toContain('Envenenado');
    expect(screen.queryByRole('button', { name: 'Adicionar condição' })).toBeNull();
  });

  it('retirar com uma leitura no ar: lê de novo depois, e a condição sai da tela', async () => {
    const t = await montar({ inicial: estado({ condicoes: [envenenado], aplicaveis: [] }) });
    (t.component as unknown as { ciclo(): void }).ciclo();
    const velha = http.expectOne(URL_ESTADO);
    t.clicar('Retirar Envenenado');
    http.expectOne(`${URL_CONDICOES}/38`).flush(null);
    velha.flush(estado({ condicoes: [envenenado], aplicaveis: [] }));
    t.ler(estado({ condicoes: [], aplicaveis: [] }));
    expect(t.texto()).not.toContain('Envenenado');
  });

  it('Mestre retira condição de personagem morto', async () => {
    await montar({ isMestre: true, status: 'MORTA', inicial: estado({ podeEditar: false, condicoes: [envenenado] }) });
    expect(screen.getByRole('button', { name: 'Retirar Envenenado' })).toBeTruthy();
  });

  it('parte desligada fecha a gaveta de condições', async () => {
    const t = await montar({ inicial: estado({ condicoes: [], aplicaveis: [{ condicaoId: 2, nome: 'Caído' }] }), celular: true });
    t.clicar('Adicionar condição');
    t.component['fila']()!.lerRegras(1);
    http.expectOne(URL_REGRAS).flush({ partes: { CONDICOES: false } });
    t.atualizar();
    expect(t.component['escolhendoCondicao']()).toBe(false);
  });

  it('a ajuda da vida nomeia o atributo de vida das regras', async () => {
    const t = await montar();
    const tela = t.component as unknown as { valoresAjuda: () => { atributoVida?: string } };
    expect(tela.valoresAjuda().atributoVida).toBe('Constituição');
  });

  it('vida máxima zerada por condição diz a causa', async () => {
    const t = await montar({ inicial: estado({
      vidaTotal: 0, vidaAtual: 0, condicoes: [{ ...envenenado, efeitos: [{ alvoNome: 'Vida', valor: -40 }] }],
    }) });
    expect(t.texto()).toContain('A vida máxima está em 0 por causa de Envenenado. Ela volta quando a condição sair.');
    expect(t.texto()).not.toContain('A vida deste jogo está em 0');
  });

  it.each([
    [false, true],
    [true, false],
  ])('vida zerada, deitado=%s: a frase vem antes dos botões=%s', async (deitado, antes) => {
    await montar({ celular: true, deitado, inicial: estado({ vidaTotal: 0, vidaAtual: 0 }) });
    const frase = screen.getByText(/A vida deste jogo está em 0/);
    const botao = screen.getByRole('button', { name: 'Perder 5 de vida' });
    expect(!!(frase.compareDocumentPosition(botao) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(antes);
  });

  const titulos = (container: Element) =>
    Array.from(container.querySelectorAll('h3')).map((h) => h.textContent?.trim());
  const cheia = () => estado({
    condicoes: [envenenado], habilidades,
    dados: [{ nome: 'Fogo', dado: '2D6', proximoDado: null, proximoNivel: null, proximaVantagem: null }],
    itens: [{ id: 2, nome: 'Flecha', quantidade: 20 }],
  });

  it('(FE-164) no celular "Para rolar" vem logo depois da vida, antes da essência', async () => {
    const t = await montar({ celular: true, inicial: cheia() });
    expect(titulos(t.container)).toEqual(
      ['Condições', 'Vida', 'Para rolar', 'Essência', 'Meus dados', 'Habilidades', 'Consumíveis', 'Membros do corpo']);
  });

  it('(FE-121) no computador a ordem é a de sempre', async () => {
    const t = await montar({ inicial: cheia() });
    expect(titulos(t.container)).toEqual(
      ['Condições', 'Vida', 'Essência', 'Meus dados', 'Habilidades', 'Consumíveis', 'Para rolar', 'Membros do corpo']);
  });

  const iris = { id: 30, jogoId: 1, nome: 'Íris', nivel: 3, status: 'ATIVA', donoFichaId: 7, tipoCompanheiro: 'Águia' };

  it.each([
    [true, ['Condições', 'Vida', 'Para rolar', 'Companheiros', 'Essência']],
    [false, ['Consumíveis', 'Para rolar', 'Companheiros', 'Membros do corpo']],
  ])('(FE-140) companheiros entram depois de "Para rolar" (celular=%s)', async (celular, trecho) => {
    const t = await montar({ celular, jogoId: 1, inicial: cheia(), companheiros: [iris] });
    expect(titulos(t.container).join('|')).toContain(trecho.join('|'));
  });

  it('(FE-140) ficha de companheiro não tem bloco de companheiros', async () => {
    const t = await montar({ jogoId: 1, inicial: cheia(), companheiros: [iris], companheiro: true });
    expect(titulos(t.container)).not.toContain('Companheiros');
  });

  it('(FE-143) parte desligada no jogo da ficha: sem o bloco de companheiros', async () => {
    const t = await montar({ jogoId: 1, inicial: cheia(), companheiros: [iris], regras: { partes: { COMPANHEIROS: false } } });
    expect(titulos(t.container)).not.toContain('Companheiros');
  });

  it('(FE-121) os "Ímpetos" abertos continuam abertos ao girar o aparelho', async () => {
    const t = await montar({ celular: true });
    t.clicar('Ímpetos');
    t.celular.set(false);
    t.atualizar();
    expect(t.texto()).toContain('Força (FOR)');
    expect(atributos).toHaveBeenCalledTimes(1);
  });

  const membro = (id: number, nome: string, danoRecebido = 0, perdido = false) =>
    ({ membroCorpoConfigId: id, nome, vida: 9, danoRecebido, vidaRestante: 9 - danoRecebido, perdido });
  const corpo = (...extra: ReturnType<typeof membro>[]) =>
    estado({ membros: [membro(1, 'Cabeça'), membro(2, 'Braço direito'), ...extra] });
  const radios = () => screen.getAllByRole('radio').map((r) =>
    Array.from(r.closest('label')!.querySelectorAll('span.block'), (s) => s.textContent!.trim()).join(' | '));

  it('(FE-192) o corpo mostra todas as partes, sem "Corpo todo", no celular e no computador', async () => {
    const t = await montar({ celular: true, inicial: corpo(membro(3, 'Perna', 2)) });
    expect(radios()).toEqual(['Cabeça | 9 de 9', 'Braço direito | 9 de 9', 'Perna | 7 de 9 · Ferido']);
    expect(t.texto()).not.toContain('Ver os');
  });

  it('(FE-192) tocar numa parte abre a gaveta e fechar desmarca', async () => {
    const t = await montar({ inicial: corpo() });
    fireEvent.click(screen.getByRole('radio', { name: /^Braço direito/ }));
    t.atualizar();
    expect(t.component['membroNaGaveta']()?.nome).toBe('Braço direito');
    t.component['fecharMembro']();
    t.atualizar();
    // O ngModel escreve na microtarefa seguinte
    await Promise.resolve();
    t.atualizar();
    expect((screen.getByRole('radio', { name: /^Braço direito/, hidden: true }) as HTMLInputElement).checked).toBe(false);
  });

  it('(FE-192) parte perdida: dano desabilitado na gaveta e "Curar o membro" manda só o que ela tem', async () => {
    const t = await montar({ inicial: estado({}, 100) });
    t.component['membroAberto'].set(2);
    t.atualizar();
    expect(document.querySelector('.p-drawer')?.textContent).toContain('Parte já perdida: dano não entra aqui.');
    expect((screen.getByRole('button', { name: 'Dano 5' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Curar 5' }) as HTMLButtonElement).disabled).toBe(false);
    t.clicar('Curar o membro');
    t.passar();
    expect(t.enviado(estado({}, 0))).toEqual([{ tipo: 'MEMBRO', valor: 9, membroId: 2 }]);
  });

  it('(FE-192) diálogo de vida: prévia, bloqueio e "Usar Corpo todo"', async () => {
    const t = await montar({ inicial: estado({}, 4) });
    t.clicar('Outro valor de vida');
    t.component['onde'].set(2);
    t.component['valor'].set(100);
    t.atualizar();
    expect(document.body.textContent).toContain('Entram 5 dos 100. O resto se perde.');
    t.component['confirmarValor'](false);
    t.atualizar();
    expect(t.texto()).toContain('Parte perdida: Braço direito. 5 dos 100 entraram.');
    t.clicar('Outro valor de vida');
    t.component['onde'].set(2);
    t.component['valor'].set(3);
    t.atualizar();
    expect(document.body.textContent).toContain('Parte já perdida: dano não entra aqui.');
    expect((screen.getByRole('button', { name: 'Aplicar dano' }) as HTMLButtonElement).disabled).toBe(true);
    t.clicar('Usar Corpo todo');
    expect(t.component['onde']()).toBe(0);
    expect(t.component['valor']()).toBe(3);
  });

  it('(FE-192) "Curar tudo" e "Zerar a vida" confirmam antes e valem para o jogador dono', async () => {
    const t = await montar({ inicial: estado({ vidaAtual: 10 }, 4) });
    const confirmacao = t.fixture.debugElement.injector.get(ConfirmationService);
    const pedidos: Confirmation[] = [];
    vi.spyOn(confirmacao, 'confirm').mockImplementation((c) => (pedidos.push(c), confirmacao));
    expect(screen.queryByRole('button', { name: 'Restaurar tudo' })).toBeNull();
    t.clicar('Curar tudo');
    expect(pedidos[0].message).toContain('curar todas as partes de Aria');
    pedidos[0].accept!();
    t.atualizar();
    expect(t.texto()).toContain('18 / 18');
    expect(t.texto()).toContain('Desfazer curar tudo');
    t.clicar('Zerar a vida');
    expect(pedidos[1].acceptButtonStyleClass).toBe('p-button-danger');
    pedidos[1].accept!();
    t.atualizar();
    expect(t.texto()).toContain('0 / 18');
    expect(t.texto()).not.toContain('100000');
    t.passar();
    expect(t.enviado(estado({ vidaAtual: 0 }))).toEqual([{ tipo: 'CURAR_TUDO' }, { tipo: 'VIDA', valor: -100000 }]);
  });

  it('(FE-121) a descrição aparece mesmo com efeitos e dano; curta, sem "Ler tudo"', async () => {
    const t = await montar({ inicial: estado({ condicoes: [envenenado] }) });
    expect(t.texto()).toContain('O veneno corrói o vigor.');
    expect(screen.queryByRole('button', { name: /^Ler tudo/ })).toBeNull();
    expect(t.texto()).not.toContain('Só o Mestre retira.');
  });

  it('(FE-121) descrição longa vem em duas linhas e abre', async () => {
    const descricao = 'Veneno. '.repeat(20).trim();
    const t = await montar({ inicial: estado({ condicoes: [{ ...envenenado, descricao }] }) });
    const texto = () => screen.getByText(descricao);
    expect(texto().classList).toContain('cortado');
    t.clicar('Ler tudo sobre Envenenado');
    expect(texto().classList).not.toContain('cortado');
    t.clicar('Ler menos sobre Envenenado');
    expect(texto().classList).toContain('cortado');
  });

  it('(FE-121) condição do Mestre: sem "Retirar" e com a frase', async () => {
    const t = await montar({ inicial: estado({ condicoes: [{ ...envenenado, podeRemover: false }] }) });
    expect(screen.queryByRole('button', { name: 'Retirar Envenenado' })).toBeNull();
    expect(t.texto()).toContain('Só o Mestre retira.');
  });

  it('(FE-121) ficha encerrada não diz quem retira', async () => {
    const t = await montar({ status: 'MORTA', inicial: estado({ podeEditar: false, condicoes: [{ ...envenenado, podeRemover: false }] }) });
    expect(t.texto()).toContain('Envenenado');
    expect(t.texto()).not.toContain('Só o Mestre retira.');
  });

  describe('(FE-121) linha de baixo', () => {
    /** Por seção: inteiro, fora, ou a fração do número à vista */
    let avisar: (vista: Record<string, boolean | number>) => void;
    let observados: Element[] = [];
    const margens: (string | undefined)[] = [];

    function comObservador() {
      vi.stubGlobal('IntersectionObserver', class {
        private readonly alvos: Element[] = [];
        constructor(aoMudar: IntersectionObserverCallback, opcoes?: IntersectionObserverInit) {
          margens.push(opcoes?.rootMargin);
          observados = this.alvos;
          avisar = (vista) => aoMudar(this.alvos.map((target) => {
            const fracao = Number(vista[target.closest('section')!.getAttribute('aria-labelledby')!]);
            return { target, isIntersecting: fracao > 0, intersectionRatio: fracao };
          }) as IntersectionObserverEntry[], this as unknown as IntersectionObserver);
        }
        observe(alvo: Element) { this.alvos.push(alvo); }
        disconnect() { this.alvos.length = 0; }
      });
    }

    const escondidos = (container: Element) => Array.from(container.querySelectorAll('.resumo > span'))
      .map((s) => s.classList.contains('no-cartao'));

    it('repete só o que saiu da vista, sem tirar nada do lugar', async () => {
      comObservador();
      const t = await montar({ celular: true });
      avisar({ 'sessao-vida': true, 'sessao-essencia': true });
      t.atualizar();
      expect(escondidos(t.container)).toEqual([true, true]);
      avisar({ 'sessao-vida': false, 'sessao-essencia': true });
      t.atualizar();
      expect(escondidos(t.container)).toEqual([false, true]);
      expect(t.container.querySelector('.resumo')!.textContent).toContain('4/4');
      expect(margens.at(-1)).toMatch(/^0px 0px -\d+px 0px$/);
    });

    it('olha o número, e cortado ainda conta como fora', async () => {
      comObservador();
      const t = await montar({ celular: true });
      expect(observados.map((o) => o.textContent?.trim())).toEqual(['18 / 18', '4 / 4']);
      avisar({ 'sessao-vida': 0.5, 'sessao-essencia': true });
      t.atualizar();
      expect(escondidos(t.container)).toEqual([false, true]);
    });

    it('(revisão) de só leitura para editável: o observador se refaz', async () => {
      comObservador();
      const t = await montar({ celular: true, inicial: estado({ podeEditar: false }) });
      const antes = margens.length;
      t.passar(30_000);
      http.expectOne(URL_REGRAS).flush({});
      t.ler(estado());
      expect(margens.length).toBeGreaterThan(antes);
    });

    it('(revisão) no resize a altura coberta é medida de novo', async () => {
      comObservador();
      const t = await montar({ celular: true });
      const antes = margens.length;
      window.dispatchEvent(new Event('resize'));
      t.atualizar();
      expect(margens.length).toBe(antes + 1);
    });

    it('sem IntersectionObserver mostra sempre os dois', async () => {
      const t = await montar({ celular: true });
      expect(escondidos(t.container)).toEqual([false, false]);
    });

    it('jogo sem essência: só a vida', async () => {
      comObservador();
      const t = await montar({ celular: true, inicial: estado({ essenciaAtual: null, essenciaTotal: null }) });
      expect(escondidos(t.container)).toEqual([false]);
      avisar({ 'sessao-vida': true });
      t.atualizar();
      expect(escondidos(t.container)).toEqual([true]);
    });
  });

  describe('(FE-164) combate', () => {
    const doMestre = { ...envenenado, podeRemover: false };

    it('no celular a condição fechada mostra efeitos e dano, sem descrição', async () => {
      const t = await montar({ celular: true, inicial: estado({ condicoes: [doMestre] }) });
      const linha = screen.getByRole('button', { name: /Envenenado ×2 · faltam 3 rodadas/ });
      expect(linha.getAttribute('aria-expanded')).toBe('false');
      expect(t.texto()).toContain('Vigor −5');
      expect(t.texto()).toContain('1 de dano por rodada');
      expect(t.texto()).not.toContain('O veneno corrói o vigor.');
      expect(t.texto()).not.toContain('Só o Mestre retira.');
      fireEvent.click(linha);
      t.atualizar();
      expect(t.texto()).toContain('O veneno corrói o vigor.');
      expect(t.texto()).toContain('Só o Mestre retira.');
      expect(screen.queryByRole('button', { name: 'Retirar Envenenado' })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Ler tudo/ })).toBeNull();
    });

    it('aberta, "Retirar" aparece para quem pode', async () => {
      const t = await montar({ celular: true, inicial: estado({ condicoes: [envenenado] }) });
      expect(screen.queryByRole('button', { name: 'Retirar Envenenado' })).toBeNull();
      t.clicar(/Envenenado/);
      expect(screen.getByRole('button', { name: 'Retirar Envenenado' })).toBeTruthy();
    });

    it('só leitura sem descrição: a linha não vira botão', async () => {
      const seca = { ...doMestre, descricao: null as unknown as string };
      const t = await montar({ celular: true, status: 'MORTA', inicial: estado({ podeEditar: false, condicoes: [seca] }) });
      expect(t.texto()).toContain('Envenenado ×2 · faltam 3 rodadas');
      expect(t.container.querySelector('.curta button')).toBeNull();
      expect(t.container.querySelector('.curta i')).toBeNull();
    });

    const outra = { ...envenenado, id: 39, nome: 'Caído', acumulos: 1 };
    it.each([
      [[envenenado, outra], [outra], 'sessao-condicoes'],
      [[envenenado], [], 'sessao-vida'],
    ])('retirada a condição que tinha o foco, ele vai para um título (%#)', async (antes, depois, titulo) => {
      const t = await montar({ celular: true, inicial: estado({ condicoes: antes, aplicaveis: [] }) });
      t.clicar(/Envenenado/);
      screen.getByRole('button', { name: 'Retirar Envenenado' }).focus();
      t.clicar('Retirar Envenenado');
      http.expectOne(`${URL_CONDICOES}/38`).flush(null);
      t.atualizar();
      t.ler(estado({ condicoes: depois, aplicaveis: [] }));
      t.passar(10);
      expect(document.activeElement?.id).toBe(titulo);
    });

    const aplicaveis = [{ condicaoId: 2, nome: 'Caído' }];
    it.each([[[]], [[envenenado]]])('no celular "Adicionar condição" fica em "Mais" (%#)', async (condicoes) => {
      const t = await montar({ celular: true, inicial: estado({ condicoes, aplicaveis }) });
      expect(screen.getAllByRole('button', { name: 'Adicionar condição' })).toHaveLength(1);
      expect(t.component['mais']().some((a) => a.id === 'condicao')).toBe(true);
      expect(t.container.querySelector('[aria-labelledby="sessao-condicoes"]')?.textContent ?? '').not.toContain('Adicionar');
    });

    it.each([[[]], [[envenenado]]])('no computador fica fora do quadro (%#)', async (condicoes) => {
      const t = await montar({ inicial: estado({ condicoes, aplicaveis }) });
      expect(screen.getAllByRole('button', { name: 'Adicionar condição' })).toHaveLength(1);
      expect(t.container.querySelector('[aria-labelledby="sessao-condicoes"]')?.textContent ?? '').not.toContain('Adicionar');
    });

    it('item usado diz o que houve, o desfazer diz o quê, e o aviso some na ação seguinte', async () => {
      const t = await montar({ celular: true, inicial: estado({ itens: [{ id: 2, nome: 'Poção de Cura', quantidade: 2 }] }) });
      t.clicar('Usar Poção de Cura');
      expect(t.texto()).toContain('Usou 1 Poção de Cura. O efeito não é aplicado sozinho.');
      expect(screen.getByRole('button', { name: 'Desfazer usar 1 Poção de Cura' }).textContent).toContain('−1 Poção de Cura');
      t.clicar('Perder 1 de vida');
      expect(t.texto()).not.toContain('Usou 1');
    });
  });

  describe('(FE-113) aptidões em "Para rolar"', () => {
    const NOMES = ['Acrobacia', 'Atletismo', 'Furtividade', 'Iniciativa', 'Percepção', 'Sobrevivência'];
    const resumo = (nomes = NOMES) => ({
      ...RESUMO,
      origens: { atributos: [], aptidoes: nomes.map((nome, i) => ({ id: i, configId: 11 + i, nome, total: 9 - i, origens: [] })) },
    }) as unknown as FichaResumo;

    async function comAptidoes(opcoes: Opcoes = {}, dados = resumo()) {
      const t = await montar(opcoes);
      setSignalInput(t.component, 'resumo', dados);
      t.atualizar();
      return t;
    }
    const linhas = (container: Element) =>
      Array.from(container.querySelectorAll('.aptidao .nome')).map((n) => n.textContent?.trim());
    const gaveta = () => document.body.querySelector('.p-drawer')?.textContent?.replace(/\s+/g, ' ') ?? '';
    const tocar = (t: Awaited<ReturnType<typeof montar>>, seletor: string) => {
      fireEvent.click(document.body.querySelector(seletor)!);
      t.passar(10);
    };

    it('sem nenhuma usada, as quatro de maior total e o botão da lista', async () => {
      const t = await comAptidoes();
      expect(linhas(t.container)).toEqual(NOMES.slice(0, 4));
      expect(screen.getByRole('button', { name: 'Ver as 6 aptidões' })).toBeTruthy();
      expect(titulos(t.container)).toContain('Para rolar');
    });

    it('no celular são duas, e a usada pela lista toma o lugar da de menor total', async () => {
      const t = await comAptidoes({ celular: true });
      expect(linhas(t.container)).toEqual(NOMES.slice(0, 2));
      t.clicar('Ver as 6 aptidões');
      tocar(t, '[data-teste="aptidao-16"] button');
      t.component['fecharTestes']();
      t.atualizar();
      expect(linhas(t.container)).toEqual(['Acrobacia', 'Sobrevivência']);
    });

    it('com uma só, o botão fala no singular', async () => {
      await comAptidoes({}, resumo(['Acrobacia']));
      expect(screen.getByRole('button', { name: 'Ver a aptidão' })).toBeTruthy();
    });

    it('aptidões desligadas: a parte some', async () => {
      const t = await comAptidoes({ regras: { partes: { APTIDOES: false } } });
      expect(t.texto()).not.toContain('Aptidões');
      expect(screen.queryByRole('button', { name: 'Ver as 6 aptidões' })).toBeNull();
    });

    it('abrir pela lista e voltar mantém a busca; a linha só muda ao fechar', async () => {
      const t = await comAptidoes();
      t.clicar('Ver as 6 aptidões');
      const busca = () => document.body.querySelector<HTMLInputElement>('input[aria-label="Buscar aptidão"]')!;
      expect(document.activeElement).not.toBe(busca());
      fireEvent.input(busca(), { target: { value: 'sobreviv' } });
      t.passar(10);
      tocar(t, '[data-teste="aptidao-16"] button');
      expect(gaveta()).toContain('Sobrevivência +4');
      expect(gaveta()).toContain('De onde vem o +4');
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Voltar às aptidões');
      expect(linhas(t.container)).toEqual(NOMES.slice(0, 4));

      tocar(t, '[aria-label="Voltar às aptidões"]');
      expect(busca().value).toBe('sobreviv');
      expect(document.activeElement?.getAttribute('aria-label')).toContain('Sobrevivência');

      t.component['fecharTestes']();
      t.atualizar();
      expect(linhas(t.container)).toEqual(['Acrobacia', 'Atletismo', 'Furtividade', 'Sobrevivência']);
    });

    it('resumo novo atualiza a conta aberta; aptidão apagada volta para a lista', async () => {
      const t = await comAptidoes();
      t.clicar('Ver as 6 aptidões');
      tocar(t, '[data-teste="aptidao-11"] button');
      const novo = resumo();
      novo.origens!.aptidoes![0].total = 2;
      setSignalInput(t.component, 'resumo', novo);
      t.atualizar();
      expect(gaveta()).toContain('Mudou agora: era +9, ficou +2.');

      const semAPrimeira = resumo();
      semAPrimeira.origens!.aptidoes!.shift();
      setSignalInput(t.component, 'resumo', semAPrimeira);
      t.atualizar();
      expect(gaveta()).not.toContain('De onde vem');
      expect(document.body.querySelector('input[aria-label="Buscar aptidão"]')).not.toBeNull();
    });

    const URL_FAVORITA = `${URL_FICHA}/aptidoes/13/favorita`;
    const estrela = () => document.body.querySelector<HTMLButtonElement>('button[aria-label="Marcar Furtividade como favorita"]');

    it('(FE-239) a favorita vem primeiro, e o resto completa sem repetir', async () => {
      const t = await comAptidoes({ inicial: estado({ aptidoesFavoritas: [15, 99] }) });
      expect(linhas(t.container)).toEqual(['Percepção', 'Acrobacia', 'Atletismo', 'Furtividade']);
      t.celular.set(true);
      t.atualizar();
      expect(linhas(t.container)).toEqual(['Percepção', 'Acrobacia']);
    });

    it('(FE-239) a estrela muda na hora e chama a rota', async () => {
      const t = await comAptidoes({ celular: true, inicial: estado({ aptidoesFavoritas: [] }) });
      t.clicar('Ver as 6 aptidões');
      tocar(t, '[aria-label="Marcar Furtividade como favorita"]');
      expect(estrela()!.getAttribute('aria-pressed')).toBe('true');
      expect(linhas(t.container)).toEqual(['Furtividade', 'Acrobacia']);
      const pedido = http.expectOne(URL_FAVORITA);
      expect(pedido.request.method).toBe('PUT');
      expect(pedido.request.body).toEqual({ favorita: true });
      pedido.flush(null);
      t.atualizar();
      t.ler(estado({ aptidoesFavoritas: [13] }));
      expect(estrela()!.getAttribute('aria-pressed')).toBe('true');
    });

    it('(FE-239) se falhar, a estrela volta e a frase do servidor aparece', async () => {
      const t = await comAptidoes({ inicial: estado({ aptidoesFavoritas: [] }) });
      t.clicar('Ver as 6 aptidões');
      tocar(t, '[aria-label="Marcar Furtividade como favorita"]');
      http.expectOne(URL_FAVORITA).flush({ message: 'Você já tem 4 favoritas. Tire uma antes.' }, { status: 400, statusText: 'x' });
      t.atualizar();
      expect(estrela()!.getAttribute('aria-pressed')).toBe('false');
      expect(toast.error).toHaveBeenCalledWith('Você já tem 4 favoritas. Tire uma antes.');
    });

    it.each([
      ['servidor antigo', {}],
      ['ficha só para leitura', { podeEditar: false, aptidoesFavoritas: [] }],
    ])('(FE-239) %s: sem estrela', async (_caso, parcial) => {
      const t = await comAptidoes({ inicial: estado(parcial) });
      t.clicar('Ver as 6 aptidões');
      expect(estrela()).toBeNull();
    });

    it('(FE-239) sem internet: sem estrela, e a favorita continua no topo', async () => {
      const t = await comAptidoes({ inicial: estado({ aptidoesFavoritas: [15] }) });
      t.component['ciclo']();
      http.expectOne(URL_ESTADO).error(new ProgressEvent('error'));
      t.atualizar();
      t.clicar('Ver as 6 aptidões');
      expect(estrela()).toBeNull();
      expect(linhas(t.container)[0]).toBe('Percepção');
    });

    it('tocar na linha abre a conta com o dado e conta como uso', async () => {
      const t = await comAptidoes();
      tocar(t, '.aptidao button');
      expect(gaveta()).toContain('Acrobacia +9');
      expect(JSON.parse(localStorage.getItem('testes:3:7')!)[0].em).toBeGreaterThan(0);
    });
  });

  it('o bônus de "Para rolar" abre a tabela do dado, com o total do botão', async () => {
    const t = await montar();
    t.clicar('BBA: +6. Ver com o dado');
    expect(document.body.textContent).toContain('Ache o número do d20');
    expect(document.body.textContent).toContain('BBA +6');
  });

  async function montar(opcoes: Opcoes = {}) {
    const { inicial = estado(), isMestre = false, celular = false, deitado = false, status = 'ATIVA', regras, jogoId, semCatalogo = [], companheiros = [], companheiro = false } = opcoes;
    const ehCelular = signal(celular);
    const view = await render(FichaSessaoTabComponent, {
      detectChangesOnRender: false,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: FABRICA_EVENT_SOURCE,
          useValue: () => {
            const canal = { readyState: 0, close() {} } as unknown as EventSource;
            canais.push(canal);
            return canal;
          },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 3 }), expirarSessao: vi.fn(), saiu: signal(false) } },
        { provide: ToastService, useValue: toast },
        { provide: RolagensService, useValue: rolagens },
        MessageService,
        { provide: ContextService, useValue: { ehMestreAtivo: () => false } },
        { provide: PainelLeituraService, useValue: { getEstadoCombate: () => of(estado()) } },
        { provide: FichasApiService, useFactory: () => {
          const http = inject(HttpClient);
          return {
            getAtributos: atributos,
            listCompanheiros: () => of(companheiros),
            aplicarCondicao: (id: number, dto: object) => http.post(`/api/v1/fichas/${id}/condicoes`, dto),
            retirarCondicao: (id: number, c: number) => http.delete(`/api/v1/fichas/${id}/condicoes/${c}`),
            favoritarAptidao: (id: number, a: number, favorita: boolean) =>
              http.put(`/api/v1/fichas/${id}/aptidoes/${a}/favorita`, { favorita }),
          };
        } },
        { provide: FichaBusinessService, useValue: { canEdit: () => true } },
        { provide: ConfigStore, useValue: {
          atributos: signal([{ id: 1, abreviacao: 'VIG', nome: 'Vigor' }, { id: 2, abreviacao: 'CON', nome: 'Constituição' }]),
          atributoVidaId: signal(2),
          aptidoes: signal([{ id: 11, tipoAptidaoNome: 'Física' }]),
        } },
        { provide: TelaCelular, useValue: { celular: ehCelular, deitado: signal(deitado) } },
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
    if (companheiro) setSignalInput(component, 'companheiro', true);
    if (jogoId) setSignalInput(component, 'jogoId', jogoId);
    component.estadoAlterado.subscribe(alterado);
    http = TestBed.inject(HttpTestingController);
    const atualizar = () => view.fixture.detectChanges();
    atualizar();

    const pedidoDaFicha = http.expectOne(URL_FICHA);
    // Com o jogo já conhecido, as regras saem antes de a ficha responder
    const junto = jogoId ? http.expectOne(URL_REGRAS) : null;
    pedidoDaFicha.flush({ id: 7, jogoId: 1, status, jogadorId: 3 });
    const pedidoDasRegras = junto ?? http.expectOne(URL_REGRAS);
    if (regras) pedidoDasRegras.flush(regras);
    else pedidoDasRegras.flush({}, { status: 404, statusText: 'Not Found' });
    if (inicial) http.expectOne(URL_ESTADO).flush(inicial);
    atualizar();
    const mochila = (ids: number[]) => {
      const itens = ids.map((id) => ({ id, itemConfigId: semCatalogo.includes(id) ? null : 100 + id }));
      http.expectOne(URL_ITENS).flush({ equipados: [], inventario: itens });
      atualizar();
    };
    if (inicial?.itens?.length) mochila(inicial.itens.map((i) => i.id));

    const passar = (ms = 800) => { vi.advanceTimersByTime(ms); atualizar(); };
    const clicar = (nome: string | RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: nome }));
      atualizar();
    };
    const ler = (e: FichaEstadoCombate) => { http.expectOne(URL_ESTADO).flush(e); atualizar(); };
    const texto = () => (view.container.textContent ?? '').replace(/\s+/g, ' ');
    /** Responde o envio aberto com o estado de agora; `resultados` por ação, na ordem */
    const enviado = (depois: FichaEstadoCombate, resultados: object[] = []) => {
      const req = http.expectOne(URL_ACOES);
      const acoes = req.request.body.acoes as { id: string; valor?: number; tipo: string }[];
      req.flush({
        estado: depois,
        resultados: acoes.map((a, i) => ({
          id: a.id, vida: a.tipo === 'VIDA' ? a.valor : 0, essencia: 0, membroId: null, membro: 0, motivo: null,
          ...resultados[i],
        })),
      });
      atualizar();
      return acoes.map(({ id: _id, ...resto }) => resto);
    };
    return { ...view, component, celular: ehCelular, atualizar, passar, clicar, ler, texto, enviado, mochila };
  }

  it('essência desligada ou religada: a regra nova relê o estado-combate sozinha', async () => {
    const t = await montar();
    TestBed.inject(TempoRealService).ligar();
    canais.at(-1)!.onopen!(new Event('open'));
    const regraMudou = () =>
      canais.at(-1)!.onmessage!(new MessageEvent('message', { data: JSON.stringify({ tipo: 'regras', jogoId: 1, v: 2 }) }));

    regraMudou();
    t.ler(estado({ essenciaAtual: null, essenciaTotal: null }));
    expect(t.texto()).not.toContain('Essência');

    regraMudou();
    t.ler(estado());
    expect(t.texto()).toContain('4 / 4');
  });

  it('carga: dentro do limite só peso e limite; passando, o aviso muda na própria leitura', async () => {
    const carga = { peso: 12, limite: 32, temFaixas: true, faixa: null, aliviar: null };
    const t = await montar({ inicial: estado({ carga }) });
    expect(t.texto()).toContain('Peso 12 de 32 kg');
    expect(t.texto()).not.toContain('Alivie');

    (t.component as unknown as { ciclo(): void }).ciclo();
    t.ler(estado({ carga: {
      ...carga, peso: 42, aliviar: 10,
      faixa: { aPartirDe: 100, penalidades: [{ alvo: 'ATRIBUTO', alvoConfigId: 3, alvoNome: 'Agilidade', valor: 2 }] },
    } }));

    expect(t.texto()).toContain('Peso 42 de 32 kg. Agilidade −2. Alivie 10 kg para voltar ao normal.');
  });

  it('sem carga na resposta, nada sobre peso', async () => {
    const t = await montar({ inicial: estado({ carga: null }) });
    expect(t.texto()).not.toContain('Peso');
  });

  it('mostra vida e essência, sem "Salvar estado"', async () => {
    const t = await montar();
    expect(t.texto()).toContain('18 / 18');
    expect(t.texto()).toContain('4 / 4');
    expect(t.texto()).not.toContain('Salvar estado');
  });

  it('dez toques em −1 geram um POST, sem toast, e avisam o cabeçalho', async () => {
    const t = await montar();
    for (let i = 0; i < 10; i++) t.clicar('Perder 1 de vida');
    expect(t.texto()).toContain('8 / 18');
    t.passar();
    expect(t.enviado(estado({ vidaAtual: 8 }))).toHaveLength(10);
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
    fireEvent.click(screen.getByRole('radio', { name: /^Braço direito/ }));
    t.atualizar();
    t.component['aplicarNoMembro'](5);
    t.atualizar();
    expect(t.texto()).toContain('Perdido: Braço direito');
    expect(t.texto()).toContain('Parte perdida: Braço direito. 5 dos 5 entraram.');
    expect(t.container.querySelector('app-corpo')?.textContent).toContain('0 de 9 · Perdido');
  });

  it('(10) dano por membro desligado: só vida e essência, sem o corpo, envio só de vida', async () => {
    const t = await montar({ regras: { usaDanoPorMembro: false }, inicial: estado({}, 9) });
    expect(t.texto().toLowerCase()).not.toContain('membro');
    expect(t.texto()).not.toContain('Perdido');
    t.clicar('Outro valor de vida');
    expect(document.querySelector('app-corpo')).toBeNull();
    t.component['valor'].set(3);
    t.component['confirmarValor'](false);
    t.passar();
    expect(t.enviado(estado({ vidaAtual: 15 }, 9))).toEqual([{ tipo: 'VIDA', valor: -3 }]);
  });

  it('(10b) desligar com a gaveta aberta a fecha na próxima leitura', async () => {
    const t = await montar();
    fireEvent.click(screen.getByRole('radio', { name: /^Braço direito/ }));
    t.atualizar();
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
    http.expectOne(URL_ACOES).error(new ProgressEvent('error'), { status: 0 });
    t.atualizar();
    expect(t.texto()).toContain('Sem conexão. 3 mudanças guardadas neste aparelho.');
  });

  it('envio recusado: diz o que não foi salvo, trava os botões e "Descartar" libera', async () => {
    const t = await montar({ celular: true });
    t.clicar('Perder 5 de vida');
    t.clicar('Perder 1 de essência');
    t.passar();
    http.expectOne(URL_ACOES).flush({ message: 'Acesso negado' }, { status: 403, statusText: 'x' });
    t.atualizar();
    t.ler(estado());
    expect(t.texto()).toContain('Não foi salvo: −5 de vida, −1 de essência. Acesso negado');
    expect(t.texto()).toContain('18 / 18');
    for (const nome of ['Perder 1 de vida', 'Aplicar dano', 'Curar', 'Gastar essência']) {
      expect((screen.getByRole('button', { name: nome }) as HTMLButtonElement).disabled).toBe(true);
    }
    t.clicar('Descartar');
    expect((screen.getByRole('button', { name: 'Perder 1 de vida' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('o que não entrou aparece com o motivo até o "Entendi"; o que entrou em parte, só o motivo', async () => {
    const t = await montar();
    t.clicar('Perder 5 de vida');
    t.clicar('Perder 1 de vida');
    t.passar();
    t.enviado(estado(), [
      { vida: 0, motivo: 'Esta ficha está morta e não recebe mudanças.' },
      { vida: -1, motivo: 'O membro não existe mais; só a vida voltou.' },
    ]);
    expect(t.texto()).toContain('Não entrou: −5 de vida. Esta ficha está morta e não recebe mudanças.');
    expect(t.texto()).not.toContain('Não entrou: −1');
    expect(t.texto()).toContain('só a vida voltou.');
    t.clicar('Entendi');
    expect(t.texto()).not.toContain('Não entrou');
  });

  it('avisa quando a vida muda por fora', async () => {
    const t = await montar();
    t.passar(30_000);
    http.expectOne(URL_REGRAS).flush({});
    t.ler(estado({ vidaAtual: 12 }));
    expect(toast.info).toHaveBeenCalledTimes(1);
    expect(toast.info.mock.calls[0][0]).toBe('Sua vida mudou: 18 → 12.');
    // Sai embaixo: em cima cobria o voltar e o título
    expect(toast.info.mock.calls[0][3]).toBe('rodape');
  });

  it('(T1) morta no meio da sessão: os botões somem na leitura seguinte', async () => {
    const t = await montar();
    t.passar(30_000);
    http.expectOne(URL_REGRAS).flush({});
    t.ler(estado({ podeEditar: false }));
    expect(screen.queryByRole('button', { name: 'Perder 1 de vida' })).toBeNull();
  });

  it('(T2) ficha não lida: sem botões, e relê no ciclo', async () => {
    const t = await montar();
    t.component['abrir'](7);
    t.component['fila']()!.ficha.set(null);
    t.component['ciclo']();
    http.expectOne(URL_FICHA).error(new ProgressEvent('error'), { status: 0 });
    http.match(URL_ESTADO).forEach((r) => r.flush(estado()));
    t.component['fila']()!.ficha.set(null);
    t.atualizar();
    expect(screen.queryByRole('button', { name: 'Perder 1 de vida' })).toBeNull();
    t.component['ciclo']();
    http.expectOne(URL_FICHA).flush({ id: 7, jogoId: 1, status: 'ATIVA', jogadorId: 3 });
  });

  it('(T3) leitura que falha não diz "Salvo"', async () => {
    const t = await montar();
    t.clicar('Perder 1 de vida');
    t.passar();
    t.enviado(estado({ vidaAtual: 17 }));
    t.passar(30_000);
    http.expectOne(URL_REGRAS).flush({});
    http.expectOne(URL_ESTADO).flush({}, { status: 403, statusText: 'x' });
    t.atualizar();
    expect(t.texto()).toContain('Última leitura às');
    expect(t.texto()).not.toContain('Salvo');
  });

  it('Enter no diálogo aberto com os dois botões não aplica nada', async () => {
    const t = await montar();
    t.clicar('Outro valor de vida');
    t.component['valor'].set(3);
    t.atualizar();
    fireEvent.keyDown(document.querySelector('#sessao-valor')!, { key: 'Enter' });
    t.atualizar();
    expect(t.component['dialogo']()).not.toBeNull();
    expect(t.component['fila']()!.pendentes()).toBe(0);
  });

  it('QA-63: restaurar pede confirmação; cancelar não chama a API', async () => {
    const t = await montar({ isMestre: true, inicial: estado({ vidaAtual: 5 }) });
    const servico = t.fixture.debugElement.injector.get(ConfirmationService);
    let pergunta!: Confirmation;
    vi.spyOn(servico, 'confirm').mockImplementation((c) => { pergunta = c; return servico; });

    t.clicar('Restaurar tudo');
    expect(pergunta.message).toBe('Restaurar vida, essência e membros de Aria ao máximo?');
    http.expectNone(URL_ACOES);
    pergunta.accept!();
    expect(t.enviado(estado())).toEqual([{ tipo: 'RESTAURAR' }]);
  });

  it('restaurar é reversível: sem cor de aviso no botão nem de perigo na barra', async () => {
    const t = await montar({ isMestre: true });
    expect(screen.getByRole('button', { name: 'Restaurar tudo' }).className).not.toContain('p-button-warn');
    expect(t.component['mais']().find((a) => a.id === 'restaurar')?.perigo).toBeFalsy();
  });

  it('jogador não vê "Restaurar tudo"', async () => {
    await montar();
    expect(screen.queryByRole('button', { name: 'Restaurar tudo' })).toBeNull();
  });

  it('ficha morta: números sem botões e sem barra', async () => {
    const t = await montar({ status: 'MORTA', celular: true, inicial: estado({ podeEditar: false }) });
    expect(t.texto()).toContain('18 / 18');
    expect(screen.queryByRole('button', { name: 'Perder 1 de vida' })).toBeNull();
    expect(screen.queryByTestId('barra')).toBeNull();
  });

  it('no celular a barra leva dano, cura e essência; o "Outro" sai dos cartões', async () => {
    const t = await montar({ celular: true, isMestre: true });
    for (const nome of ['Aplicar dano', 'Curar', 'Gastar essência', 'Recuperar essência', 'Restaurar tudo']) {
      expect(screen.getByRole('button', { name: nome })).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: 'Outro valor de vida' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Outro valor de essência' })).toBeNull();
    t.clicar('Aplicar dano');
    expect(t.component['dialogo']()).toEqual({ recurso: 'vida', modo: 'tirar' });
    expect(screen.getByRole('radio', { name: /Corpo todo/, hidden: true })).toBeTruthy();
  });

  it('"Para rolar" vem aberto, antes dos membros, e o ímpeto só ao abrir', async () => {
    const t = await montar();
    const titulos = Array.from(t.container.querySelectorAll('h3')).map((h) => h.textContent?.trim());
    expect(titulos.indexOf('Para rolar')).toBeGreaterThan(-1);
    expect(titulos.indexOf('Para rolar')).toBeLessThan(titulos.indexOf('Membros do corpo'));
    expect(t.texto()).toContain('+6BBA');
    expect(atributos).not.toHaveBeenCalled();
    t.clicar('Ímpetos');
    expect(atributos).toHaveBeenCalledTimes(1);
    expect(t.texto()).toContain('Força (FOR)');
    expect(t.texto()).toContain('2,5');
  });

  it('(M4) o campo "Quanto" para em 100000', async () => {
    const t = await montar();
    t.clicar('Outro valor de vida');
    expect(document.querySelector('#sessao-valor')!.getAttribute('aria-valuemax')).toBe('100000');
  });

  it('(B4) resposta da ficha antiga não marca a nova como lida', async () => {
    const t = await montar();
    t.component['abrir'](7);
    t.component['ciclo']();
    const antiga = http.expectOne(URL_FICHA);
    http.match(URL_ESTADO).forEach((r) => r.flush(estado()));
    t.component['abrir'](8);
    antiga.flush({ id: 7, jogoId: 1, status: 'ATIVA', jogadorId: 3 });
    http.match(URL_REGRAS);
    expect(() => t.component['ciclo']()).not.toThrow();
    http.expectOne('/api/v1/fichas/8');
  });

  it('(B7) restaurar confirmado vale para a ficha que abriu a pergunta', async () => {
    const t = await montar({ isMestre: true, inicial: estado({ vidaAtual: 5 }) });
    const servico = t.fixture.debugElement.injector.get(ConfirmationService);
    let pergunta!: Confirmation;
    vi.spyOn(servico, 'confirm').mockImplementation((c) => { pergunta = c; return servico; });
    t.clicar('Restaurar tudo');
    t.component['abrir'](8);
    pergunta.accept!();
    http.expectOne(URL_ACOES);
    http.expectNone('/api/v1/fichas/8/sessao/acoes');
  });

  it('essência desligada: sem cartão, sem barra dela e sem "null"', async () => {
    const t = await montar({ inicial: estado({ essenciaAtual: null, essenciaTotal: null }) });
    expect(t.texto()).not.toMatch(/Essência|essência|null/);
  });

  it('Meus dados mostra um por linha, logo depois da essência', async () => {
    const { texto, container } = await montar({
      inicial: estado({
        dados: [
          { nome: 'Dano ofensivo', dado: '1D4', proximoDado: null, proximoNivel: null, proximaVantagem: null },
          { nome: 'Força máxima', dado: '1D5', proximoDado: null, proximoNivel: null, proximaVantagem: null },
        ],
      }),
    });
    expect(texto()).toContain('Meus dados');
    expect(texto()).toContain('Dano ofensivo1D4');
    expect(texto()).toContain('Força máxima1D5');
    const secoes = [...container.querySelectorAll('section.cartao')].map((s) => s.getAttribute('aria-labelledby'));
    expect(secoes.indexOf('sessao-dados')).toBe(secoes.indexOf('sessao-essencia') + 1);
  });

  it('sem dados não há o cartão', async () => {
    const { texto } = await montar({ inicial: estado({ dados: [] }) });
    expect(texto()).not.toContain('Meus dados');
  });

  describe('consumíveis', () => {
    const FLECHAS = [{ id: 2, nome: 'Flecha', quantidade: 20 }];
    const comItens = (itens = FLECHAS) => estado({ itens });
    const item = (delta: number) => ({ item: delta, itemId: 2 });

    it('sem itens não há cartão', async () => {
      const t = await montar({ inicial: comItens([]) });
      expect(t.texto()).not.toContain('Consumíveis');
    });

    it('item sem catálogo não entra, nem na contagem', async () => {
      const itens = [...FLECHAS, { id: 3, nome: 'Amuleto da avó', quantidade: 1 }];
      const t = await montar({ inicial: comItens(itens), semCatalogo: [3] });
      expect(t.texto()).toContain('Flecha');
      expect(t.texto()).not.toContain('Amuleto');
      expect(t.texto()).not.toContain('Ver todos');
    });

    it('só item sem catálogo: não há cartão', async () => {
      const t = await montar({ inicial: comItens([{ id: 3, nome: 'Amuleto', quantidade: 1 }]), semCatalogo: [3] });
      expect(t.texto()).not.toContain('Consumíveis');
    });

    it('item que chega depois é conferido antes de aparecer; o que já se sabe fica no aparelho', async () => {
      const t = await montar({ inicial: comItens() });
      t.component['fila']()!.ler();
      t.ler(comItens([...FLECHAS, { id: 4, nome: 'Poção', quantidade: 1 }]));
      expect(t.texto()).not.toContain('Poção');
      t.mochila([2, 4]);
      expect(t.texto()).toContain('Poção');
      expect(localStorage.getItem('itens-sem-catalogo:7')).toContain('"4":false');
    });

    it('sem nenhuma classificação da ficha mostra todos, mesmo com a mochila falhando', async () => {
      const t = await montar({ inicial: comItens([]) });
      t.component['fila']()!.ler();
      t.ler(comItens());
      expect(t.texto()).toContain('Flecha');
      http.expectOne(URL_ITENS).error(new ProgressEvent('error'), { status: 0 });
      t.atualizar();
      expect(t.texto()).toContain('Flecha');
    });

    it('usar sobe sozinho, baixa na hora e desfaz', async () => {
      const t = await montar({ inicial: comItens() });
      t.clicar('Usar Flecha');
      expect(t.texto()).toContain('19');
      t.passar();
      expect(t.enviado(comItens([{ id: 2, nome: 'Flecha', quantidade: 19 }]), [item(-1)]))
        .toEqual([{ tipo: 'ITEM', itemId: 2, valor: -1 }]);
      t.clicar('Desfazer usar 1 Flecha');
      expect(t.texto()).toContain('20');
      t.passar();
      expect(t.enviado(comItens(), [item(1)])).toEqual([{ tipo: 'DESFAZER', alvo: expect.any(String) }]);
    });

    it('sem sinal fica pendente e sobe com o mesmo id', async () => {
      const t = await montar({ inicial: comItens() });
      t.clicar('Usar Flecha');
      t.passar();
      const primeiro = http.expectOne(URL_ACOES);
      const [antes] = primeiro.request.body.acoes;
      primeiro.error(new ProgressEvent('error'), { status: 0 });
      t.atualizar();
      expect(t.texto()).toContain('Sem conexão. 1 mudança guardada neste aparelho.');
      expect(t.texto()).toContain('19');
      t.passar(2000);
      const segundo = http.expectOne(URL_ACOES);
      expect(segundo.request.body.acoes).toEqual([antes]);
      segundo.flush({ estado: comItens([{ id: 2, nome: 'Flecha', quantidade: 19 }]), resultados: [
        { id: antes.id, vida: 0, essencia: 0, membroId: null, membro: 0, motivo: null, itemId: 2, item: -1 },
      ] });
    });

    it('zerado só aparece em "Ver todos"; quatro primeiros à vista', async () => {
      const itens = ['Flecha', 'Virote', 'Poção', 'Ração', 'Tocha'].map((nome, i) => ({ id: i + 1, nome, quantidade: 3 }));
      const t = await montar({ inicial: comItens([{ id: 9, nome: 'Vazio', quantidade: 0 }, ...itens]) });
      expect(t.texto()).not.toContain('Vazio');
      expect(t.texto()).not.toContain('Tocha');
      t.clicar('Ver todos (6)');
      expect(t.texto()).toContain('Tocha');
      expect(t.texto()).toContain('Acabou');
      expect((screen.getByRole('button', { name: 'Usar Vazio' }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('dado de item mostra o item', async () => {
      const t = await montar({ inicial: estado({ dados: [
        { nome: 'Fogo', dado: '2D6', proximoDado: null, proximoNivel: null, proximaVantagem: null, origem: 'Espada Longa' },
      ] }) });
      expect(t.texto()).toContain('Espada Longa');
    });
  });

  describe('(FE-72) desfazer a cura guardada pela penalidade', () => {
    const cheia = () => estado({ vidaAtual: 12, vidaTotal: 12 });

    async function curar(resultado: object, inicial = cheia()) {
      const t = await montar({ inicial });
      t.clicar('Recuperar 5 de vida');
      t.passar();
      t.enviado(cheia(), [resultado]);
      return t;
    }

    it('o botão diz o que volta e, sem mudar o número, explica em uma frase', async () => {
      const t = await curar({ vida: 0, vidaGuardada: 2 });

      expect(screen.getByRole('button', { name: 'Desfazer +2 de vida' })).toBeTruthy();
      expect(t.texto()).toContain('O número não muda: a penalidade está segurando essa cura.');
    });

    it('quando aparece só uma parte, diz quanto o número baixa', async () => {
      const t = await curar({ vida: 1, vidaGuardada: 3 });

      expect(screen.getByRole('button', { name: 'Desfazer +3 de vida' })).toBeTruthy();
      expect(t.texto()).toContain('O número sobe só 1: a penalidade está segurando o resto.');
    });

    it('(FE-164) a frase some na ação seguinte e não volta ao desfazer', async () => {
      const t = await curar({ vida: 1, vidaGuardada: 3 });
      t.clicar('Perder 1 de essência');
      expect(t.texto()).not.toContain('penalidade');
      t.clicar(/^Desfazer/);
      expect(t.texto()).not.toContain('penalidade');
    });

    it('(FE-164) ao abrir de novo a tela a frase não volta', async () => {
      await curar({ vida: 1, vidaGuardada: 3 });
      TestBed.resetTestingModule();
      const t = await montar({ inicial: cheia() });
      expect(screen.getByRole('button', { name: 'Desfazer +3 de vida' })).toBeTruthy();
      expect(t.texto()).not.toContain('penalidade');
    });

    it('sem os campos, o botão fica como era e não há frase', async () => {
      const t = await curar({ vida: 5 });

      expect(screen.getByRole('button', { name: 'Desfazer +5 de vida' })).toBeTruthy();
      expect(t.texto()).not.toContain('penalidade');
    });
  });

  it('membro em 0 / 0 com vida diz ali que a parte arredonda para zero (FE-111)', async () => {
    const braco = { membroCorpoConfigId: 2, nome: 'Braço direito', vida: 0, danoRecebido: 0, vidaRestante: 0 };
    const t = await montar({ inicial: estado({ vidaAtual: 8, vidaTotal: 8, membros: [braco] }) });

    expect(t.texto()).toContain('Braço direito: cada membro aguenta uma parte da vida máxima (8), arredondada para baixo.');
  });

  it('gaveta do membro 0 / 0 repete o motivo e não oferece Dano nem Curar (FE-145)', async () => {
    const braco = { membroCorpoConfigId: 2, nome: 'Braço direito', vida: 0, danoRecebido: 0, vidaRestante: 0 };
    const t = await montar({ inicial: estado({ vidaAtual: 8, vidaTotal: 8, membros: [braco] }) });

    t.component['membroAberto'].set(2);
    t.fixture.detectChanges();
    // O ngModel do corpo marca a tela pelo relógio, que aqui é falso
    t.passar(0);

    const gaveta = document.querySelector('.p-drawer')?.textContent ?? '';
    expect(gaveta).toContain('arredondada para baixo');
    expect(gaveta).not.toContain('Dano 1');
    expect(gaveta).not.toContain('Curar');
  });
});
