import { TestBed } from '@angular/core/testing';
/**
 * StepRevisaoComponent: resumo compacto antes de concluir.
 */

import { fireEvent, render, screen } from '@testing-library/angular';
import { vi } from 'vitest';

import { AjudaComponent } from '@shared/ajuda/ajuda.component';
import { AvisoCargaComponent } from '@shared/components/carga/aviso-carga.component';
import {
  registrarInputs,
  setInput,
} from '@shared/components/distribuidor-pontos/signal-inputs.testing';
import { StepRevisaoComponent, FormPasso1Revisao } from './step-revisao.component';
import { FichaAtributoEditavel, TipoAptidaoComAptidoes } from '../../ficha-wizard.types';
import { FichaVantagemResponse } from '@core/models/ficha.model';
import { itemDoKit, kitDeGuerreiro } from '../../kit-inicial.testing';

registrarInputs(AjudaComponent, ['chave', 'titulo', 'valores']);
registrarInputs(AvisoCargaComponent, ['carga', 'comLinha']);

// ============================================================
// Dados de teste
// ============================================================

const formPasso1Mock: FormPasso1Revisao = {
  nome: 'Aragorn',
  generoNome: 'Masculino',
  racaNome: 'Humano',
  classeNome: 'Guerreiro',
  indoleNome: 'Corajoso',
  presencaNome: 'Imponente',
  isNpc: false,
};

const atributosMock: FichaAtributoEditavel[] = [
  { atributoConfigId: 1, atributoNome: 'Forca', atributoAbreviacao: 'FOR', base: 8, outros: 0 },
  { atributoConfigId: 2, atributoNome: 'Agilidade', atributoAbreviacao: 'AGI', base: 6, outros: 0 },
];

const aptidoesAgrupadasMock: TipoAptidaoComAptidoes[] = [
  {
    tipoNome: 'Combate',
    aptidoes: [
      { aptidaoConfigId: 1, aptidaoNome: 'Espada', tipoAptidaoNome: 'Combate', base: 3, sorte: 0, classe: 0 },
    ],
  },
  {
    tipoNome: 'Social',
    aptidoes: [
      { aptidaoConfigId: 2, aptidaoNome: 'Persuasao', tipoAptidaoNome: 'Social', base: 2, sorte: 0, classe: 0 },
    ],
  },
];

const vantagensMock: FichaVantagemResponse[] = [
  { id: 1, vantagemConfigId: 10, nomeVantagem: 'Furia Berserker', nivelAtual: 1, nivelMaximo: 3, custoPago: 5 },
  { id: 2, vantagemConfigId: 11, nomeVantagem: 'Golpe Certeiro', nivelAtual: 2, nivelMaximo: 3, custoPago: 10 },
];

// ============================================================
// Factory
// ============================================================

async function criarFixture(inputs: Record<string, unknown> = {}) {
  const r = await render(StepRevisaoComponent, { detectChangesOnRender: false });
  const comp = r.fixture.componentInstance;
  const emitido = vi.fn();
  comp.editarPasso.subscribe(emitido);
  const padrao = {
    formPasso1: formPasso1Mock,
    formPasso2: { descricao: null },
    atributos: atributosMock,
    aptidoesAgrupadas: aptidoesAgrupadasMock,
    vantagensCompradas: [],
    pontosAtributoNaoUsados: 0,
    pontosAptidaoNaoUsados: 0,
    pontosVantagemNaoUsados: 0,
    criando: false,
  };
  for (const [nome, valor] of Object.entries({ ...padrao, ...inputs })) setInput(comp, nome, valor);
  r.fixture.detectChanges();
  await r.fixture.whenStable();
  const texto = () => r.fixture.nativeElement.textContent.replace(/\s+/g, ' ') as string;
  return { ...r, emitido, texto };
}

const clicar = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }));

describe('StepRevisaoComponent', () => {
  it('resume quem é em poucas linhas', async () => {
    const t = await criarFixture({ formPasso2: { descricao: 'Veio do norte' } });

    expect(t.texto()).toContain('Aragorn · Humano · Guerreiro');
    expect(t.texto()).toContain('Masculino · Índole Corajoso · Presença Imponente');
    expect(t.texto()).toContain('Veio do norte');
  });

  it('mostra a aparência e a origem, omitindo o vazio', async () => {
    const t = await criarFixture({
      aparencia: {
        altura: 172, idade: 25, peso: null, olhos: 'verdes', cabelo: null, pele: null,
        origem: 'Montanhas', foraDaRacaLiberado: false,
      },
    });

    expect(t.texto()).toContain('1,72 m · 25 anos · olhos verdes');
    expect(t.texto()).toContain('Origem: Montanhas');
  });

  it('diz o que falta em Quem é e leva até lá', async () => {
    const t = await criarFixture({ pendencias: 'Falta em Quem é: altura, olhos.' });
    const preencher = vi.fn();
    t.fixture.componentInstance.preencher.subscribe(preencher);

    expect(t.texto()).toContain('Falta em Quem é: altura, olhos.');
    clicar('Voltar e preencher');
    expect(preencher).toHaveBeenCalled();
  });

  it('cada "Editar" emite a numeração de hoje', async () => {
    const t = await criarFixture();

    for (const nome of ['quem é', 'atributos', 'aptidões', 'vantagens']) clicar(`Editar ${nome}`);

    expect(t.emitido.mock.calls.map((c) => c[0])).toEqual([1, 3, 4, 5]);
  });

  it('"Editar" usa a numeração recebida', async () => {
    const t = await criarFixture({
      numeracao: { identificacao: 1, atributos: 2, aptidoes: 3, vantagens: 4 },
    });

    clicar('Editar atributos');

    expect(t.emitido).toHaveBeenCalledWith(2);
  });

  it('mostra só o que tem ponto e expande com "ver todos"', async () => {
    const t = await criarFixture({
      atributos: [atributosMock[0], { ...atributosMock[1], base: 0 }],
    });

    expect(t.texto()).toContain('FOR 8');
    expect(t.texto()).not.toContain('AGI');

    clicar('Ver todos os atributos');
    t.fixture.detectChanges();

    expect(t.texto()).toContain('AGI 0');
  });

  it('avisa as sobras em bom português e leva ao passo', async () => {
    const t = await criarFixture({ pontosAtributoNaoUsados: 2, pontosAptidaoNaoUsados: 1 });

    expect(t.texto()).toContain('Sobram 2 pontos de atributo. Ficam guardados.');
    expect(t.texto()).toContain('Sobra 1 ponto de aptidão. Fica guardado.');

    clicar('Voltar e usar pontos de aptidão');

    expect(t.emitido).toHaveBeenCalledWith(4);
    // Botão secundário, não de aviso (PADROES 7)
    const usar = document.querySelector('[aria-label="Voltar e usar pontos de aptidão"]')!;
    const botaoUsar = usar.matches('button') ? usar : usar.querySelector('button')!;
    expect(botaoUsar.className).toContain('p-button-secondary');
    expect(botaoUsar.className).not.toContain('p-button-warn');
  });

  it('a sobra de vantagem também avisa e leva ao passo, uma vez só', async () => {
    const t = await criarFixture({ pontosVantagemNaoUsados: 2 });

    expect(t.texto().split('Sobram 2 pontos de vantagem. Ficam guardados.')).toHaveLength(2);
    clicar('Voltar e usar pontos de vantagem');
    expect(t.emitido).toHaveBeenCalledWith(5);
  });

  it('avisa que finalizar é definitivo só quando pedem', async () => {
    expect((await criarFixture()).texto()).not.toContain('Ao finalizar');
    TestBed.resetTestingModule();
    const t = await criarFixture({ avisoFinalizar: true });
    expect(t.texto()).toContain('Ao finalizar, só o Mestre desfaz compras de vantagens.');
  });

  it('sem sobra não há aviso', async () => {
    const t = await criarFixture();

    expect(t.texto()).not.toContain('Sobra');
  });

  it('mostra vida e essência quando recebe', async () => {
    const t = await criarFixture({ vitais: [{ nome: 'Vida', antes: 16, depois: 18 }] });

    expect(t.texto()).toContain('Vida 18');
  });

  it('diz quando não há vantagem', async () => {
    const t = await criarFixture();

    expect(t.texto()).toContain('Nenhuma vantagem.');
  });

  it('lista as vantagens com o nível', async () => {
    const t = await criarFixture({ vantagensCompradas: vantagensMock });
    expect(t.texto()).toContain('Golpe Certeiro nv 2');
  });

  it('não tem botão próprio de concluir', async () => {
    await criarFixture();

    expect(screen.queryByRole('button', { name: /criar|concluir/i })).toBeNull();
  });

  it('aptidões desligadas: sem bloco, sem total e sem aviso delas', async () => {
    const t = await criarFixture({ comAptidoes: false, pontosAptidaoNaoUsados: 4 });

    expect(t.texto()).not.toMatch(/[Aa]ptid/);
    expect(screen.queryByRole('button', { name: 'Editar aptidões' })).toBeNull();
    expect(t.texto()).toContain('Atributos (14)');
  });
});

describe('StepRevisaoComponent: equipamentos', () => {
  const comEscolha = () => {
    const kit = kitDeGuerreiro();
    kit.grupos[0].escolhidoId = 2;
    kit.grupos[0].opcoes[0] = itemDoKit(2, 'Espada Longa', {
      quantidade: 2,
      equipado: true,
      podeEquipar: false,
      motivos: ['Força 3'],
    });
    return kit;
  };

  it('lista o entregue, quantos, o que está equipado e o que vai para a mochila', async () => {
    await criarFixture({ kit: comEscolha() });

    expect(screen.getByText('Couro Batido')).toBeTruthy();
    expect(screen.getByText('Espada Longa ×2')).toBeTruthy();
    expect(screen.getByText('equipado')).toBeTruthy();
    expect(screen.getByText('vai para a mochila: Força 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar equipamentos' })).toBeTruthy();
  });

  it('com grupo sem escolha avisa e leva de volta', async () => {
    const r = await criarFixture({ kit: kitDeGuerreiro(), numeracao: { identificacao: 1, atributos: 2, aptidoes: 3, vantagens: 4, equipamentos: 5 } });
    const emitido = vi.fn();
    r.fixture.componentInstance.escolher.subscribe(emitido);

    expect(screen.getByText('Falta escolher: a arma.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar e escolher' }));
    expect(emitido).toHaveBeenCalledOnce();
  });

  it('na edição, não cobra a escolha que só existe na criação', async () => {
    await criarFixture({ kit: kitDeGuerreiro(), naEdicao: true });

    expect(screen.queryByText('Falta escolher: a arma.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Voltar e escolher' })).toBeNull();
  });

  it('sem o passo Equipamentos, "Editar equipamentos" pede a Mochila', async () => {
    const r = await criarFixture({ kit: comEscolha(), naEdicao: true });
    const mochila = vi.fn();
    r.fixture.componentInstance.abrirMochila.subscribe(mochila);

    fireEvent.click(screen.getByRole('button', { name: 'Editar equipamentos' }));

    expect(mochila).toHaveBeenCalledOnce();
    expect(r.emitido).not.toHaveBeenCalled();
  });

  it('pulado ou sem kit não mostra o bloco', async () => {
    await criarFixture({ kit: kitDeGuerreiro({ pulado: true }) });

    expect(screen.queryByText('Couro Batido')).toBeNull();
  });
});

describe('StepRevisaoComponent: nada equipado (FE-123)', () => {
  const com = (fixos: ReturnType<typeof itemDoKit>[]) => criarFixture({ kit: kitDeGuerreiro({ fixos, grupos: [] }) });
  const aviso = () => screen.queryByText('Nada começa equipado.');

  it('avisa quando há o que vestir e nada está vestido', async () => {
    await com([itemDoKit(1, 'Couro')]);

    expect(aviso()).toBeTruthy();
  });

  it('com algo equipado não avisa', async () => {
    await com([itemDoKit(1, 'Couro', { equipado: true }), itemDoKit(2, 'Elmo')]);

    expect(aviso()).toBeNull();
  });

  it('só consumíveis não avisa', async () => {
    await com([itemDoKit(1, 'Poção', { equipavel: false, categoria: 'CONSUMIVEL' })]);

    expect(aviso()).toBeNull();
  });
});

describe('StepRevisaoComponent: peso antes de concluir (FE-161)', () => {
  it('acima do limite diz o que cai, ali mesmo', async () => {
    const t = await criarFixture({
      carga: {
        peso: 27.4, limite: 16, temFaixas: true, aliviar: 11.4,
        faixa: { aPartirDe: 100, penalidades: [{ alvo: 'ATRIBUTO', alvoConfigId: 1, alvoNome: 'Agilidade', valor: 5 }] },
      },
    });

    expect(t.texto()).toContain('Peso 27,4 de 16 kg. Agilidade −5.');
  });

  describe('o que falta e o que pode esperar (FE-244)', () => {
    const titulos = () => [...document.querySelectorAll('h3')].map((h) => h.textContent!.trim());

    it('falta vem antes, com aviso; sobra fica para depois, neutra', async () => {
      const t = await criarFixture({
        pendencias: 'Falta em Quem é: altura.',
        kit: kitDeGuerreiro(),
        pontosAtributoNaoUsados: 2,
      });

      expect(titulos()).toEqual(['Falta para finalizar', 'Pode deixar para depois']);
      const avisos = [...t.fixture.nativeElement.querySelectorAll('p-message')] as HTMLElement[];
      const severidade = (texto: string) => {
        const aviso = avisos.find((a) => a.textContent!.includes(texto))!;
        return [aviso, ...aviso.querySelectorAll('*')].some((e) => e.classList.contains('p-message-warn'))
          ? 'warn'
          : 'secondary';
      };
      expect(severidade('Falta em Quem é')).toBe('warn');
      expect(severidade('Falta escolher')).toBe('warn');
      expect(severidade('Sobram 2 pontos')).toBe('secondary');
    });

    it('sem falta, o primeiro título não aparece; sem nada, nenhum', async () => {
      await criarFixture({ pontosAtributoNaoUsados: 2 });
      expect(titulos()).toEqual(['Pode deixar para depois']);

      TestBed.resetTestingModule();
      document.body.innerHTML = '';
      await criarFixture();
      expect(titulos()).toEqual([]);
    });

    it('editando, o título é "Falta para salvar"', async () => {
      await criarFixture({ naEdicao: true, excessos: [{ nome: 'Atributos', passo: 2, texto: 'Retire 1 ponto.' }] });

      expect(titulos()).toEqual(['Falta para salvar']);
    });
  });
});
