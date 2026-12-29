import { Component, EventEmitter, Input, Output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { render, screen, fireEvent } from '@testing-library/angular';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CarteiraApiService } from '@core/services/api/carteira-api.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { FichaHabilidadeService } from '@core/services/api/ficha-habilidade.service';
import { FichaItemService } from '@core/services/api/ficha-item.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ContextService } from '@core/services/context.service';
import { ProspeccaoApiService } from '@core/services/api/prospeccao.api.service';
import { PartesJogoService } from '@core/services/regras/partes-jogo.service';

import { EmptyStateComponent } from '@shared/components/empty-state.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { BarraAcoesComponent } from '@shared/components/barra-acoes/barra-acoes.component';
import { FichaImprimirComponent } from './ficha-imprimir.component';

// Em JIT os input() de sinal do filho não chegam: um substituto com os mesmos nomes
@Component({
  selector: 'app-empty-state',
  standalone: true,
  template: `{{ message }} {{ description }} @if (actionLabel) { <button type="button" (click)="action.emit()">{{ actionLabel }}</button> }`,
})
class VazioStub {
  @Input() icon = '';
  @Input() message = '';
  @Input() description = '';
  @Input() actionLabel = '';
  @Output() action = new EventEmitter<void>();
}

@Component({
  selector: 'app-barra-acoes',
  standalone: true,
  template: `<button type="button" (click)="principal.executar()">{{ principal.rotulo }}</button>`,
})
class BarraStub {
  @Input() principal!: { rotulo: string; executar: () => void };
}

const ficha = {
  id: 1, jogoId: 10, nome: 'Aldric', titulo: 'o Bravo', jogadorId: 42, racaNome: 'Humano', classeNome: 'Guerreiro',
  generoNome: 'Masculino', indoleNome: 'Leal', presencaNome: 'Forte', isNpc: false, status: 'ATIVA', descricao: 'Nasceu no farol.\n\nFoi às minas.',
};

const resumo = {
  nivel: 3, xp: 1500, vidaTotal: 18, essenciaTotal: 12, ameacaTotal: 4,
  bonusTotais: { Bloqueio: 6, Esquiva: -1 },
  origens: {
    atributos: [],
    bonus: [{ nome: 'Bloqueio', total: 6, origens: [
      { origem: 'FORMULA', nome: 'Fórmula', valor: 3, atributos: { FOR: 4, AGI: 2 } },
      { origem: 'CLASSE', nome: 'Guerreiro', valor: 2, atributos: null },
      { origem: 'ITEM', nome: 'Escudo', valor: 1, atributos: null },
    ] }],
  },
};

const cheia = () => ({
  ficha: of({ ...ficha }),
  resumo: of(resumo),
  aparencia: of({ altura: 172, peso: 70, idade: 25, olhos: 'verdes', cabelo: null, pele: null, origem: 'Vila do Norte', foraDaRaca: [] }),
  atributos: of([{ atributoConfigId: 1, atributoNome: 'Força', atributoAbreviacao: 'FOR', base: 4, nivel: 0, outros: 0, total: 4, impeto: 12 }]),
  aptidoes: of([{ aptidaoConfigId: 7, aptidaoNome: 'Escalar', total: 0 }]),
  estado: of({
    membros: [{ membroCorpoConfigId: 1, nome: 'Cabeça', vida: 6 }],
    condicoes: [{ id: 1, nome: 'Envenenado', acumulos: 2 }, { id: 2, nome: 'Caído', acumulos: 1 }],
  }),
  vantagens: of([
    { id: 1, vantagemConfigId: 1, nomeVantagem: 'Golpe Forte', nivelAtual: 2, tipoVantagem: 'VANTAGEM' },
    { id: 2, vantagemConfigId: 2, nomeVantagem: 'Manco', nivelAtual: 1, tipoVantagem: 'DESVANTAGEM' },
    { id: 3, vantagemConfigId: 3, nomeVantagem: 'Herói', nivelAtual: 1, tipoVantagem: 'TITULO' },
  ]),
  configs: of([{ id: 1, descricaoEfeito: 'Bate mais forte', efeitos: [], tipoVantagem: 'VANTAGEM' }]),
  tipos: of([{ id: 7, tipoAptidaoNome: 'Físicas' }]),
  habilidades: of([{ id: 1, nome: 'Giro', danoEfeito: '2D6', custoEssencia: 3, descricao: 'Gira' }]),
  inventario: of({
    equipados: [
      { id: 1, nome: 'Escudo', quantidade: 1, equipado: true, pesoEfetivo: 5, efeitos: ['Bloqueio +1'] },
      { id: 3, nome: 'Lança', quantidade: 1, equipado: true, dados: [{ nome: 'Dano', dado: '2d8' }], duracaoAtual: 3, duracaoPadrao: 10 },
    ],
    inventario: [{ id: 2, nome: 'Poção', quantidade: 4, equipado: false, consumivel: true, notas: 'do alquimista' }],
    pesoTotal: 5.5, capacidadeCarga: 30,
  }),
  carteira: of({ moedas: [{ moedaId: 1, nome: 'Ouro', quantidade: 1200 }] }),
  prospeccao: of([] as unknown[]),
  titulos: of([{ tipo: 'AVULSO', id: 1, nome: 'Quebra-Correntes', descricao: 'Libertou as galés.', exibido: false }]),
  anotacoes: of([
    { id: 1, autorId: 42, titulo: 'A dívida', conteudo: '<p>300 de ouro</p>', tipoAnotacao: 'JOGADOR', visivelParaJogador: true },
    { id: 2, autorId: 7, titulo: 'A traição', conteudo: '<p>É o irmão</p>', tipoAnotacao: 'MESTRE', visivelParaJogador: false },
  ]),
  imagens: of([] as unknown[]),
  bonus: of([{ nome: 'Bloqueio', formulaBase: '(FOR + AGI) / 2' }] as unknown[]),
  membros: of([{ id: 1, porcentagemVida: 0.33 }] as unknown[]),
});

type Leituras = ReturnType<typeof cheia>;

const vazia = (): Partial<Leituras> => ({
  ficha: of({ ...ficha, generoNome: null, indoleNome: null, presencaNome: null, descricao: null }),
  titulos: of([]), anotacoes: of([]),
  atributos: of([]), aptidoes: of([]), vantagens: of([]), habilidades: of([]),
  estado: of({ membros: [], condicoes: [] }),
  inventario: of({ equipados: [], inventario: [], pesoTotal: 0, capacidadeCarga: 30 }),
  carteira: of({ moedas: [] }),
  resumo: of({ ...resumo, bonusTotais: {}, origens: null }),
  aparencia: of({ altura: null, peso: null, idade: null, olhos: null, cabelo: null, pele: null, origem: null, foraDaRaca: [] }),
}) as never;

async function montar(troca: Partial<Record<keyof Leituras, unknown>> = {}, { podeVer = true, desligadas = [] as string[], celular = false } = {}) {
  const l = { ...cheia(), ...troca } as Record<keyof Leituras, never>;
  const lidas = {
    getFicha: vi.fn(() => l.ficha), getFichaResumo: vi.fn(() => l.resumo), getAparencia: vi.fn(() => l.aparencia),
    getAtributos: vi.fn(() => l.atributos), getAptidoes: vi.fn(() => l.aptidoes), getEstadoCombate: vi.fn(() => l.estado),
    listVantagens: vi.fn(() => l.vantagens),
    getTitulos: vi.fn(() => l.titulos), getAnotacoes: vi.fn(() => l.anotacoes), getImagens: vi.fn(() => l.imagens),
  };
  const router = { navigate: vi.fn() };
  TestBed.overrideComponent(FichaImprimirComponent, {
    remove: { imports: [EmptyStateComponent, BarraAcoesComponent] }, add: { imports: [VazioStub, BarraStub] },
  });
  const t = await render(FichaImprimirComponent, {
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
      { provide: Router, useValue: router },
      { provide: FichasApiService, useValue: lidas },
      { provide: ConfigApiService, useValue: { listVantagens: () => l.configs, listAptidoes: () => l.tipos, listBonus: () => l.bonus, listMembrosCorpo: () => l.membros } },
      { provide: FichaHabilidadeService, useValue: { listar: () => l.habilidades } },
      { provide: FichaItemService, useValue: { listarInventario: () => l.inventario } },
      { provide: CarteiraApiService, useValue: { obter: () => l.carteira } },
      { provide: ProspeccaoApiService, useValue: { listarSaldo: () => l.prospeccao } },
      { provide: FichaBusinessService, useValue: { canEdit: () => podeVer } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false, contextOptions: () => [{ jogoId: 10, label: 'Mesa de Sexta' }] } },
      { provide: TelaCelular, useValue: { celular: () => celular } },
      { provide: PartesJogoService, useValue: { ler: () => of({ atributoVidaId: null, atributoEssenciaId: null }), carregar: () => of(undefined), ligada: (p: string) => !desligadas.includes(p) } },
    ],
  });
  t.fixture.detectChanges();
  // O molde repete tudo fora da vista: o que vale é o que foi para as folhas
  const papel = () => t.container.querySelector('.folhas');
  const texto = () => (papel() ?? t.container).textContent!.replace(/\s+/g, ' ');
  const blocos = () => [...(papel()?.querySelectorAll('[data-bloco]') ?? [])].map((b) => b.getAttribute('data-bloco'));
  const bloco = (nome: string) => papel()?.querySelector(`[data-bloco="${nome}"]`)?.textContent!.replace(/\s+/g, ' ') ?? '';
  return { ...t, papel, texto, blocos, bloco, router, lidas };
}

const botao = () => screen.getByRole('button', { name: /Imprimir ou salvar|Carregando a ficha/ }) as HTMLButtonElement;

describe('FichaImprimirComponent', () => {
  beforeEach(() => localStorage.clear());

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('(FE-200) ficha completa: a primeira folha é a de jogar e o resto vem depois, na ordem', async () => {
    const t = await montar();
    expect(t.blocos()).toEqual([
      'identidade', 'atributos', 'vida', 'bonus', 'armas', 'equipado', 'gastar', 'dinheiro',
      'aptidoes', 'vantagens', 'desvantagens', 'habilidades', 'itens', 'titulos', 'quem', 'historia', 'anotacoes',
      'conta-atributos', 'conta-bonus',
    ]);
    const texto = t.texto();
    for (const trecho of [
      'Aldric', 'o Bravo', 'Mesa de Sexta', 'Humano · Guerreiro', 'Masculino', 'Leal', 'Forte', '1.500', 'Ameaça', '1,72 m', '25 anos', 'Vila do Norte',
      'Cabeça', 'Força', 'FOR · ímpeto', '12,0', 'Físicas', 'Escalar', 'Golpe Forte', 'nível 2', 'Bate mais forte', 'Desvantagens', 'Manco',
      'Giro', '2D6', '3 de essência', 'Bloqueio +1', 'do alquimista', 'Durabilidade 3 de 10', '5,5 kg de 30 kg', 'Ouro', '1.200',
      'Quebra-Correntes', 'Libertou as galés.', 'Nasceu no farol.', 'Foi às minas.', '300 de ouro',
    ]) expect(texto, trecho).toContain(trecho);
    expect(texto).not.toContain('Herói');
    expect(t.bloco('armas')).toContain('2d8LançaDano');
    expect(t.bloco('gastar')).toContain('Poção 4');
  });

  it('(FE-200) vida, essência, partes, munição e dinheiro têm lugar para o lápis', async () => {
    const t = await montar();
    const lapis = (bloco: string) => t.papel()!.querySelectorAll(`[data-bloco="${bloco}"] .lapis`).length;
    expect([lapis('vida'), lapis('gastar'), lapis('dinheiro')]).toEqual([3, 1, 1]);
  });

  it('(FE-140) companheiro: de quem é e o tipo no lugar de raça e classe, sem aparência', async () => {
    const t = await montar({ ficha: of({ ...ficha, racaNome: null, classeNome: null, donoFichaId: 7, donoNome: 'Kael', tipoCompanheiro: 'Águia' }) });
    const identidade = t.texto();

    expect(identidade).toContain('Companheiro de Kael');
    expect(identidade).toContain('Águia');
    for (const fora of ['Humano', '1,72 m', '25 anos', 'Vila do Norte']) expect(identidade, fora).not.toContain(fora);
  });

  it('diz em uma linha as condições que estão valendo', async () => {
    const t = await montar();
    expect(t.texto()).toContain('Condições valendo: Envenenado (×2), Caído. Os números desta folha já contam com elas.');
  });

  it('bloco sem nada não aparece', async () => {
    const t = await montar(vazia() as never);
    expect(t.blocos()).toEqual(['identidade', 'vida']);
    expect(t.texto()).not.toMatch(/Desvantagens|Condições valendo|null|undefined/);
  });

  it('bônus com origens mostra a conta; sem origens, só o total', async () => {
    const t = await montar();
    expect(t.texto()).toContain('+6 = 3 fórmula (FOR, AGI) + 2 Guerreiro + 1 Escudo');
    const linha = [...t.papel()!.querySelectorAll('[data-bloco="conta-bonus"] tbody tr')][1];
    expect([...linha.querySelectorAll('td')].map((c) => c.textContent!.trim())).toEqual(['Esquiva', '−1']);
  });

  it('parte desligada no jogo não sai no papel', async () => {
    const t = await montar({}, {
      desligadas: ['APTIDOES', 'ESSENCIA', 'AMEACA', 'DANO_MEMBRO', 'HABILIDADES', 'PESO_CARGA', 'CONDICOES'],
    });
    expect(t.blocos()).not.toContain('aptidoes');
    expect(t.texto()).not.toMatch(/Essência|Ameaça|Cabeça|Habilidades|Giro|kg de|Capacidade|Condições valendo/);
  });

  it('o botão fica desligado enquanto carrega e a folha não aparece pela metade', async () => {
    const atraso = new Subject<never>();
    const t = await montar({ inventario: atraso });
    expect(botao().disabled).toBe(true);
    expect(botao().textContent).toContain('Carregando a ficha…');
    expect(t.blocos()).toEqual([]);
  });

  it('uma leitura com erro mostra erro, não a folha, e permite tentar de novo', async () => {
    const t = await montar({ carteira: throwError(() => ({ status: 500 })) });
    expect(t.blocos()).toEqual([]);
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível montar a folha');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(t.lidas.getFicha).toHaveBeenCalledTimes(2);
  });

  it('abrir não imprime; o clique imprime uma vez', async () => {
    const imprimir = vi.fn();
    vi.stubGlobal('print', imprimir);
    await montar();
    expect(imprimir).not.toHaveBeenCalled();
    fireEvent.click(botao());
    expect(imprimir).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('quem não é dono nem Mestre fica sem acesso, sem pedir o resto', async () => {
    const t = await montar({}, { podeVer: false });
    expect(t.texto()).toContain('Esta ficha não existe ou você não tem acesso.');
    expect(t.blocos()).toEqual([]);
    expect(t.lidas.getFichaResumo).not.toHaveBeenCalled();
  });

  it('volta para a ficha', async () => {
    const t = await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar para a ficha' }));
    expect(t.router.navigate).toHaveBeenCalledWith(['/jogador', 'fichas', 1]);
  });

  it('com a folha aberta, o título é o nome do personagem; ao sair, volta o do app', async () => {
    document.title = 'Ficha Controlador RPG';
    const t = await montar();
    const titulo = TestBed.inject(Title);
    expect(titulo.getTitle()).toBe('Aldric');

    t.fixture.destroy();
    expect(titulo.getTitle()).toBe('Ficha Controlador RPG');
  });

  it('número negativo usa o mesmo sinal de menos na folha toda', async () => {
    const t = await montar({
      atributos: of([{ atributoConfigId: 1, atributoNome: 'Força', atributoAbreviacao: 'FOR', base: -2, nivel: -1, outros: -3, total: -7, impeto: -1.5 }]),
      aptidoes: of([{ aptidaoConfigId: 7, aptidaoNome: 'Escalar', total: -4 }]),
      resumo: of({ ...resumo, vidaTotal: -5 }),
    });
    const celulas = (bloco: string) =>
      [...t.papel()!.querySelectorAll(`[data-bloco="${bloco}"] tbody td`)].map((c) => c.textContent!.trim());

    expect(celulas('conta-atributos').slice(1)).toEqual(['−2', '−1', '−3', '−1', '−7']);
    expect(t.bloco('atributos')).toContain('−1,5');
    expect(t.bloco('aptidoes')).toContain('Escalar −4');
    expect(t.bloco('vida')).toContain('Vida−5');
  });

  const dados = of([
    { dadoProspeccaoConfigId: 1, dadoNome: 'Sorte', numeroFaces: 6, quantidade: 2 },
    { dadoProspeccaoConfigId: 2, dadoNome: 'd20', numeroFaces: 20, quantidade: 1 },
    { dadoProspeccaoConfigId: 3, dadoNome: 'Gasto', numeroFaces: 8, quantidade: 0 },
  ]);

  it('os dados de prospecção que o personagem tem saem junto dos consumíveis; sem dado ou desligada, não', async () => {
    const t = await montar({ prospeccao: dados });
    expect(t.bloco('gastar')).toContain('Sorte (d6) 2');
    expect(t.bloco('gastar')).toContain('d20 1');
    expect(t.bloco('gastar')).not.toContain('Gasto');
    t.fixture.destroy();
    TestBed.resetTestingModule();

    const desligada = await montar({ prospeccao: dados }, { desligadas: ['PROSPECCAO'] });
    expect(desligada.bloco('gastar')).not.toContain('Sorte');
  });

  it('a folha diz a etapa de quem renasceu; sem renascimento não há a linha', async () => {
    const renascimento = { renascimentos: 5, ascensoes: 1, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: { id: 1, nome: 'd4', faces: 4 } };
    const com = await montar({ resumo: of({ ...resumo, renascimento }) });
    expect(com.texto()).toContain('5 renascimentos e 1 ascensão · rola 1 d4 junto do d20');
    TestBed.resetTestingModule();
    const sem = await montar();
    expect(sem.texto()).not.toContain('Renascimento');
  });

  describe('(FE-200) escolhas de quem imprime', () => {
    const marcar = (nome: string) => fireEvent.click(screen.getByLabelText(nome));

    it('parte desmarcada sai do papel e a escolha fica no aparelho', async () => {
      const t = await montar();
      marcar('Vantagens e desvantagens');
      t.fixture.detectChanges();
      expect(t.blocos()).not.toContain('vantagens');
      expect(t.blocos()).not.toContain('desvantagens');
      t.fixture.destroy();
      TestBed.resetTestingModule();

      const outraVez = await montar();
      expect(outraVez.blocos()).not.toContain('vantagens');
      expect(outraVez.blocos()).toContain('habilidades');
    });

    it('só se oferece a parte que a ficha tem', async () => {
      await montar(vazia() as never);
      expect(screen.queryByLabelText('Itens')).toBeNull();
      expect(screen.getByText('A primeira folha, a de jogar, sai sempre.')).toBeTruthy();
    });

    it('economizar tinta: preto e branco, e fica guardado', async () => {
      const t = await montar();
      expect(t.papel()!.classList.contains('tinta')).toBe(false);
      fireEvent.click(screen.getByRole('switch'));
      t.fixture.detectChanges();
      expect(t.papel()!.classList.contains('tinta')).toBe(true);
      expect(JSON.parse(localStorage.getItem('imprimir-ficha')!).tinta).toBe(true);
    });

    it('anotação que o jogador não vê só sai se quem imprime marcar', async () => {
      const t = await montar();
      expect(t.texto()).not.toContain('É o irmão');
      marcar('Anotações que o jogador não vê');
      t.fixture.detectChanges();
      expect(t.bloco('segredos')).toContain('É o irmão');
      expect(t.bloco('anotacoes')).not.toContain('É o irmão');
    });

    it('anotação que o jogador não vê começa desligada em cada ficha, mesmo com o valor antigo no aparelho', async () => {
      localStorage.setItem('imprimir-ficha', JSON.stringify({ tinta: false, partes: { segredos: true, itens: false } }));
      const guardado = () => JSON.parse(localStorage.getItem('imprimir-ficha')!).partes;
      const t = await montar();
      expect(t.texto()).not.toContain('É o irmão');
      expect(t.blocos()).not.toContain('itens');

      marcar('Anotações que o jogador não vê');
      t.fixture.detectChanges();
      expect(t.blocos()).toContain('segredos');
      expect(guardado()).not.toHaveProperty('segredos');
      fireEvent.click(screen.getByRole('switch'));
      t.fixture.detectChanges();
      expect(guardado()).not.toHaveProperty('segredos');
      expect(guardado().itens).toBe(false);
      t.fixture.destroy();
      TestBed.resetTestingModule();

      const outra = await montar();
      expect(outra.blocos()).not.toContain('segredos');
      expect(outra.blocos()).not.toContain('itens');
    });

    it('escolha guardada com defeito não derruba a tela', async () => {
      localStorage.setItem('imprimir-ficha', '{quebrado');
      const t = await montar();
      expect(t.blocos()).toContain('vantagens');
    });
  });

  it('(FE-200) papel sempre claro: lê o par claro do tema e devolve o escuro à tela', async () => {
    const raiz = document.documentElement;
    raiz.classList.add('app-dark');
    const original = window.getComputedStyle.bind(window);
    const escuroNaLeitura: boolean[] = [];
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      if (el === raiz) escuroNaLeitura.push(raiz.classList.contains('app-dark'));
      return original(el, pseudo);
    });
    await montar();
    expect(escuroNaLeitura.length).toBeGreaterThan(0);
    expect(escuroNaLeitura).not.toContain(true);
    expect(raiz.classList.contains('app-dark')).toBe(true);
    raiz.classList.remove('app-dark');
  });

  it('(FE-200) sem a imagem do personagem a folha sai do mesmo jeito', async () => {
    const t = await montar({ imagens: throwError(() => ({ status: 500 })) });
    expect(t.blocos()).toContain('atributos');
    expect(t.papel()!.querySelector('img')).toBeNull();
  });

  describe('(FE-200) quando a impressão do aparelho não abre', () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

    it('no computador diz o atalho; se abriu, não diz nada', async () => {
      vi.stubGlobal('print', vi.fn());
      const t = await montar();
      fireEvent.click(botao());
      vi.advanceTimersByTime(1600);
      t.fixture.detectChanges();
      expect(t.container.textContent).toContain('Use Ctrl+P no Windows ou Cmd+P no Mac.');
      t.fixture.destroy();
      TestBed.resetTestingModule();

      vi.stubGlobal('print', () => window.dispatchEvent(new Event('beforeprint')));
      const abriu = await montar();
      fireEvent.click(botao());
      vi.advanceTimersByTime(1600);
      abriu.fixture.detectChanges();
      expect(abriu.container.textContent).not.toContain('Ctrl+P');
    });

    it('no iPhone explica o PDF e o caminho pelo Safari', async () => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1');
      vi.stubGlobal('print', vi.fn());
      const t = await montar({}, { celular: true });
      fireEvent.click(botao());
      t.fixture.detectChanges();
      expect(t.container.textContent).toContain('Salvar em Arquivos');
      expect(t.container.textContent).toContain('Abra esta página no Safari');
    });
  });
});

describe('(FE-189) a folha diz o que vem pelo item', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => TestBed.resetTestingModule());

  it('vantagem, condição, habilidade e o que o exemplar dá', async () => {
    const pelosItens = ['Anel da Força'];
    const t = await montar({
      vantagens: of([{ id: -1, vantagemConfigId: 1, nomeVantagem: 'Golpe Forte', nivelAtual: 2, tipoVantagem: 'VANTAGEM', pelosItens }]),
      estado: of({ membros: [], condicoes: [{ id: -2, nome: 'Enfurecido', acumulos: 1, pelosItens }] }),
      habilidades: of([{ id: -4, nome: 'Punho', danoEfeito: '2D8', custoEssencia: 3, pelosItens: ['Anel da Força', 'Botas'] }]),
      inventario: of({
        equipados: [{ id: 1, nome: 'Anel da Força', quantidade: 1, equipado: true,
          dadivas: [{ id: 5, tipo: 'DA_CONDICAO', texto: 'Dá a condição Enfurecido' }] }],
        inventario: [], pesoTotal: 0, capacidadeCarga: 30,
      }),
    });
    expect(t.bloco('vantagens')).toContain('nível 2 · pelo item Anel da Força');
    expect(t.texto()).toContain('Enfurecido (pelo item Anel da Força)');
    expect(t.bloco('habilidades')).toContain('3 de essência · pelos itens Anel da Força e Botas');
    expect(t.bloco('equipado')).toContain('Dá a condição Enfurecido');
  });
});

describe('(FE-249) preenchida em Completa', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => TestBed.resetTestingModule());
  const completar = async (t: Awaited<ReturnType<typeof montar>>) => {
    fireEvent.click(screen.getByText('Completa', { selector: '.p-togglebutton-label' }));
    t.fixture.detectChanges();
    await t.fixture.whenStable();
  };

  it('nasce Resumida; na Completa as origens vêm preenchidas e não se repetem no fim', async () => {
    const t = await montar();
    expect(t.papel()!.classList.contains('completa')).toBe(false);
    await completar(t);
    expect(t.blocos()).toEqual([
      'identidade', 'atributos', 'vida', 'bonus', 'armas', 'equipado', 'gastar', 'dinheiro', 'conta-bonus',
      'aptidoes', 'vantagens', 'desvantagens', 'habilidades', 'itens', 'titulos', 'quem', 'historia', 'anotacoes',
    ]);
    expect(screen.queryByLabelText('De onde vêm os números')).toBeNull();
    const defesa = [...t.papel()!.querySelectorAll('[data-bloco="conta-bonus"] tbody tr')][0];
    expect(defesa.querySelector('th')!.textContent).toBe('Bloqueio(FOR + AGI) / 2');
    expect([...defesa.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['3', '+2', '—', '+1', '—', '—', '—', '—', '+6']);
    expect(t.bloco('vida')).toContain('Cabeça33% +1');
    expect(t.bloco('aptidoes')).toContain('Sorte: tirou 20 no dado');
    expect(t.bloco('itens')).toMatch(/Escudo.*Bloqueio \+1/);
    expect(JSON.parse(localStorage.getItem('imprimir-ficha')!).completa).toEqual({ preenchida: true, vazia: true });
  });

  it('vantagem diz o custo, e o que não custou não diz', async () => {
    const t = await montar({ vantagens: of([
      { id: 1, vantagemConfigId: 1, nomeVantagem: 'Golpe Forte', nivelAtual: 2, custoPago: 6, tipoVantagem: 'VANTAGEM' },
      { id: 2, vantagemConfigId: 2, nomeVantagem: 'Dom', nivelAtual: 1, custoPago: 0, tipoVantagem: 'INSOLITUS' },
    ]) });
    expect(t.bloco('vantagens')).not.toContain('custou');
    await completar(t);
    expect(t.bloco('vantagens')).toMatch(/nível 2 · custou 6 pontos.*Dom nível 1/);
    expect(t.bloco('vantagens').match(/custou/g)).toHaveLength(1);
  });

  it('"Para anotar" vem antes do que sai da primeira folha, para encher a sobra dela', async () => {
    const t = await montar();
    await completar(t);
    const blocos = [...t.container.querySelectorAll<HTMLElement>('.molde section')];
    const anotar = blocos.findIndex((b) => b.dataset['preenche'] === 'primeira');
    expect(anotar).toBeGreaterThan(-1);
    expect(blocos.slice(0, anotar).filter((b) => 'novaFolha' in b.dataset)).toEqual([]);
  });

  it('escolher uma parte não desfaz a escolha do modelo', async () => {
    const t = await montar();
    await completar(t);
    fireEvent.click(screen.getByLabelText('Itens'));
    expect(JSON.parse(localStorage.getItem('imprimir-ficha')!).completa.preenchida).toBe(true);
  });

  it('sem as fórmulas e porcentagens do jogo, a folha sai do mesmo jeito', async () => {
    const falha = throwError(() => ({ status: 500 }));
    const t = await montar({ bonus: falha, membros: falha });
    await completar(t);
    expect(t.blocos()).toContain('conta-bonus');
    expect(t.bloco('vida')).toContain('Cabeça—');
  });
});
