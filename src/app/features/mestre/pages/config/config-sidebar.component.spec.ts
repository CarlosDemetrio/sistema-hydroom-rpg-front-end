import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import { MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ConfigSidebarComponent } from './config-sidebar.component';
import { ConfigApiService } from '@core/services/api/config-api.service';
import { SKIP_ERROR_INTERCEPTOR } from '@core/tokens/skip-error.token';
import { CurrentGameService } from '@core/services/current-game.service';

@Component({ template: '' })
class TelaStub {}

const LISTAS = [
  'listAtributos', 'listTiposAptidao', 'listAptidoes', 'listBonus', 'listMembrosCorpo', 'listGeneros',
  'listIndoles', 'listPresencas', 'listClasses', 'listRacas', 'listNiveis', 'listPontosVantagem',
  'listCategoriasVantagem', 'listVantagens', 'listDadosProspeccao', 'listHabilidades',
  'listCondicoes', 'listNpcDificuldades',
  'listRaridadesItem', 'listTiposItem', 'listMoedas',
] as const;

const itens = (n: number) => of(Array.from({ length: n }, (_, id) => ({ id })));

describe('ConfigSidebarComponent', () => {
  async function abrir(quantidades: Record<string, number> = {}, jogo: number | null = 7) {
    const jogoId = signal<number | null>(jogo);
    const api = {
      ...Object.fromEntries(LISTAS.map(l => [l, vi.fn((..._args: unknown[]): unknown => itens(quantidades[l] ?? 0))])),
      listItens: vi.fn((..._args: unknown[]): unknown => of({ content: [{}], totalElements: quantidades['listItens'] ?? 0 })),
    } as Record<string, ReturnType<typeof vi.fn>>;
    const { fixture } = await render(ConfigSidebarComponent, {
      providers: [
        provideRouter([{ path: '**', component: TelaStub }]),
        MessageService,
        { provide: ConfigApiService, useValue: api },
        { provide: CurrentGameService, useValue: { currentGameId: jogoId } },
      ],
    });
    fixture.detectChanges();
    return { fixture, api, jogoId };
  }

  const link = (nome: string) => screen.getByRole('link', { name: new RegExp(`^${nome}`) });

  it('separa as 23 telas em cinco grupos, na ordem de preenchimento', async () => {
    await abrir();

    const grupos = screen.getAllByRole('group').map(g => [
      g.getAttribute('aria-label'),
      within(g).getAllByRole('link').map(a => a.getAttribute('href')?.replace('/mestre/config/', '')),
    ]);
    expect(grupos).toEqual([
      ['Base', ['regras', 'atributos', 'tipos-aptidao', 'aptidoes', 'bonus', 'membros-corpo']],
      ['Personagem', ['generos', 'indoles', 'presencas', 'classes', 'racas']],
      ['Progressão', ['niveis', 'npc-dificuldades', 'pontos-vantagem', 'categorias-vantagem', 'vantagens']],
      ['Sessão', ['prospeccao', 'habilidades', 'condicoes']],
      ['Equipamentos', ['moedas', 'raridades-item', 'tipos-item', 'itens']],
    ]);
  });

  it('não mostra as telas das partes desligadas', async () => {
    localStorage.setItem('regras:7', JSON.stringify({ desligadas: ['APTIDOES', 'DANO_MEMBRO', 'PROSPECCAO', 'HABILIDADES', 'CONDICOES'], afetaVida: true }));
    await abrir();

    const rotas = screen.getAllByRole('link').map(a => a.getAttribute('href')?.replace('/mestre/config/', ''));
    for (const fora of ['aptidoes', 'tipos-aptidao', 'membros-corpo', 'prospeccao', 'habilidades', 'condicoes']) {
      expect(rotas).not.toContain(fora);
    }
    expect(screen.queryByRole('group', { name: 'Sessão' })).toBeNull();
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

  it('com tudo ligado não há aviso de partes desligadas', async () => {
    await abrir();

    expect(screen.queryByText(/^Desligadas:/)).toBeNull();
  });

  it('conta os itens do jogo atual, inclusive o catálogo paginado', async () => {
    const { api } = await abrir({ listAtributos: 7, listItens: 42 });

    expect(api['listAtributos']).toHaveBeenCalledWith(7, undefined, expect.any(HttpContext));
    expect(link('Atributos').querySelector('p-badge')?.textContent).toContain('7');
    expect(link('Catálogo de itens').querySelector('p-badge')?.textContent).toContain('42');
  });

  it('avisa o que falta para criar ficha, e não o que é opcional', async () => {
    await abrir();

    for (const nome of ['Gêneros', 'Raças', 'Classes', 'Índoles', 'Presenças', 'Níveis', 'Atributos', 'Aptidões']) {
      expect(link(nome).textContent).toContain('Falta para criar fichas');
      expect(link(nome).querySelector('p-badge')?.textContent).toContain('0');
    }
    expect(link('Bônus').textContent).not.toContain('Falta para criar fichas');
    expect(link('Bônus').querySelector('p-badge')).toBeNull();
  });

  it('trocar de jogo busca tudo de novo e não mostra a contagem do anterior', async () => {
    const { fixture, api, jogoId } = await abrir({ listAtributos: 7 });
    const resposta = new Subject<unknown[]>();
    api['listAtributos'].mockReturnValue(resposta);

    jogoId.set(8);
    fixture.detectChanges();

    expect(api['listAtributos']).toHaveBeenLastCalledWith(8, undefined, expect.any(HttpContext));
    expect(link('Atributos').querySelector('p-badge')).toBeNull();
    resposta.next([{}, {}]);
    fixture.detectChanges();
    expect(link('Atributos').querySelector('p-badge')?.textContent).toContain('2');
  });

  it('depois de salvar ou excluir, atualiza só a contagem da tela aberta', async () => {
    const { fixture, api } = await abrir({ listClasses: 1 });
    await TestBed.inject(Router).navigateByUrl('/mestre/config/classes?x=1');
    for (const chamada of Object.values(api)) chamada.mockClear();
    api['listClasses'].mockReturnValue(itens(2));

    TestBed.inject(MessageService).add({ severity: 'success', detail: 'Salvo' });
    fixture.detectChanges();

    expect(link('Classes').querySelector('p-badge')?.textContent).toContain('2');
    expect(api['listAtributos']).not.toHaveBeenCalled();
  });

  it('uma contagem que falha não derruba as outras', async () => {
    const { fixture, api, jogoId } = await abrir({ listAtributos: 7 });
    api['listClasses'].mockReturnValue(throwError(() => new Error('500')));

    jogoId.set(8);
    fixture.detectChanges();

    expect(link('Atributos').querySelector('p-badge')?.textContent).toContain('7');
    expect(link('Classes').querySelector('p-badge')).toBeNull();
    expect(link('Classes').textContent).not.toContain('Falta');
  });

  it('nenhuma contagem passa pelo aviso global de erro', async () => {
    const { api } = await abrir();

    for (const [nome, chamada] of Object.entries(api)) {
      const contexto = chamada.mock.lastCall?.find(a => a instanceof HttpContext) as HttpContext | undefined;
      expect(contexto?.get(SKIP_ERROR_INTERCEPTOR), nome).toBe(true);
    }
  });

  it('não busca nada sem jogo, e não cita siglas que o jogo não tem', async () => {
    const { api } = await abrir({}, null);

    expect(api['listAtributos']).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toMatch(/\b(DES|CON|CAR)\b/);
  });
});
