import { Component, EventEmitter, Input, Output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ButtonModule } from 'primeng/button';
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

const ficha = {
  id: 1, jogoId: 10, nome: 'Aldric', titulo: 'o Bravo', jogadorId: 42, racaNome: 'Humano', classeNome: 'Guerreiro',
  generoNome: 'Masculino', indoleNome: 'Leal', presencaNome: 'Forte', isNpc: false, status: 'ATIVA',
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
    equipados: [{ id: 1, nome: 'Escudo', quantidade: 1, equipado: true }],
    inventario: [{ id: 2, nome: 'Poção', quantidade: 0, equipado: false }],
    pesoTotal: 5.5, capacidadeCarga: 30,
  }),
  carteira: of({ moedas: [{ moedaId: 1, nome: 'Ouro', quantidade: 1200 }] }),
  prospeccao: of([] as unknown[]),
});

type Leituras = ReturnType<typeof cheia>;

const vazia = (): Partial<Leituras> => ({
  atributos: of([]), aptidoes: of([]), vantagens: of([]), habilidades: of([]),
  estado: of({ membros: [], condicoes: [] }),
  inventario: of({ equipados: [], inventario: [], pesoTotal: 0, capacidadeCarga: 30 }),
  carteira: of({ moedas: [] }),
  resumo: of({ ...resumo, bonusTotais: {}, origens: null }),
  aparencia: of({ altura: null, peso: null, idade: null, olhos: null, cabelo: null, pele: null, origem: null, foraDaRaca: [] }),
}) as never;

async function montar(troca: Partial<Record<keyof Leituras, unknown>> = {}, { podeVer = true, desligadas = [] as string[] } = {}) {
  const l = { ...cheia(), ...troca } as Record<keyof Leituras, never>;
  const lidas = {
    getFicha: vi.fn(() => l.ficha), getFichaResumo: vi.fn(() => l.resumo), getAparencia: vi.fn(() => l.aparencia),
    getAtributos: vi.fn(() => l.atributos), getAptidoes: vi.fn(() => l.aptidoes), getEstadoCombate: vi.fn(() => l.estado),
    listVantagens: vi.fn(() => l.vantagens),
  };
  const router = { navigate: vi.fn() };
  const t = await render(FichaImprimirComponent, {
    componentImports: [ButtonModule, VazioStub],
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } } },
      { provide: Router, useValue: router },
      { provide: FichasApiService, useValue: lidas },
      { provide: ConfigApiService, useValue: { listVantagens: () => l.configs, listAptidoes: () => l.tipos } },
      { provide: FichaHabilidadeService, useValue: { listar: () => l.habilidades } },
      { provide: FichaItemService, useValue: { listarInventario: () => l.inventario } },
      { provide: CarteiraApiService, useValue: { obter: () => l.carteira } },
      { provide: ProspeccaoApiService, useValue: { listarSaldo: () => l.prospeccao } },
      { provide: FichaBusinessService, useValue: { canEdit: () => podeVer } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => false, contextOptions: () => [{ jogoId: 10, label: 'Mesa de Sexta' }] } },
      { provide: PartesJogoService, useValue: { carregar: () => of(undefined), ligada: (p: string) => !desligadas.includes(p) } },
    ],
  });
  const texto = () => t.container.textContent!.replace(/\s+/g, ' ');
  const blocos = () => [...t.container.querySelectorAll('[data-bloco]')].map((b) => b.getAttribute('data-bloco'));
  return { ...t, texto, blocos, router, lidas };
}

const botao = () => screen.getByRole('button', { name: /Imprimir ou salvar|Carregando a ficha/ }) as HTMLButtonElement;

describe('FichaImprimirComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('ficha completa: os sete blocos, na ordem', async () => {
    const t = await montar();
    expect(t.blocos()).toEqual(['identidade', 'vida', 'atributos', 'bonus', 'aptidoes', 'vantagens', 'itens']);
    const texto = t.texto();
    for (const trecho of [
      'Aldric, o Bravo', 'Mesa de Sexta', 'Humano', 'Guerreiro', 'Masculino', 'Leal', 'Forte', '1.500', 'Ameaça', '1,72 m', '25 anos', 'Vila do Norte',
      'Vida: 18 · Atual: ______', 'Essência: 12 · Atual: ______', 'Cabeça', 'Força', 'FOR', 'Físicas', 'Escalar',
      'Golpe Forte', 'Bate mais forte', 'Desvantagens', 'Manco', 'Habilidades', 'Giro', '2D6',
      'Escudo', 'equipado', 'Poção', '5,5 kg de 30 kg', 'Ouro', '1.200',
    ]) expect(texto, trecho).toContain(trecho);
    expect(texto).not.toContain('Herói');
  });

  it('(FE-140) companheiro: de quem é e o tipo no lugar de raça e classe, sem aparência', async () => {
    const t = await montar({ ficha: of({ ...ficha, racaNome: null, classeNome: null, donoFichaId: 7, donoNome: 'Kael', tipoCompanheiro: 'Águia' }) });
    const identidade = t.container.querySelector('[data-bloco="identidade"]')!.textContent!.replace(/\s+/g, ' ');

    expect(identidade).toContain('Companheiro deKael');
    expect(identidade).toContain('TipoÁguia');
    for (const fora of ['Humano', 'Guerreiro', '1,72 m', '25 anos', 'Vila do Norte']) expect(identidade, fora).not.toContain(fora);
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
    const linha = [...t.container.querySelectorAll('[data-bloco="bonus"] tbody tr')][1];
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
      [...t.container.querySelectorAll(`[data-bloco="${bloco}"] tbody td`)].map((c) => c.textContent!.trim());

    expect(celulas('atributos').slice(1)).toEqual(['−2', '−1', '−3', '−1', '−7', '−1,5']);
    expect(celulas('aptidoes')).toEqual(['Escalar', '−4']);
    expect(t.texto()).toContain('Vida: −5');
  });

  const dados = of([
    { dadoProspeccaoConfigId: 1, dadoNome: 'Sorte', numeroFaces: 6, quantidade: 2 },
    { dadoProspeccaoConfigId: 2, dadoNome: 'd20', numeroFaces: 20, quantidade: 1 },
    { dadoProspeccaoConfigId: 3, dadoNome: 'Gasto', numeroFaces: 8, quantidade: 0 },
  ]);

  it('os dados de prospecção que o personagem tem saem depois das habilidades', async () => {
    const t = await montar({ prospeccao: dados });
    expect(t.blocos().slice(5)).toEqual(['vantagens', 'prospeccao', 'itens']);
    const linhas = [...t.container.querySelectorAll('[data-bloco="prospeccao"] tbody tr')]
      .map((tr) => [...tr.querySelectorAll('td')].map((c) => c.textContent!.trim()));
    expect(linhas).toEqual([['Sorte (d6)', '2'], ['d20', '1']]);
  });

  it('sem dado em mãos, ou com a prospecção desligada, o bloco não sai', async () => {
    const zerados = await montar({ prospeccao: of([{ dadoProspeccaoConfigId: 3, dadoNome: 'Gasto', numeroFaces: 8, quantidade: 0 }]) });
    expect(zerados.blocos()).not.toContain('prospeccao');
    zerados.fixture.destroy();
    TestBed.resetTestingModule();

    const desligada = await montar({ prospeccao: dados }, { desligadas: ['PROSPECCAO'] });
    expect(desligada.blocos()).not.toContain('prospeccao');
  });

  it('a folha diz a etapa de quem renasceu; sem renascimento não há a linha', async () => {
    const renascimento = { renascimentos: 5, ascensoes: 1, limiteRenascimentos: 5, limiteAscensoes: 5, dadoProspeccao: null, dadoAscensao: { id: 1, nome: 'd4', faces: 4 } };
    const com = await montar({ resumo: of({ ...resumo, renascimento }) });
    expect(com.texto()).toContain('5 renascimentos e 1 ascensão · rola 1 d4 junto do d20');
    TestBed.resetTestingModule();
    const sem = await montar();
    expect(sem.texto()).not.toContain('Renascimento');
  });
});
