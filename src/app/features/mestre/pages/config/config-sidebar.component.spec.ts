import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { ContagensConfig } from './config-contagens.service';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { IaApiService } from '@core/services/api/ia-api.service';
import { CurrentGameService } from '@core/services/current-game.service';

@Component({ template: '' })
class TelaStub {}

const LISTAS = [
  'listAtributos', 'listTiposAptidao', 'listAptidoes', 'listBonus', 'listMembrosCorpo', 'listGeneros',
  'listIndoles', 'listPresencas', 'listClasses', 'listRacas', 'listNiveis', 'listPontosVantagem',
  'listCategoriasVantagem', 'listVantagens', 'listDadosProspeccao', 'listHabilidades',
  'listCondicoes', 'listBadalares', 'listNpcDificuldades', 'listCompanheiroModelos',
  'listRaridadesItem', 'listKits', 'listTiposItem', 'listMoedas',
] as const;

const itens = (n: number) => of(Array.from({ length: n }, (_, id) => ({ id })));

describe('ConfigSidebarComponent', () => {
  async function abrir(quantidades: Record<string, number> = {}, jogo: number | null = 7, ia = false) {
    const jogoId = signal<number | null>(jogo);
    const api = {
      ...Object.fromEntries(LISTAS.map(l => [l, vi.fn((..._args: unknown[]): unknown => itens(quantidades[l] ?? 0))])),
      contarItens: vi.fn((..._args: unknown[]): unknown => of(quantidades['contarItens'] ?? 0)),
    } as Record<string, ReturnType<typeof vi.fn>>;
    const { fixture } = await render(ConfigSidebarComponent, {
      providers: [
        provideRouter([{ path: '**', component: TelaStub }]),
        MessageService,
        { provide: ConfigApiService, useValue: api },
        { provide: IaApiService, useValue: { ligada: signal(ia) } },
        { provide: CurrentGameService, useValue: { currentGameId: jogoId } },
      ],
    });
    fixture.detectChanges();
    return { fixture, api, jogoId };
  }

  const link = (nome: string) => screen.getByRole('link', { name: new RegExp(`^${nome}`) });

  it('separa as 25 telas em cinco grupos, o que se mexe mais primeiro', async () => {
    await abrir();

    const grupos = screen.getAllByRole('group').map(g => [
      g.getAttribute('aria-label'),
      within(g).getAllByRole('link').map(a => a.getAttribute('href')?.replace('/mestre/config/', '')),
    ]);
    expect(grupos).toEqual([
      ['Jogo', ['regras']],
      ['Personagem', ['racas', 'classes', 'atributos', 'aptidoes', 'tipos-aptidao', 'generos', 'indoles', 'presencas', 'companheiro-modelos']],
      ['Evolução', ['vantagens', 'categorias-vantagem', 'pontos-vantagem', 'niveis']],
      ['Na mesa', ['bonus', 'habilidades', 'condicoes', 'membros-corpo', 'prospeccao', 'npc-dificuldades']],
      ['Itens e dinheiro', ['itens', 'kits', 'tipos-item', 'raridades-item', 'moedas']],
    ]);
  });

  it('Propostas da IA só aparece com as conexões de IA ligadas', async () => {
    await abrir({}, 7, true);
    expect(link('Propostas da IA').getAttribute('href')).toBe('/ia/propostas');
  });

  it('não mostra as telas das partes desligadas', async () => {
    localStorage.setItem('regras:7', JSON.stringify({ desligadas: ['APTIDOES', 'DANO_MEMBRO', 'PROSPECCAO', 'HABILIDADES', 'CONDICOES'], afetaVida: true }));
    await abrir();

    const rotas = screen.getAllByRole('link').map(a => a.getAttribute('href')?.replace('/mestre/config/', ''));
    for (const fora of ['aptidoes', 'tipos-aptidao', 'membros-corpo', 'prospeccao', 'habilidades', 'condicoes']) {
      expect(rotas).not.toContain(fora);
    }
    expect(screen.getByRole('group', { name: 'Na mesa' })).toBeTruthy();
    localStorage.clear();
  });

  it('diz no fim quais partes estão desligadas e leva às regras', async () => {
    localStorage.setItem('regras:7', JSON.stringify({ desligadas: ['PESO_CARGA', 'HABILIDADES'], afetaVida: true }));
    await abrir();

    const aviso = screen.getByRole('link', { name: 'Desligadas: Habilidades, Peso e carga' });
    expect(aviso.getAttribute('href')).toBe('/mestre/config/regras');
    expect(screen.getAllByRole('link').at(-1)).toBe(aviso);
    localStorage.clear();
  });

  it('(FE-144) "Modelos de companheiro" vem depois de Presenças e some com a parte desligada', async () => {
    const rotas = () => screen.getAllByRole('link').map((a) => a.getAttribute('href')?.replace('/mestre/config/', ''));
    await abrir();
    expect(rotas()[rotas().indexOf('presencas') + 1]).toBe('companheiro-modelos');

    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.setItem('regras:7', JSON.stringify({ desligadas: ['COMPANHEIROS'], afetaVida: true }));
    await abrir();
    expect(rotas()).not.toContain('companheiro-modelos');
    localStorage.clear();
  });

  it('com tudo ligado não há aviso de partes desligadas', async () => {
    await abrir();

    expect(screen.queryByText(/^Desligadas:/)).toBeNull();
  });

  it('conta os itens do jogo atual, inclusive o catálogo paginado', async () => {
    const { api } = await abrir({ listAtributos: 7, contarItens: 42 });

    expect(api['listAtributos']).toHaveBeenCalledWith(7, undefined, expect.any(HttpContext));
    expect(link('Atributos').querySelector('.total')?.textContent).toContain('7');
    expect(link('Catálogo de itens').querySelector('.total')?.textContent).toContain('42');
  });

  it('avisa o que falta para criar ficha, e não o que é opcional', async () => {
    await abrir();

    for (const nome of ['Gêneros', 'Raças', 'Classes', 'Índoles', 'Presenças', 'Níveis', 'Atributos', 'Aptidões']) {
      expect(link(nome).textContent).toContain('Falta para criar fichas');
      expect(link(nome).querySelector('.total')?.textContent).toContain('0');
    }
    expect(link('Bônus').textContent).not.toContain('Falta para criar fichas');
    expect(link('Bônus').querySelector('.total')).toBeNull();
  });

  it('trocar de jogo busca tudo de novo e não mostra a contagem do anterior', async () => {
    const { fixture, api, jogoId } = await abrir({ listAtributos: 7 });
    const resposta = new Subject<unknown[]>();
    api['listAtributos'].mockReturnValue(resposta);

    jogoId.set(8);
    fixture.detectChanges();

    expect(api['listAtributos']).toHaveBeenLastCalledWith(8, undefined, expect.any(HttpContext));
    expect(link('Atributos').querySelector('.total')).toBeNull();
    resposta.next([{}, {}]);
    fixture.detectChanges();
    expect(link('Atributos').querySelector('.total')?.textContent).toContain('2');
  });

  it('depois de salvar ou excluir, atualiza só a contagem da tela aberta', async () => {
    const { fixture, api } = await abrir({ listClasses: 1 });
    await TestBed.inject(Router).navigateByUrl('/mestre/config/classes?x=1');
    for (const chamada of Object.values(api)) chamada.mockClear();
    api['listClasses'].mockReturnValue(itens(2));

    TestBed.inject(MessageService).add({ severity: 'success', detail: 'Salvo' });
    fixture.detectChanges();

    expect(link('Classes').querySelector('.total')?.textContent).toContain('2');
    expect(api['listAtributos']).not.toHaveBeenCalled();
  });

  it('uma contagem que falha não derruba as outras', async () => {
    const { fixture, api, jogoId } = await abrir({ listAtributos: 7 });
    api['listClasses'].mockReturnValue(throwError(() => new Error('500')));

    jogoId.set(8);
    fixture.detectChanges();

    expect(link('Atributos').querySelector('.total')?.textContent).toContain('7');
    expect(link('Classes').querySelector('.total')).toBeNull();
    expect(link('Classes').textContent).not.toContain('Falta');
  });

  it('nenhuma contagem passa pelo aviso global de erro', async () => {
    const { api } = await abrir();

    for (const [nome, chamada] of Object.entries(api)) {
      const contexto = chamada.mock.lastCall?.find(a => a instanceof HttpContext) as HttpContext | undefined;
      expect(contexto?.get(SKIP_ERROR_INTERCEPTOR), nome).toBe(true);
    }
  });

  const grupo = (nome: string) => screen.getByRole('button', { name: nome });
  const rotasNaTela = () => screen.queryAllByRole('link').map(a => a.getAttribute('href')?.replace('/mestre/config/', ''));
  const caixa = () => screen.getByRole('textbox', { name: 'Buscar configuração' });
  const buscar = (fixture: { detectChanges(): void }, texto: string) => {
    fireEvent.input(caixa(), { target: { value: texto } });
    fixture.detectChanges();
  };

  it('fechar um grupo esconde as telas dele, e o aparelho lembra', async () => {
    localStorage.clear();
    const { fixture } = await abrir();
    expect(grupo('Evolução').getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(grupo('Evolução'));
    fixture.detectChanges();

    expect(grupo('Evolução').getAttribute('aria-expanded')).toBe('false');
    expect(rotasNaTela()).not.toContain('vantagens');
    TestBed.resetTestingModule();
    await abrir();
    expect(screen.getAllByRole('button', { name: 'Evolução' }).at(-1)!.getAttribute('aria-expanded')).toBe('false');
    localStorage.clear();
  });

  it('o grupo da tela atual aparece aberto, mesmo lembrado como fechado', async () => {
    localStorage.setItem('config:gruposFechados', JSON.stringify(['Evolução']));
    const { fixture } = await abrir();

    await TestBed.inject(Router).navigateByUrl('/mestre/config/niveis');
    fixture.detectChanges();

    expect(grupo('Evolução').getAttribute('aria-expanded')).toBe('true');
    expect(rotasNaTela()).toContain('niveis');
    localStorage.clear();
  });

  it('a busca mostra só o achado, sem grupos; Enter abre o primeiro e limpa', async () => {
    const { fixture } = await abrir();

    buscar(fixture, 'dinheiro');
    expect(rotasNaTela()).toEqual(['moedas']);
    expect(screen.queryAllByRole('group')).toEqual([]);

    fireEvent.keyDown(caixa(), { key: 'Enter' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/mestre/config/moedas');
    expect((caixa() as HTMLInputElement).value).toBe('');
    expect(screen.getAllByRole('group')).toHaveLength(5);
  });

  it('tocar no resultado da tela já aberta limpa a busca', async () => {
    const { fixture } = await abrir();
    await TestBed.inject(Router).navigateByUrl('/mestre/config/moedas');
    buscar(fixture, 'dinheiro');

    fireEvent.click(link('Moedas'));
    fixture.detectChanges();

    expect((screen.getByRole('textbox', { name: 'Buscar configuração' }) as HTMLInputElement).value).toBe('');
  });

  it('Esc limpa a busca', async () => {
    const { fixture } = await abrir();
    buscar(fixture, 'peso');

    fireEvent.keyDown(caixa(), { key: 'Escape' });
    fixture.detectChanges();

    expect((caixa() as HTMLInputElement).value).toBe('');
    expect(screen.getAllByRole('group')).toHaveLength(5);
  });

  it('nada achado: diz o que se procurou e oferece limpar', async () => {
    const { fixture } = await abrir();

    buscar(fixture, 'xyz');
    expect(screen.getByText('Nenhuma configuração com “xyz”')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }));
    fixture.detectChanges();

    expect(screen.getAllByRole('group')).toHaveLength(5);
  });

  it('tela desligada aparece na busca como "Desligada" e leva às regras', async () => {
    localStorage.setItem('regras:7', JSON.stringify({ desligadas: ['HABILIDADES'], afetaVida: true }));
    const { fixture } = await abrir();

    buscar(fixture, 'habilidades');

    const achado = screen.getByRole('link', { name: /^Habilidades/ });
    expect(achado.textContent).toContain('Desligada');
    expect(achado.getAttribute('href')).toBe('/mestre/config/regras');
    localStorage.clear();
  });

  it('o menu que nasce de novo na mesma entrada não refaz as contagens', async () => {
    @Component({
      imports: [ConfigSidebarComponent],
      providers: [ContagensConfig],
      template: '@if (mostra()) { <app-config-sidebar /> }',
    })
    class Entrada { readonly mostra = signal(true); }
    const vazia = () => vi.fn((..._args: unknown[]) => itens(3));
    const api = Object.fromEntries(LISTAS.map(l => [l, vazia()]));
    api['contarItens' as never] = vi.fn(() => of(0)) as never;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), MessageService,
        { provide: ConfigApiService, useValue: api },
        { provide: CurrentGameService, useValue: { currentGameId: signal(7) } },
      ],
    });
    const fixture = TestBed.createComponent(Entrada);
    fixture.detectChanges();

    for (const mostra of [false, true]) {
      fixture.componentInstance.mostra.set(mostra);
      fixture.detectChanges();
    }

    expect(api['listAtributos']).toHaveBeenCalledTimes(1);
    expect(link('Atributos').querySelector('.total')?.textContent).toContain('3');
  });

  it('não busca nada sem jogo, e não cita siglas que o jogo não tem', async () => {
    const { api } = await abrir({}, null);

    expect(api['listAtributos']).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toMatch(/\b(DES|CON|CAR)\b/);
  });

  it('(FE-226) a busca acha Bônus e Atributos pelo nome do que está cadastrado', async () => {
    localStorage.clear();
    const { fixture, api, jogoId } = await abrir();
    api['listBonus'].mockReturnValue(of([{ nome: 'Carga Arcana', sigla: 'CAR' }]));
    api['listAtributos'].mockReturnValue(of([{ nome: 'Carisma', abreviacao: 'CRM' }]));
    jogoId.set(8);
    fixture.detectChanges();

    buscar(fixture, 'arcana');
    expect(rotasNaTela()).toEqual(['bonus']);
    buscar(fixture, 'crm');
    expect(rotasNaTela()).toEqual(['atributos']);
  });
});
