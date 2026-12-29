import { TestBed, ComponentFixture } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { TelaCelular } from '../barra-acoes/tela-celular.service';
import { DetalheCadastroComponent } from '../detalhe-cadastro/detalhe-cadastro.component';
import { registrarInputs, registrarOutputs, setInput } from '../distribuidor-pontos/signal-inputs.testing';
import { DetalheConteudoComponent } from './detalhe-conteudo.component';
import { DetalheGavetaComponent } from './detalhe-gaveta.component';
import { FonteDetalheService } from './fonte-detalhe.service';
import { registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

registrarInputs(DetalheCadastroComponent, ['nome', 'imagem', 'descricao']);
registrarInputs(DetalheConteudoComponent, ['detalhe', 'comLigacoes']);
registrarOutputs(DetalheConteudoComponent, ['abrir']);

const vantagem = (id: number, nome: string, requisito?: [number, string]) => ({
  id, nome, categoriaNome: 'Sentidos', nivelMaximo: 1, formulaCusto: '2', efeitos: [],
  preRequisitos: requisito
    ? [{ id, tipo: 'VANTAGEM', requisitoId: requisito[0], requisitoNome: requisito[1], nivelMinimo: 1 }]
    : [],
});
const itens = [vantagem(1, 'Visão', [2, 'Fúria']), vantagem(2, 'Fúria', [1, 'Visão']), vantagem(3, 'Calma')];

describe('DetalheGavetaComponent', () => {
  let fixture: ComponentFixture<DetalheGavetaComponent>;
  const larga = signal(true);
  const muitoLarga = signal(false);

  function abrir(indice: number, podeEditar = true) {
    fixture = TestBed.createComponent(DetalheGavetaComponent);
    setInput(fixture.componentInstance, 'jogoId', 1);
    setInput(fixture.componentInstance, 'linhas', itens);
    setInput(fixture.componentInstance, 'itens', itens);
    setInput(fixture.componentInstance, 'indice', indice);
    setInput(fixture.componentInstance, 'podeEditar', podeEditar);
    atualizar();
  }
  const atualizar = () => { TestBed.tick(); fixture.detectChanges(); };
  const tela = () => fixture.nativeElement as HTMLElement;
  const titulo = () => tela().querySelector('h2')?.textContent?.trim();
  const botao = (nome: string) =>
    [...tela().querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-label') === nome || b.textContent?.trim().startsWith(nome),
    );
  const tocar = (nome: string) => { botao(nome)!.click(); atualizar(); };

  beforeEach(() => {
    larga.set(true);
    muitoLarga.set(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: TelaCelular, useValue: { celular: signal(false), larga, muitoLarga } },
        { provide: PartesJogoService, useValue: { modoCusto: () => 'TOTAL', ligada: () => true } },
        { provide: FonteDetalheService, useValue: { regras: () => of({ vantagens: itens }) } },
      ],
    });
  });

  it('anterior e próximo param nas pontas', () => {
    abrir(0);
    expect(botao('Anterior')!.disabled).toBe(true);
    expect(botao('Próximo')!.disabled).toBe(false);
    const mudou = vi.fn();
    fixture.componentInstance.indiceMudou.subscribe(mudou);
    tocar('Próximo');
    expect(mudou).toHaveBeenCalledWith(1);
    setInput(fixture.componentInstance, 'indice', 2);
    atualizar();
    expect(botao('Próximo')!.disabled).toBe(true);
    expect(tela().textContent).toContain('3 de 3');
  });

  it('ligação empilha, volta e não cresce quando repetida', () => {
    abrir(0);
    tocar('Vantagem: Fúria');
    expect(titulo()).toBe('Fúria');
    expect(botao('Próximo')).toBeUndefined();
    expect(botao('Voltar para Visão')).toBeDefined();
    tocar('Vantagem: Visão');
    expect(titulo()).toBe('Visão');
    expect(botao('Voltar para')).toBeUndefined();
    tocar('Vantagem: Fúria');
    tocar('Voltar para Visão');
    expect(titulo()).toBe('Visão');
  });

  it('no detalhe aberto por ligação, "Editar" vale para o que está à vista', async () => {
    abrir(0);
    const editar = vi.fn();
    fixture.componentInstance.editar.subscribe(editar);
    tocar('Vantagem: Fúria');
    tocar('Editar');
    await vi.waitFor(() => expect(editar).toHaveBeenCalledWith(itens[1]));
  });

  it('ligação de outro cadastro leva à tela dele, no item, depois do que a tela pedir', async () => {
    const router = TestBed.inject(Router);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const antes: (() => void)[] = [];
    abrir(0);
    setInput(fixture.componentInstance, 'sobreposta', true);
    setInput(fixture.componentInstance, 'antesDeIr', (ir: () => void) => antes.push(ir));
    atualizar();
    const pilha = fixture.componentInstance as unknown as { abrir(l: object): void };
    pilha.abrir({ tipo: 'vantagem', id: 2 });
    atualizar();
    [...document.querySelectorAll<HTMLButtonElement>('.p-drawer button')]
      .find((b) => b.textContent?.trim() === 'Editar')!.click();
    expect(navegar).not.toHaveBeenCalled();
    antes[0]();
    await vi.waitFor(() => expect(navegar)
      .toHaveBeenCalledWith(['/mestre/config', 'vantagens'], { queryParams: { busca: 'Fúria' } }));
    fixture.destroy();
  });

  it('quem não edita não ganha "Editar" pela ligação', () => {
    abrir(0, false);
    tocar('Vantagem: Fúria');
    expect(botao('Editar')).toBeUndefined();
  });

  it('kit: a peça abre o item e "Voltar" leva de volta ao kit', () => {
    const corda = { id: 5, nome: 'Corda', raridadeNome: 'Comum', tipoNome: 'Aventura', peso: 5, valor: 2, tags: [] };
    TestBed.overrideProvider(FonteDetalheService, { useValue: {
      regras: () => of({ itens: [corda] }), item: () => of({ ...corda, efeitos: [], requisitos: [], nivelMinimo: 1, descricao: 'De cânhamo' }),
    } });
    const peca = (itemConfigId: number, nome: string) => ({ itemConfigId, nome, quantidade: 2, peso: 5, valor: 2 });
    const kit = { id: 1, nome: 'Viajante', pesoTotal: 10, valorTotal: 4, jogadorPodeAbrir: true, pecas: [peca(5, 'Corda'), peca(6, 'Sumido')] };
    abrir(0);
    setInput(fixture.componentInstance, 'tipo', 'kit');
    setInput(fixture.componentInstance, 'linhas', [kit]);
    setInput(fixture.componentInstance, 'itens', [kit]);
    atualizar();
    // Fora do catálogo não há o que abrir, mas o desenho e o nome ficam
    expect(botao('2× Sumido')).toBeUndefined();
    expect(tela().textContent).toContain('2× Sumido');
    expect(tela().querySelectorAll('section app-icone-item')).toHaveLength(2);
    tocar('2× Corda');
    expect(titulo()).toBe('Corda');
    expect(tela().textContent).toContain('De cânhamo');
    tocar('Voltar para Viajante');
    expect(titulo()).toBe('Viajante');
  });

  it('sobreposta: é gaveta até no computador, com as moedas e o papel de quem lê', () => {
    const espada = { id: 5, nome: 'Espada', raridadeNome: 'Comum', tipoNome: 'Arma', peso: 1, valor: 250, tags: [] };
    const requisitos = [{ id: 1, tipo: 'VANTAGEM', alvo: 'Segredo do Mestre' }];
    TestBed.overrideProvider(FonteDetalheService, { useValue: {
      regras: () => of({ vantagens: [], moedas: [{ id: 1, nome: 'Prata', valorBase: 1, precoCatalogo: true }, { id: 2, nome: 'Ouro', valorBase: 100 }] }),
      item: () => of({ ...espada, efeitos: [], requisitos, nivelMinimo: 1 }),
    } });
    abrir(0, false);
    const c = fixture.componentInstance;
    for (const [nome, valor] of Object.entries({ tipo: 'item', linhas: [espada], itens: [espada], sobreposta: true, jogador: true })) setInput(c, nome, valor);
    atualizar();
    expect(tela().querySelector('aside')).toBeNull();
    const texto = document.querySelector('.p-drawer')!.textContent!.replace(/\s+/g, ' ');
    expect(texto).toMatch(/2 Ouro/);
    expect(texto).toMatch(/50 Prata/);
    expect(texto).toContain('Uma vantagem que só o Mestre concede.');
    expect(texto).not.toContain('Segredo do Mestre');
    fixture.destroy();
  });

  describe('o "voltar" do celular', () => {
    const cabeca = () => document.querySelector('.p-drawer h2')?.textContent?.trim();
    const assentar = async () => {
      for (let i = 0; i < 3; i++) {
        await new Promise((r) => setTimeout(r, 60));
        atualizar();
      }
    };
    const seguir = async (nome: string) => {
      [...document.querySelectorAll<HTMLButtonElement>('.p-drawer button')]
        .find((b) => b.textContent?.trim().startsWith(nome))!.click();
      await assentar();
    };
    const voltar = async () => { window.history.back(); await assentar(); };
    const marca = () => window.history.state?.sobreposto ?? 0;
    const cadeia = [vantagem(1, 'Visão', [2, 'Fúria']), vantagem(2, 'Fúria', [3, 'Calma']), vantagem(3, 'Calma', [1, 'Visão'])];

    async function abrirGaveta() {
      window.history.replaceState(null, '');
      larga.set(false);
      TestBed.overrideProvider(FonteDetalheService, { useValue: { regras: () => of({ vantagens: cadeia }) } });
      abrir(0);
      setInput(fixture.componentInstance, 'linhas', cadeia);
      setInput(fixture.componentInstance, 'itens', cadeia);
      fixture.componentInstance.fechou.subscribe(() => setInput(fixture.componentInstance, 'indice', null));
      await assentar();
    }
    afterEach(() => fixture.destroy());

    it('desfaz uma ligação por vez e só no fim fecha', async () => {
      await abrirGaveta();
      await seguir('Vantagem: Fúria');
      await seguir('Vantagem: Calma');
      expect(cabeca()).toBe('Calma');
      expect(marca()).toBe(3);
      await voltar();
      expect(cabeca()).toBe('Fúria');
      await voltar();
      expect(cabeca()).toBe('Visão');
      expect(marca()).toBe(1);
      await voltar();
      expect(fixture.componentInstance.indice()).toBeNull();
      expect(marca()).toBe(0);
    });

    it('voltar pelo botão da tela ou fechar pelo X não deixa "voltar" sobrando', async () => {
      await abrirGaveta();
      await seguir('Vantagem: Fúria');
      await seguir('Voltar para Visão');
      expect(marca()).toBe(1);
      await seguir('Vantagem: Fúria');
      document.querySelector<HTMLButtonElement>('.p-drawer button[aria-label="Fechar"]')!.click();
      await assentar();
      expect(fixture.componentInstance.indice()).toBeNull();
      expect(marca()).toBe(0);
    });

    it('no painel ao lado da lista não cria entrada', async () => {
      window.history.replaceState(null, '');
      abrir(0);
      tocar('Vantagem: Fúria');
      await assentar();
      expect(marca()).toBe(0);
    });
  });

  it('na gaveta, Editar fecha antes de emitir', () => {
    vi.useFakeTimers();
    larga.set(false);
    abrir(2);
    const ordem: string[] = [];
    fixture.componentInstance.fechou.subscribe(() => ordem.push('fechou'));
    fixture.componentInstance.editar.subscribe((v) => ordem.push(`editar ${v.nome}`));
    const editar = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Editar')!;
    editar.click();
    expect(ordem).toEqual(['fechou']);
    vi.runAllTimers();
    expect(ordem).toEqual(['fechou', 'editar Calma']);
    vi.useRealTimers();
    fixture.destroy();
  });

  describe('fechar o "Editar" aberto pelo painel', () => {
    const editando = (v: boolean) => { setInput(fixture.componentInstance, 'editando', v); atualizar(); };

    function editarEFechar(antesDeFechar = () => {}) {
      vi.useFakeTimers();
      abrir(2);
      document.body.appendChild(tela());
      botao('Editar')!.click();
      editando(true);
      (document.activeElement as HTMLElement | null)?.blur();
      antesDeFechar();
      editando(false);
      vi.runAllTimers();
    }
    afterEach(() => { vi.useRealTimers(); tela().remove(); });

    it('devolve o foco ao botão Editar', () => {
      editarEFechar();
      expect(document.activeElement).toBe(botao('Editar'));
    });

    it('sem o botão, o foco vai ao título do painel', () => {
      editarEFechar(() => { setInput(fixture.componentInstance, 'podeEditar', false); atualizar(); });
      expect(document.activeElement).toBe(tela().querySelector('h2'));
    });

    it('quem já foi para outro campo fica nele', () => {
      const campo = document.body.appendChild(document.createElement('input'));
      editarEFechar(() => campo.focus());
      expect(document.activeElement).toBe(campo);
      campo.remove();
    });
  });

  it('quem não pode editar não vê Editar', () => {
    abrir(0, false);
    expect(botao('Editar')).toBeUndefined();
  });

  it('no painel, relê as regras quando o diálogo de edição fecha', () => {
    const regras = vi.fn(() => of({ vantagens: itens }));
    TestBed.overrideProvider(FonteDetalheService, { useValue: { regras } });
    abrir(0);
    expect(regras).toHaveBeenCalledTimes(1);
    setInput(fixture.componentInstance, 'editando', true);
    atualizar();
    expect(regras).toHaveBeenCalledTimes(1);
    setInput(fixture.componentInstance, 'editando', false);
    atualizar();
    expect(regras).toHaveBeenCalledTimes(2);
  });

  it('registro apagado fecha', () => {
    abrir(2);
    const fechou = vi.fn();
    fixture.componentInstance.fechou.subscribe(fechou);
    setInput(fixture.componentInstance, 'itens', itens.slice(0, 2));
    atualizar();
    expect(fechou).toHaveBeenCalled();
  });

  it('de 1600 px em diante não há "Fechar": ele reabriria sozinho', () => {
    abrir(0);
    expect(botao('Fechar')).toBeDefined();
    muitoLarga.set(true);
    atualizar();
    expect(botao('Fechar')).toBeUndefined();
  });

  it('três itens tocados depressa: mostra o terceiro, e os pedidos anteriores são cancelados', () => {
    const pedidos = new Map<number, Subject<unknown>>();
    TestBed.overrideProvider(FonteDetalheService, {
      useValue: {
        regras: () => of({}),
        item: (_jogo: number, id: number) => {
          pedidos.set(id, new Subject());
          return pedidos.get(id)!;
        },
      },
    });
    const tres = ['Adaga', 'Arco', 'Lança'].map((nome, i) => ({ id: i + 1, nome }));
    fixture = TestBed.createComponent(DetalheGavetaComponent);
    setInput(fixture.componentInstance, 'jogoId', 1);
    setInput(fixture.componentInstance, 'tipo', 'item');
    setInput(fixture.componentInstance, 'linhas', tres);
    setInput(fixture.componentInstance, 'itens', tres);
    for (const indice of [0, 1, 2]) {
      setInput(fixture.componentInstance, 'indice', indice);
      atualizar();
    }
    expect([pedidos.get(1)!.observed, pedidos.get(2)!.observed, pedidos.get(3)!.observed]).toEqual([false, false, true]);
    expect(titulo()).toBe('Lança');
  });
});

describe('DetalheGavetaComponent: habilidades da classe', () => {
  const classes = [{ id: 1, nome: 'Guerreiro' }];
  const habilidades = [{ id: 9, nome: 'Golpe Firme', classeIds: [1], nivelMinimo: 1, descricao: 'Um golpe.' }];

  it('tocar na habilidade abre o detalhe dela', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: TelaCelular, useValue: { celular: signal(false), larga: signal(true), muitoLarga: signal(false) } },
        { provide: PartesJogoService, useValue: { modoCusto: () => 'TOTAL', ligada: () => true } },
        {
          provide: FonteDetalheService,
          useValue: { regras: () => of({ classes, habilidades }), comecaCom: () => of([]) },
        },
      ],
    });
    const fixture = TestBed.createComponent(DetalheGavetaComponent);
    const atualizar = () => { TestBed.tick(); fixture.detectChanges(); };
    setInput(fixture.componentInstance, 'jogoId', 1);
    setInput(fixture.componentInstance, 'tipo', 'classe');
    setInput(fixture.componentInstance, 'linhas', classes);
    setInput(fixture.componentInstance, 'itens', classes);
    setInput(fixture.componentInstance, 'indice', 0);
    atualizar();
    const tela = fixture.nativeElement as HTMLElement;

    [...tela.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Golpe Firme')!.click();
    atualizar();

    expect(tela.querySelector('h2')!.textContent!.trim()).toBe('Golpe Firme');
    expect(tela.textContent).toContain('Um golpe.');
  });
});

describe('DetalheGavetaComponent: ligação do item para a condição', () => {
  it('tocar na condição que o item dá abre o detalhe dela', () => {
    const itens = [{ id: 1, nome: 'Anel da Força' }];
    TestBed.configureTestingModule({
      providers: [
        { provide: TelaCelular, useValue: { celular: signal(false), larga: signal(true), muitoLarga: signal(false) } },
        { provide: PartesJogoService, useValue: { modoCusto: () => 'TOTAL', ligada: () => true } },
        {
          provide: FonteDetalheService,
          useValue: {
            regras: () => of({ itens, condicoes: [{ id: 9, nome: 'Enfurecido', efeitos: [{ alvo: 'BONUS', alvoConfigId: 4, valor: 2 }] }],
              vantagens: [], habilidades: [], atributos: [], aptidoes: [], bonus: [{ id: 4, nome: 'B.B.A' }] }),
            item: () => of({ id: 1, nome: 'Anel da Força', nivelMinimo: 1, requisitos: [],
              efeitos: [{ id: 2, tipoEfeito: 'DA_CONDICAO', condicaoAlvoId: 9 }] }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(DetalheGavetaComponent);
    const atualizar = () => { TestBed.tick(); fixture.detectChanges(); };
    setInput(fixture.componentInstance, 'jogoId', 1);
    setInput(fixture.componentInstance, 'tipo', 'item');
    setInput(fixture.componentInstance, 'linhas', itens);
    setInput(fixture.componentInstance, 'itens', itens);
    setInput(fixture.componentInstance, 'indice', 0);
    atualizar();
    const tela = fixture.nativeElement as HTMLElement;

    [...tela.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Dá a condição Enfurecido')!.click();
    atualizar();

    expect(tela.querySelector('h2')!.textContent!.trim()).toBe('Enfurecido');
    expect(tela.textContent).toContain('B.B.A +2');
  });
});
