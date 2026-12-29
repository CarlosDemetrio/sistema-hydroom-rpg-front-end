import { Component, computed, signal } from '@angular/core';
import { render } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { ConfigApiService } from '@core/services/api/config-api.service';
import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import {
  registrarInputs,
  registrarOutputs,
  setInput,
} from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { EfeitosEscolhaComponent } from '../efeitos-escolha/efeitos-escolha.component';
import { FormPasso1 } from '../../ficha-wizard.types';
import { StepIdentificacaoComponent } from './step-identificacao.component';
import { AparenciaCamposComponent } from './aparencia-campos.component';
import { DetalheCadastroComponent } from '@shared/components/detalhe-cadastro/detalhe-cadastro.component';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';
import { registrarPreco } from '@shared/preco/moedas.testing';

registrarPreco();

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(AparenciaCamposComponent, ['valor', 'raca', 'isMestre', 'mostrarErros', 'isNpc', 'errosServidor', 'voltarPara']);
registrarOutputs(AparenciaCamposComponent, ['mudou']);
registrarInputs(EfeitosEscolhaComponent, ['raca', 'classe', 'nivelFicha']);
registrarInputs(DetalheCadastroComponent, ['nome', 'imagem', 'descricao']);
registrarInputs(StepIdentificacaoComponent, [
  'jogoId',
  'generos',
  'racas',
  'classesFiltradas',
  'indoles',
  'presencas',
  'isMestre',
  'dadosIniciais',
  'aplicarPadroes',
  'carregando',
  'erroCarga',
  'npcTravado',
  'nivelFicha',
  'mostrarErros',
  'mostrarErrosAparencia',
  'errosAparencia',
]);
registrarOutputs(StepIdentificacaoComponent, ['formChanged', 'racaSelecionada', 'recarregar', 'padroesAplicados']);

const item = (id: number, nome: string, extra: Record<string, unknown> = {}) => ({
  id,
  nome,
  ordemExibicao: id,
  ...extra,
});
const raca = (id: number, nome: string, permitidas: number[] = []) => ({
  ...item(id, nome),
  bonusAtributos: [],
  classesPermitidas: permitidas.map((classeId) => ({ classeId, classeNome: `C${classeId}` })),
});
const classe = (id: number, nome: string) => item(id, nome, { bonusConfig: [], aptidaoBonus: [] });

const racas = [raca(1, 'Humano'), raca(2, 'Elfo', [3, 4]), raca(3, 'Anão', [1])];
const classes = [
  classe(4, 'Mago'),
  classe(1, 'Guerreiro'),
  classe(3, 'Arqueiro'),
  classe(2, 'Ladino'),
];

const vazio: FormPasso1 = {
  nome: '',
  generoId: null,
  racaId: null,
  classeId: null,
  indoleId: null,
  presencaId: null,
  isNpc: false,
  descricao: null,
};

async function montar(inputs: Record<string, unknown> = {}, celular = false) {
  const lista = vi.fn(() => of([]));
  const r = await render(StepIdentificacaoComponent, {
    detectChangesOnRender: false,
    providers: [
      provideRouter([]),
      { provide: TelaCelular, useValue: { celular: () => celular } },
      {
        provide: ConfigApiService,
        useValue: {
          listVantagens: () => of([]),
          listRacaPontosConfig: lista,
          listRacaVantagensPreDefinidas: lista,
          listClassePontosConfig: lista,
          listClasseVantagensPreDefinidas: lista,
        },
      },
    ],
  });
  const comp = r.fixture.componentInstance;
  const emitido = vi.fn<(f: FormPasso1) => void>();
  const racaEmitida = vi.fn();
  comp.formChanged.subscribe(emitido);
  comp.racaSelecionada.subscribe(racaEmitida);
  const padrao = {
    jogoId: 1,
    generos: [item(2, 'Masculino'), item(1, 'Feminino')],
    racas,
    classesFiltradas: classes,
    indoles: [item(1, 'Bom'), item(2, 'Mau')],
    presencas: [item(1, 'Boa')],
  };
  const atualizar = async (novos: Record<string, unknown>) => {
    for (const [nome, valor] of Object.entries(novos)) setInput(comp, nome, valor);
    r.fixture.detectChanges();
    await r.fixture.whenStable();
    r.fixture.detectChanges();
  };
  await atualizar({ ...padrao, ...inputs });
  const texto = () => r.fixture.nativeElement.textContent.replace(/\s+/g, ' ') as string;
  const ultimo = () => emitido.mock.calls.at(-1)?.[0] as FormPasso1;
  return { ...r, comp, emitido, racaEmitida, atualizar, texto, ultimo };
}

describe('StepIdentificacaoComponent', () => {
  describe('valores padrão', () => {
    it('jogador: raça e classe vazias, os outros três com o primeiro', async () => {
      const t = await montar({ aplicarPadroes: true, dadosIniciais: vazio });

      expect(t.ultimo()).toMatchObject({
        racaId: null,
        classeId: null,
        generoId: 1,
        indoleId: 1,
        presencaId: 1,
      });
    });

    it('jogador: com uma raça só e uma classe só, elas vêm escolhidas', async () => {
      const t = await montar({
        aplicarPadroes: true,
        racas: [racas[0]],
        classesFiltradas: [classes[0]],
      });

      expect(t.ultimo()).toMatchObject({ racaId: 1, classeId: 4 });
      expect(t.racaEmitida).toHaveBeenCalledWith(1);
    });

    it('NPC: os cinco preenchidos pela ordem de exibição', async () => {
      const t = await montar({ aplicarPadroes: true, dadosIniciais: { ...vazio, isNpc: true } });

      expect(t.ultimo()).toMatchObject({
        racaId: 1,
        classeId: 1,
        generoId: 1,
        indoleId: 1,
        presencaId: 1,
      });
    });

    it('sem aplicarPadroes nada muda', async () => {
      const t = await montar({ racas: [racas[0]], dadosIniciais: { ...vazio, isNpc: true } });

      expect(t.emitido).not.toHaveBeenCalled();
    });

    it('não volta a preencher o que a pessoa limpou', async () => {
      const t = await montar({ aplicarPadroes: true });

      t.comp.onGeneroChange(null);
      await t.atualizar({ generos: [item(1, 'Feminino')] });

      expect(t.ultimo().generoId).toBeNull();
    });
  });

  describe('troca de raça', () => {
    const inicial = { ...vazio, racaId: 1, classeId: 1 };

    it('jogador: classe proibida sai e a tela diz por quê', async () => {
      const t = await montar({ dadosIniciais: inicial });

      t.comp.onRacaChange(2);
      expect(t.ultimo().classeId).toBeNull();
      await t.atualizar({ classesFiltradas: [classes[0], classes[2]] });

      expect(t.ultimo().classeId).toBeNull();
      expect(t.texto()).toContain('Guerreiro não é permitido para Elfo. Escolha outra classe.');
    });

    it('desfeita a troca pelo assistente, o aviso de classe não permitida some (FE-111)', async () => {
      const t = await montar({ dadosIniciais: inicial });
      t.comp.onRacaChange(2);
      await t.atualizar({ dadosIniciais: t.ultimo() });
      expect(t.texto()).toContain('Guerreiro não é permitido para Elfo.');

      await t.atualizar({ dadosIniciais: { ...inicial } });

      expect(t.texto()).not.toContain('não é permitido');
    });

    it('NPC: entra a primeira permitida', async () => {
      const t = await montar({ dadosIniciais: { ...inicial, isNpc: true } });

      t.comp.onRacaChange(2);
      await t.atualizar({ classesFiltradas: [classes[0], classes[2]] });

      expect(t.ultimo().classeId).toBe(3);
      expect(t.texto()).toContain('Mudamos para Arqueiro.');
    });

    it('classe permitida fica', async () => {
      const t = await montar({ dadosIniciais: inicial });

      t.comp.onRacaChange(3);

      expect(t.ultimo().classeId).toBe(1);
    });

    it('raça sem nenhuma classe disponível explica', async () => {
      const t = await montar({ dadosIniciais: { ...vazio, racaId: 3 }, classesFiltradas: [] });

      expect(t.texto()).toContain('Nenhuma classe permitida para esta raça.');
    });
  });

  describe('configuração que sumiu', () => {
    it('id que não está na lista vira aviso e campo vazio', async () => {
      const t = await montar({
        dadosIniciais: { ...vazio, racaId: 99, classeId: 1, generoId: 98 },
      });

      expect(t.texto()).toContain('A raça anterior foi excluída pelo Mestre. Escolha outra.');
      expect(t.texto()).toContain('O gênero anterior foi excluído pelo Mestre. Escolha outro.');
      expect(t.ultimo()).toMatchObject({ racaId: null, generoId: null, classeId: 1 });
      expect(t.racaEmitida).toHaveBeenCalledWith(null);
    });

    it('jogo sem raças e índoles: jogador fala com o Mestre', async () => {
      const t = await montar({ racas: [], indoles: [] });

      expect(t.texto()).toContain('Este jogo ainda não tem: raças e índoles.');
      expect(t.texto()).toContain('Fale com o Mestre.');
      expect(t.texto()).not.toContain('Cadastrar raças');
    });

    it('Mestre recebe o link de cada item que falta', async () => {
      const t = await montar({ isMestre: true, racas: [], classesFiltradas: [] });

      expect(t.container.querySelector('a[href="/mestre/config/racas"]')?.textContent).toContain(
        'Cadastrar raças',
      );
      expect(t.container.querySelector('a[href="/mestre/config/classes"]')).not.toBeNull();
    });
  });

  describe('estados e campos', () => {
    it('erro ao carregar oferece tentar de novo, sem selects vazios', async () => {
      const t = await montar({ erroCarga: true, racas: [] });
      const recarregar = vi.fn();
      t.comp.recarregar.subscribe(recarregar);

      expect(t.texto()).toContain('Não foi possível carregar as opções do jogo.');
      expect(t.container.querySelector('p-select')).toBeNull();
      (t.container.querySelector('p-message button') as HTMLButtonElement).click();
      expect(recarregar).toHaveBeenCalled();
    });

    it('carregando mostra o esqueleto', async () => {
      const t = await montar({ carregando: true });

      expect(t.container.querySelectorAll('p-skeleton')).toHaveLength(6);
      expect(t.container.querySelector('p-select')).toBeNull();
    });

    it('apagar a descrição emite texto vazio, nunca nulo', async () => {
      const t = await montar({ dadosIniciais: { ...vazio, descricao: 'história' } });

      t.comp.onDescricaoChange('');

      expect(t.ultimo().descricao).toBe('');
    });

    it('desligar o NPC não apaga a descrição', async () => {
      const t = await montar({
        isMestre: true,
        dadosIniciais: { ...vazio, isNpc: true, descricao: 'x' },
      });

      t.comp.onIsNpcChange(false);

      expect(t.ultimo().descricao).toBe('x');
    });

    it('nome começa com maiúscula no celular', async () => {
      const t = await montar();

      expect(t.container.querySelector('#nome')?.getAttribute('autocapitalize')).toBe('words');
    });

    it('NPC já criado não muda de tipo e a tela diz por quê', async () => {
      const t = await montar({ isMestre: true, npcTravado: true });

      expect(t.texto()).toContain('não dá mais para trocar');
      expect((t.container.querySelector('#isNpc') as HTMLInputElement).disabled).toBe(true);
    });
  });
});

/** Liga o passo como o assistente faz: devolve os dados e filtra as classes pela raça */
@Component({
  standalone: true,
  imports: [StepIdentificacaoComponent],
  template: `
    <app-step-identificacao
      [jogoId]="1"
      [generos]="lista"
      [racas]="racas"
      [classesFiltradas]="filtradas()"
      [indoles]="lista"
      [presencas]="lista"
      [aplicarPadroes]="true"
      [dadosIniciais]="form()"
      (formChanged)="form.set($event); emissoes = emissoes + 1"
      (racaSelecionada)="racaId.set($event)"
    />
  `,
})
class PaiComponent {
  readonly lista = [item(1, 'Único')];
  readonly racas = racas;
  readonly form = signal<FormPasso1>({ ...vazio, isNpc: true });
  readonly racaId = signal<number | null>(null);
  emissoes = 0;
  readonly filtradas = computed(() => {
    const ids = racas.find((r) => r.id === this.racaId())?.classesPermitidas;
    return ids?.length ? classes.filter((c) => ids.some((p) => p.classeId === c.id)) : classes;
  });
}

describe('StepIdentificacaoComponent: classe que a raça deixou de permitir', () => {
  const gravada = { ...vazio, nome: 'Aria', racaId: 2, classeId: 1, generoId: 1, indoleId: 1, presencaId: 1 };
  const aviso = 'A classe anterior não é permitida para Elfo. Escolha outra.';

  it('diz que não é permitida, não que foi excluída, e solta o id', async () => {
    const t = await montar({ dadosIniciais: gravada });

    expect(t.texto()).toContain(aviso);
    expect(t.texto()).not.toContain('excluída');
    expect(t.ultimo().classeId).toBeNull();
  });

  it('vale também quando não sobra classe nenhuma para a raça', async () => {
    const t = await montar({ dadosIniciais: gravada, classesFiltradas: [] });

    expect(t.ultimo().classeId).toBeNull();
    expect(t.texto()).toContain(aviso);
  });
});

describe('StepIdentificacaoComponent: erros ao tentar avançar', () => {
  const erros = (el: HTMLElement) =>
    [...el.querySelectorAll('[data-erro]')].map((e) => e.textContent?.trim());

  it('sem raça, a Classe diz só "Escolha a raça primeiro." (FE-145)', async () => {
    const t = await montar({ mostrarErros: true });

    expect(t.texto()).toContain('Escolha a raça primeiro.');
    expect(t.texto()).not.toContain('Escolha a classe.');
  });

  it('sem tentativa de avançar não acusa campo vazio', async () => {
    const { fixture } = await montar();

    expect(erros(fixture.nativeElement)).toEqual([]);
  });

  it('o campo que falta fica marcado como inválido, e só ele', async () => {
    const r = await montar();
    const invalidos = () => [...r.fixture.nativeElement.querySelectorAll('input#nome.p-invalid, p-select.p-invalid')]
      .map((e: Element) => (e.querySelector('[role=combobox]') ?? e).id);
    expect(invalidos()).toEqual([]);

    await r.atualizar({ mostrarErros: true });
    expect(invalidos()).toEqual(['nome', 'raca', 'classe', 'genero', 'indole', 'presenca']);

    r.comp.onNomeChange('Aria');
    r.comp.onRacaChange(1);
    r.fixture.detectChanges();
    expect(invalidos()).toEqual(['classe', 'genero', 'indole', 'presenca']);
  });

  it('com mostrarErros, escreve o que falta embaixo de cada campo e some ao preencher', async () => {
    const r = await montar({ generos: [], indoles: [], presencas: [] });
    await r.atualizar({ mostrarErros: true });

    expect(erros(r.fixture.nativeElement)).toEqual([
      'Escreva o nome do personagem.',
      'Escolha a raça.',
      'Escolha o gênero.',
      'Escolha a índole.',
      'Escolha a presença.',
    ]);

    r.comp.onNomeChange('Aria');
    r.comp.onRacaChange(1);
    r.fixture.detectChanges();

    expect(erros(r.fixture.nativeElement)).toEqual([
      'Escolha a classe.',
      'Escolha o gênero.',
      'Escolha a índole.',
      'Escolha a presença.',
    ]);
  });
});

describe('StepIdentificacaoComponent ligado ao assistente', () => {
  it('preenche o NPC, troca a classe junto com a raça e para de emitir', async () => {
    const vazia = vi.fn(() => of([]));
    const r = await render(PaiComponent, {
      providers: [
        provideRouter([]),
        {
          provide: ConfigApiService,
          useValue: {
            listVantagens: () => of([]),
            listRacaPontosConfig: vazia,
            listRacaVantagensPreDefinidas: vazia,
            listClassePontosConfig: vazia,
            listClasseVantagensPreDefinidas: vazia,
          },
        },
      ],
    });
    const assentar = async () => {
      for (let i = 0; i < 4; i++) {
        r.fixture.detectChanges();
        await r.fixture.whenStable();
      }
    };
    await assentar();
    const pai = r.fixture.componentInstance;
    expect(pai.form()).toMatchObject({ racaId: 1, classeId: 1, generoId: 1 });

    const passo = r.fixture.debugElement.children[0].componentInstance as StepIdentificacaoComponent;
    passo.onRacaChange(2);
    await assentar();

    expect(pai.form()).toMatchObject({ racaId: 2, classeId: 3 });
    const depois = pai.emissoes;
    await assentar();
    expect(pai.emissoes).toBe(depois);
  });
});
  it('a chave de NPC não encolhe ao lado do rótulo (390 px)', async () => {
    const t = await montar({ isMestre: true });
    expect(t.container.querySelector('p-toggleswitch')!.classList).toContain('flex-shrink-0');
  });


describe('StepIdentificacaoComponent: imagem e descrição da raça', () => {
  const comDetalhe = [
    {
      ...raca(1, 'Humano'),
      descricao: 'Versáteis',
      imagem: { url: '/img/1', urlMiniatura: '/img/1/mini' },
    },
    raca(2, 'Elfo'),
  ];

  it.each([false, true])('escolher mostra, limpar tira (mestre: %s)', async (isMestre) => {
    const t = await montar({ racas: comDetalhe, isMestre });
    const detalhe = () => t.fixture.nativeElement.querySelector('app-detalhe-cadastro') as HTMLElement | null;
    expect(detalhe()).toBeNull();

    t.comp.onRacaChange(1);
    await t.atualizar({});
    expect(detalhe()!.querySelector('img')!.getAttribute('src')).toBe('/img/1');
    expect(detalhe()!.textContent).toContain('Versáteis');

    t.comp.onRacaChange(null);
    await t.atualizar({});
    expect(detalhe()).toBeNull();
  });

  it('raça sem imagem nem descrição não deixa espaço', async () => {
    const t = await montar({ racas: comDetalhe });
    t.comp.onRacaChange(2);
    await t.atualizar({});
    const detalhe = t.fixture.nativeElement.querySelector('app-detalhe-cadastro') as HTMLElement;
    expect(detalhe.style.display).toBe('none');
    expect(detalhe.textContent!.trim()).toBe('');
  });
});

describe('StepIdentificacaoComponent: a lista diz o que cada uma dá (FE-122)', () => {
  // O jsdom não tem matchMedia e o painel do p-select pergunta por ele ao abrir
  // Fica até o fim do bloco: o painel ainda pergunta por ele ao ser destruído
  beforeAll(() => {
    Object.defineProperty(document.defaultView, 'matchMedia', {
      configurable: true,
      value: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    });
  });
  afterAll(() => {
    delete (document.defaultView as { matchMedia?: unknown }).matchMedia;
  });

  const abrir = (t: Awaited<ReturnType<typeof montar>>, id: string) => {
    (t.fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`)!.click();
    t.fixture.detectChanges();
    return [...document.querySelectorAll('[role=option]')].map((o) =>
      [...o.querySelectorAll('.flex-column > span')].map((e) => e.textContent!.trim()).join(' | '),
    );
  };

  it('raça: nome e bônus de atributo em cada linha', async () => {
    const forte = item(1, 'Forte', {
      bonusAtributos: [{ atributoNome: 'Força', bonus: 8 }],
      classesPermitidas: [],
    });
    const t = await montar({ racas: [forte, racas[0]] });

    expect(abrir(t, 'raca')).toEqual(['Forte | +8 Força', 'Humano | Sem bônus de atributo']);
  });

  it('o leitor de tela ouve o nome e o que a raça dá (FE-161)', async () => {
    const forte = item(1, 'Forte', {
      bonusAtributos: [{ atributoNome: 'Força', bonus: 8 }, { atributoNome: 'Vigor', bonus: 2 }],
      classesPermitidas: [],
    });
    const t = await montar({ racas: [forte] });
    abrir(t, 'raca');

    expect(document.querySelector('[role=option]')!.getAttribute('aria-label')).toBe('Forte. +8 Força, +2 Vigor');
  });

  it('classe: nome e bônus em cada linha', async () => {
    const guardiao = item(1, 'Guardião', {
      bonusConfig: [{ bonusNome: 'Bloqueio', valorPorNivel: 2 }],
      aptidaoBonus: [],
    });
    const t = await montar({
      classesFiltradas: [guardiao],
      dadosIniciais: { ...vazio, racaId: 1 },
    });

    expect(abrir(t, 'classe')).toEqual(['Guardião | +2 Bloqueio por nível']);
  });
});

describe('StepIdentificacaoComponent: gênero, índole e presença numa linha (FE-122)', () => {
  const preenchido = { ...vazio, generoId: 2, indoleId: 1, presencaId: 1 };
  const campos = (el: HTMLElement) => el.querySelectorAll('#genero, #indole, #presenca').length;
  const mudar = (el: HTMLElement) =>
    el.querySelector<HTMLButtonElement>('button[aria-label="Mudar gênero, índole e presença"]');

  it('no celular, com os três preenchidos, é uma linha só', async () => {
    const t = await montar({ dadosIniciais: preenchido }, true);
    const el = t.fixture.nativeElement as HTMLElement;

    expect(t.texto()).toContain('Masculino · Índole Bom · Presença Boa');
    expect(campos(el)).toBe(0);
  });

  it('"Mudar" abre os três, foca o primeiro e eles ficam abertos', async () => {
    const t = await montar({ dadosIniciais: preenchido }, true);
    const el = t.fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);

    mudar(el)!.click();
    t.fixture.detectChanges();
    await t.fixture.whenStable();

    expect(campos(el)).toBe(3);
    expect(document.activeElement?.id).toBe('genero');
  });

  it('faltando um, vêm abertos; ao escolher o que falta não recolhem', async () => {
    const t = await montar({ dadosIniciais: { ...preenchido, indoleId: null } }, true);
    const el = t.fixture.nativeElement as HTMLElement;
    expect(campos(el)).toBe(3);

    t.comp.onIndoleChange(2);
    t.fixture.detectChanges();

    expect(campos(el)).toBe(3);
  });

  it('índole excluída pelo Mestre abre os três', async () => {
    const t = await montar({ dadosIniciais: { ...preenchido, indoleId: 99 } }, true);

    expect(campos(t.fixture.nativeElement)).toBe(3);
    expect(t.texto()).toContain('A índole anterior foi excluída pelo Mestre.');
  });

  it('no computador os três continuam abertos', async () => {
    const t = await montar({ dadosIniciais: preenchido });
    const el = t.fixture.nativeElement as HTMLElement;

    expect(campos(el)).toBe(3);
    expect(mudar(el)).toBeNull();
  });
});

describe('StepIdentificacaoComponent: descrição da classe', () => {
  const comDescricao = classes.map((c) => (c.id === 1 ? { ...c, descricao: 'Luta de perto.' } : c));

  it('classe com descrição mostra; sem descrição não ocupa espaço', async () => {
    const t = await montar({ classesFiltradas: comDescricao, dadosIniciais: { ...vazio, racaId: 1, classeId: 1 } });
    const detalhes = () => [...t.fixture.nativeElement.querySelectorAll('app-detalhe-cadastro')] as HTMLElement[];
    expect(t.texto()).toContain('Luta de perto.');
    t.comp.onClasseChange(3);
    await t.atualizar({});
    expect(t.texto()).not.toContain('Luta de perto.');
    expect(detalhes().every((d) => d.style.display === 'none')).toBe(true);
  });
});

describe('StepIdentificacaoComponent: avisa o que preencheu sozinho (FE-161, F1)', () => {
  it('em ficha nova diz quais escolhas são padrão', async () => {
    const t = await montar({ aplicarPadroes: false, dadosIniciais: vazio });
    const padroes = vi.fn();
    t.comp.padroesAplicados.subscribe(padroes);

    await t.atualizar({ aplicarPadroes: true });

    expect(padroes).toHaveBeenCalledWith(expect.objectContaining({ generoId: expect.any(Number), indoleId: 1 }));
  });
});

describe('StepIdentificacaoComponent: classe da raça e insólita (FE-203)', () => {
  const com = (extra: Record<number, Record<string, unknown>>) => classes.map((c) => ({ ...c, ...extra[c.id] }));

  it('trocar a raça solta a classe exclusiva e avisa', async () => {
    const t = await montar({
      classesFiltradas: com({ 1: { racaIds: [1] } }),
      dadosIniciais: { ...vazio, racaId: 1, classeId: 1 },
    });

    t.comp.onRacaChange(2);

    expect(t.ultimo().classeId).toBeNull();
  });

  it('insólita que a ficha já tem não sai quando o jogador abre', async () => {
    const t = await montar({
      classesFiltradas: com({ 1: { insolita: true } }),
      dadosIniciais: { ...vazio, racaId: 1, classeId: 1 },
    });

    expect(t.emitido).not.toHaveBeenCalled();
    expect(t.texto()).not.toContain('não é permitida');
  });

  it('o preenchimento automático não pega insólita, nem em NPC', async () => {
    const t = await montar({
      isMestre: true,
      aplicarPadroes: true,
      classesFiltradas: com({ 1: { insolita: true } }),
      dadosIniciais: { ...vazio, isNpc: true },
    });

    expect(t.ultimo().classeId).toBe(2);
  });

  describe('raça que o jogador não leva adiante sozinho (FE-244)', () => {
    const comInsolita = [...classes, { ...classe(5, 'Profeta'), insolita: true }];
    const karz = raca(4, 'Karzarcryer', [5]);
    const semNada = raca(5, 'Anakarys', [99]);
    const lista = [karz, raca(1, 'Humano'), semNada, raca(3, 'Anão', [1])];
    const opcoes = (t: Awaited<ReturnType<typeof montar>>) =>
      (t.fixture.componentInstance as any).racasNaLista() as { nome: string; resumo: string; leitura: string }[];

    it('vai para o fim da lista, na ordem, com "Só com o Mestre"', async () => {
      const t = await montar({ racas: lista, classesFiltradas: comInsolita });

      expect(opcoes(t).map((r) => r.nome)).toEqual(['Humano', 'Anão', 'Karzarcryer', 'Anakarys']);
      expect(opcoes(t)[2].resumo).toBe('Só com o Mestre · Sem bônus de atributo');
      expect(opcoes(t)[2].leitura).toBe('Karzarcryer. Só com o Mestre, Sem bônus de atributo');
      expect(opcoes(t)[0].resumo).toBe('Sem bônus de atributo');
    });

    it('para o Mestre nada muda', async () => {
      const t = await montar({ racas: lista, classesFiltradas: comInsolita, isMestre: true });

      expect(opcoes(t).map((r) => r.nome)).toEqual(['Karzarcryer', 'Humano', 'Anakarys', 'Anão']);
      expect(opcoes(t)[0].resumo).toBe('Sem bônus de atributo');
    });
  });
});
