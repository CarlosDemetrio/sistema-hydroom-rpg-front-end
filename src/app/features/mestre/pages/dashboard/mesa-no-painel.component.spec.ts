/** A mesa online no Painel do Mestre: o template de verdade, com a lista e os menus. */
import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmationService } from 'primeng/api';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Ficha } from '@core/models';
import type { EstadoDaMesa, JogadaAVista, Pedido } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarInputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { DadoDaMesaComponent } from '@shared/components/mesa/dado-da-mesa.component';
import { LinhaDaJogadaComponent } from '@shared/components/mesa/linha-da-jogada.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { PessoasDaMesaComponent } from '@shared/components/mesa/pessoas-da-mesa.component';
import { RolarNaMesaComponent } from '@shared/components/mesa/rolar-na-mesa.component';
import { MesaNoPainelComponent } from './mesa-no-painel.component';
import { PainelLeituraService } from './painel-leitura.service';

registrarInputs(MesaNoPainelComponent, ['jogoId', 'fichas']);
registrarInputs(LinhaDaJogadaComponent, ['jogada', 'mestre']);

@Component({ selector: 'app-janela-da-carteira', template: '<h2>{{ titulo }}</h2><ng-content /><ng-content select="[rodape]" />' })
class JanelaFalsa {
  @Input() titulo = '';
  @Input() travada = false;
  @Output() fechar = new EventEmitter<void>();
}
@Component({ selector: 'app-rolar-na-mesa', template: 'rolando por {{ fichaId ?? "Mestre" }} como {{ mestre }}' })
class RolarFalso {
  @Input() jogoId = 0;
  @Input() resumo: unknown = null;
  @Input() fichaId: number | null = null;
  @Input() mestre = false;
  @Output() fechar = new EventEmitter<void>();
}
@Component({ selector: 'app-dado-da-mesa', template: '' })
class DadoFalso {}
@Component({ selector: 'app-pessoas-da-mesa', template: '' })
class PessoasFalsas {
  @Input() pessoas: unknown[] = [];
}
@Component({ selector: 'app-ajuda', template: '' })
class AjudaFalsa {
  @Input() chave = '';
}

const jogada = (extra: Partial<JogadaAVista> = {}): JogadaAVista => ({
  id: 'j1', quem: 'Bia', titulo: 'Furtividade', tipo: 'APTIDAO', dados: [{ faces: 20, valor: 17 }], bonus: 6, ajuste: 0,
  total: 23, em: '2026-12-28T10:00:00', fisico: false, sorte: false, minha: true, anulada: false, visibilidade: 'ABERTA',
  ...extra,
});

const FICHAS = [
  { id: 1, nome: 'Aria', isNpc: false, status: 'ATIVA' },
  { id: 2, nome: 'Goblin', isNpc: true, status: 'ATIVA', visivelGlobalmente: false },
  { id: 3, nome: 'Caído', isNpc: false, status: 'MORTA' },
] as Ficha[];

describe('MesaNoPainelComponent', () => {
  let fixture: ComponentFixture<MesaNoPainelComponent>;
  let el: HTMLElement;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let resumos: ReturnType<typeof vi.fn>;
  let mesaMudou: ReturnType<typeof vi.fn>;
  let confirmar: ReturnType<typeof vi.fn>;

  const texto = () => document.body.textContent!.replace(/\s+/g, ' ');
  const assentar = async () => {
    for (let i = 0; i < 4; i++) {
      // O comando do menu muda um sinal fora do template: sem isto o teste não redesenha
      fixture.changeDetectorRef.detectChanges();
      await new Promise((r) => setTimeout(r));
      fixture.detectChanges();
    }
  };
  const botao = (nome: string) => [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"] a, a[role="menuitem"]')]
    .find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').replace(/\s+/g, ' ').trim() === nome);
  const tocar = async (nome: string) => {
    const alvo = botao(nome);
    expect(alvo, `botão ${nome}`).toBeTruthy();
    alvo!.click();
    await assentar();
  };
  const itensDoMenu = () => [...document.querySelectorAll('.p-menu [role="menuitem"]')].map((i) => i.textContent!.trim());
  const abrirJogada = async () => {
    el.querySelector<HTMLElement>('[role="button"][aria-haspopup="menu"]')!.click();
    await assentar();
  };

  async function montar(jogadas: JogadaAVista[] = [jogada()], opcoes: { celular?: boolean; temMais?: boolean; extra?: Partial<EstadoDaMesa> } = {}) {
    const estado: EstadoDaMesa = {
      aberta: true, codigo: 'm1', entrei: true, rolagemLivre: false, pessoas: [], jogadas, temMais: !!opcoes.temMais,
      ...opcoes.extra,
    };
    api = {
      estado: vi.fn(() => of(estado)),
      encerrar: vi.fn(() => of({ aberta: false })),
      cancelarPedido: vi.fn(() => of(estado)),
      rolagemLivre: vi.fn(() => of(estado)),
      mostrar: vi.fn((_j: number, _id: string, visibilidade: string) => of({ ...jogadas[0], visibilidade: visibilidade as 'ABERTA' })),
      anular: vi.fn((_j: number, _id: string, motivo: string) => of(jogada({ anulada: true, motivo }))),
      anteriores: vi.fn(() => of([{ codigo: 'm0', abertaEm: '2026-12-20T20:00:00', encerradaEm: '2026-12-20T23:00:00' }])),
      jogadas: vi.fn(() => of({ jogadas: [jogada({ id: 'velha', quem: 'Duda', total: 9 })], temMais: false })),
    };
    resumos = vi.fn(() => of({ id: 2 }));
    mesaMudou = vi.fn();
    const confirmacao = new ConfirmationService();
    confirmar = vi.spyOn(confirmacao, 'confirm') as unknown as ReturnType<typeof vi.fn>;
    TestBed.configureTestingModule({
      providers: [
        { provide: MesaApiService, useValue: api },
        { provide: PainelLeituraService, useValue: { getFichaResumo: resumos } },
        { provide: PartesJogoService, useValue: { mesaMudou } },
        { provide: TempoRealService, useValue: { conectado: signal(true), mesa: () => new Subject(), voltas: () => new Subject() } },
        { provide: TelaCelular, useValue: { celular: signal(!!opcoes.celular), deitado: signal(false) } },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn() } },
        { provide: ConfirmationService, useValue: confirmacao },
      ],
    });
    TestBed.overrideComponent(MesaNoPainelComponent, {
      remove: {
        imports: [JanelaDaCarteiraComponent, RolarNaMesaComponent, DadoDaMesaComponent, PessoasDaMesaComponent, AjudaComponent],
      },
      add: { imports: [JanelaFalsa, RolarFalso, DadoFalso, PessoasFalsas, AjudaFalsa] },
    });
    fixture = TestBed.createComponent(MesaNoPainelComponent);
    const comp = fixture.componentInstance as unknown as Record<string, never>;
    const { setInput } = await import('@shared/components/distribuidor-pontos/signal-inputs.testing');
    setInput(comp, 'jogoId', 10);
    setInput(comp, 'fichas', FICHAS);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await assentar();
  }

  beforeEach(() => (window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never));
  afterEach(() => {
    fixture.destroy();
    document.body.innerHTML = '';
  });

  it('jogada escondida diz "Só você vê" e oferece mostrar, mostrar só o total e anular', async () => {
    await montar([jogada({ visibilidade: 'ESCONDIDA' })]);
    expect(texto()).toContain('Só você vê');
    await abrirJogada();
    expect(itensDoMenu()).toEqual(['Mostrar a todos', 'Mostrar só o total', 'Anular']);
  });

  it('jogada à vista não oferece mostrar; a anulada não tem menu', async () => {
    await montar([jogada()]);
    await abrirJogada();
    expect(itensDoMenu()).toEqual(['Anular']);

    fixture.destroy();
    document.body.innerHTML = '';
    TestBed.resetTestingModule();
    await montar([jogada({ anulada: true })]);
    expect(el.querySelector('[aria-haspopup="menu"][role="button"]')).toBeNull();
  });

  it('"Mostrar só o total" não pergunta; "Mostrar a todos" de NPC escondido pergunta antes', async () => {
    await montar([jogada({ visibilidade: 'ESCONDIDA', npc: true, fichaId: 2 })]);
    await abrirJogada();
    await tocar('Mostrar só o total');
    expect(api['mostrar']).toHaveBeenCalledWith(10, 'j1', 'SO_TOTAL');
    expect(confirmar).not.toHaveBeenCalled();

    api['mostrar'].mockClear();
    await abrirJogada();
    await tocar('Mostrar a todos');
    expect(api['mostrar']).not.toHaveBeenCalled();
    const pergunta = confirmar.mock.calls[0][0];
    expect(pergunta.message).toBe('Os jogadores vão ver os dados e o bônus. O nome aparece como Mestre.');
    pergunta.accept();
    expect(api['mostrar']).toHaveBeenCalledWith(10, 'j1', 'ABERTA');
  });

  it('anular exige motivo', async () => {
    await montar();
    await abrirJogada();
    await tocar('Anular');
    expect(texto()).toContain('Os jogadores leem o motivo.');
    expect((botao('Anular jogada') as HTMLButtonElement).disabled).toBe(true);

    const campo = document.querySelector<HTMLTextAreaElement>('textarea')!;
    campo.value = '  dado errado  ';
    campo.dispatchEvent(new Event('input'));
    await assentar();
    await tocar('Anular jogada');
    expect(api['anular']).toHaveBeenCalledWith(10, 'j1', 'dado errado');
    expect(texto()).toContain('Anulada: dado errado');
  });

  it('encerrar pergunta e chama só a mesa', async () => {
    await montar();
    await tocar('Mais da mesa');
    await tocar('Encerrar mesa');
    expect(api['encerrar']).not.toHaveBeenCalled();
    const pergunta = confirmar.mock.calls[0][0];
    expect(pergunta.header).toBe('Encerrar a mesa online?');
    expect(pergunta.message).toBe('As chamadas sem resposta são canceladas. As jogadas ficam guardadas. As prospecções não mudam.');
    pergunta.accept();
    expect(api['encerrar']).toHaveBeenCalledExactlyOnceWith(10);
    expect(mesaMudou).toHaveBeenCalledWith(10, false);
  });

  it('rolar: "Mestre" é o primeiro; só quem está em jogo; o NPC lê o resumo uma vez', async () => {
    await montar();
    await tocar('Rolar');
    expect(texto()).toContain('Quem rola');
    expect(botao('Caído')).toBeUndefined();
    await tocar('Mestre');
    expect(texto()).toContain('rolando por Mestre como true');
    expect(resumos).not.toHaveBeenCalled();

    (fixture.componentInstance as unknown as { alvo: { set(v: null): void } }).alvo.set(null);
    await assentar();
    await tocar('Rolar');
    await tocar('Goblin NPC');
    expect(resumos).toHaveBeenCalledExactlyOnceWith(2);
    expect(texto()).toContain('rolando por 2 como true');
  });

  it('no celular há respiro entre as fotos e o "Rolar"', async () => {
    await montar([jogada()], { celular: true });
    await tocar('Mesa online · Bia tirou 23');
    const caixa = document.querySelector('app-pessoas-da-mesa')!.parentElement!;
    expect([...caixa.classList]).toEqual(expect.arrayContaining(['flex', 'flex-column', 'gap-3']));
    expect(caixa.textContent).toContain('Rolar');
  });

  it('mesa anterior: manda sempre o código dela e é só para ler', async () => {
    await montar();
    await tocar('Mais da mesa');
    await tocar('Jogadas de mesas anteriores');
    await tocar('20/12, 20:00');
    expect(api['jogadas']).toHaveBeenCalledWith(10, { mesa: 'm0' });
    expect(texto()).toContain('Duda');
  });

  it('no celular é uma linha, que abre a lista', async () => {
    await montar([jogada()], { celular: true });
    expect(el.textContent!.replace(/\s+/g, ' ')).toContain('Mesa online · Bia tirou 23');
    expect(el.querySelector('app-linha-da-jogada')).toBeNull();
    await tocar('Mesa online · Bia tirou 23');
    expect(document.querySelector('app-linha-da-jogada')).toBeTruthy();
  });

  const pedido = (extra: Partial<Pedido> = {}): Pedido => ({
    id: 'p1', titulo: 'Furtividade', ajuste: 0, dificuldade: 15, em: '2026-12-28T10:00:00',
    respostas: [
      { fichaId: 1, nome: 'Bia', situacao: 'ROLOU', jogadaId: 'j1' },
      { fichaId: 4, nome: 'Duda', situacao: 'ESPERANDO' },
      { fichaId: 5, nome: 'Lia', situacao: 'AGORA_NAO' },
    ],
    ...extra,
  });
  const chamadas = () => [...el.querySelectorAll('[aria-label="Chamadas"] li')]
    .map((li) => [...li.querySelectorAll('span.block')].map((s) => s.textContent!.trim()));

  it('chamada: fica acima das jogadas, com número, esperando e agora não, sem dizer quem passou', async () => {
    await montar([jogada({ pedidoId: 'p1' })], { extra: { pedidos: [pedido()] } });
    expect(chamadas()).toEqual([['Furtividade · Dificuldade 15', 'Bia 23 · Duda esperando · Lia agora não']]);
    const lista = el.querySelector('[aria-label="Chamadas"]')!;
    expect(lista.compareDocumentPosition(el.querySelector('app-linha-da-jogada')!) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
    expect(texto()).not.toMatch(/passou|falhou/i);
  });

  it('chamada: sem dificuldade é só o nome; jogada anulada ou fora da lista não mostra número', async () => {
    await montar([jogada({ anulada: true })], {
      extra: {
        pedidos: [pedido({
          dificuldade: undefined,
          respostas: [
            { fichaId: 1, nome: 'Bia', situacao: 'ROLOU', jogadaId: 'j1' },
            { fichaId: 4, nome: 'Duda', situacao: 'ROLOU', jogadaId: 'longe' },
          ],
        })],
      },
    });
    expect(chamadas()).toEqual([['Furtividade', 'Bia anulada · Duda rolou']]);
  });

  it('chamada: enquanto o dado não para, o número não aparece', async () => {
    await montar([], { extra: { pedidos: [pedido()] } });
    const store = fixture.debugElement.injector.get(MesaStore);
    store.receber(jogada());
    await assentar();
    expect(chamadas()[0][1]).toContain('Bia está rolando…');
    expect(chamadas()[0][1]).not.toContain('23');
  });

  it('chamada: o menu cancela e relê a mesa', async () => {
    await montar([], { extra: { pedidos: [pedido()] } });
    await tocar('Opções da chamada Furtividade');
    expect(itensDoMenu()).toEqual(['Cancelar chamada']);
    api['estado'].mockClear();
    await tocar('Cancelar chamada');
    expect(api['cancelarPedido']).toHaveBeenCalledExactlyOnceWith(10, 'p1');
    expect(api['estado']).toHaveBeenCalled();
  });

  it('quem quer rolar aparece no alto, sem botão', async () => {
    const pessoa = (nome: string, querRolar: boolean) => ({ nome, mestre: false, eu: false, fora: false, querRolar });
    await montar([], { extra: { pessoas: [pessoa('Bia', true), pessoa('Duda', false)] } });
    expect(texto()).toContain('Bia quer rolar');
    expect(texto()).not.toContain('Duda quer rolar');
    expect(botao('Chamar')).toBeUndefined();
  });
});
