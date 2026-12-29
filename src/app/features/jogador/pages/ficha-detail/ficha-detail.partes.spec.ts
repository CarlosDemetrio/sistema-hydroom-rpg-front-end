import { Directive } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
/**
 * A aba Ficha em partes, com o template de verdade. Os filhos ficam como
 * elementos desconhecidos: aqui só importa quem está na tela, e em que ordem.
 */
import { NgTemplateOutlet } from '@angular/common';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TabsModule } from 'primeng/tabs';
import { vi } from 'vitest';

import { FichaDetailComponent } from './ficha-detail.component';
import { FichaBusinessService } from '@core/services/business/ficha-business.service';
import { ConfigLoaderService } from '@core/services/business/config-loader.service';
import { FichasApiService } from '@core/services/api/fichas-api.service';
import { FichaHabilidadeService } from '@core/services/api/ficha-habilidade.service';
import { ContextService } from '@core/services/context.service';
import { ParticipanteBusinessService } from '@core/services/business/participante-business.service';
import { CurrentGameService } from '@core/services/current-game.service';
import { ConfigStore } from '@core/stores/config.store';
import { AuthService } from '@services/auth.service';
import { ToastService } from '@services/toast.service';
import { TelaCelular } from '@shared/components/barra-acoes/tela-celular.service';

interface Opcoes {
  ficha?: Record<string, unknown>;
  mestre?: boolean;
  largo?: boolean;
  parte?: string;
  celular?: boolean;
  resumo?: Record<string, unknown>;
  progressao?: Record<string, unknown>;
}

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

/** O campo de XP que só o Mestre tem, sem o PrimeNG dele */
@Directive({
  selector: 'p-inputnumber, textarea',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: CampoDeXpDeMentira, multi: true }],
})
class CampoDeXpDeMentira implements ControlValueAccessor {
  writeValue(): void {}
  registerOnChange(): void {}
  registerOnTouched(): void {}
}

async function montar(o: Opcoes = {}) {
  const ficha = { id: 1, jogoId: 10, nome: 'Nara', jogadorId: 1, nivel: 1, isNpc: false, status: 'ATIVA', ...o.ficha };
  const resumo = { pontosAtributoDisponiveis: 0, pontosAptidaoDisponiveis: 0, pontosVantagemDisponiveis: 0, ...o.resumo };
  const api = { getAparencia: vi.fn(() => of({})), getFichaResumo: vi.fn(() => of(resumo)) };

  TestBed.overrideComponent(FichaDetailComponent, {
    set: { imports: [FormsModule, NgTemplateOutlet, SelectButtonModule, TabsModule, CampoDeXpDeMentira], schemas: [NO_ERRORS_SCHEMA] },
  });
  TestBed.configureTestingModule({
    imports: [FichaDetailComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FichasApiService, useValue: api },
      { provide: FichaHabilidadeService, useValue: {
        progressao: vi.fn(() => of({ podeAdicionar: true, disponiveis: [], proximas: [], ...o.progressao })),
      } },
      { provide: ConfigLoaderService, useValue: { carregar: () => of(undefined), adiantar: vi.fn(), descartarAdiantado: vi.fn() } },
      { provide: ConfigStore, useValue: { jogoId: () => null, niveis: () => [] } },
      { provide: AuthService, useValue: { currentUser: signal({ id: '1' }), getUserInfo: () => of(null) } },
      { provide: ParticipanteBusinessService, useValue: { meuStatus: () => of(null) } },
      { provide: CurrentGameService, useValue: { currentGameId: () => 10, availableGames: () => [] } },
      { provide: ContextService, useValue: { ehMestreAtivo: () => !!o.mestre, contextOptions: () => [], selecionar: vi.fn() } },
      { provide: ToastService, useValue: {} },
      { provide: TelaCelular, useValue: {
        celular: signal(!!o.celular), deitado: signal(false), painelAoLado: signal(false), fichaEmColunas: signal(!!o.largo),
      } },
      { provide: Router, useValue: { navigate: vi.fn(), url: '/jogador/fichas/1' } },
      { provide: ActivatedRoute, useValue: {
        paramMap: new BehaviorSubject(convertToParamMap({ id: '1' })),
        snapshot: { queryParamMap: convertToParamMap({ aba: 'ficha', ...(o.parte && { parte: o.parte }) }) },
      } },
    ],
  });

  const negocio = TestBed.inject(FichaBusinessService);
  vi.spyOn(negocio, 'ehMestreNoJogo').mockReturnValue(!!o.mestre);
  vi.spyOn(negocio, 'canEdit').mockReturnValue(true);
  vi.spyOn(negocio, 'loadFichaCompleta').mockReturnValue(of({ ficha, resumo }) as never);
  const atributos = vi.spyOn(negocio, 'loadAtributos').mockReturnValue(of([]));
  vi.spyOn(negocio, 'loadAptidoes').mockReturnValue(of([]));

  const fixture = TestBed.createComponent(FichaDetailComponent);
  const assentar = async () => {
    fixture.detectChanges();
    await fixture.whenStable(); // as habilidades vêm num @defer
    fixture.detectChanges();
  };
  await assentar();
  const el = fixture.nativeElement as HTMLElement;
  /** O que a pessoa vê da aba, na ordem */
  const naTela = () => [...el.querySelectorAll('*')]
    .filter((e) => /^APP-(FICHA-(RESUMO|ATRIBUTOS|APTIDOES|HABILIDADES))/.test(e.tagName) && !e.closest('[hidden]'))
    .map((e) => e.tagName.toLowerCase().replace(/^app-ficha-|-tab$/g, '') + (e.getAttribute('parte') ? `:${e.getAttribute('parte')}` : ''));
  const seletor = () => el.querySelector('p-selectbutton');
  const opcoes = () => [...(seletor()?.querySelectorAll('p-togglebutton') ?? [])].map((b) => b.textContent!.trim());
  const escolher = async (rotulo: string) => {
    const botao = [...seletor()!.querySelectorAll<HTMLElement>('p-togglebutton')].find((b) => b.textContent!.trim() === rotulo)!;
    botao.click();
    await assentar();
  };
  return { fixture, el, naTela, seletor, opcoes, escolher, atributos };
}

describe('Aba Ficha em partes (FE-120)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('abre em Números: resumo dos números e atributos; o resto nem é criado', async () => {
    const t = await montar();

    expect(t.naTela()).toEqual(['resumo:numeros', 'atributos']);
    expect(t.el.querySelector('app-ficha-habilidades')).toBeNull();
    expect(t.opcoes()).toEqual(['Números', 'Aptidões', 'Personagem']);
    expect(t.seletor()!.getAttribute('arialabel') ?? t.seletor()!.outerHTML).toContain('Parte da ficha');
  });

  it('cada parte mostra só o seu, e voltar não recria a anterior', async () => {
    const t = await montar();

    await t.escolher('Personagem');
    expect(t.naTela()).toEqual(['resumo:personagem', 'habilidades']);
    const habilidades = t.el.querySelector('app-ficha-habilidades');
    await t.escolher('Aptidões');
    expect(t.naTela()).toEqual(['aptidoes']);
    await t.escolher('Personagem');

    expect(t.el.querySelector('app-ficha-habilidades')).toBe(habilidades);
    expect(t.atributos).toHaveBeenCalledTimes(1);
  });

  it('largo: duas colunas, Números à esquerda e o seletor só com as outras duas', async () => {
    const t = await montar({ largo: true });

    expect(t.el.querySelector('.colunas')).not.toBeNull();
    expect(t.naTela()).toEqual(['resumo:numeros', 'atributos', 'aptidoes']);
    expect(t.opcoes()).toEqual(['Aptidões', 'Personagem']);
    await t.escolher('Personagem');
    expect(t.naTela()).toEqual(['resumo:numeros', 'atributos', 'resumo:personagem', 'habilidades']);
  });

  it('largo sem aptidões no jogo: Personagem, sem seletor', async () => {
    localStorage.setItem('regras:10', JSON.stringify({ desligadas: ['APTIDOES'], afetaVida: true }));
    const t = await montar({ largo: true });

    expect(t.naTela()).toEqual(['resumo:numeros', 'atributos', 'resumo:personagem', 'habilidades']);
    expect(t.seletor()).toBeNull();
  });

  it('NPC visto pelo jogador: tudo numa tira, sem seletor', async () => {
    const t = await montar({ ficha: { isNpc: true, jogadorId: null } });

    expect(t.naTela()).toEqual(['resumo']);
    expect(t.seletor()).toBeNull();
  });

  it('no celular o seletor fica preso no topo; no computador, não', async () => {
    const t = await montar({ celular: true });
    expect(t.seletor()!.parentElement!.classList).toContain('seletor-preso');
    TestBed.resetTestingModule();
    expect((await montar()).seletor()!.parentElement!.classList).not.toContain('seletor-preso');
  });

  it('habilidade nova: avisa e "Ver habilidades" abre a parte onde ela está', async () => {
    const t = await montar({ progressao: { disponiveis: [{ id: 1, nome: 'Golpe Quebra-Guarda' }] } });
    expect(t.el.textContent).toContain('Habilidade nova disponível: Golpe Quebra-Guarda.');

    t.el.querySelector('p-button[label="Ver habilidades"], .faixa-estado p-button')!.dispatchEvent(new Event('onClick'));
    t.fixture.detectChanges();
    await t.fixture.whenStable();
    expect(t.naTela()).toContain('habilidades');
  });

  it('com várias diz quantas; sem poder adicionar ou com a ficha morta, não avisa', async () => {
    const duas = { disponiveis: [{ id: 1, nome: 'A' }, { id: 2, nome: 'B' }] };
    expect((await montar({ progressao: duas })).el.textContent).toContain('2 habilidades novas disponíveis.');
    TestBed.resetTestingModule();
    expect((await montar({ progressao: { ...duas, podeAdicionar: false } })).el.textContent).not.toContain('disponíveis');
    TestBed.resetTestingModule();
    expect((await montar({ progressao: duas, ficha: { status: 'MORTA' } })).el.textContent).not.toContain('disponíveis');
  });

  it('no computador o botão de pontos também diz quantos, quando há um tipo só', async () => {
    const t = await montar({ resumo: { pontosVantagemDisponiveis: 3 } });
    const botao = t.el.querySelector('.faixa-estado p-button') as HTMLElement & { label?: string };
    expect(botao.label).toBe('Distribuir pontos (3)');
  });
});

describe('Do número à configuração, na ficha (FE-171)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  const ligacoes = (el: HTMLElement) => [...el.querySelectorAll('app-ficha-resumo-tab, app-ficha-atributos-tab, app-ficha-aptidoes-tab')]
    .map((e) => (e as unknown as { comLigacao?: boolean }).comLigacao);

  it.each([
    ['ficha do jogo do seletor: liga', 10, true],
    ['ficha de outro jogo, mesmo sendo Mestre dele: não liga', 11, false],
  ])('%s', async (_caso, jogoId, liga) => {
    const t = await montar({ mestre: true, largo: true, ficha: { jogoId } });

    expect(ligacoes(t.el)).toEqual([liga, liga, liga]);
  });
});

describe('Ficha encerrada: o jogador só lê (FE-241)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  const filho = (el: HTMLElement, nome: string) => el.querySelector(nome) as unknown as Record<string, unknown>;

  it.each([
    ['MORTA', 'morto'],
    ['ABANDONADA', 'abandonado'],
  ])('dono de ficha %s: sem Editar, com Imprimir e Duplicar, abas só para ler', async (status, palavra) => {
    const t = await montar({ ficha: { status } });

    const topo = filho(t.el, 'app-ficha-header');
    expect(topo['mexe']).toBe(false);
    expect(topo['podeEditar']).toBe(true);
    expect(topo['podeDuplicar']).toBe(true);
    expect(t.el.textContent).toContain(
      `Este personagem está marcado como ${palavra}. A ficha é só para leitura; o Diário continua aberto.`);

    await t.escolher('Personagem');
    const resumo = filho(t.el, 'app-ficha-resumo-tab[parte="personagem"]');
    expect(resumo['podeEditar']).toBe(false);
    expect(resumo['veNumeroSorte']).toBe(true);
    expect(filho(t.el, 'app-ficha-habilidades')['podeEditar']).toBe(false);

    for (const [aba, nome] of [['vantagens', 'app-ficha-vantagens-tab'], ['mochila', 'app-ficha-equipamentos-tab']]) {
      (t.fixture.componentInstance as unknown as { onTabChange(a: string): void }).onTabChange(aba);
      t.fixture.detectChanges();
      await t.fixture.whenStable();
      t.fixture.detectChanges();
      expect(filho(t.el, nome)[aba === 'mochila' ? 'podeEditar' : 'podeAumentarNivel']).toBe(false);
    }
  });

  it('o Mestre continua editando a ficha morta, com o texto de antes', async () => {
    const t = await montar({ mestre: true, ficha: { status: 'MORTA' } });

    expect(filho(t.el, 'app-ficha-header')['mexe']).toBe(true);
    expect(t.el.textContent).toContain('Este personagem está marcado como morto.');
    expect(t.el.textContent).not.toContain('só para leitura');
    await t.escolher('Personagem');
    expect(filho(t.el, 'app-ficha-resumo-tab[parte="personagem"]')['podeEditar']).toBe(true);
  });

  it('ficha ativa do dono segue como antes', async () => {
    const t = await montar();

    expect(filho(t.el, 'app-ficha-header')['mexe']).toBe(true);
  });
});
