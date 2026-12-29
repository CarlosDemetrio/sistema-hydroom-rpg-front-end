import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { Subject, map, of, throwError, timer } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { type EfeitoParte, PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { ToastService } from '@services/toast.service';
import { RegrasJogoService } from '@core/services/regras/regras-jogo.service';
import { ConfigStore } from '@core/stores/config.store';
import { prepararAjuda } from '@shared/ajuda/ajuda.testing';
import { EscadaComponent } from './escada.component';
import { FaixasCargaComponent } from './faixas-carga.component';
import { RegrasConflitoComponent } from './regras-conflito.component';
import { RegrasConfigComponent } from './regras-config.component';

const TUDO = {
  danoMembroAfetaVidaTotal: true,
  partes: { ESSENCIA: true, DANO_MEMBRO: true, AMEACA: true, NOVA_DO_SERVIDOR: true },
};

@Component({ selector: 'app-faixas-carga', standalone: true, template: '<div data-testid="faixas"></div>' })
class FaixasDuble {}

@Component({ selector: 'app-escada', standalone: true, template: '<div data-testid="escada"></div>' })
class EscadaDuble {}

@Component({ selector: 'app-regras-conflito', standalone: true, template: '<div data-testid="luta"></div>' })
class ConflitoDuble {}

describe('RegrasConfigComponent', () => {
  beforeEach(() => {
    TestBed.overrideComponent(RegrasConfigComponent, {
      remove: { imports: [RegrasConflitoComponent] }, add: { imports: [ConflitoDuble] },
    });
  });

  it('(FE-194) as regras da luta só aparecem com os conflitos ligados', async () => {
    const t = await abrir(0, undefined, { CONFLITO: true });
    expect(screen.getByTestId('luta')).toBeTruthy();
    fireEvent.click(t.chave('Conflitos'));
    await t.assentar();
    expect(screen.queryByTestId('luta')).toBeNull();
  });

  async function abrir(personagens = 0, salvar = vi.fn((_id: number, m: object) => of({ ...TUDO, ...m })), extras = {}, regras = {}) {
    const partes = {
      ler: vi.fn(() => of({ ...TUDO, partes: { ...TUDO.partes, ...extras }, ...regras })),
      salvar,
      efeito: vi.fn(() => of({ parte: 'ESSENCIA', personagens, mensagem: `${personagens} personagens usam.` })),
    };
    const toast = { error: vi.fn(), success: vi.fn() };
    const { fixture } = await render(RegrasConfigComponent, {
      providers: [
        { provide: PartesJogoService, useValue: partes },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const chave = (nome: string) => screen.getByRole('switch', { name: new RegExp(`^${nome}`) }) as HTMLInputElement;
    const assentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await assentar();
    const componente = fixture.componentInstance as unknown as Record<'trocar', (item: object, ligar: boolean) => void>;
    return { partes, toast, chave, assentar, componente };
  }

  it('(FE-192) o que passa do membro: só com o dano tirando da vida e com o campo no servidor', async () => {
    const nome = /^O dano que passa do membro continua na vida/;
    const t = await abrir(0, undefined, {}, { danoExcedenteContinua: false });
    expect((screen.getByRole('switch', { name: nome }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('switch', { name: nome }));
    await t.assentar();
    expect(t.partes.salvar).toHaveBeenCalledWith(7, { danoExcedenteContinua: true });

    fireEvent.click(screen.getByRole('switch', { name: /^Dano no membro também tira/ }));
    await t.assentar();
    expect(screen.queryByRole('switch', { name: nome })).toBeNull();
  });

  it('(FE-192) servidor antigo não manda o campo: sem o interruptor', async () => {
    await abrir();
    expect(screen.queryByRole('switch', { name: /^O dano que passa do membro/ })).toBeNull();
  });

  it('custo das vantagens: escolher grava só o modo, com o exemplo de cada um', async () => {
    prepararAjuda();
    const salvar = vi.fn((_id: number, m: object) => of({ ...TUDO, ...m }));
    const partes = { ler: vi.fn(() => of({ ...TUDO, modoCustoVantagem: 'TOTAL' })), salvar, efeito: vi.fn() };
    const { fixture } = await render(RegrasConfigComponent, {
      providers: [
        { provide: PartesJogoService, useValue: partes },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const total = screen.getByRole('radio', { name: /O número é o custo total/ }) as HTMLInputElement;
    expect(total.checked).toBe(true);
    expect(document.body.textContent).toContain('Fórmula 4, três níveis: 6 pontos.');
    expect(document.body.textContent).toContain('Fórmula 4, três níveis: 12 pontos.');

    fireEvent.click(screen.getByRole('radio', { name: /Cada nível é pago à parte/ }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(salvar).toHaveBeenCalledExactlyOnceWith(7, { modoCustoVantagem: 'POR_NIVEL' });
  });

  it('mostra só o que o servidor devolve e o catálogo conhece', async () => {
    await abrir();
    expect(screen.getAllByRole('switch')).toHaveLength(4); // três partes e a sub-opção
    expect(screen.queryByText('Aptidões')).toBeNull();
  });

  it('desligar parte em uso pergunta, e "Manter ligada" não grava', async () => {
    const { partes, chave, assentar } = await abrir(3);

    fireEvent.click(chave('Essência'));
    await assentar();
    expect(await screen.findByText('Desligar Essência?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Manter ligada' }));
    await assentar();

    expect(partes.salvar).not.toHaveBeenCalled();
    expect(chave('Essência').checked).toBe(true);
  });

  it('confirmando, grava', async () => {
    const { partes, chave, assentar } = await abrir(3);

    fireEvent.click(chave('Essência'));
    await assentar();
    fireEvent.click(await screen.findByRole('button', { name: 'Desligar' }));
    await assentar();

    expect(partes.salvar).toHaveBeenCalledWith(7, { partes: { ESSENCIA: false } });
    expect(chave('Essência').checked).toBe(false);
  });

  it('sem ninguém usando, desliga direto; ligar nunca pergunta', async () => {
    const { partes, chave, assentar } = await abrir(0);

    fireEvent.click(chave('Essência'));
    await assentar();
    expect(partes.salvar).toHaveBeenCalledWith(7, { partes: { ESSENCIA: false } });

    partes.efeito.mockClear();
    fireEvent.click(chave('Essência'));
    await assentar();
    expect(partes.efeito).not.toHaveBeenCalled();
    expect(partes.salvar).toHaveBeenLastCalledWith(7, { partes: { ESSENCIA: true } });
  });

  it('erro ao gravar volta a chave e diz por quê', async () => {
    // Como no HTTP, o erro chega depois de a tela já ter virado a chave
    const falha = vi.fn(() => timer(5).pipe(map(() => {
      throw { error: { message: 'Só o Mestre pode.' } };
    })));
    const { toast, chave, assentar } = await abrir(0, falha as never);

    fireEvent.click(chave('Essência'));
    await assentar();
    await new Promise((r) => setTimeout(r, 20));
    await assentar();

    expect(chave('Essência').checked).toBe(true);
    expect(toast.error).toHaveBeenCalledWith('Só o Mestre pode.');
  });

  it('com um desligar esperando o efeito, não começa outro', async () => {
    const t = await abrir();
    const respostas: Subject<EfeitoParte>[] = [];
    t.partes.efeito.mockImplementation(() => {
      respostas.push(new Subject<EfeitoParte>());
      return respostas.at(-1)!;
    });

    fireEvent.click(t.chave('Essência'));
    await t.assentar();
    expect(t.chave('Ameaça').disabled).toBe(true);
    // O navegador não deixa tocar; o método também recusa
    t.componente['trocar']({ chave: 'AMEACA', nome: 'Ameaça' }, false);
    await t.assentar();
    expect(respostas).toHaveLength(1);
    expect(t.chave('Ameaça').checked).toBe(true);

    respostas[0].next({ parte: 'ESSENCIA', personagens: 0, mensagem: '' });
    await t.assentar();
    expect(t.chave('Ameaça').disabled).toBe(false);
    fireEvent.click(t.chave('Ameaça'));
    await t.assentar();
    expect(respostas).toHaveLength(2);
  });

  it('as faixas de peso ficam sob "Peso e carga" e somem com ela desligada', async () => {
    TestBed.overrideComponent(RegrasConfigComponent, {
      remove: { imports: [FaixasCargaComponent] },
      add: { imports: [FaixasDuble] },
    });
    const { chave, assentar } = await abrir(0, undefined, { PESO_CARGA: true });
    expect(screen.getByTestId('faixas')).toBeTruthy();

    fireEvent.click(chave('Peso e carga'));
    await assentar();

    expect(screen.queryByTestId('faixas')).toBeNull();
  });

  it('a sub-opção some com o dano por membro desligado', async () => {
    const { chave, assentar } = await abrir();

    fireEvent.click(chave('Dano por membro'));
    await assentar();

    expect(screen.queryByRole('switch', { name: /também tira da vida/ })).toBeNull();
  });

  describe('cálculos da ficha', () => {
    const ATRIBUTOS = [{ id: 1, nome: 'Vigor' }, { id: 2, nome: 'Constituição' }, { id: 3, nome: 'Força' }];
    const PAPEIS = { atributoVidaId: 1, atributoEssenciaId: 1 as number | null, atributoCargaId: 3 as number | null };

    async function abrirPapeis(papeis: object = PAPEIS, salvar = vi.fn((_id: number, m: object) => of({ ...TUDO, ...papeis, ...m }))) {
      const partes = { ler: vi.fn(() => of({ ...TUDO, ...papeis })), salvar, efeito: vi.fn() };
      const { fixture } = await render(RegrasConfigComponent, {
        providers: [
          { provide: PartesJogoService, useValue: partes },
          { provide: ConfigApiService, useValue: { listAtributos: () => of(ATRIBUTOS) } },
          { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
          { provide: ToastService, useValue: { error: vi.fn() } },
        ],
      });
      const assentar = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
      };
      await assentar();
      const seletor = (nome: RegExp) => screen.getByRole('combobox', { name: nome });
      const escolher = async (papel: RegExp, atributo: string) => {
        fireEvent.click(seletor(papel));
        await assentar();
        // A lista abre no body, ainda escondida pela animação
        fireEvent.click(screen.getByRole('option', { name: atributo, hidden: true }));
        await assentar();
      };
      return { partes, assentar, seletor, escolher, texto: () => document.body.textContent ?? '' };
    }

    it('os três vêm preenchidos com o atributo em vigor', async () => {
      const { seletor, texto } = await abrirPapeis();
      expect(seletor(/Atributo da vida/).textContent).toContain('Vigor');
      expect(seletor(/Atributo da essência/).textContent).toContain('Vigor');
      expect(seletor(/Atributo da carga/).textContent).toContain('Força');
      expect(texto()).not.toContain('dos personagens fica');
    });

    it('avisa antes de recalcular e grava só o que foi trocado', async () => {
      const t = await abrirPapeis();
      await t.escolher(/Atributo da vida/, 'Constituição');
      expect(await screen.findByText('Trocar o atributo da vida?')).toBeTruthy();
      expect(t.partes.salvar).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Trocar atributo' }));
      await t.assentar();
      expect(t.partes.salvar).toHaveBeenCalledExactlyOnceWith(7, { atributoVidaId: 2 });
      expect(t.seletor(/Atributo da vida/).textContent).toContain('Constituição');
    });

    it('desistindo, nada é gravado e o campo volta', async () => {
      const t = await abrirPapeis();
      await t.escolher(/Atributo da carga/, 'Vigor');
      fireEvent.click(await screen.findByRole('button', { name: 'Manter como está' }));
      await t.assentar();
      expect(t.partes.salvar).not.toHaveBeenCalled();
      expect(t.seletor(/Atributo da carga/).textContent).toContain('Força');
    });

    it('trava o campo enquanto grava; erro volta ao de antes', async () => {
      const resposta = new Subject<object>();
      const t = await abrirPapeis(PAPEIS, vi.fn(() => resposta) as never);
      await t.escolher(/Atributo da essência/, 'Força');
      fireEvent.click(await screen.findByRole('button', { name: 'Trocar atributo' }));
      await t.assentar();
      expect(t.seletor(/Atributo da essência/).getAttribute('aria-disabled')).toBe('true');

      resposta.error({ error: { message: 'Escolha um atributo que exista neste jogo.' } });
      await t.assentar();
      expect(t.seletor(/Atributo da essência/).getAttribute('aria-disabled')).not.toBe('true');
      expect(t.seletor(/Atributo da essência/).textContent).toContain('Vigor');
    });

    it('papel sem atributo avisa o que fica zero', async () => {
      const t = await abrirPapeis({ atributoVidaId: null, atributoEssenciaId: null, atributoCargaId: null });
      expect(t.texto()).toContain('A vida dos personagens fica sem a parte do atributo.');
      expect(t.texto()).toContain('A essência dos personagens fica sem a parte do atributo.');
      expect(t.texto()).toContain('Os personagens ficam sem limite de carga: podem levar qualquer peso sem penalidade.');
    });
  });

  it.each([[true, 1], [false, 0]])(
    'renascimento ligado = %s mostra %i escada embaixo', async (ligado, quantas) => {
      TestBed.overrideComponent(RegrasConfigComponent, {
        remove: { imports: [EscadaComponent] },
        add: { imports: [EscadaDuble] },
      });
      await abrir(0, undefined, { RENASCIMENTO: ligado });

      expect(screen.queryAllByTestId('escada')).toHaveLength(quantas);
    });

  it('(FE-142) com a chave do servidor, aparece o interruptor dos companheiros', async () => {
    const { chave } = await abrir(0, undefined, { COMPANHEIROS: true });

    expect(chave('Companheiros').checked).toBe(true);
  });

  describe('(FE-143) opções dos companheiros', () => {
    const gravar = () => vi.fn((_id: number, m: object) => of({ ...TUDO, ...m }));
    const aberto = async (regras: object = { evolucaoCompanheiro: 'NIVEL_DO_DONO', limiteCompanheiros: 2 },
      ligada = true, personagens = 0, salvar = gravar()) => {
      prepararAjuda();
      const t = await abrir(personagens, salvar, { COMPANHEIROS: ligada }, regras);
      const limite = () => screen.queryByRole('spinbutton', { name: 'Limite por personagem' }) as HTMLInputElement | null;
      const escrever = async (valor: string) => {
        fireEvent.change(limite()!, { target: { value: valor } });
        await t.assentar();
      };
      const escolher = async (nome: string) => {
        fireEvent.click(screen.getByRole('button', { name: nome }));
        await t.assentar();
      };
      return { ...t, salvar, limite, escrever, escolher };
    };

    it('com a parte ligada aparecem as duas, e apagar o limite envia 0', async () => {
      const t = await aberto();
      expect(screen.getByRole('button', { name: 'Junto com o dono' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'XP próprio' })).toBeTruthy();
      expect(t.limite()!.value).toBe('2');
      expect(document.body.textContent).toContain('Vazio: sem limite. Mortos não contam.');

      await t.escrever('');
      expect(t.salvar).toHaveBeenCalledExactlyOnceWith(7, { limiteCompanheiros: 0 });
    });

    it.each(['21', '0', '1.5'])('limite %s não é enviado e diz por quê', async (valor) => {
      const t = await aberto();
      await t.escrever(valor);
      expect(t.salvar).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain('Escolha um número de 1 a 20.');
    });

    it('escolher XP próprio grava direto e muda o apoio', async () => {
      const t = await aberto();
      expect(document.body.textContent).toContain('Junto com o dono: sobe quando ele sobe.');
      await t.escolher('XP próprio');
      expect(t.salvar).toHaveBeenCalledExactlyOnceWith(7, { evolucaoCompanheiro: 'XP_PROPRIO' });
      expect(document.body.textContent).toContain('XP próprio: só cresce com o XP que você der.');
    });

    it('voltar para o nível do dono pergunta que o XP se perde; manter não grava', async () => {
      const t = await aberto({ evolucaoCompanheiro: 'XP_PROPRIO', limiteCompanheiros: null });
      expect(t.limite()!.value).toBe('');
      await t.escolher('Junto com o dono');
      expect(document.body.textContent).toContain(
        'Os companheiros voltam ao nível do dono e perdem o XP próprio. Não dá para desfazer.');
      await t.escolher('Manter XP próprio');
      expect(t.salvar).not.toHaveBeenCalled();

      await t.escolher('Junto com o dono');
      await t.escolher('Voltar ao nível do dono');
      expect(t.salvar).toHaveBeenCalledExactlyOnceWith(7, { evolucaoCompanheiro: 'NIVEL_DO_DONO' });
    });

    it('parte desligada não mostra as opções; com companheiros em jogo, desligar pergunta', async () => {
      const t = await aberto(undefined, true, 3);
      fireEvent.click(t.chave('Companheiros'));
      await t.assentar();
      expect(await screen.findByText('Desligar Companheiros?')).toBeTruthy();
      await t.escolher('Desligar');
      expect(t.limite()).toBeNull();
      expect(screen.queryByRole('button', { name: 'XP próprio' })).toBeNull();
    });

    it('servidor antigo, sem os campos: só o interruptor', async () => {
      const t = await aberto({});
      expect(t.chave('Companheiros').checked).toBe(true);
      expect(t.limite()).toBeNull();
      expect(screen.queryByRole('button', { name: 'XP próprio' })).toBeNull();
    });

    it('a frase do interruptor é a do pacote', async () => {
      await aberto();
      expect(document.body.textContent).toContain('Águia, lobo, montaria: uma ficha curta ligada ao personagem.');
    });
  });

  it('servidor sem a parte do renascimento não mostra nada dela', async () => {
    await abrir();

    expect(document.body.textContent).not.toContain('Renascimento');
  });

  it('desligar sem personagem confirma na tela que gravou', async () => {
    const { toast, chave, assentar } = await abrir(0);

    fireEvent.click(chave('Essência'));
    await assentar();

    expect(toast.success).toHaveBeenCalledExactlyOnceWith('Essência desligada.');
  });

  it.each([[true, true], [false, false]])(
    'com o peso ligado = %s, "Atributo da carga" aparece = %s', async (ligado, aparece) => {
      prepararAjuda();
      const partes = {
        ler: vi.fn(() => of({ ...TUDO, partes: { ...TUDO.partes, PESO_CARGA: ligado }, atributoVidaId: null })),
        salvar: vi.fn(), efeito: vi.fn(),
      };
      const { fixture } = await render(RegrasConfigComponent, {
        providers: [
          { provide: PartesJogoService, useValue: partes },
          { provide: ConfigApiService, useValue: { listAtributos: () => of([]) } },
          { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
          { provide: ToastService, useValue: { error: vi.fn() } },
        ],
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(screen.getByText('Atributo da vida')).toBeTruthy();
      expect(!!screen.queryByText('Atributo da carga')).toBe(aparece);
    });

  describe('quem entra (FE-160)', () => {
    async function comChave(entradaComAprovacao: boolean | undefined, salvar = vi.fn((_id: number, m: object) => of({ ...TUDO, ...m }))) {
      prepararAjuda();
      const partes = { ler: vi.fn(() => of({ ...TUDO, entradaComAprovacao })), salvar, efeito: vi.fn() };
      const toast = { error: vi.fn(), success: vi.fn() };
      const { fixture } = await render(RegrasConfigComponent, {
        providers: [
          { provide: PartesJogoService, useValue: partes },
          { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
          { provide: ToastService, useValue: toast },
        ],
      });
      const assentar = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
      await assentar();
      const chave = () => screen.queryByRole('switch', { name: /^Aprovar quem entra/ }) as HTMLInputElement | null;
      return { salvar, toast, assentar, chave };
    }

    it('vem desligado, com a frase, e ligar grava só ele', async () => {
      const { salvar, assentar, chave } = await comChave(false);
      expect(chave()!.checked).toBe(false);
      expect(screen.getByText('Desligado, qualquer conta liberada pelo administrador entra direto. Para tirar alguém de vez, use Banir.')).toBeTruthy();

      fireEvent.click(chave()!);
      await assentar();

      expect(salvar).toHaveBeenCalledExactlyOnceWith(7, { entradaComAprovacao: true });
    });

    it('se não gravar, o interruptor volta', async () => {
      const falha = vi.fn(() => timer(5).pipe(map(() => { throw new Error('rede'); })));
      const { toast, assentar, chave } = await comChave(false, falha as never);

      fireEvent.click(chave()!);
      await new Promise((r) => setTimeout(r, 20));
      await assentar();

      expect(chave()!.checked).toBe(false);
      expect(toast.error).toHaveBeenCalled();
    });

    it('servidor antigo, sem o campo: não há a seção', async () => {
      const { chave } = await comChave(undefined);

      expect(chave()).toBeNull();
    });
  });

  describe('Regras do jogo: quem põe a habilidade na ficha (FE-196)', () => {
    afterEach(() => TestBed.resetTestingModule());

    const aberto = async (regras: object, salvar = vi.fn((_id: number, m: object) => of({ ...TUDO, ...m }))) => {
      prepararAjuda();
      const t = await abrir(0, salvar, { HABILIDADES: true }, regras);
      const c = t.componente as any;
      return { ...t, c, salvar };
    };
    const texto = () => document.body.textContent ?? '';

    it('mostra a regra em vigor e grava a escolhida', async () => {
      const t = await aberto({ entregaHabilidade: 'JOGADOR_ADICIONA' });
      expect(texto()).toContain('Quem põe na ficha');
      expect(texto()).toContain('Ele vê a que alcançou e adiciona, sem gastar pontos.');

      t.c.trocarEntrega('SOZINHA');
      await t.assentar();
      expect(t.salvar).toHaveBeenCalledExactlyOnceWith(7, { entregaHabilidade: 'SOZINHA' });
      expect(texto()).toContain('Vale a partir do próximo nível de cada personagem.');
    });

    it('no erro volta ao valor de antes', async () => {
      const t = await aberto({ entregaHabilidade: 'JOGADOR_ADICIONA' },
        vi.fn(() => throwError(() => ({ error: { message: 'Não deu' } }))));
      t.c.trocarEntrega('MESTRE_ENTREGA');
      await t.assentar();
      expect(t.c.entrega()).toBe('JOGADOR_ADICIONA');
    });

    it('servidor antigo, sem o campo: a opção não aparece', async () => {
      await aberto({});
      expect(texto()).not.toContain('Quem põe na ficha');
    });
  });
});

describe('RegrasConfigComponent: subir de nível recupera', () => {
  async function abrir(extra: object) {
    const salvar = vi.fn((_id: number, m: object) => of(m));
    const partes = { ler: vi.fn(() => of({ partes: { ESSENCIA: true }, ...extra })), salvar, efeito: vi.fn() };
    const { fixture } = await render(RegrasConfigComponent, {
      providers: [
        { provide: PartesJogoService, useValue: partes },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn() } },
      ],
    });
    fixture.detectChanges();
    return { fixture, salvar };
  }
  const interruptor = () => screen.queryByRole('switch', { name: /Subir de nível recupera vida e essência/ });

  it('mostra o interruptor, avisa dos pontos dados depois e grava no toque', async () => {
    const { salvar } = await abrir({ subirNivelRecupera: true });
    expect(screen.getByText(/Pontos distribuídos depois da subida somam na vida atual/)).toBeTruthy();
    expect((interruptor() as HTMLInputElement).checked).toBe(true);
    fireEvent.click(interruptor()!);
    expect(salvar).toHaveBeenCalledWith(7, { subirNivelRecupera: false });
  });

  it('servidor sem a regra: não mostra', async () => {
    await abrir({});
    expect(interruptor()).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Renascido cumpre o nível do item' })).toBeNull();
  });

  it('(FE-206) renascido cumpre o nível do item: mostra o que está gravado e grava no toque', async () => {
    const { salvar } = await abrir({ partes: { DURABILIDADE: true }, renascidoCumpreNivelDoItem: true });
    const regra = screen.getByRole('switch', { name: 'Renascido cumpre o nível do item' }) as HTMLInputElement;
    expect(regra.checked).toBe(true);
    fireEvent.click(regra);
    expect(salvar).toHaveBeenCalledWith(7, { renascidoCumpreNivelDoItem: false });
  });

  it('sem essência some "Atributo da essência", e religar mostra o mesmo', async () => {
    prepararAjuda();
    const lido = {
      ...TUDO, atributoVidaId: 1, atributoEssenciaId: 2, atributoCargaId: 1,
    };
    const partes = {
      ler: vi.fn(() => of(lido)),
      salvar: vi.fn((_id: number, m: { partes?: object }) => of({ ...lido, partes: { ...lido.partes, ...m.partes } })),
      efeito: vi.fn(() => of({ parte: 'ESSENCIA', personagens: 0, mensagem: '' })),
    };
    const { fixture } = await render(RegrasConfigComponent, {
      providers: [
        { provide: PartesJogoService, useValue: partes },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn() } },
        { provide: ConfigApiService, useValue: { listAtributos: () => of([{ id: 1, nome: 'Vigor' }, { id: 2, nome: 'Sabedoria' }]) } },
      ],
    });
    const assentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const essencia = () => screen.getByRole('switch', { name: /^Essência/ });
    await assentar();
    expect(screen.queryByText('Atributo da essência')).toBeTruthy();

    fireEvent.click(essencia());
    await assentar();
    expect(screen.queryByText('Atributo da essência')).toBeNull();

    fireEvent.click(essencia());
    await assentar();
    const titulos = [...document.querySelectorAll('h2')].map((h) => h.textContent!.trim());
    expect(titulos.at(-1)).toBe('Cálculos da ficha');
    expect(fixture.nativeElement.textContent).toContain('Sabedoria');
  });

  describe('dado dos testes', () => {
    const comDado = { ...TUDO, partes: { ...TUDO.partes, DADO_TESTE: true }, dadoTeste: 20 };

    async function abrirDado(regras: object = comDado, salvar = vi.fn((_id: number, m: object) => of({ ...comDado, ...m }))) {
      prepararAjuda();
      const partes = {
        ler: vi.fn(() => of(regras)), salvar,
        efeito: vi.fn(() => of({ parte: 'DADO_TESTE', personagens: 0, mensagem: '' })),
      };
      const toast = { error: vi.fn(), success: vi.fn() };
      const { fixture } = await render(RegrasConfigComponent, {
        providers: [
          { provide: PartesJogoService, useValue: partes },
          { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
          { provide: ToastService, useValue: toast },
        ],
      });
      const assentar = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
      };
      await assentar();
      const seletor = () => screen.queryByRole('combobox', { name: 'Dado do teste' });
      const escolher = async (dado: string) => {
        fireEvent.click(seletor()!);
        await assentar();
        fireEvent.click(screen.getByRole('option', { name: dado, hidden: true }));
        await assentar();
      };
      return { partes, toast, assentar, seletor, escolher };
    }

    it('escolher outro dado grava só ele, sem pergunta', async () => {
      const { partes, seletor, escolher } = await abrirDado();
      expect(seletor()!.textContent).toContain('d20');
      await escolher('d12');
      expect(partes.salvar).toHaveBeenCalledExactlyOnceWith(7, { dadoTeste: 12 });
      expect(seletor()!.textContent).toContain('d12');
    });

    it('com erro volta ao anterior e avisa', async () => {
      const falha = vi.fn(() => timer(5).pipe(map((): never => { throw {}; })));
      const { toast, seletor, escolher, assentar } = await abrirDado(comDado, falha as never);
      await escolher('d12');
      await new Promise((r) => setTimeout(r, 20));
      await assentar();
      expect(seletor()!.textContent).toContain('d20');
      expect(toast.error).toHaveBeenCalledWith('Não foi possível gravar. Confira a conexão.');
    });

    it('desligar não pergunta e esconde o seletor', async () => {
      const { partes, seletor, assentar } = await abrirDado();
      fireEvent.click(screen.getByRole('switch', { name: /^Dado nos testes/ }));
      await assentar();
      expect(partes.salvar).toHaveBeenCalledWith(7, { partes: { DADO_TESTE: false } });
      expect(screen.queryByRole('button', { name: 'Desligar' })).toBeNull();
      expect(seletor()).toBeNull();
    });

    it('servidor antigo não mostra a linha', async () => {
      const { seletor } = await abrirDado({ ...comDado, dadoTeste: undefined });
      expect(seletor()).toBeNull();
    });
  });
});

describe('RegrasConfigComponent: abre com o guardado', () => {
  async function abrir() {
    prepararAjuda();
    const conferido = new Subject<object>();
    const gravacao = new Subject<object>();
    const partes = { ler: vi.fn(() => conferido), salvar: vi.fn(() => gravacao), aplicar: vi.fn(), efeito: vi.fn(() => new Subject()) };
    const { fixture } = await render(RegrasConfigComponent, {
      providers: [
        { provide: PartesJogoService, useValue: partes },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn() } },
        { provide: ConfigStore, useValue: { jogoId: signal(7) } },
        { provide: RegrasJogoService, useValue: {
          guardada: () => ({ ...TUDO }),
          lista: (_id: number, _nome: string, rota: () => unknown) => rota(),
        } },
      ],
    });
    const chave = () => screen.getByRole('switch', { name: /^Essência/ }) as HTMLInputElement;
    const assentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await assentar();
    return { partes, conferido, gravacao, chave, assentar, c: fixture.componentInstance as any };
  }

  it('mostra o guardado na hora e troca pelo conferido', async () => {
    const t = await abrir();
    expect(t.chave().checked).toBe(true);
    expect(t.partes.aplicar).not.toHaveBeenCalled();

    t.conferido.next({ ...TUDO, partes: { ...TUDO.partes, ESSENCIA: false } });
    await t.assentar();

    expect(t.chave().checked).toBe(false);
    expect(t.partes.aplicar).toHaveBeenCalledTimes(1);
  });

  it('o conferido não passa por cima do que está sendo gravado', async () => {
    const t = await abrir();
    fireEvent.click(screen.getByRole('switch', { name: /^Dano por membro/ }));
    await t.assentar();

    t.conferido.next({ ...TUDO, partes: { ...TUDO.partes, ESSENCIA: false } });
    await t.assentar();

    expect(t.chave().checked).toBe(true);
  });

  it('gravou outra regra: aparece o conferido que chegou no meio', async () => {
    const t = await abrir();
    t.c.trocarAfeta(false); await t.assentar();
    const novo = { ...TUDO, danoMembroAfetaVidaTotal: false, partes: { ...TUDO.partes, ESSENCIA: false } };
    t.conferido.next(novo); t.conferido.complete(); await t.assentar();
    t.gravacao.next(novo); t.gravacao.complete(); await t.assentar();
    expect(t.partes.aplicar).toHaveBeenCalledTimes(1);
    expect(t.chave().checked).toBe(false);
  });

});

describe('Regras do jogo: o que o jogador faz (FE-238)', () => {
  const SEIS = {
    ...TUDO,
    partes: { ...TUDO.partes, DADO_TESTE: true, ROLAR_DADOS: true },
    jogadoresPassamItens: true,
    jogadorRedistribuiPontos: true,
    modoPegarItem: 'LIVRE',
    jogadorSomaDinheiro: true,
    jogadorCuraTudo: true,
    jogadorVeItensDoMestre: false,
    numeroSorteTravado: false,
  };
  const INTERRUPTORES = [
    ['Jogador redistribui pontos', 'jogadorRedistribuiPontos', true],
    ['Jogador põe dinheiro para si', 'jogadorSomaDinheiro', true],
    ['Jogador pode curar tudo', 'jogadorCuraTudo', true],
    ['Mostrar itens que só o Mestre dá', 'jogadorVeItensDoMestre', false],
    ['Travar o número da sorte', 'numeroSorteTravado', false],
  ] as const;

  async function abrir(regras: object = SEIS, salvar = vi.fn((_id: number, m: object) => of({ ...regras, ...m }))) {
    prepararAjuda();
    const partes = { ler: vi.fn(() => of(regras)), salvar, efeito: vi.fn(() => of({ personagens: 0, mensagem: '' })) };
    const toast = { error: vi.fn(), success: vi.fn() };
    const { fixture } = await render(RegrasConfigComponent, {
      providers: [
        { provide: PartesJogoService, useValue: partes },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const assentar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await assentar();
    const chave = (nome: string) => screen.queryByRole('switch', { name: nome }) as HTMLInputElement | null;
    const opcao = (nome: string) => screen.queryByRole('radio', { name: nome }) as HTMLInputElement | null;
    return { partes, toast, assentar, chave, opcao };
  }

  it('cinco interruptores e um seletor de três opções, com os valores do servidor', async () => {
    const t = await abrir();
    for (const [nome, , valor] of INTERRUPTORES) expect(t.chave(nome)?.checked, nome).toBe(valor);
    expect(screen.getByRole('radiogroup', { name: 'Como o jogador pega item' })).toBeTruthy();
    expect(t.opcao('Livre')!.checked).toBe(true);
    expect(t.opcao('Pagando')!.checked).toBe(false);
    expect(t.opcao('Só o Mestre')!.checked).toBe(false);
  });

  it('ficam em "Na mesa", depois de passar itens, na ordem do pacote', async () => {
    await abrir();
    const grupo = screen.getByRole('heading', { name: 'Na mesa' }).closest('section')!;
    const texto = grupo.textContent!;
    const posicoes = [
      'Jogadores passam itens entre si', 'Jogador redistribui pontos', 'Como o jogador pega item',
      'Jogador põe dinheiro para si', 'Jogador pode curar tudo', 'Mostrar itens que só o Mestre dá',
      'Travar o número da sorte',
    ].map((nome) => texto.indexOf(nome));
    expect(posicoes).not.toContain(-1);
    expect(posicoes).toEqual([...posicoes].sort((a, b) => a - b));
  });

  it('cada uma tem o seu "?"', async () => {
    await abrir();
    for (const titulo of ['Redistribuir pontos', 'Como pegar item', 'Somar dinheiro', 'Curar tudo',
      'Itens que só o Mestre dá', 'Travar o número da sorte']) {
      expect(screen.getByRole('button', { name: `Ajuda: ${titulo}` }), titulo).toBeTruthy();
    }
  });

  it('trocar cada interruptor envia só o campo dele', async () => {
    const t = await abrir();
    for (const [nome, campo, valor] of INTERRUPTORES) {
      t.partes.salvar.mockClear();
      fireEvent.click(t.chave(nome)!);
      await t.assentar();
      expect(t.partes.salvar, nome).toHaveBeenCalledExactlyOnceWith(7, { [campo]: !valor });
    }
  });

  it('escolher outra forma de pegar envia só ela', async () => {
    const t = await abrir();
    fireEvent.click(t.opcao('Pagando')!);
    await t.assentar();
    expect(t.partes.salvar).toHaveBeenCalledExactlyOnceWith(7, { modoPegarItem: 'PAGANDO' });
    expect(t.opcao('Pagando')!.checked).toBe(true);
  });

  it('com erro, o interruptor e o seletor voltam ao que eram e a frase do servidor aparece', async () => {
    const falha = vi.fn(() => timer(5).pipe(map((): never => { throw { error: { message: 'Recusado.' } }; })));
    const t = await abrir(SEIS, falha as never);
    fireEvent.click(t.chave('Jogador pode curar tudo')!);
    fireEvent.click(t.opcao('Só o Mestre')!);
    await t.assentar();
    await new Promise((r) => setTimeout(r, 20));
    await t.assentar();
    expect(t.chave('Jogador pode curar tudo')!.checked).toBe(true);
    expect(t.opcao('Livre')!.checked).toBe(true);
    expect(t.toast.error).toHaveBeenCalledWith('Recusado.');
  });

  it('servidor sem os campos não mostra nenhum', async () => {
    const t = await abrir({ ...TUDO, partes: SEIS.partes, jogadoresPassamItens: true });
    for (const [nome] of INTERRUPTORES) expect(t.chave(nome), nome).toBeNull();
    expect(screen.queryByText('Como o jogador pega item')).toBeNull();
  });

  it('travar o número da sorte só aparece com o dado dos testes ligado', async () => {
    const t = await abrir({ ...SEIS, partes: { ...SEIS.partes, DADO_TESTE: false } });
    expect(t.chave('Travar o número da sorte')).toBeNull();
    expect(t.chave('Jogador pode curar tudo')).not.toBeNull();
  });
});
