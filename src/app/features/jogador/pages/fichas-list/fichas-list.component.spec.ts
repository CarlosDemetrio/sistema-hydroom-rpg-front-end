import { Subject, filter, map } from 'rxjs';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';
import { MuralNovosService } from '@core/services/business/mural-novos.service';
import { TempoRealService } from '@core/services/tempo-real/tempo-real.service';
/** FichasListComponent: renderiza o template de verdade. */
import { Component, Input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { fireEvent, render, screen } from '@testing-library/angular';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { FichasListComponent } from './fichas-list.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { AuthService } from '@services/auth.service';
import { Ficha } from '@core/models';
import { AcaoBarra, BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { EmblemaComponent } from '@shared/components/tema/emblema.component';
import { registrarInputs, registrarOutputs } from '@shared/components/distribuidor-pontos/signal-inputs.testing';

registrarInputs(EmptyStateComponent, ['icon', 'message', 'description', 'actionLabel']);
registrarOutputs(EmptyStateComponent, ['action']);
registrarInputs(EmblemaComponent, ['chave', 'nome', 'foto', 'tamanho']);

@Component({ selector: 'app-barra-acoes', standalone: true, template: '' })
class BarraStub {
  @Input() principal!: AcaoBarra;
}

const base: Ficha = {
  id: 1,
  jogoId: 10,
  nome: 'Aria',
  jogadorId: 42,
  racaId: 1,
  racaNome: 'Humano',
  classeId: 1,
  classeNome: 'Guerreiro',
  generoId: 1,
  generoNome: 'Feminino',
  indoleId: 1,
  indoleNome: 'Boa',
  presencaId: 1,
  presencaNome: 'Sutil',
  nivel: 2,
  xp: 3500,
  renascimentos: 0,
  isNpc: false,
  descricao: null,
  status: 'ATIVA',
  dataCriacao: '2026-01-01T00:00:00',
  dataUltimaAtualizacao: '2026-01-01T00:00:00',
};

/** O canal de eventos, com a mesma separação por tipo do serviço de verdade */
function canal() {
  const eventos = new Subject<string>();
  const de = (...tipos: string[]) => eventos.pipe(filter((t) => tipos.includes(t)), map(() => undefined));
  return { eventos, doJogo: (tipo: string) => de(tipo), fichasDoJogo: () => de('ficha', 'fichas'),
    versoesDasRegras: () => new Subject() };
}

interface Opcoes {
  fichas?: Ficha[];
  temJogo?: boolean;
  falhaInicial?: boolean;
  celular?: boolean;
  tempo?: unknown;
  novos?: number;
  companheiros?: Ficha[];
  falhaDosCompanheiros?: boolean;
}

async function montar(opcoes: Opcoes = {}) {
  const { fichas = [base], temJogo = true } = opcoes;
  const lista = signal<Ficha[]>([]);
  const carregar = () => {
    lista.set([...fichas]);
    return of(fichas);
  };
  const fichaService = { fichas: lista, loadFichas: vi.fn(carregar) };
  if (opcoes.falhaInicial) {
    fichaService.loadFichas.mockReturnValueOnce(throwError(() => ({ status: 500 })));
  }
  const api = {
    listCompanheiros: vi.fn(() =>
      opcoes.falhaDosCompanheiros ? throwError(() => ({ status: 500 })) : of(opcoes.companheiros ?? [])),
  };
  const router = { navigate: vi.fn() };
  const contarNovos = vi.fn();
  const currentGameId = signal<number | null>(temJogo ? 10 : null);

  const resultado = await render(FichasListComponent, {
    // O JIT não liga input() do filho: a barra vira um dublê
    configureTestBed: (tb) =>
      tb.overrideComponent(FichasListComponent, {
        remove: { imports: [BarraAcoesComponent] },
        add: { imports: [BarraStub] },
      }),
    providers: [
      ...(opcoes.tempo ? [{ provide: TempoRealService, useValue: opcoes.tempo }] : []),
      { provide: TelaCelular, useValue: { celular: signal(!!opcoes.celular), deitado: signal(false) } },
      { provide: FichaBusinessService, useValue: fichaService },
      { provide: FichasApiService, useValue: api },
      { provide: MuralNovosService, useValue: { novos: () => opcoes.novos ?? 0, carregar: contarNovos } },
      {
        provide: CurrentGameService,
        useValue: {
          currentGameId,
          hasCurrentGame: signal(temJogo),
          currentGame: signal(temJogo ? { id: 10, nome: 'Klayrah' } : null),
        },
      },
      { provide: AuthService, useValue: { currentUser: signal({ id: 42 }) } },
      { provide: Router, useValue: router },
    ],
  });
  const atualizar = () => resultado.fixture.detectChanges();
  const tocar = (nome: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name: nome }));
    atualizar();
  };
  return { ...resultado, api, fichaService, router, currentGameId, atualizar, tocar, contarNovos };
}

describe('FichasListComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it.each([
    [1, '1 aviso novo no mural'],
    [2, '2 avisos novos no mural'],
  ])('com %s aviso(s) novo(s), uma linha leva ao mural', async (novos, texto) => {
    const tela = await montar({ novos });

    expect(tela.contarNovos).toHaveBeenCalledWith(10);
    tela.tocar(texto);
    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/mural']);
  });

  it('sem avisos novos, sem linha', async () => {
    await montar();

    expect(screen.queryByText(/no mural/)).toBeNull();
  });

  it('tocar na linha abre a ficha', async () => {
    const tela = await montar();

    fireEvent.click(screen.getByText('Humano · Guerreiro'));

    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas', 1]);
  });

  it('mostra nível e XP, sem repetir o jogo que o topo já diz', async () => {
    await montar();

    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).toBe('Minhas fichas');
    expect(screen.getByText('Nível 2')).toBeTruthy();
    expect(screen.getByText('3.500 XP')).toBeTruthy();
  });

  it('rascunho mostra "Continuar", que abre a criação sem abrir a ficha', async () => {
    const tela = await montar({ fichas: [{ ...base, id: 2, status: 'RASCUNHO' }] });
    expect(screen.getByText('Rascunho')).toBeTruthy();
    expect(screen.getByText('Falta finalizar')).toBeTruthy();

    tela.tocar('Continuar');

    expect(tela.router.navigate).toHaveBeenCalledTimes(1);
    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas/criar'], {
      queryParams: { fichaId: 2 },
    });
  });

  it('o menu da ficha leva a editar', async () => {
    const tela = await montar();

    tela.tocar('Ações de Aria');
    fireEvent.click(screen.getByText('Editar'));

    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas', 1, 'edit']);
  });

  it('ficha morta ou abandonada vai para o fim, com etiqueta e sem menu', async () => {
    const { container } = await montar({
      fichas: [
        { ...base, id: 3, nome: 'Caído', status: 'MORTA' },
        { ...base, id: 4, nome: 'Sumido', status: 'ABANDONADA' },
        base,
      ],
    });

    const nomes = [...container.querySelectorAll('.nome-ficha')].map((h) => h.textContent?.trim());
    expect(nomes).toEqual(['Aria', 'Caído', 'Sumido']);
    expect(screen.getByText('Morta')).toBeTruthy();
    expect(screen.getByText('Abandonada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ações de Caído' })).toBeNull();
  });

  it('mostra os NPCs liberados, mas não a ficha de outro jogador nem de outro jogo', async () => {
    await montar({
      fichas: [
        { ...base, id: 5, nome: 'Ferreiro', jogadorId: null, isNpc: true, jogadorTemAcessoStats: true },
        { ...base, id: 6, nome: 'Vulto', jogadorId: null, isNpc: true, jogadorTemAcessoStats: false },
        { ...base, id: 7, nome: 'Alheia', jogadorId: 99 },
        { ...base, id: 8, nome: 'Antiga', jogoId: 11 },
      ],
    });

    expect(screen.getByText('NPC · Aliado')).toBeTruthy();
    expect(screen.queryByText('Alheia')).toBeNull();
    expect(screen.queryByText('Antiga')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ações de Ferreiro' })).toBeNull();
  });

  it('busca só aparece com mais de 6 fichas', async () => {
    await montar();
    expect(screen.queryByRole('searchbox')).toBeNull();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';

    const tela = await montar({
      fichas: Array.from({ length: 7 }, (_, i) => ({ ...base, id: i + 1, nome: `Herói ${i + 1}` })),
    });
    fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar ficha' }), { target: { value: 'zzz' } });
    tela.atualizar();

    expect(screen.getByText('Nenhuma ficha com esse nome.')).toBeTruthy();
    tela.tocar('Limpar busca');
    expect(screen.getByText('Herói 1')).toBeTruthy();
  });

  it('erro ao carregar não vira "crie seu primeiro personagem"', async () => {
    const tela = await montar({ falhaInicial: true });
    expect(screen.queryByRole('button', { name: 'Criar personagem' })).toBeNull();

    tela.tocar('Tentar novamente');

    expect(screen.getByText('Aria')).toBeTruthy();
  });

  it('sem fichas convida a criar', async () => {
    const tela = await montar({ fichas: [] });
    expect(screen.getByText('Crie seu primeiro personagem. Leva poucos minutos.')).toBeTruthy();

    tela.tocar('Criar personagem');

    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas/nova']);
  });

  it('sem jogo leva à lista de jogos e não pede fichas', async () => {
    const tela = await montar({ temJogo: false });

    tela.tocar('Ver jogos');

    expect(tela.fichaService.loadFichas).not.toHaveBeenCalled();
    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/jogos']);
  });

  it('não oferece excluir ficha', async () => {
    const tela = await montar();

    tela.tocar('Ações de Aria');

    expect(screen.queryByText(/Excluir|Deletar/)).toBeNull();
  });

  const npc: Ficha = { ...base, id: 6, nome: 'Vulto', jogadorId: null, isNpc: true };

  it('NPC abre ao toque, sem cadeado nem aviso de bloqueio', async () => {
    const tela = await montar({ fichas: [base, { ...npc, jogadorTemAcessoStats: false }] });

    expect(screen.queryByText('O Mestre ainda não liberou esta ficha')).toBeNull();
    fireEvent.click(screen.getByText('Vulto'));
    expect(tela.router.navigate).toHaveBeenCalled();
  });

  it('só com NPC visível ainda convida a criar, com o NPC abaixo', async () => {
    await montar({ fichas: [{ ...npc, jogadorTemAcessoStats: true }] });

    const convite = screen.getByText('Crie seu primeiro personagem. Leva poucos minutos.');
    const nome = screen.getByText('Vulto');
    expect(convite.compareDocumentPosition(nome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Criar personagem' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nova ficha' })).toBeNull();
    const titulo = screen.getByRole('heading', { level: 2, name: 'NPCs do jogo' });
    expect(convite.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(titulo.compareDocumentPosition(nome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([[[base]], [[base, npc]], [[]]])('com personagem próprio ou sem NPC, não há título de NPCs (%#)', async (fichas) => {
    await montar({ fichas });

    expect(screen.queryByRole('heading', { name: 'NPCs do jogo' })).toBeNull();
  });

  it('trocar de jogo zera a busca', async () => {
    const muitas = Array.from({ length: 7 }, (_, i) => ({ ...base, id: i + 1, nome: `Herói ${i + 1}` }));
    const tela = await montar({ fichas: [...muitas, { ...base, id: 20, jogoId: 11, nome: 'Outra mesa' }] });
    fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar ficha' }), { target: { value: 'zzz' } });
    tela.atualizar();

    tela.currentGameId.set(11);
    TestBed.tick();
    tela.atualizar();

    expect(screen.getByText('Outra mesa')).toBeTruthy();
  });

  it('jogador sem nenhuma ficha vê só o convite, sem falar em busca', async () => {
    await montar({ fichas: [] });

    expect(screen.queryByText('Nenhuma ficha com esse nome.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Limpar busca' })).toBeNull();
  });

  it('com a busca preenchida o campo continua, mesmo com poucas fichas', async () => {
    const muitas = Array.from({ length: 7 }, (_, i) => ({ ...base, id: i + 1, nome: `Herói ${i + 1}` }));
    const tela = await montar({ fichas: muitas });
    fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar ficha' }), { target: { value: 'Herói 1' } });

    tela.fichaService.fichas.set(muitas.slice(0, 2));
    tela.atualizar();

    expect(screen.getByRole('searchbox', { name: 'Buscar ficha' })).toBeTruthy();
  });

  const barras = (tela: Awaited<ReturnType<typeof montar>>) => tela.fixture.debugElement.queryAll(By.directive(BarraStub));

  it('no celular, sem ficha própria, a barra diz "Criar personagem" e o botão do meio some', async () => {
    const tela = await montar({ fichas: [], celular: true });

    expect(screen.queryByRole('button', { name: /Criar personagem/ })).toBeNull();
    const principal: AcaoBarra = barras(tela)[0].componentInstance.principal;
    expect(principal.rotulo).toBe('Criar personagem');
    principal.executar();
    expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas/nova']);
  });

  it('no celular, com ficha, a barra diz "Nova ficha" e não há rodapé repetido', async () => {
    const tela = await montar({ celular: true });

    expect(screen.queryByRole('button', { name: /Nova ficha/ })).toBeNull();
    expect(barras(tela)).toHaveLength(1);
    expect(barras(tela)[0].componentInstance.principal.rotulo).toBe('Nova ficha');
  });

  it.each([
    ['sem jogo', { temJogo: false }],
    ['com a lista em erro', { falhaInicial: true }],
  ])('no celular, %s, não há barra', async (_, opcoes) => {
    const tela = await montar({ ...opcoes, celular: true });

    expect(barras(tela)).toHaveLength(0);
  });

  it('no computador não há barra', async () => {
    const tela = await montar();

    expect(barras(tela)).toHaveLength(0);
    expect(screen.getByRole('button', { name: /Nova ficha/ })).toBeTruthy();
  });

  it('cada ficha é um cartão e o nome é o maior texto dele', async () => {
    const { container } = await montar();

    const cartao = container.querySelector('li p-card')!;
    expect(cartao.querySelector('.nome-ficha')!.classList).toContain('text-xl');
    expect(cartao.querySelectorAll('.text-2xl, .text-3xl')).toHaveLength(0);
  });

  it('a ação da ficha tem texto, como nas outras listas', async () => {
    await montar();

    expect(screen.getByRole('button', { name: 'Ações de Aria' }).textContent?.trim()).toBe('Ações');
  });

  it('o título e o "Nova ficha" ficam na faixa do topo', async () => {
    const { container } = await montar();

    const faixa = container.querySelector('app-faixa')!;
    expect(faixa.querySelector('h1')!.textContent?.trim()).toBe('Minhas fichas');
    const botoes = [...faixa.querySelectorAll('[acoes] button')].map((b) => b.textContent?.trim());
    expect(botoes).toContain('Baixar ficha vazia');
    expect(botoes.at(-1)).toBe('Nova ficha');
  });

  it('mostra a miniatura do avatar e, sem avatar, a inicial do nome', async () => {
    const { container } = await montar({
      fichas: [{ ...base, avatarImagemId: 7 }, { ...base, id: 2, nome: 'Borin', avatarImagemId: null }],
    });

    const [com, sem] = Array.from(container.querySelectorAll('li app-emblema'));
    expect(com.querySelector('image')!.getAttribute('href')).toBe(
      '/api/v1/fichas/1/imagens/7/arquivo?tamanho=miniatura',
    );
    expect(sem.querySelector('image')).toBeNull();
    expect(sem.querySelector('text')!.textContent!.trim()).toBe('B');
  });

  it('NPC travado mostra só imagem, nome e "NPC"', async () => {
    // Como o servidor manda: tudo nulo, menos id, jogo, nome, isNpc, acesso e avatar
    const travado = {
      id: 3, jogoId: 10, nome: 'Vilão', isNpc: true, jogadorTemAcessoStats: false, avatarImagemId: 9,
      jogadorId: null, racaId: null, racaNome: null, classeId: null, classeNome: null, nivel: null, xp: null, status: null,
    } as unknown as Ficha;
    const { container } = await montar({ fichas: [travado] });

    const cartao = container.querySelector('li p-card')!;
    expect(cartao.querySelector('image')).toBeTruthy();
    expect(cartao.querySelector('.pi-lock')).toBeNull();
    expect(cartao.textContent!.replace(/\s+/g, '')).toBe('VilãoNPC');
  });
});

describe('título de NPC ao vivo', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('o evento da ficha (título dado ao NPC) traz o nome novo sem recarregar a página', async () => {
    const npc: Ficha = { ...base, id: 9, nome: 'Vilão', isNpc: true, jogadorId: null };
    const fichas = [npc];
    const tempo = canal();
    const tela = await montar({ fichas, tempo });
    expect(tela.container.textContent).not.toContain('o Cruel');

    fichas[0] = { ...npc, titulo: 'o Cruel' };
    tempo.eventos.next('ficha');
    await new Promise((r) => setTimeout(r, 200));
    tela.atualizar();

    expect(tela.container.textContent).toContain('o Cruel');
  });

  describe('companheiros', () => {
    const bicho = (id: number, nome: string, tipo: string, extra: Partial<Ficha> = {}): Ficha =>
      ({ ...base, id, nome, donoFichaId: 1, donoNome: 'Aria', tipoCompanheiro: tipo, racaNome: null, classeNome: null, ...extra });
    const dois = [bicho(30, 'Íris', 'Águia'), bicho(31, 'Fenrir', 'Lobo'), bicho(32, 'Bruma', 'Lobo', { status: 'MORTA' })];

    it('uma linha por companheiro em jogo, dentro do cartão do dono, que abre a ficha dele', async () => {
      const tela = await montar({ companheiros: dois });

      expect(tela.api.listCompanheiros).toHaveBeenCalledWith(10);
      expect(screen.queryByText(/Bruma/)).toBeNull();
      const linha = screen.getByRole('button', { name: 'Íris · Águia' });
      expect(linha.closest('p-card')!.textContent).toContain('Aria');
      expect(linha.style.minHeight).toBe('44px');
      tela.tocar('Íris · Águia');
      expect(tela.router.navigate).toHaveBeenCalledWith(['/jogador/fichas', 30]);
    });

    it('(FE-143) parte desligada: nenhuma linha e a lista nem é pedida', async () => {
      const ligada = vi.spyOn(PartesJogoService.prototype, 'ligada').mockImplementation((p) => p !== 'COMPANHEIROS');
      const tela = await montar({ companheiros: dois });

      expect(tela.api.listCompanheiros).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'Íris · Águia' })).toBeNull();
      ligada.mockRestore();
    });

    it('com 2 companheiros continua 1 personagem: um cartão e nenhum a mais', async () => {
      const tela = await montar({ companheiros: dois, fichas: [base, dois[0]] });

      expect(tela.container.querySelectorAll('p-card')).toHaveLength(1);
      expect(tela.fixture.componentInstance['fichasProprias']()).toBe(1);
    });

    it('a busca pelo nome do companheiro mostra o cartão do dono', async () => {
      const muitas = Array.from({ length: 7 }, (_, i) => ({ ...base, id: i + 1, nome: `Herói ${i + 1}` }));
      const tela = await montar({ fichas: muitas, companheiros: [bicho(30, 'Íris', 'Águia', { donoFichaId: 3 })] });

      fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar ficha' }), { target: { value: 'íris' } });
      tela.atualizar();

      expect(screen.getByText('Herói 3')).toBeTruthy();
      expect(screen.queryByText('Herói 1')).toBeNull();
    });

    it('relê junto com as fichas', async () => {
      const tela = await montar({ companheiros: dois });

      tela.fixture.componentInstance.recarregar(true);

      expect(tela.api.listCompanheiros).toHaveBeenCalledTimes(2);
    });

    it('falha nesta leitura não derruba a lista', async () => {
      const tela = await montar({ falhaDosCompanheiros: true });

      expect(screen.getByText('Aria')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(tela.api.listCompanheiros).toHaveBeenCalled();
    });
  });
});
