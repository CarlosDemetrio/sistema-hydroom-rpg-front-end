/** A mesa online no Painel do Mestre: o template de verdade, com a lista e os menus. */
import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Ficha } from '@core/models';
import type { Dano, EstadoDaMesa, JogadaAVista, Pedido, PessoaDaMesa } from '@core/models/mesa.model';
import { MesaApiService } from '@core/services/api/mesa-api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
import { ToastService } from '@services/toast.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarInputs, setInput } from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { JanelaDaCarteiraComponent } from '@features/jogador/pages/ficha-detail/components/carteira/janela-da-carteira.component';
import { DadoDaMesaComponent } from '@shared/components/mesa/dado-da-mesa.component';
import { LinhaDaJogadaComponent } from '@shared/components/mesa/linha-da-jogada.component';
import { MesaStore } from '@shared/components/mesa/mesa.store';
import { MesaDesenhadaComponent } from '@shared/components/mesa/mesa-desenhada.component';
import { RolarNaMesaComponent } from '@shared/components/mesa/rolar-na-mesa.component';
import { ChamarNaMesaComponent } from './chamar-na-mesa.component';
import { DanoDaMesaComponent } from './dano-da-mesa.component';
import { DanoFeitoComponent } from './dano-feito.component';
import { MesaNoPainelComponent } from './mesa-no-painel.component';
import { PainelLeituraService } from './painel-leitura.service';

registrarInputs(MesaNoPainelComponent, ['jogoId', 'fichas', 'marcados']);
registrarInputs(LinhaDaJogadaComponent, ['jogada', 'mestre']);

@Component({ selector: 'app-janela-da-carteira', template: '<h2>{{ titulo }}</h2><ng-content /><ng-content select="[rodape]" />' })
class JanelaFalsa {
  @Input() titulo = '';
  @Input() travada = false;
  @Output() fechar = new EventEmitter<void>();
}
@Component({
  selector: 'app-rolar-na-mesa',
  template: 'rolando por {{ fichaId ?? "Mestre" }} como {{ mestre }}'
    + '@if (chamada) { chamada {{ chamada.id }} {{ chamada.tipo }} {{ chamada.configId }} {{ chamada.ajuste }} físico {{ comecarNoFisico }} }'
    + '<button type="button" (click)="rolou.emit()">mandar</button>',
})
class RolarFalso {
  @Input() jogoId = 0;
  @Input() resumo: unknown = null;
  @Input() fichaId: number | null = null;
  @Input() mestre = false;
  @Input() chamada: { id: string; tipo: string; configId?: number; ajuste: number } | null = null;
  @Input() comecarNoFisico = false;
  @Output() rolou = new EventEmitter<void>();
  @Output() fechar = new EventEmitter<void>();
}
@Component({
  selector: 'app-chamar-na-mesa',
  template: 'chamar {{ nomes() }} marcados [{{ marcados }}] querem [{{ querRolar }}]',
})
class ChamarFalso {
  @Input() jogoId = 0;
  @Input() personagens: { nome: string }[] = [];
  @Input() marcados: readonly number[] = [];
  @Input() querRolar: readonly number[] = [];
  @Output() fechar = new EventEmitter<void>();
  nomes = () => this.personagens.map((p) => p.nome).join(',');
}
@Component({
  selector: 'app-dano-da-mesa',
  template: 'dano em {{ nomes() }} da jogada {{ jogada?.id ?? "nenhuma" }} alvo {{ alvo ?? "nenhum" }} <button type="button" (click)="danoGravado.emit(2)">gravar</button>',
})
class DanoFalso {
  @Input() jogoId = 0;
  @Input() alvos: { id: number; nome: string }[] = [];
  @Input() jogada: { id: string } | null = null;
  @Input() alvo: number | null = null;
  @Output() danoGravado = new EventEmitter<number>();
  @Output() fechar = new EventEmitter<void>();
  nomes = () => this.alvos.map((a) => a.nome).join(',');
}
@Component({
  selector: 'app-dano-feito',
  template: '{{ dano.valor }} de dano em {{ dano.nome }} <button type="button" (click)="danoGravado.emit(dano.fichaId)">Desfazer {{ dano.acaoId }}</button>',
})
class DanoFeitoFalso {
  @Input() jogoId = 0;
  @Input() dano!: Dano;
  @Output() danoGravado = new EventEmitter<number>();
}
@Component({ selector: 'app-dado-da-mesa', template: '' })
class DadoFalso {
  @Input() lugar = 'solto';
  @Input() coberta = false;
}
@Component({
  selector: 'app-mesa-desenhada',
  template: '<ng-content />@for (p of pessoas; track p.nome) {'
    + '<button type="button" (click)="tocar.emit({ evento: $event, pessoa: p })">{{ p.nome }}</button> }',
})
class MesaFalsa {
  @Input() pessoas: PessoaDaMesa[] = [];
  @Input() esperando: ReadonlySet<number> = new Set();
  @Input() tocavel = false;
  @Output() tocar = new EventEmitter<{ evento: Event; pessoa: PessoaDaMesa }>();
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
        provideRouter([]),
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
        imports: [
          JanelaDaCarteiraComponent, RolarNaMesaComponent, DadoDaMesaComponent, MesaDesenhadaComponent, AjudaComponent,
          ChamarNaMesaComponent, DanoDaMesaComponent, DanoFeitoComponent,
        ],
      },
      add: {
        imports: [JanelaFalsa, RolarFalso, DadoFalso, MesaFalsa, AjudaFalsa, ChamarFalso, DanoFalso, DanoFeitoFalso],
      },
    });
    fixture = TestBed.createComponent(MesaNoPainelComponent);
    const comp = fixture.componentInstance as unknown as Record<string, never>;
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
    expect(itensDoMenu()).toEqual(['Aplicar dano', 'Mostrar a todos', 'Mostrar só o total', 'Anular']);
  });

  it('jogada à vista não oferece mostrar; a anulada não tem menu', async () => {
    await montar([jogada()]);
    await abrirJogada();
    expect(itensDoMenu()).toEqual(['Aplicar dano', 'Anular']);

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

  it('a tela parada do Mestre vigia quem saiu: o servidor não avisa', async () => {
    const ligar = vi.spyOn(MesaStore.prototype, 'ligar');
    await montar();
    expect(ligar).toHaveBeenCalledWith(10, { vigiarPresenca: true });
    ligar.mockRestore();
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

  it('no celular há respiro entre a mesa e o "Rolar"', async () => {
    await montar([jogada()], { celular: true });
    await tocar('Mesa online · Bia tirou 23');
    const caixa = document.querySelector('app-mesa-desenhada')!.parentElement!;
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
    tipo: 'APTIDAO', configId: 7,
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
    expect(itensDoMenu()).toEqual(['Digitar por Duda', 'Digitar por Lia', 'Cancelar chamada']);
    api['estado'].mockClear();
    await tocar('Cancelar chamada');
    expect(api['cancelarPedido']).toHaveBeenCalledExactlyOnceWith(10, 'p1');
    expect(api['estado']).toHaveBeenCalled();
  });

  const pessoa = (nome: string, querRolar: boolean, fichaId: number) =>
    ({ nome, mestre: false, eu: false, fora: false, querRolar, fichaId });

  it('"Chamar" é o principal e "Rolar" o secundário; só quem está em jogo, com os selecionados do Painel', async () => {
    await montar();
    setInput(fixture.componentInstance as never, 'marcados', [1, 2]);
    await assentar();
    expect(botao('Chamar')!.classList).not.toContain('p-button-secondary');
    expect(botao('Rolar')!.classList).toContain('p-button-secondary');
    await tocar('Chamar');
    expect(texto()).toContain('chamar Aria,Goblin marcados [1,2] querem []');
  });

  it('"Bia quer rolar" tem "Chamar", que abre só com Bia marcada', async () => {
    await montar([], { extra: { pessoas: [pessoa('Bia', true, 1), pessoa('Duda', false, 4)] } });
    setInput(fixture.componentInstance as never, 'marcados', [2]);
    await assentar();
    expect(texto()).toContain('Bia quer rolar');
    expect(texto()).not.toContain('Duda quer rolar');
    await tocar('Chamar Bia');
    expect(texto()).toContain('marcados [1] querem [1]');
  });

  it('no celular a linha fechada avisa quem quer rolar, enquanto houver pedido', async () => {
    await montar([jogada()], { celular: true, extra: { pessoas: [pessoa('Bia', true, 1)] } });
    expect(el.textContent).toContain('Mesa online · Bia quer rolar');
    api['estado'].mockReturnValue(of({ aberta: true, codigo: 'm1', pessoas: [], jogadas: [jogada()] }));
    fixture.debugElement.injector.get(MesaStore).reler();
    await assentar();
    expect(el.textContent).toContain('Mesa online · Bia tirou 23');
  });

  it('com mais de um pedindo, a linha diz quantos', async () => {
    await montar([], { celular: true, extra: { pessoas: [pessoa('Bia', true, 1), pessoa('Duda', true, 4)] } });
    expect(el.textContent).toContain('Mesa online · Bia e mais 1 querem rolar');
  });

  it('"Digitar por Duda" abre a janela com a chamada, já no dado físico', async () => {
    await montar([], { extra: { pedidos: [pedido({ ajuste: 2 })] } });
    await tocar('Opções da chamada Furtividade');
    await tocar('Digitar por Duda');
    expect(resumos).toHaveBeenCalledExactlyOnceWith(4);
    expect(texto()).toContain('rolando por 4 como true chamada p1 APTIDAO 7 2 físico true');
  });

  it('digitado por alguém, a mesa é relida: o aviso do próprio aparelho não chega', async () => {
    await montar([], { extra: { pedidos: [pedido()] } });
    await tocar('Opções da chamada Furtividade');
    await tocar('Digitar por Duda');
    api['estado'].mockClear();
    await tocar('mandar');
    expect(api['estado']).toHaveBeenCalledTimes(1);
  });

  it('chamada de servidor antigo, sem o tipo, só cancela', async () => {
    await montar([], { extra: { pedidos: [pedido({ tipo: undefined })] } });
    await tocar('Opções da chamada Furtividade');
    expect(itensDoMenu()).toEqual(['Cancelar chamada']);
  });

  it('"Aplicar dano" no menu da jogada leva a jogada; em "Mais", nenhuma. Os alvos são os que estão em jogo', async () => {
    await montar();
    await abrirJogada();
    await tocar('Aplicar dano');
    expect(texto()).toContain('dano em Aria,Goblin da jogada j1');

    (fixture.componentInstance as unknown as { dando: { set(v: null): void } }).dando.set(null);
    await assentar();
    await tocar('Mais da mesa');
    // O menu da jogada ainda está no documento: o botão é o do "Mais"
    [...document.querySelectorAll<HTMLButtonElement>('.p-popover button')]
      .find((b) => b.textContent!.trim() === 'Aplicar dano')!.click();
    await assentar();
    expect(texto()).toContain('dano em Aria,Goblin da jogada nenhuma');
  });

  it('o dano aparece embaixo da jogada, os sem jogada na mesma área, e o Painel fica sabendo', async () => {
    const dano = (acaoId: string, nome: string, fichaId: number) =>
      ({ acaoId, fichaId, nome, valor: 12, desfeito: false, podeDesfazer: true });
    await montar([jogada({ danos: [dano('d1', 'Bram', 1)] })], { extra: { danosSemJogada: [dano('d2', 'Goblin', 2)] } });
    const gravados: number[] = [];
    fixture.componentInstance.danoGravado.subscribe((id) => gravados.push(id));

    const area = el.querySelector('.rolavel')!;
    expect(area.textContent).toContain('12 de dano em Bram');
    expect(area.textContent).toContain('12 de dano em Goblin');
    // Fora do toque que abre o menu da jogada
    expect(el.querySelector('[role="button"][aria-haspopup="menu"] app-dano-feito')).toBeNull();

    await tocar('Desfazer d1');
    await tocar('Desfazer d2');
    await tocar('Mais da mesa');
    await tocar('Aplicar dano');
    await tocar('gravar');
    expect(gravados).toEqual([1, 2, 2]);
  });

  const mesa = () => fixture.debugElement.query((d) => d.componentInstance instanceof MesaFalsa)
    .componentInstance as MesaFalsa;
  const dadoDoCentro = () => fixture.debugElement
    .queryAll((d) => d.componentInstance instanceof DadoFalso)
    .map((d) => d.componentInstance as DadoFalso)
    .find((d) => d.lugar === 'centro')!;

  it('a mesa recebe as pessoas, é tocável, tem o dado no centro e vem antes de "Chamar" e de quem quer rolar', async () => {
    await montar([], { extra: { pessoas: [pessoa('Bia', true, 1)] } });
    expect(mesa().pessoas.map((p) => p.nome)).toEqual(['Bia']);
    expect(mesa().tocavel).toBe(true);
    expect(el.querySelector('app-mesa-desenhada app-dado-da-mesa')).toBeTruthy();
    // O cartão de quando a mesa não está à vista continua
    expect(el.querySelectorAll('app-dado-da-mesa')).toHaveLength(2);
    const depois = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const desenho = el.querySelector('app-mesa-desenhada')!;
    expect(depois(desenho, botao('Rolar')!)).toBe(true);
    expect(depois(botao('Rolar')!, botao('Chamar Bia')!)).toBe(true);
  });

  it('só quem está ESPERANDO entra em "esperando"; quem rolou ou disse agora não, não', async () => {
    await montar([jogada()], {
      extra: {
        pedidos: [
          pedido(),
          pedido({ id: 'p2', respostas: [{ fichaId: 2, nome: 'Goblin', situacao: 'ESPERANDO' }] }),
        ],
      },
    });
    expect([...mesa().esperando]).toEqual([4, 2]);
  });

  it('tocar numa pessoa: chamar, aplicar dano e abrir ficha', async () => {
    await montar([], { extra: { pessoas: [pessoa('Aria', false, 1)] } });
    await tocar('Aria');
    expect(itensDoMenu()).toEqual(['Chamar', 'Aplicar dano', 'Abrir ficha']);
    expect(document.querySelector('.p-menu a[href="/mestre/fichas/1"]')).toBeTruthy();
    document.querySelectorAll<HTMLElement>('.p-menu [role="menuitem"] a')[0].click();
    await assentar();
    expect(texto()).toContain('marcados [1]');
  });

  it('"Aplicar dano" da pessoa abre com ela escolhida, sem jogada', async () => {
    await montar([], { extra: { pessoas: [pessoa('Goblin', false, 2)] } });
    await tocar('Goblin');
    document.querySelectorAll<HTMLElement>('.p-menu [role="menuitem"] a')[1].click();
    await assentar();
    expect(texto()).toContain('da jogada nenhuma alvo 2');
  });

  it('ficha fora de jogo só tem "Abrir ficha"', async () => {
    await montar([], { extra: { pessoas: [pessoa('Caído', false, 3)] } });
    await tocar('Caído');
    expect(itensDoMenu()).toEqual(['Abrir ficha']);
  });

  it('cada janela aberta cobre a mesa', async () => {
    await montar();
    const comp = fixture.componentInstance as unknown as Record<string, { set(v: unknown): void }>;
    const janelas: [string, unknown, unknown][] = [
      ['quemRola', true, false],
      ['alvo', { fichaId: null, resumo: null }, null],
      ['chamando', { marcados: [] }, null],
      ['dando', { jogada: null }, null],
      ['anulando', jogada(), null],
      ['anteriores', { mesas: [], escolhida: null, jogadas: null, temMais: false }, null],
    ];
    expect(dadoDoCentro().coberta).toBe(false);
    for (const [nome, aberta, fechada] of janelas) {
      comp[nome].set(aberta);
      await assentar();
      expect(dadoDoCentro().coberta, nome).toBe(true);
      comp[nome].set(fechada);
      await assentar();
      expect(dadoDoCentro().coberta, nome).toBe(false);
    }
  });

  it('gaveta fechada no celular não monta a mesa', async () => {
    await montar([jogada()], { celular: true });
    expect(document.querySelector('app-mesa-desenhada')).toBeNull();
  });

  it('mesa sem jogada não repete o vazio antigo: o centro da mesa já diz', async () => {
    await montar([]);
    expect(el.querySelector('app-empty-state')).toBeNull();
  });
});
